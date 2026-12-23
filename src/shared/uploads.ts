import crypto from 'node:crypto';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

import { env } from '../config/env';
import { AppError } from './errors';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const IMAGE_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/bmp': 'bmp',
};

export function validateImageFile(file: File) {
  if (!file || file.size <= 0) throw new AppError('ไฟล์รูปภาพว่างเปล่า');
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError('ไฟล์รูปภาพต้องมีขนาดไม่เกิน 10 MB');
  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) throw new AppError('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
  const ext = IMAGE_EXT_BY_MIME[mime];
  if (!ext) throw new AppError('รองรับเฉพาะรูปภาพ JPG, PNG, WEBP, GIF, HEIC หรือ BMP');
  return { mime, ext };
}

function fileCapturedAt(file: File) {
  if (file.lastModified && file.lastModified > 0) return new Date(file.lastModified);
  return new Date();
}

export async function saveImageFile(file: File, folder: string) {
  const { mime, ext } = validateImageFile(file);
  const safeFolder = folder.replace(/[^a-zA-Z0-9_/-]/g, '');
  const dir = path.join(env.uploadRoot, safeFolder);
  await mkdir(dir, { recursive: true });
  const storedName = `${crypto.randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, storedName), buffer);
  return {
    filePath: `/uploads/${safeFolder}/${storedName}`,
    fileName: file.name || storedName,
    mimeType: mime,
    sizeBytes: file.size,
    capturedAt: fileCapturedAt(file),
  };
}

export type SavedImage = Awaited<ReturnType<typeof saveImageFile>>;
