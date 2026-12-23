import type { AuthUserPayload, McUser } from '../../types';
import type { UserRow } from './repository';

export function toUser(row: UserRow): McUser {
  return {
    id: Number(row.id),
    employeeCode: row.employee_code,
    fullName: row.full_name,
    nickname: row.nickname,
    department: row.department,
    position: row.position,
    sectionId: row.section_id === null ? null : Number(row.section_id),
    sectionName: row.section_name,
    phone: row.phone,
    mustChangePassword: row.must_change_password,
    roles: {
      reporter: row.is_reporter,
      technician: row.is_technician,
      supervisor: row.is_supervisor,
      admin: row.is_admin,
    },
  };
}

const ROLE_LABELS = {
  reporter: 'ผู้แจ้งซ่อม',
  technician: 'ช่างผู้ซ่อม',
  supervisor: 'Supervisor',
  admin: 'Admin',
} as const;

/** What the frontend knows about the signed-in user, including their highest role. */
export function toAuthUser(user: McUser): AuthUserPayload {
  const held = (Object.keys(ROLE_LABELS) as (keyof typeof ROLE_LABELS)[]).filter(
    (role) => user.roles[role]
  );
  return {
    ...user,
    name: user.fullName,
    role: held.at(-1) ?? 'reporter',
    roleLabel: `สิทธิ์: ${held.map((role) => ROLE_LABELS[role]).join(' + ') || 'ไม่มีสิทธิ์'}`,
  };
}
