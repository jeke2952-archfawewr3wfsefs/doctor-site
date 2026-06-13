// netlify/functions/appointments.js
// Handles: GET (list), POST (create), PUT (update/approve/decline)

const { neon } = require("@neondatabase/serverless");

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  const sql = neon(process.env.DATABASE_URL);
  const params = event.queryStringParameters || {};

  try {
    // GET - list appointments
    if (event.httpMethod === "GET") {
      // If email param, get patient-specific appointments
      if (params.email) {
        const appointments = await sql`
          SELECT a.*, n.message as latest_notification, n.type as notification_type
          FROM appointments a
          LEFT JOIN notifications n ON n.appointment_id = a.id
            AND n.id = (SELECT MAX(id) FROM notifications WHERE appointment_id = a.id)
          WHERE a.patient_email = ${params.email}
          ORDER BY a.created_at DESC
        `;
        return { statusCode: 200, headers, body: JSON.stringify({ appointments }) };
      }

      // Doctor view - all appointments
      if (params.status) {
        const appointments = await sql`
          SELECT * FROM appointments WHERE status = ${params.status}
          ORDER BY requested_date ASC, requested_time ASC
        `;
        return { statusCode: 200, headers, body: JSON.stringify({ appointments }) };
      }

      // All appointments for doctor
      const appointments = await sql`
        SELECT * FROM appointments
        ORDER BY requested_date ASC, requested_time ASC
      `;
      const stats = await sql`
        SELECT 
          COUNT(*) FILTER (WHERE status = 'pending') as pending,
          COUNT(*) FILTER (WHERE status = 'approved') as approved,
          COUNT(*) FILTER (WHERE status = 'declined') as declined,
          COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled,
          COUNT(*) as total
        FROM appointments
      `;
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ appointments, stats: stats[0] }),
      };
    }

    // POST - create new appointment
    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body);
      const {
        patient_name,
        patient_email,
        patient_phone,
        appointment_type,
        requested_date,
        requested_time,
        notes,
      } = body;

      if (!patient_name || !patient_email || !appointment_type || !requested_date || !requested_time) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: "Missing required fields" }),
        };
      }

      // Check for conflicts
      const conflict = await sql`
        SELECT id FROM appointments
        WHERE requested_date = ${requested_date}
          AND requested_time = ${requested_time}
          AND status NOT IN ('declined', 'cancelled')
      `;
      if (conflict.length > 0) {
        return {
          statusCode: 409,
          headers,
          body: JSON.stringify({ error: "This time slot is already taken. Please choose another." }),
        };
      }

      const [appointment] = await sql`
        INSERT INTO appointments (patient_name, patient_email, patient_phone, appointment_type, requested_date, requested_time, notes)
        VALUES (${patient_name}, ${patient_email}, ${patient_phone}, ${appointment_type}, ${requested_date}, ${requested_time}, ${notes})
        RETURNING *
      `;

      // Create notification for patient
      await sql`
        INSERT INTO notifications (appointment_id, patient_email, type, message)
        VALUES (${appointment.id}, ${patient_email}, 'created',
          ${'Your appointment request for ' + appointment_type + ' on ' + requested_date + ' at ' + requested_time + ' has been received and is pending confirmation.'})
      `;

      return {
        statusCode: 201,
        headers,
        body: JSON.stringify({ success: true, appointment }),
      };
    }

    // PUT - update appointment (approve, decline, reschedule, cancel)
    if (event.httpMethod === "PUT") {
      const body = JSON.parse(event.body);
      const { id, action, doctor_notes, confirmed_date, confirmed_time } = body;

      if (!id || !action) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: "Missing id or action" }),
        };
      }

      const [existing] = await sql`SELECT * FROM appointments WHERE id = ${id}`;
      if (!existing) {
        return { statusCode: 404, headers, body: JSON.stringify({ error: "Appointment not found" }) };
      }

      let updateResult;
      let notifType = "";
      let notifMessage = "";

      if (action === "approve") {
        const finalDate = confirmed_date || existing.requested_date;
        const finalTime = confirmed_time || existing.requested_time;
        [updateResult] = await sql`
          UPDATE appointments
          SET status = 'approved', doctor_notes = ${doctor_notes || null},
              confirmed_date = ${finalDate}, confirmed_time = ${finalTime},
              updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `;
        notifType = "approved";
        notifMessage = `Great news! Your ${existing.appointment_type} appointment has been APPROVED for ${finalDate} at ${finalTime}. ${doctor_notes ? 'Doctor note: ' + doctor_notes : ''}`;
      } else if (action === "decline") {
        [updateResult] = await sql`
          UPDATE appointments
          SET status = 'declined', doctor_notes = ${doctor_notes || null}, updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `;
        notifType = "declined";
        notifMessage = `Your appointment request for ${existing.appointment_type} on ${existing.requested_date} has been declined. ${doctor_notes ? 'Reason: ' + doctor_notes : 'Please contact the clinic to reschedule.'}`;
      } else if (action === "reschedule") {
        if (!confirmed_date || !confirmed_time) {
          return { statusCode: 400, headers, body: JSON.stringify({ error: "New date and time required for reschedule" }) };
        }
        [updateResult] = await sql`
          UPDATE appointments
          SET status = 'rescheduled', confirmed_date = ${confirmed_date},
              confirmed_time = ${confirmed_time}, doctor_notes = ${doctor_notes || null},
              updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `;
        notifType = "rescheduled";
        notifMessage = `Your ${existing.appointment_type} appointment has been rescheduled to ${confirmed_date} at ${confirmed_time}. ${doctor_notes ? 'Note: ' + doctor_notes : ''}`;
      } else if (action === "cancel") {
        [updateResult] = await sql`
          UPDATE appointments
          SET status = 'cancelled', doctor_notes = ${doctor_notes || null}, updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `;
        notifType = "cancelled";
        notifMessage = `Your ${existing.appointment_type} appointment has been cancelled. ${doctor_notes ? 'Reason: ' + doctor_notes : 'Please contact us to book a new appointment.'}`;
      } else if (action === "complete") {
        [updateResult] = await sql`
          UPDATE appointments
          SET status = 'completed', updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `;
        notifType = "completed";
        notifMessage = `Your appointment for ${existing.appointment_type} has been marked as completed. Thank you for visiting!`;
      } else {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid action" }) };
      }

      // Save notification
      await sql`
        INSERT INTO notifications (appointment_id, patient_email, type, message)
        VALUES (${id}, ${existing.patient_email}, ${notifType}, ${notifMessage})
      `;

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ success: true, appointment: updateResult }),
      };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (error) {
    console.error("Appointments error:", error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
