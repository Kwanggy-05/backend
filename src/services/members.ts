import type { McUser, MemberAccount, MemberFormInput, MemberSectionOption } from '../types';

import type { PoolClient } from 'pg';

import { hashPassword, generateTempPassword } from '../auth';

import { query, withTransaction } from '../db/client';

import { audit } from '../shared/audit';
import { requireActor } from '../shared/auth-guard';
import { AppError, errText } from '../shared/errors';
import { formatBuddhistFull } from '../shared/format';

// ----------------------------------------------------------------------

export async function getMemberSections(): Promise<MemberSectionOption[]> {
  const res = await query<{ id: number; code: string; name: string }>(
    `SELECT id, code, name FROM master_data
     WHERE group_code = 'section' AND is_active
     ORDER BY sort_order, code`
  );
  return res.rows.map((row) => ({ id: String(row.id), code: row.code, name: row.name }));
}

export async function getMembers(): Promise<MemberAccount[]> {
  const res = await query<{
    id: number;
    employee_code: string;
    full_name: string;
    nickname: string | null;
    department: string | null;
    position: string | null;
    section_name: string | null;
    phone: string | null;
    account_status: 'active' | 'suspended';
    online: boolean;
    last_seen_at: Date | null;
    is_reporter: boolean;
    is_technician: boolean;
    is_supervisor: boolean;
    is_admin: boolean;
  }>(
    `SELECT u.id, u.employee_code, u.full_name, u.nickname, u.department, u.position,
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
     LEFT JOIN master_data s ON s.id = u.section_id
     ORDER BY u.employee_code`
  );

  return res.rows.map((row) => ({
    id: String(row.id),
    employeeCode: row.employee_code,
    fullName: row.full_name,
    nickname: row.nickname ?? '',
    department: row.department ?? '',
    position: row.position ?? '',
    section: row.section_name ?? '',
    phone: row.phone ?? '',
    online: row.online,
    lastSeen: formatBuddhistFull(row.last_seen_at) ?? '-',
    accountStatus: row.account_status === 'active' ? 'ใช้งาน' : 'ระงับชั่วคราว',
    roles: {
      reporter: row.is_reporter,
      technician: row.is_technician,
      supervisor: row.is_supervisor,
      admin: row.is_admin,
    },
  }));
}


// ----------------------------------------------------------------------
// Member constants and actions (moved from actions.ts)
// ----------------------------------------------------------------------

const MEMBER_ROLE_COLUMNS = {
  reporter: 'is_reporter',
  technician: 'is_technician',
  supervisor: 'is_supervisor',
  admin: 'is_admin',
} as const;

const MEMBER_STATUS_VALUES = {
  ใช้งาน: 'active',
  ระงับชั่วคราว: 'suspended',
} as const;

export async function updateMemberRole(user: McUser | null, userId: string, role: string, value: boolean) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const column = MEMBER_ROLE_COLUMNS[role as keyof typeof MEMBER_ROLE_COLUMNS];
    if (!column) return { ok: false as const, error: 'สิทธิ์ไม่ถูกต้อง' };
    const res = await query(
      `UPDATE users SET ${column} = $1, updated_at = now() WHERE id = $2`,
      [value, Number(userId)]
    );
    if (res.rowCount === 0) return { ok: false as const, error: 'ไม่พบผู้ใช้งาน' };
    await audit(null, actor.user, 'user.role_update', 'user', userId, { role, value });
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกสิทธิ์ไม่สำเร็จ') };
  }
}

