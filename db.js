
require('dotenv').config();

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Сохраняем интерфейс, который использует app.js
async function query(sqlText) {
  const result = await pool.query(sqlText);
  return { recordset: result.rows };
}

const poolPromise = Promise.resolve({
  request() {
    return { query };
  }
});

module.exports = { poolPromise, pool };
