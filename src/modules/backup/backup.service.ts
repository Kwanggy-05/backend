// Exporting the database, by hand or by the NAS.
import type { McUser } from '../../types';
import type { BackupSummary } from './types';

import pool from '../../db/client';
import { formatBuddhistMinutes } from '../../shared/format';
import { toLegacyBackupPayload } from './legacy-format';
import * as repo from './repository';

const SOURCES: Record<repo.BackupMode, string> = {
  manual: 'manual-download',
  auto_pull: 'nas-auto-pull',
};

/** Makes a backup and records how it went, whether it worked or not. */
export async function createBackup(mode: repo.BackupMode, triggeredBy: McUser | null) {
  const startedAt = Date.now();
  const exportedAt = new Date(startedAt).toISOString();
  const runId = await repo.startRun(pool, mode, triggeredBy?.id ?? null);

  try {
    const [users, images, ...lists] = await Promise.all([
      repo.readUsers(pool),
      repo.measureImages(pool),
      ...repo.BACKUP_TABLES.map((table) => repo.readTable(pool, table)),
    ]);
    const tables: Record<string, unknown[]> = { users };
    repo.BACKUP_TABLES.forEach((table, i) => (tables[table] = lists[i]!));

    const filename = `maintenance-backup-${exportedAt.slice(0, 10)}.json`;
    const json = JSON.stringify(toLegacyBackupPayload({ exportedAt, tables }), null, 2);
    await repo.finishRun(pool, runId, {
      durationMs: Date.now() - startedAt,
      filePath: `${SOURCES[mode]}/${filename}`,
      sizeBytes: Buffer.byteLength(json, 'utf8'),
      counts: Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length])),
      images,
    });
    return { runId, filename, json };
  } catch (err) {
    await repo.failRun(pool, runId, Date.now() - startedAt, String((err as Error)?.message ?? err));
    throw err;
  }
}

export async function getBackupSummary(): Promise<BackupSummary> {
  const [images, last, ...counts] = await Promise.all([
    repo.measureImages(pool),
    repo.findLastSuccess(pool),
    ...repo.BACKUP_TABLES.map((table) => repo.countRows(pool, table)),
  ]);
  return {
    tableCount: repo.BACKUP_TABLES.length,
    totalRows: counts.reduce((sum, count) => sum + count, 0),
    imageCount: images.count,
    imageSizeBytes: images.sizeBytes,
    lastBackup: last && {
      finishedAt: formatBuddhistMinutes(last.finished_at) ?? '-',
      mode: last.mode,
      sizeBytes: Number(last.size_bytes ?? 0),
    },
  };
}
