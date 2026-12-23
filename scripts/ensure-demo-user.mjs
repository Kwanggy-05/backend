import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch {
  // Fall back to environment variables supplied by the shell.
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

const DEMO_EMAIL = 'demo@minimals.cc';
const DEMO_PASSWORD = '@2Minimal';

try {
  const passwordHash = hashPassword(DEMO_PASSWORD);
  const res = await pool.query(
    `INSERT INTO users (
       employee_code, full_name, password_hash, account_status,
       is_reporter, is_technician, is_supervisor, is_admin, must_change_password
     ) VALUES ($1, 'Demo User', $2, 'active', TRUE, TRUE, TRUE, TRUE, FALSE)
     ON CONFLICT (employee_code) DO UPDATE SET
       full_name = EXCLUDED.full_name,
       password_hash = EXCLUDED.password_hash,
       account_status = 'active',
       is_reporter = TRUE,
       is_technician = TRUE,
       is_supervisor = TRUE,
       is_admin = TRUE,
       must_change_password = FALSE,
       updated_at = now()
     RETURNING id, employee_code, full_name, account_status, is_admin`,
    [DEMO_EMAIL, passwordHash]
  );
  console.log(res.rows[0]);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
