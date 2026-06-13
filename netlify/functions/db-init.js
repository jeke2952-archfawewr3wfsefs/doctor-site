// netlify/functions/db-init.js
// Run this once to set up your Netlify Postgres database
// Call via: POST /.netlify/functions/db-init

const { neon } = require("@neondatabase/serverless");

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  try {
    const sql = neon(process.env.DATABASE_URL);

    // Create appointments table
    await sql`
      CREATE TABLE IF NOT EXISTS appointments (
        id SERIAL PRIMARY KEY,
        patient_name VARCHAR(255) NOT NULL,
        patient_email VARCHAR(255) NOT NULL,
        patient_phone VARCHAR(50),
        appointment_type VARCHAR(100) NOT NULL,
        requested_date DATE NOT NULL,
        requested_time TIME NOT NULL,
        notes TEXT,
        status VARCHAR(20) DEFAULT 'pending',
        doctor_notes TEXT,
        confirmed_date DATE,
        confirmed_time TIME,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    // Create notifications table
    await sql`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        appointment_id INTEGER REFERENCES appointments(id),
        patient_email VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        message TEXT NOT NULL,
        read BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `;

    // Create doctor_schedule table (for blocked times / availability)
    await sql`
      CREATE TABLE IF NOT EXISTS doctor_schedule (
        id SERIAL PRIMARY KEY,
        day_of_week INTEGER,
        specific_date DATE,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        is_available BOOLEAN DEFAULT TRUE,
        label VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `;

    // Insert default schedule if empty
    const existing = await sql`SELECT COUNT(*) as count FROM doctor_schedule`;
    if (parseInt(existing[0].count) === 0) {
      await sql`
        INSERT INTO doctor_schedule (day_of_week, start_time, end_time, is_available, label)
        VALUES
          (1, '09:00', '17:00', true, 'Monday'),
          (2, '09:00', '17:00', true, 'Tuesday'),
          (3, '09:00', '13:00', true, 'Wednesday'),
          (4, '09:00', '17:00', true, 'Thursday'),
          (5, '09:00', '15:00', true, 'Friday')
      `;
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, message: "Database initialized successfully" }),
    };
  } catch (error) {
    console.error("DB init error:", error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ success: false, error: error.message }),
    };
  }
};
