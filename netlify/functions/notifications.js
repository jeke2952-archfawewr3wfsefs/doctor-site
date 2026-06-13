// netlify/functions/notifications.js

const { neon } = require("@neondatabase/serverless");

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
  "Content-Type": "application/json",
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  const sql = neon(process.env.DATABASE_URL);
  const params = event.queryStringParameters || {};

  try {
    // GET - fetch notifications for a patient email
    if (event.httpMethod === "GET") {
      if (!params.email) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Email required" }) };
      }
      const notifications = await sql`
        SELECT n.*, a.appointment_type, a.requested_date
        FROM notifications n
        LEFT JOIN appointments a ON a.id = n.appointment_id
        WHERE n.patient_email = ${params.email}
        ORDER BY n.created_at DESC
        LIMIT 20
      `;
      const unread = await sql`
        SELECT COUNT(*) as count FROM notifications
        WHERE patient_email = ${params.email} AND read = false
      `;
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ notifications, unread_count: parseInt(unread[0].count) }),
      };
    }

    // PUT - mark notifications as read
    if (event.httpMethod === "PUT") {
      const { email, notification_id } = JSON.parse(event.body);
      if (notification_id) {
        await sql`UPDATE notifications SET read = true WHERE id = ${notification_id}`;
      } else if (email) {
        await sql`UPDATE notifications SET read = true WHERE patient_email = ${email}`;
      }
      return { statusCode: 200, headers, body: JSON.stringify({ success: true }) };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (error) {
    console.error("Notifications error:", error);
    return { statusCode: 500, headers, body: JSON.stringify({ error: error.message }) };
  }
};
