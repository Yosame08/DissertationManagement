import 'dotenv/config';
import { rm, mkdir } from 'node:fs/promises';
import { pool } from './db.js';
import { uploadDir } from './config.js';
import { migrateDatabase } from './migrator.js';
import { seedAdmin } from './seed.js';

async function resetDatabase() {
  await pool.query('drop schema if exists public cascade');
  await pool.query('create schema public');
  await pool.query('grant all on schema public to public');
}

async function resetUploads() {
  await rm(uploadDir, { recursive: true, force: true });
  await mkdir(uploadDir, { recursive: true });
}

async function main() {
  try {
    await resetUploads();
    await resetDatabase();
    await migrateDatabase();
    await seedAdmin();
    console.log('Database reset complete.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
