import path from 'node:path';

export function resolveUploadRoot(value: string | undefined = process.env.UPLOAD_DIR) {
  if (value) return path.resolve(value);
  return path.resolve(import.meta.dir, '..', 'uploads');
}

export const uploadRoot = resolveUploadRoot();

export const env = {
  PORT: Number(process.env.PORT) || 3001,
  DATABASE_URL: process.env.DATABASE_URL,
  DB_HOST: process.env.DB_HOST,
  DB_PORT: Number(process.env.DB_PORT) || 5432,
  DB_NAME: process.env.DB_NAME,
  DB_USER: process.env.DB_USER,
  DB_PASSWORD: process.env.DB_PASSWORD,
};
