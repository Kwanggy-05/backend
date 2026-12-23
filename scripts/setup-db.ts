// Fills an empty database with the tables and the development data.
// It never touches a database that already has tables.
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';

import pg from 'pg';

import { env } from '../src/config/env';

const root = resolve(import.meta.dir, '../database');
const sql = (name: string) => Bun.file(resolve(root, name)).text();

const HINTS: Record<string, string> = {
  '3D000': 'ยังไม่มี database ชื่อนี้ ให้สร้าง database เปล่าใน Navicat ก่อน แล้วรันใหม่',
  '28P01': 'ชื่อผู้ใช้หรือรหัสผ่าน database ใน .env ไม่ถูกต้อง',
  ECONNREFUSED: 'ต่อ PostgreSQL ไม่ได้ ตรวจว่าเปิดอยู่ และ DB_HOST กับ DB_PORT ใน .env ถูกต้อง',
};

async function setup() {
  const client = new pg.Client({ ...env.database, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const { rows } = await client.query(
      `SELECT current_database() AS db, count(*)::int AS tables FROM pg_tables WHERE schemaname = 'public'`
    );
    const { db, tables } = rows[0];
    if (tables > 0) {
      throw new Error(`database "${db}" มีตารางอยู่แล้ว ${tables} ตาราง จึงไม่ทำอะไรต่อ เพื่อไม่ให้ทับข้อมูลเดิม`);
    }

    // One transaction: if anything fails the database is left empty, not half filled.
    await client.query('BEGIN');
    await client.query(await sql('schema.sql'));
    await client.query(await sql('seed.sql'));
    await client.query('COMMIT');
    await cp(resolve(root, 'seed-uploads'), env.uploadRoot, { recursive: true, force: false });

    console.log(`ติดตั้ง database "${db}" เสร็จแล้ว`);
    console.log('เปิด backend ด้วย "bun run dev" แล้ว login ด้วย demo@minimals.cc / @2Minimal');
  } finally {
    await client.end().catch(() => {});
  }
}

try {
  await setup();
} catch (err) {
  const { code, message } = err as { code?: string; message: string };
  console.error(`ติดตั้งไม่สำเร็จ: ${HINTS[code ?? ''] ?? message}`);
  process.exit(1);
}
