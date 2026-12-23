import path from 'node:path';

type Source = Record<string, string | undefined>;

export function resolveUploadRoot(value: string | undefined = process.env.UPLOAD_DIR) {
  if (value) return path.resolve(value);
  return path.resolve(import.meta.dir, '..', '..', 'uploads');
}

function port(source: Source, name: string, fallback: number) {
  const raw = source[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`ค่า ${name} ในไฟล์ .env ต้องเป็นเลข port 1-65535 (ตอนนี้คือ "${raw}")`);
  }
  return value;
}

/** Reads the settings, and stops with a clear message when something is missing. */
export function loadEnv(source: Source) {
  const databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) {
    const missing = ['DB_HOST', 'DB_NAME', 'DB_USER'].filter((name) => !source[name]?.trim());
    if (missing.length > 0) {
      throw new Error(`ไฟล์ .env ยังไม่ได้ตั้งค่า ${missing.join(', ')} (ดูตัวอย่างใน .env.example)`);
    }
  }
  return {
    port: port(source, 'PORT', 3001),
    // DATABASE_URL wins when both forms are given.
    database: databaseUrl
      ? { connectionString: databaseUrl }
      : {
          host: source.DB_HOST,
          port: port(source, 'DB_PORT', 5432),
          database: source.DB_NAME,
          user: source.DB_USER,
          password: source.DB_PASSWORD,
        },
    uploadRoot: resolveUploadRoot(source.UPLOAD_DIR),
  };
}

export const env = loadEnv(process.env);
