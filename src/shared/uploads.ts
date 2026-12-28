import crypto from 'node:crypto';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

import { env } from '../config/env';
import { AppError } from './errors';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** What a picture really is, from its first bytes. Its name and declared type can say anything. */
function imageKind(head: Buffer) {
  const text = head.toString('latin1');
  if (text.startsWith('\xff\xd8\xff')) return { mime: 'image/jpeg', ext: 'jpg' };
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return { mime: 'image/png', ext: 'png' };
  if (/^GIF8[79]a/.test(text)) return { mime: 'image/gif', ext: 'gif' };
  if (/^RIFF[^]{4}WEBP/.test(text)) return { mime: 'image/webp', ext: 'webp' };
  if (text.startsWith('BM')) return { mime: 'image/bmp', ext: 'bmp' };
  if (/^[^]{4}ftyphe(ic|ix|im|is|vc|vx)/.test(text)) return { mime: 'image/heic', ext: 'heic' };
  if (/^[^]{4}ftyp(mif1|msf1)/.test(text)) return { mime: 'image/heif', ext: 'heif' };
  return null;
}

export async function validateImageFile(file: File) {
  if (!file || file.size <= 0) throw new AppError('ไฟล์รูปภาพว่างเปล่า');
  if (file.size > MAX_UPLOAD_BYTES) throw new AppError('ไฟล์รูปภาพต้องมีขนาดไม่เกิน 10 MB');
  if (!file.type.toLowerCase().startsWith('image/')) {
    throw new AppError('รองรับเฉพาะไฟล์รูปภาพเท่านั้น');
  }
  const kind = imageKind(Buffer.from(await file.slice(0, 16).arrayBuffer()));
  if (!kind) throw new AppError('รองรับเฉพาะรูปภาพ JPG, PNG, WEBP, GIF, HEIC หรือ BMP');
  return kind;
}

function fileCapturedAt(file: File) {
  if (file.lastModified && file.lastModified > 0) return new Date(file.lastModified);
  return new Date();
}

export async function saveImageFile(file: File, folder: string) {
  const { mime, ext } = await validateImageFile(file);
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
