// Managing user accounts. Changes are for admins only.
import type { PoolClient } from 'pg';
import type { McRole, McUser } from '../../types';
import type { AccountStatus, MemberRow, Profile } from './repository';
import type { MemberAccount, MemberFormInput, MemberSectionOption } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { optionalId, requiredId, text, textOrNull, type Loose } from '../../shared/input';
import { assertStrongPassword, generateTempPassword, hashPassword } from '../auth/password';
import { revokeAllSessions } from '../auth/repository';
import { STATUS_IN_THAI, toMember } from './mapper';
import * as repo from './repository';

// ---------------------------------------------------------------- reading

export async function getMembers(): Promise<MemberAccount[]> {
  return (await repo.listMembers(pool)).map(toMember);
}

export function getMemberSections(): Promise<MemberSectionOption[]> {
  return repo.listSections(pool);
}

export async function getMemberPresence(user: McUser | null) {
  requireRole(user);
  const members = await repo.listMembers(pool);
  return {
    statuses: Object.fromEntries(
      members.map(toMember).map(({ id, online, lastSeen }) => [id, { online, lastSeen }])
    ),
  };
}

export async function refreshOnlineStatuses(user: McUser | null) {
  requireRole(user, ['admin']);
  await repo.refreshAllOnline(pool);
  return { members: await getMembers() };
}

// ---------------------------------------------------------------- changing

/** Runs a change on an existing member and passes on who it was. */
function changeMember<T>(
  userId: string,
  change: (client: PoolClient, id: number, member: MemberRow) => Promise<T>
) {
  const id = requiredId(userId, 'ผู้ใช้งานไม่ถูกต้อง');
  return withTransaction(async (client) => {
    const member = await repo.findMember(client, id);
    if (!member) throw new AppError('ไม่พบผู้ใช้งาน');
    return change(client, id, member);
  });
}

function parsePhone(value: unknown) {
  const phone = textOrNull(value);
  const digits = phone?.replace(/[^0-9]/g, '').length ?? 0;
  if (phone && digits !== 10 && (digits < 3 || digits > 6)) {
    throw new AppError('เบอร์โทรต้องเป็นเบอร์มือถือ 10 หลัก หรือเบอร์ภายใน 3-6 หลัก');
  }
  return phone;
}

function parseProfile(input: Loose<MemberFormInput>): Profile {
  const employeeCode = text(input.employeeCode);
  if (!employeeCode) throw new AppError('กรุณากรอกรหัสพนักงาน');
  if (employeeCode.length > 20) throw new AppError('รหัสพนักงานต้องไม่เกิน 20 ตัวอักษร');
  const fullName = text(input.fullName);
  if (!fullName) throw new AppError('กรุณากรอกชื่อ-นามสกุล');
  return {
    employeeCode,
    fullName,
    nickname: textOrNull(input.nickname),
    department: textOrNull(input.department),
    position: textOrNull(input.position),
    phone: parsePhone(input.phone),
    sectionId: optionalId(input.sectionId, 'ส่วนงานไม่ถูกต้อง'),
  };
}

async function checkSection(client: PoolClient, id: number | null) {
  if (id === null) return;
  const sections = await repo.listSections(client);
  if (!sections.some((section) => Number(section.id) === id)) {
    throw new AppError('ไม่พบส่วนงานที่เลือก');
  }
}

/** Two accounts cannot share an employee code; the database is the judge of that. */
async function withUniqueCode<T>(save: Promise<T>) {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new AppError('รหัสพนักงานนี้มีอยู่ในระบบแล้ว');
    }
    throw err;
  }
}

export async function createMember(user: McUser | null, input: Loose<MemberFormInput>) {
  const actor = requireRole(user, ['admin']);
  const profile = parseProfile(input);
  const password = text(input.password);
  assertStrongPassword(password);
  const given = (input.roles ?? {}) as { [role in McRole]?: unknown };
  const roles = {
    reporter: Boolean(given.reporter),
    technician: Boolean(given.technician),
    supervisor: Boolean(given.supervisor),
    admin: Boolean(given.admin),
  };

  const member = await withTransaction(async (client) => {
    await checkSection(client, profile.sectionId);
    const id = await withUniqueCode(
      repo.insertMember(client, profile, hashPassword(password), roles)
    );
    await audit(client, actor, 'user.create', 'user', id, {
      employeeCode: profile.employeeCode,
      roles: given,
    });
    return toMember((await repo.findMember(client, id))!);
  });
  return { member };
}

export async function updateMember(
  user: McUser | null,
  userId: string,
  input: Loose<MemberFormInput>
) {
  const actor = requireRole(user, ['admin']);
  requiredId(userId, 'ผู้ใช้งานไม่ถูกต้อง');
  const profile = parseProfile(input);

  const member = await changeMember(userId, async (client, id) => {
    await checkSection(client, profile.sectionId);
    await withUniqueCode(repo.setProfile(client, id, profile));
    await audit(client, actor, 'user.update', 'user', id, {
      employeeCode: profile.employeeCode,
      fullName: profile.fullName,
    });
    return toMember((await repo.findMember(client, id))!);
  });
  const { employeeCode, fullName, nickname, department, position, section, phone } = member;
  return { member: { employeeCode, fullName, nickname, department, position, section, phone } };
}

const ROLES: McRole[] = ['reporter', 'technician', 'supervisor', 'admin'];

export async function updateMemberRole(
  user: McUser | null,
  userId: string,
  input: { role?: unknown; value?: unknown }
) {
  const actor = requireRole(user, ['admin']);
  const role = ROLES.find((known) => known === input.role);
  if (!role) throw new AppError('สิทธิ์ไม่ถูกต้อง');
  const value = Boolean(input.value);

  await changeMember(userId, async (client, id) => {
    await repo.setRole(client, id, role, value);
    await audit(client, actor, 'user.role_update', 'user', id, { role, value });
  });
}

/** Suspending also signs the member out everywhere. */
export async function updateMemberAccountStatus(
  user: McUser | null,
  userId: string,
  statusInThai: unknown
) {
  const actor = requireRole(user, ['admin']);
  const status = (Object.keys(STATUS_IN_THAI) as AccountStatus[]).find(
    (known) => STATUS_IN_THAI[known] === statusInThai
  );
  if (!status) throw new AppError('สถานะบัญชีไม่ถูกต้อง');

  await changeMember(userId, async (client, id) => {
    await repo.setAccountStatus(client, id, status);
    if (status === 'suspended') await revokeAllSessions(client, id);
    await audit(client, actor, 'user.status_update', 'user', id, { status });
  });
}

/** Sets the given password, or a generated one, and signs the member out everywhere. */
export async function resetMemberPassword(
  user: McUser | null,
  userId: string,
  newPassword: unknown
) {
  const actor = requireRole(user, ['admin']);

  return changeMember(userId, async (client, id, member) => {
    const chosen = text(newPassword);
    if (chosen) assertStrongPassword(chosen);
    const password = chosen || generateTempPassword();

    await repo.setTemporaryPassword(client, id, hashPassword(password));
    await revokeAllSessions(client, id);
    await audit(client, actor, 'user.reset_password', 'user', id, {
      employeeCode: member.employee_code,
    });
    return { tempPassword: password, memberName: member.full_name };
  });
}
