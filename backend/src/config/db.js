require('dotenv').config();

let pool;
let query;

if (process.env.USE_IN_MEMORY_DB === 'true') {
  const { initMemoryDatabase, getMemoryPool } = require('../database/memoryDb');
  let ready = initMemoryDatabase();

  pool = {
    connect: async () => {
      await ready;
      return getMemoryPool().connect();
    },
    query: async (...args) => {
      await ready;
      return getMemoryPool().query(...args);
    },
    end: async () => {
      await ready;
      return getMemoryPool().end();
    },
    on: () => {},
  };

  query = async (text, params) => {
    await ready;
    return getMemoryPool().query(text, params);
  };
} else {
  const { Pool } = require('pg');
  const poolConfig = process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: false },
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'hospital_management',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
      };

  const pgPool = new Pool({
    ...poolConfig,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  pgPool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });

  pool = pgPool;
  query = (text, params) => pgPool.query(text, params);
}

module.exports = { pool, query };
