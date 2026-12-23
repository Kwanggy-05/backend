import { field, jsonBody } from '../../shared/schema';

export const signInBody = jsonBody({
  employeeCode: field('รหัสพนักงาน (จำเป็น)'),
  email: field('ใช้แทน employeeCode ได้'),
  password: field('รหัสผ่าน (จำเป็น)'),
});
