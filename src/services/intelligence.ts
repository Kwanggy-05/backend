// Waiting for a decision: the page that uses this may be removed. If so, delete this file,
// src/routes/intelligence.ts and the Intelligence types in src/types.ts.
import type { IntelligenceData, IntelligenceSummary, MachineReliability } from '../types';

import { query } from '../db/client';

export async function getIntelligenceData(): Promise<IntelligenceData> {
  const [machinesRes, summaryRes] = await Promise.all([
    query<{
      id: number;
      asset_code: string;
      name: string;
      location_name: string | null;
      zone_name: string | null;
      breakdowns: number;
      closed: number;
      mttr_hours: string | null;
      mtbf_hours: string | null;
      repeat_count: number;
      pm_frequency: number | null;
      pm_plan_name: string | null;
      pm_note: string | null;
    }>(
      `WITH ticket_base AS (
         SELECT t.id, t.asset_id, t.status, t.closed_at, t.created_at,
                LAG(t.created_at) OVER (PARTITION BY t.asset_id ORDER BY t.created_at) AS prev_created_at
         FROM tickets t
         WHERE t.asset_id IS NOT NULL
       ),
       ticket_stats AS (
         SELECT asset_id,
                COUNT(*)::int AS breakdowns,
                COUNT(*) FILTER (WHERE status = 'closed')::int AS closed,
                AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600.0) FILTER (WHERE status = 'closed') AS mttr_hours,
                AVG(EXTRACT(EPOCH FROM (created_at - prev_created_at)) / 3600.0) AS mtbf_hours,
                COUNT(*) FILTER (
                  WHERE prev_created_at IS NOT NULL
                    AND created_at - prev_created_at <= INTERVAL '30 days'
                )::int AS repeat_count
         FROM ticket_base
         GROUP BY asset_id
       )
       SELECT a.id, a.asset_code, a.name,
              loc.name AS location_name, z.name AS zone_name,
              COALESCE(ts.breakdowns, 0)::int AS breakdowns,
              COALESCE(ts.closed, 0)::int AS closed,
              ts.mttr_hours, ts.mtbf_hours,
              COALESCE(ts.repeat_count, 0)::int AS repeat_count,
              pp.frequency_days AS pm_frequency,
              pp.plan_name AS pm_plan_name,
              pp.checklist AS pm_note
       FROM assets a
       LEFT JOIN master_data loc ON loc.id = a.location_id
       LEFT JOIN master_data z ON z.id = a.zone_id
       LEFT JOIN ticket_stats ts ON ts.asset_id = a.id
       LEFT JOIN LATERAL (
         SELECT p.frequency_days, p.plan_name, p.checklist
         FROM pm_plans p
         WHERE p.asset_id = a.id AND p.is_active
         ORDER BY p.next_due NULLS LAST, p.id
         LIMIT 1
       ) pp ON TRUE
       WHERE a.is_active
       ORDER BY a.asset_code`
    ),
    query<{
      breakdowns: number;
      linked_machines: number;
      avg_mttr: string | null;
    }>(
      `SELECT COUNT(*)::int AS breakdowns,
              COUNT(DISTINCT asset_id) FILTER (WHERE asset_id IS NOT NULL)::int AS linked_machines,
              AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600.0) FILTER (WHERE status = 'closed') AS avg_mttr
       FROM tickets`
    ),
  ]);

  const machines: MachineReliability[] = machinesRes.rows.map((row) => {
    const breakdowns = Number(row.breakdowns);
    const repeatCount = Number(row.repeat_count);
    const planFrequency = row.pm_frequency !== null ? Number(row.pm_frequency) : null;
    const suggestedInterval =
      planFrequency !== null
        ? repeatCount >= 2
          ? Math.min(planFrequency, 14)
          : planFrequency
        : repeatCount > 0
          ? 14
          : 30;
    const locationText = [row.location_name, row.zone_name].filter(Boolean).join(' · ');
    const planNote = row.pm_note?.trim();
    const computedNote =
      repeatCount > 0
        ? `พบ Breakdown ${breakdowns} ครั้ง และเกิดซ้ำ ${repeatCount} ครั้ง ควรเพิ่มความถี่ PM`
        : breakdowns > 0
          ? `พบ Breakdown ${breakdowns} ครั้ง ยังไม่พบรายการซ้ำ`
          : 'ยังไม่มีประวัติ Breakdown';
    const pmNote = planNote
      ? `${computedNote} · แผน: ${row.pm_plan_name ?? 'PM'} — ${planNote}`
      : computedNote;

    return {
      id: row.asset_code,
      name: row.name,
      subtitle: [row.asset_code, locationText].filter(Boolean).join(' · ') || 'ยังไม่ผูกสถานที่',
      breakdowns,
      closed: Number(row.closed),
      mttrHours: row.mttr_hours !== null ? Number(row.mttr_hours) : 0,
      mtbfHours: row.mtbf_hours !== null ? Number(row.mtbf_hours) : null,
      repeatCount,
      pmIntervalDays: suggestedInterval,
      pmNote,
    };
  });

  const summaryRow = summaryRes.rows[0];
  const summary: IntelligenceSummary = {
    breakdowns: Number(summaryRow?.breakdowns ?? 0),
    linkedMachines: Number(summaryRow?.linked_machines ?? 0),
    repeatBreakdowns: machines.filter((m) => m.breakdowns >= 2).length,
    avgMttrHours: summaryRow?.avg_mttr !== null && summaryRow?.avg_mttr !== undefined ? Number(summaryRow.avg_mttr) : 0,
  };

  return { machines, summary };
}
