// Preventive maintenance: planning it, and turning due plans into repair tickets.
import type { McUser } from '../../types';
import type { PlanRow } from './repository';
import type { SettingsPmPlan } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { positiveInteger, requiredId, text, textOrNull } from '../../shared/input';
import { findAsset } from '../assets/repository';
import { insertNotification } from '../notifications/repository';
import { createTicketForPlan } from '../tickets/service';
import * as repo from './repository';

const assetLabel = (row: PlanRow) => `${row.asset_code} · ${row.asset_name}`;

const toPlan = (row: PlanRow): SettingsPmPlan => ({
  id: row.id,
  asset: assetLabel(row),
  name: row.plan_name,
  frequency: row.frequency_days,
  nextDue: row.next_due ?? '',
  checklist: row.checklist ?? '',
});

export async function getPmPlans(): Promise<SettingsPmPlan[]> {
  return (await repo.listPlans(pool)).map(toPlan);
}

export type NewPlan = {
  assetId?: unknown;
  name?: unknown;
  frequency?: unknown;
  nextDue?: unknown;
  checklist?: unknown;
};

export async function createPmPlan(user: McUser | null, input: NewPlan) {
  const actor = requireRole(user, ['admin']);
  const assetId = requiredId(input.assetId, 'กรุณาเลือกอุปกรณ์');
  const name = text(input.name);
  if (!name) throw new AppError('กรุณากรอกชื่อแผน');
  const frequency = positiveInteger(input.frequency, 'ความถี่ต้องมากกว่า 0 วัน');

  const item = await withTransaction(async (client) => {
    const asset = await findAsset(client, assetId);
    if (!asset) throw new AppError('ไม่พบอุปกรณ์ที่เลือก');
    await repo.lockAssetForNewPlan(client, asset.id);
    if (await repo.planNameTaken(client, asset.id, name)) {
      throw new AppError('อุปกรณ์นี้มีแผน PM ชื่อนี้อยู่แล้ว');
    }
    const id = await repo.insertPlan(client, {
      assetId: asset.id,
      name,
      frequency,
      nextDue: textOrNull(input.nextDue),
      checklist: textOrNull(input.checklist),
      createdBy: actor.id,
    });
    await audit(client, actor, 'pm_plan.create', 'pm_plan', id, {
      assetCode: asset.asset_code,
      name,
      frequency,
    });
    return toPlan((await repo.findPlan(client, id))!);
  });
  return { item };
}

/** Creates one ticket for every plan that is due, and moves each plan to its next date. */
export async function generateDuePmTickets(user: McUser | null) {
  const actor = requireRole(user, ['admin']);

  const created = await withTransaction(async (client) => {
    const tickets = [];
    for (const plan of await repo.lockDuePlans(client)) {
      const ticketNo = await createTicketForPlan(client, actor, {
        planId: plan.id,
        issue: `งาน PM ตามแผน: ${plan.plan_name}${plan.checklist ? ` — ${plan.checklist}` : ''}`,
        asset: { id: plan.asset_id, code: plan.asset_code, name: plan.asset_name },
        location: plan.location_name,
        zoneId: plan.zone_id,
      });
      tickets.push({
        ticketNo,
        planId: plan.id,
        planName: plan.plan_name,
        asset: assetLabel(plan),
        nextDue: await repo.advancePlan(client, plan.id),
      });
    }

    if (tickets.length > 0) {
      const ticketNos = tickets.map((ticket) => ticket.ticketNo);
      await insertNotification(client, {
        userId: null,
        title: 'สร้างใบงาน PM อัตโนมัติ',
        message: `สร้างใบงาน PM ${tickets.length} ใบงาน: ${ticketNos.join(', ')}`,
        type: 'pm_generated',
        refType: 'ticket',
      });
      await audit(client, actor, 'pm.generate_tickets', 'pm_plan', null, {
        count: tickets.length,
        ticketNos,
      });
    }
    return tickets;
  });
  return { created, count: created.length };
}
