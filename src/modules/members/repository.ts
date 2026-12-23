// SQL about user accounts, as managed on the members page.
import type { McRole } from '../../types';
import type { Queryable } from '../../db/client';

export type AccountStatus = 'active' | 'suspended';

export type MemberRow = {
  id: string;
  employee_code: string;
  full_name: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  section_name: string | null;
  phone: string | null;
  account_status: AccountStatus;
  online: boolean;
  last_seen_at: Date | null;
  is_reporter: boolean;
  is_technician: boolean;
  is_supervisor: boolean;
  is_admin: boolean;
};

const SELECT_MEMBER = `
  SELECT u.id, u.employee_code, u.full_name, u.nickname, u.department, u.position,
         s.name AS section_name, u.phone, u.account_status,
         EXISTS (
           SELECT 1 FROM user_sessions us
           WHERE us.user_id = u.id
             AND us.revoked_at IS NULL
             AND us.expires_at > now()
             AND us.last_active_at > now() - interval '2 minutes'
         ) AS online,
         GREATEST(
           u.last_seen_at,
           (SELECT MAX(us.last_active_at) FROM user_sessions us WHERE us.user_id = u.id)
         ) AS last_seen_at,
         u.is_reporter, u.is_technician, u.is_supervisor, u.is_admin
  FROM users u
  LEFT JOIN master_data s ON s.id = u.section_id`;

export async function listMembers(db: Queryable) {
  return (await db.query<MemberRow>(`${SELECT_MEMBER} ORDER BY u.employee_code`)).rows;
}

export async function findMember(db: Queryable, id: number | string) {
  return (await db.query<MemberRow>(`${SELECT_MEMBER} WHERE u.id = $1`, [id])).rows[0] ?? null;
}

export async function listSections(db: Queryable) {
  const res = await db.query<{ id: string; code: string; name: string }>(
    `SELECT id, code, name FROM master_data
     WHERE group_code = 'section' AND is_active
     ORDER BY sort_order, code`
  );
  return res.rows;
}

export type Profile = {
  employeeCode: string;
  fullName: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  sectionId: number | null;
  phone: string | null;
};

const profileValues = (p: Profile) => [
  p.employeeCode,
  p.fullName,
  p.nickname,
  p.department,
  p.position,
  p.sectionId,
  p.phone,
];

export async function insertMember(
  db: Queryable,
  profile: Profile,
  passwordHash: string,
  roles: Record<McRole, boolean>
) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO users (
       employee_code, full_name, nickname, department, position, section_id, phone,
       password_hash, account_status, is_reporter, is_technician, is_supervisor, is_admin,
       must_change_password
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10, $11, $12, TRUE)
     RETURNING id`,
    [
      ...profileValues(profile),
      passwordHash,
      roles.reporter,
      roles.technician,
      roles.supervisor,
      roles.admin,
    ]
  );
  return res.rows[0]!.id;
}

export async function setProfile(db: Queryable, id: number, profile: Profile) {
  await db.query(
    `UPDATE users
     SET employee_code = $2,
         full_name = $3,
         nickname = $4,
         department = $5,
         position = $6,
         section_id = $7,
         phone = $8,
         updated_at = now()
     WHERE id = $1`,
    [id, ...profileValues(profile)]
  );
}

const ROLE_COLUMNS: Record<McRole, string> = {
  reporter: 'is_reporter',
  technician: 'is_technician',
  supervisor: 'is_supervisor',
  admin: 'is_admin',
};

export async function setRole(db: Queryable, id: number, role: McRole, value: boolean) {
  await db.query(`UPDATE users SET ${ROLE_COLUMNS[role]} = $2, updated_at = now() WHERE id = $1`, [
    id,
    value,
  ]);
}

export async function setAccountStatus(db: Queryable, id: number, status: AccountStatus) {
  await db.query(
    `UPDATE users SET account_status = $2::account_status, updated_at = now() WHERE id = $1`,
    [id, status]
  );
}

/** The member has to choose a new password after signing in with this one. */
export async function setTemporaryPassword(db: Queryable, id: number, passwordHash: string) {
  await db.query(
    `UPDATE users
     SET password_hash = $2, must_change_password = TRUE, password_changed_at = NULL, updated_at = now()
     WHERE id = $1`,
    [id, passwordHash]
  );
}

/** Brings the stored online flags in line with the sessions. */
export async function refreshAllOnline(db: Queryable) {
  await db.query(
    `UPDATE users u
     SET online = EXISTS (
           SELECT 1 FROM user_sessions s
           WHERE s.user_id = u.id
             AND s.revoked_at IS NULL
             AND s.expires_at > now()
             AND s.last_active_at > now() - interval '2 minutes'
         ),
         last_seen_at = GREATEST(
           u.last_seen_at,
           (SELECT MAX(s.last_active_at) FROM user_sessions s WHERE s.user_id = u.id)
         ),
         updated_at = now()`
  );
}
