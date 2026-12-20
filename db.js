const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
    ? { rejectUnauthorized: false }
    : false
});

async function initDB() {
  const createAccountsTable = `
    CREATE TABLE IF NOT EXISTS instagram_accounts (
      id SERIAL PRIMARY KEY,
      label VARCHAR(100),
      ig_user_id VARCHAR(100) UNIQUE NOT NULL,
      access_token TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  const createPostsTable = `
    CREATE TABLE IF NOT EXISTS published_posts (
      id SERIAL PRIMARY KEY,
      ig_user_id VARCHAR(100) NOT NULL,
      media_type VARCHAR(20) NOT NULL,
      caption TEXT,
      media_url TEXT NOT NULL,
      ig_media_id VARCHAR(100),
      status VARCHAR(30) DEFAULT 'PUBLISHED',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  await pool.query(createAccountsTable);
  await pool.query(createPostsTable);
  console.log('Database tables initialized successfully.');
}

module.exports = { pool, initDB };
