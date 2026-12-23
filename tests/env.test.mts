import { expect, test } from 'bun:test';

import { loadEnv } from '../src/config/env';

const DB = { DB_HOST: 'localhost', DB_NAME: 'servicedc_db', DB_USER: 'app' };

test('ports have defaults and DB_* settings are enough', () => {
  const env = loadEnv({ ...DB, DB_PASSWORD: 'pw' });
  expect(env.port).toBe(3001);
  expect(env.database).toEqual({ host: 'localhost', port: 5432, database: 'servicedc_db', user: 'app', password: 'pw' });
});

test('DATABASE_URL is used instead of the DB_* settings when given', () => {
  expect(loadEnv({ ...DB, DATABASE_URL: 'postgresql://x' }).database).toEqual({ connectionString: 'postgresql://x' });
  // .env.example ships with DATABASE_URL= left empty.
  expect(loadEnv({ ...DB, DATABASE_URL: '' }).database).toMatchObject({ host: 'localhost' });
});

test('missing settings are named', () => {
  expect(() => loadEnv({ DB_HOST: 'localhost', DB_NAME: ' ' })).toThrow('ยังไม่ได้ตั้งค่า DB_NAME, DB_USER');
});

test.each(['abc', '0', '70000', '30.5'])('port %p is refused', (PORT) => {
  expect(() => loadEnv({ ...DB, PORT })).toThrow('PORT');
});
