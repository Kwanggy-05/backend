import type { AccountStatus, MemberRow } from './repository';
import type { MemberAccount } from './types';

import { formatBuddhistFull } from '../../shared/format';

export const STATUS_IN_THAI = {
  active: 'ใช้งาน',
  suspended: 'ระงับชั่วคราว',
} as const satisfies Record<AccountStatus, MemberAccount['accountStatus']>;

export function toMember(row: MemberRow): MemberAccount {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    fullName: row.full_name,
    nickname: row.nickname ?? '',
    department: row.department ?? '',
    position: row.position ?? '',
    section: row.section_name ?? '',
    phone: row.phone ?? '',
    online: row.online,
    lastSeen: formatBuddhistFull(row.last_seen_at) ?? '-',
    accountStatus: STATUS_IN_THAI[row.account_status],
    roles: {
      reporter: row.is_reporter,
      technician: row.is_technician,
      supervisor: row.is_supervisor,
      admin: row.is_admin,
    },
  };
}