export async function updateMemberAccountStatus(user: McUser | null, userId: string, status: string) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const mapped = MEMBER_STATUS_VALUES[status as keyof typeof MEMBER_STATUS_VALUES];
    if (!mapped) return { ok: false as const, error: 'สถานะบัญชีไม่ถูกต้อง' };
    const res = await query(
      `UPDATE users SET account_status = $1::account_status, updated_at = now() WHERE id = $2`,
      [mapped, Number(userId)]
    );
    if (res.rowCount === 0) return { ok: false as const, error: 'ไม่พบผู้ใช้งาน' };
    if (mapped === 'suspended') {
      await query(`UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [
        Number(userId),
      ]);
    }
    await audit(null, actor.user, 'user.status_update', 'user', userId, { status: mapped });
    return { ok: true as const };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'บันทึกสถานะไม่สำเร็จ') };
  }
}

export async function resetMemberPassword(user: McUser | null, userId: string, newPassword?: string) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };

    const id = Number(userId);
    if (!Number.isInteger(id)) return { ok: false as const, error: 'ผู้ใช้งานไม่ถูกต้อง' };

    const userRes = await query<{ id: number; employee_code: string; full_name: string }>(
      `SELECT id, employee_code, full_name FROM users WHERE id = $1 LIMIT 1`,
      [id]
    );
    if (userRes.rowCount === 0) return { ok: false as const, error: 'ไม่พบผู้ใช้งาน' };

    const custom = (newPassword ?? '').trim();
    if (custom) {
      if (custom.length < 8) {
        return { ok: false as const, error: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' };
      }
      if (
        !/[A-Z]/.test(custom) ||
        !/[a-z]/.test(custom) ||
        !/[0-9]/.test(custom) ||
        !/[^A-Za-z0-9]/.test(custom)
      ) {
        return {
          ok: false as const,
          error: 'รหัสผ่านต้องประกอบด้วย A-Z, a-z, ตัวเลข และอักขระพิเศษ',
        };
      }
    }
    const password = custom || generateTempPassword();
    const passwordHash = hashPassword(password);

    await withTransaction(async (client) => {
      await client.query(
        `UPDATE users
         SET password_hash = $2, must_change_password = TRUE, password_changed_at = NULL, updated_at = now()
         WHERE id = $1`,
        [id, passwordHash]
      );
      await client.query(
        `UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [id]
      );
      await audit(client, actor.user, 'user.reset_password', 'user', id, {
        employeeCode: userRes.rows[0].employee_code,
      });
    });

    return { ok: true as const, tempPassword: password, memberName: userRes.rows[0].full_name };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'รีเซ็ตรหัสผ่านไม่สำเร็จ') };
  }
}


function parseMemberInput(payload: MemberFormInput) {
  const employeeCode = (payload.employeeCode ?? '').trim();
  const fullName = (payload.fullName ?? '').trim();
  const nickname = (payload.nickname ?? '').trim();
  const department = (payload.department ?? '').trim();
  const position = (payload.position ?? '').trim();
  const phone = (payload.phone ?? '').trim();
  const sectionIdRaw = (payload.sectionId ?? '').trim();

  if (!employeeCode) throw new AppError('กรุณากรอกรหัสพนักงาน');
  if (employeeCode.length > 20) throw new AppError('รหัสพนักงานต้องไม่เกิน 20 ตัวอักษร');
  if (!fullName) throw new AppError('กรุณากรอกชื่อ-นามสกุล');
  if (phone) {
    const digits = phone.replace(/[^0-9]/g, '');
    if (!(digits.length === 10 || (digits.length >= 3 && digits.length <= 6))) {
      throw new AppError('เบอร์โทรต้องเป็นเบอร์มือถือ 10 หลัก หรือเบอร์ภายใน 3-6 หลัก');
    }
  }

  let sectionId: number | null = null;
  if (sectionIdRaw) {
    sectionId = Number(sectionIdRaw);
    if (!Number.isInteger(sectionId)) throw new AppError('ส่วนงานไม่ถูกต้อง');
  }

  return {
    employeeCode,
    fullName,
    nickname: nickname || null,
    department: department || null,
    position: position || null,
    phone: phone || null,
    sectionId,
  };
}

async function assertSectionExists(client: PoolClient, sectionId: number | null) {
  if (sectionId === null) return null;
  const res = await client.query<{ name: string }>(
    `SELECT name FROM master_data WHERE id = $1 AND group_code = 'section' AND is_active LIMIT 1`,
    [sectionId]
  );
  if (res.rowCount === 0) throw new AppError('ไม่พบส่วนงานที่เลือก');
  return res.rows[0].name;
}

