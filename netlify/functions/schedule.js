// netlify/functions/schedule.js

const { neon } = require("@neondatabase/serverless");

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  const sql = neon(process.env.DATABASE_URL);

  try {
    if (event.httpMethod === "GET") {
      const schedule = await sql`
        SELECT * FROM doctor_schedule ORDER BY day_of_week, specific_date, start_time
      `;
      return { statusCode: 200, headers, body: JSON.stringify({ schedule }) };
    }

    if (event.httpMethod === "POST") {
      const { day_of_week, specific_date, start_time, end_time, is_available, label } = JSON.parse(event.body);
      const [entry] = await sql`
        INSERT INTO doctor_schedule (day_of_week, specific_date, start_time, end_time, is_available, label)
        VALUES (${day_of_week || null}, ${specific_date || null}, ${start_time}, ${end_time}, ${is_available ?? true}, ${label || null})
        RETURNING *
      `;
      return { statusCode: 201, headers, body: JSON.stringify({ success: true, entry }) };
    }

    if (event.httpMethod === "PUT") {
      const { id, start_time, end_time, is_available, label } = JSON.parse(event.body);
      const [entry] = await sql`
        UPDATE doctor_schedule
        SET start_time = ${start_time}, end_time = ${end_time},
            is_available = ${is_available}, label = ${label}
        WHERE id = ${id} RETURNING *
      `;
      return { statusCode: 200, headers, body: JSON.stringify({ success: true, entry }) };
    }

    if (event.httpMethod === "DELETE") {
      const { id } = JSON.parse(event.body);
      await sql`DELETE FROM doctor_schedule WHERE id = ${id}`;
      return { statusCode: 200, headers, body: JSON.stringify({ success: true }) };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  } catch (error) {
    console.error("Schedule error:", error);
    return { statusCode: 500, headers, body: JSON.stringify({ error: error.message }) };
  }
};
