import 'dotenv/config';
import { pool } from './db.js';
import { migrateDatabase } from './migrator.js';

migrateDatabase()
  .catch((error) => {
  console.error(error);
  process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
