
require('dotenv').config();

const { Client } = require('pg');

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  try {
    await client.connect();

    const result = await client.query(
      'SELECT COUNT(*) AS total FROM "PRODUCTS"'
    );

    console.log('Подключение к Supabase успешно!');
    console.log('Количество товаров:', result.rows[0].total);
  } catch (error) {
    console.error('Ошибка подключения:', error.message);
  } finally {
    await client.end();
  }
}

main();
