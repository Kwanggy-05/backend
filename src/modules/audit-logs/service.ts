import type { AuditLogRow } from './repository';
import type { AuditLogItem } from './types';

import pool from '../../db/client';
import { formatDateParts } from '../../shared/format';
import { listAuditLogs } from './repository';

function toAuditLog(row: AuditLogRow): AuditLogItem {
  const { entity_type: type, entity_id: id } = row;
  return {
    ...formatDateParts(row.occurred_at),
    actor: row.actor_name,
    action: row.action,
    data: type && id ? `${type} #${id}` : (type ?? id ?? '-'),
    detail: row.detail ? JSON.stringify(row.detail) : '-',
  };
}

export async function getAuditLogs(): Promise<AuditLogItem[]> {
  return (await listAuditLogs(pool)).map(toAuditLog);
}