export async function createMember(user: McUser | null, payload: MemberFormInput) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const input = parseMemberInput(payload);
    const roles = payload.roles ?? {};
    const password = (payload.password ?? '').trim();
    if (password.length < 8) {
      return { ok: false as const, error: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' };
    }
    if (
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return {
        ok: false as const,
        error: 'รหัสผ่านต้องประกอบด้วย A-Z, a-z, ตัวเลข และอักขระพิเศษ',
      };
    }
    const passwordHash = hashPassword(password);

    const member = await withTransaction(async (client): Promise<MemberAccount> => {
      const sectionName = await assertSectionExists(client, input.sectionId);
      const inserted = await client.query<{ id: number }>(
        `INSERT INTO users (
           employee_code, full_name, nickname, department, position, section_id, phone,
           password_hash, account_status, is_reporter, is_technician, is_supervisor, is_admin,
           must_change_password
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10, $11, $12, TRUE)
         RETURNING id`,
        [
          input.employeeCode,
          input.fullName,
          input.nickname,
          input.department,
          input.position,
          input.sectionId,
          input.phone,
          passwordHash,
          Boolean(roles.reporter),
          Boolean(roles.technician),
          Boolean(roles.supervisor),
          Boolean(roles.admin),
        ]
      );
      const id = inserted.rows[0].id;
      await audit(client, actorUser, 'user.create', 'user', id, {
        employeeCode: input.employeeCode,
        roles,
      });
      return {
        id: String(id),
        employeeCode: input.employeeCode,
        fullName: input.fullName,
        nickname: input.nickname ?? '',
        department: input.department ?? '',
        position: input.position ?? '',
        section: sectionName ?? '',
        phone: input.phone ?? '',
        online: false,
        lastSeen: '-',
        accountStatus: 'ใช้งาน',
        roles: {
          reporter: Boolean(roles.reporter),
          technician: Boolean(roles.technician),
          supervisor: Boolean(roles.supervisor),
          admin: Boolean(roles.admin),
        },
      };
    });

    return { ok: true as const, member };
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      return { ok: false as const, error: 'รหัสพนักงานนี้มีอยู่ในระบบแล้ว' };
    }
    return { ok: false as const, error: errText(err, 'เพิ่มบัญชีไม่สำเร็จ') };
  }
}

export async function updateMember(user: McUser | null, userId: string, payload: MemberFormInput) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const actorUser = actor.user;

    const id = Number(userId);
    if (!Number.isInteger(id)) return { ok: false as const, error: 'ผู้ใช้งานไม่ถูกต้อง' };
    const input = parseMemberInput(payload);

    const member = await withTransaction(async (client) => {
      const sectionName = await assertSectionExists(client, input.sectionId);
      const res = await client.query(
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
        [
          id,
          input.employeeCode,
          input.fullName,
          input.nickname,
          input.department,
          input.position,
          input.sectionId,
          input.phone,
        ]
      );
      if (res.rowCount === 0) throw new AppError('ไม่พบผู้ใช้งาน');
      await audit(client, actorUser, 'user.update', 'user', id, {
        employeeCode: input.employeeCode,
        fullName: input.fullName,
      });
      return {
        employeeCode: input.employeeCode,
        fullName: input.fullName,
        nickname: input.nickname ?? '',
        department: input.department ?? '',
        position: input.position ?? '',
        section: sectionName ?? '',
        phone: input.phone ?? '',
      };
    });

    return { ok: true as const, member };
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      return { ok: false as const, error: 'รหัสพนักงานนี้มีอยู่ในระบบแล้ว' };
    }
    return { ok: false as const, error: errText(err, 'แก้ไขข้อมูลไม่สำเร็จ') };
  }
}

export async function refreshOnlineStatuses(user: McUser | null) {
  try {
    const actor = requireActor(user, ['admin']);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    await query(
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
    const members = await getMembers();
    return { ok: true as const, members };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'อัปเดตสถานะไม่สำเร็จ') };
  }
}

export async function fetchMemberPresence(user: McUser | null) {
  try {
    const actor = requireActor(user);
    if ('error' in actor) return { ok: false as const, error: actor.error };
    const members = await getMembers();
    const statuses: Record<string, { online: boolean; lastSeen: string }> = {};
    for (const member of members) {
      statuses[member.id] = { online: member.online, lastSeen: member.lastSeen };
    }
    return { ok: true as const, statuses };
  } catch (err) {
    return { ok: false as const, error: errText(err, 'อัปเดตสถานะไม่สำเร็จ') };
  }
}
