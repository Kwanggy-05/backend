// Creates a clean database for the separate testing instance:
// schema only, master_data copied from the source database, one admin, and starter spare parts.
// It refuses to touch a target database that already has tables.
import { resolve } from 'node:path';
import pg from 'pg';

import { env } from '../src/config/env';
import { hashPassword } from '../src/modules/auth/password';
import { FRESH_SPARE_PARTS } from './fresh-data';

const TARGET_DB = 'servicedc_fresh';
const ADMIN_LOGIN = 'admin';
const ADMIN_PASSWORD = '1234';

function withDatabase(config: typeof env.database, database: string): pg.ClientConfig {
  if ('connectionString' in config && config.connectionString) {
    const url = new URL(config.connectionString);
    url.pathname = `/${database}`;
    return { connectionString: url.toString(), connectionTimeoutMillis: 5000 };
  }
  return { ...config, database, connectionTimeoutMillis: 5000 };
}

async function main() {
  if (!/^[a-z_][a-z0-9_]*$/.test(TARGET_DB)) throw new Error(`ชื่อ database ไม่ถูกต้อง: ${TARGET_DB}`);

  const source = new pg.Client({ ...env.database, connectionTimeoutMillis: 5000 });
  const maintenance = new pg.Client(withDatabase(env.database, 'postgres'));
  const target = new pg.Client(withDatabase(env.database, TARGET_DB));

  try {
    await source.connect();
    await maintenance.connect();

    const exists = await maintenance.query('SELECT 1 FROM pg_database WHERE datname = $1', [TARGET_DB]);
    if (exists.rowCount === 0) {
      await maintenance.query(`CREATE DATABASE "${TARGET_DB}"`);
    }
    await maintenance.end();

    await target.connect();
    const tableCheck = await target.query(
      `SELECT count(*)::int AS tables FROM pg_tables WHERE schemaname = 'public'`
    );
    const tables = Number(tableCheck.rows[0].tables);
    if (tables > 0) {
      throw new Error(`database "${TARGET_DB}" มีตารางอยู่แล้ว ${tables} ตาราง จึงไม่ทำอะไรต่อ`);
    }

    const schema = await Bun.file(resolve(import.meta.dir, '../database/schema.sql')).text();
    await target.query('BEGIN');

    try {
      await target.query(schema);

      const sourceRows = (await source.query('SELECT * FROM master_data ORDER BY id')).rows as Record<
        string,
        unknown
      >[];
      const columnRows = await target.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'master_data'
         ORDER BY ordinal_position`
      );
      const columns = columnRows.rows.map((row) => String(row.column_name));
      const quotedColumns = columns.map((column) => `"${column}"`).join(', ');
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
      const insertMaster = `INSERT INTO master_data (${quotedColumns}) VALUES (${placeholders})`;

      // Insert parent rows first so parent_id references are already present.
      const orderedRows = [
        ...sourceRows.filter((row) => row.parent_id === null),
        ...sourceRows.filter((row) => row.parent_id !== null),
      ];
      for (const row of orderedRows) {
        await target.query(
          insertMaster,
          columns.map((column) => row[column])
        );
      }

      await target.query(
        `INSERT INTO users (
           employee_code, full_name, nickname, password_hash, account_status,
           is_reporter, is_technician, is_supervisor, is_admin, must_change_password
         ) VALUES ($1, $2, $3, $4, 'active', true, true, true, true, false)`,
        [ADMIN_LOGIN, 'ผู้ดูแลระบบ', 'admin', hashPassword(ADMIN_PASSWORD)]
      );

      const categories = await target.query(
        `SELECT id, code FROM master_data WHERE group_code = 'part_category'`
      );
      const categoryIds = new Map(categories.rows.map((row) => [String(row.code), row.id]));
      for (const part of FRESH_SPARE_PARTS) {
        const categoryId = categoryIds.get(part.categoryCode);
        if (!categoryId) {
          throw new Error(`ไม่พบประเภทอะไหล่ ${part.categoryCode} ใน master_data`);
        }
        await target.query(
          `INSERT INTO spare_parts (
             code, barcode, name, unit, cost_per_unit, reorder_point, stock_qty, category_id,
             supplier_name, storage_location, is_external_purchase, price_mode, cost_incl_vat, is_active
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false, 'excl', $5, true)`,
          [
            part.code,
            part.barcode,
            part.name,
            part.unit,
            part.costPerUnit,
            part.reorderPoint,
            part.stockQty,
            categoryId,
            part.supplierName,
            part.storageLocation,
          ]
        );
      }

      await target.query(
        `SELECT setval(
           pg_get_serial_sequence('master_data', 'id'),
           COALESCE((SELECT MAX(id) FROM master_data), 1)
         )`
      );

      await target.query('COMMIT');
    } catch (error) {
      await target.query('ROLLBACK').catch(() => {});
      throw error;
    }

    const summary = await target.query(
      `SELECT
         (SELECT count(*)::int FROM master_data) AS master,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM spare_parts) AS parts`
    );
    const { master, users, parts } = summary.rows[0];
    console.log(`ติดตั้ง database "${TARGET_DB}" เสร็จแล้ว`);
    console.log(`- master_data: ${master} รายการ`);
    console.log(`- admin: ${ADMIN_LOGIN} / ${ADMIN_PASSWORD} (${users} บัญชี)`);
    console.log(`- spare_parts: ${parts} รายการ`);
  } finally {
    await maintenance.end().catch(() => {});
    await target.end().catch(() => {});
    await source.end().catch(() => {});
  }
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`สร้าง clean database ไม่สำเร็จ: ${message}`);
  process.exit(1);
}
