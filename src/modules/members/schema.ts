import { field, flag, group, jsonBody } from '../../shared/schema';

const profile = {
  employeeCode: field('รหัสพนักงาน ใช้ login (จำเป็น)'),
  fullName: field('ชื่อ-นามสกุล (จำเป็น)'),
  nickname: field('ชื่อเล่น'),
  department: field('แผนก'),
  position: field('ตำแหน่ง'),
  sectionId: field('id ส่วนงาน'),
  phone: field('มือถือ 10 หลัก หรือเบอร์ภายใน 3-6 หลัก'),
};

export const createBody = jsonBody({
  ...profile,
  password: field('อย่างน้อย 8 ตัว มี A-Z, a-z, ตัวเลข และอักขระพิเศษ (จำเป็น)'),
  roles: group('สิทธิ์', {
    reporter: flag('ผู้แจ้งซ่อม'),
    technician: flag('ช่าง'),
    supervisor: flag('Supervisor'),
    admin: flag('Admin'),
  }),
});

export const updateBody = jsonBody(profile);

export const roleBody = jsonBody({
  role: field('reporter, technician, supervisor หรือ admin (จำเป็น)'),
  value: flag('true = ให้สิทธิ์, false = ถอนสิทธิ์'),
});

export const statusBody = jsonBody({ status: field('ใช้งาน หรือ ระงับชั่วคราว (จำเป็น)') });

export const passwordBody = jsonBody({ newPassword: field('รหัสผ่านใหม่ ไม่ใส่ = ระบบสร้างให้') });
