import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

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

const initialAdminPassword = process.env.INITIAL_ADMIN_PASSWORD || 'Maintenance@2569';

const client = await pool.connect();
try {
  const sql = await readFile(
    new URL('../database/backfill_master_data.sql', import.meta.url),
    'utf8'
  );
  await client.query(sql);

  // Set a real password for the bootstrap admin only when it still has the placeholder hash.
  const admin = await client.query(
    `SELECT id, password_hash FROM users WHERE employee_code = '0188402109' LIMIT 1`
  );
  if (admin.rowCount > 0 && admin.rows[0].password_hash.startsWith('!')) {
    await client.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = TRUE, updated_at = now()
       WHERE id = $2`,
      [hashPassword(initialAdminPassword), admin.rows[0].id]
    );
    console.log(`Set initial password for admin 0188402109 (${initialAdminPassword})`);
  } else {
    console.log('Admin password already set; left unchanged.');
  }

  const summary = await client.query(`
    SELECT
      (SELECT count(*)::int FROM master_data) AS master_data,
      (SELECT count(*)::int FROM users WHERE section_id IS NOT NULL) AS users_with_section,
      (SELECT count(*)::int FROM tickets WHERE section_id IS NOT NULL) AS tickets_with_section,
      (SELECT count(*)::int FROM tickets WHERE category_id IS NOT NULL) AS tickets_with_category,
      (SELECT count(*)::int FROM spare_parts WHERE category_id IS NOT NULL) AS parts_with_category,
      (SELECT count(*)::int FROM master_data WHERE parent_id IS NOT NULL) AS rows_with_parent,
      (SELECT count(*)::int FROM assets WHERE location_id IS NOT NULL) AS assets_with_location,
      (SELECT count(*)::int FROM tickets WHERE asset_id IS NOT NULL) AS tickets_with_asset
  `);
  console.log('Backfill summary:', summary.rows[0]);
} catch (err) {
  console.error('Backfill failed:', err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
