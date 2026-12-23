import type { McUser } from '../../types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { text, textOrNull } from '../../shared/input';
import { findByCode } from '../master-data/repository';
import * as repo from './repository';

export async function getAppSetting(key: string, fallback: unknown) {
  return (await repo.findSetting(pool, key)) ?? fallback;
}

function headcount(value: unknown, message: string) {
  const count = Math.floor(Number(value));
  if (!Number.isFinite(count) || count < 1 || count > 99) throw new AppError(message);
  return count;
}

/** How many people each team has; the reports divide the work by this. */
export async function saveManpowerSettings(
  user: McUser | null,
  input: { techCount?: unknown; asrsCount?: unknown }
) {
  const actor = requireRole(user, ['supervisor', 'admin']);
  const manpower = {
    techCount: headcount(input.techCount, 'จำนวนกำลังพลเทคนิคซ่อมบำรุงไม่ถูกต้อง'),
    asrsCount: headcount(input.asrsCount, 'จำนวนกำลังพล Support ASRS ไม่ถูกต้อง'),
  };
  await withTransaction(async (client) => {
    await repo.saveManpower(client, manpower, actor.id);
    await audit(client, actor, 'settings.manpower_update', 'app_settings', 'manpower', manpower);
  });
}

const SECTION_CODES: Record<string, string> = { maint: 'SEC-MAINT', asrs: 'SEC-ASRS' };

const dateOrNull = (value: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : null);

export type LineReportInput = {
  content?: unknown;
  periodType?: unknown;
  periodFrom?: unknown;
  periodTo?: unknown;
  section?: unknown;
  filters?: unknown;
};

/** Keeps the text that was sent to the LINE group. */
export async function saveLineReport(user: McUser | null, input: LineReportInput) {
  const actor = requireRole(user);
  const content = text(input.content);
  if (!content) throw new AppError('ข้อความรายงานว่างเปล่า');
  if (content.length > 50000) throw new AppError('ข้อความรายงานยาวเกินกำหนด');

  const snapshotId = await withTransaction(async (client) => {
    const sectionCode = SECTION_CODES[text(input.section)];
    const section = sectionCode ? await findByCode(client, 'section', sectionCode) : null;
    const id = await repo.insertLineReport(client, {
      periodType: textOrNull(input.periodType),
      from: dateOrNull(input.periodFrom),
      to: dateOrNull(input.periodTo),
      sectionId: section?.id ?? null,
      filters: (input.filters ?? {}) as object,
      content,
      userId: actor.id,
    });
    await audit(client, actor, 'report_snapshot.create', 'report_snapshot', id, {
      reportType: 'line_summary',
      periodType: input.periodType,
    });
    return id;
  });
  return { snapshotId };
}
