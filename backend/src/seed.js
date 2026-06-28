import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import { seedAdminPassword, seedAdminUsername } from './config.js';

export async function seedAdmin(client = pool) {
  const passwordHash = await bcrypt.hash(seedAdminPassword, 10);

  const result = await client.query(
    `
      insert into users (username, password_hash, role, is_active)
      values ($1, $2, 'admin', true)
      on conflict (username) do update
      set
        password_hash = excluded.password_hash,
        role = excluded.role,
        is_active = true,
        updated_at = now()
      returning id, username, role
    `,
    [seedAdminUsername, passwordHash],
  );

  return result.rows[0];
}
