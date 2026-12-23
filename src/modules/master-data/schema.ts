import { field, jsonBody } from '../../shared/schema';

export const createBody = jsonBody({
  group: field('หมวด เช่น สถานที่, โซน, ประเภทงาน, แผนก (จำเป็น)'),
  code: field('รหัส ห้ามซ้ำในหมวด (จำเป็น)'),
  name: field('ชื่อ (จำเป็น)'),
  parentId: field('id รหัสแม่ในหมวดเดียวกัน'),
  parentCode: field('รหัสแม่ ใช้เมื่อไม่ได้ใส่ parentId'),
  order: field('ลำดับการแสดง'),
});
