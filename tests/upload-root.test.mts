import path from 'node:path';

import { test, expect } from 'bun:test';

import { resolveUploadRoot } from '../src/config/env';

test('resolveUploadRoot resolves an explicit UPLOAD_DIR', () => {
  expect(resolveUploadRoot('/tmp/custom-uploads')).toBe(path.resolve('/tmp/custom-uploads'));
});

test('resolveUploadRoot defaults to backend/uploads independent of cwd', () => {
  const expected = path.resolve(import.meta.dir, '..', 'uploads');
  expect(resolveUploadRoot(undefined)).toBe(expected);
});
