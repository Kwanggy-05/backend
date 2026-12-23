import { anything, field, jsonBody } from '../../shared/schema';

export const manpowerBody = jsonBody({
  techCount: field('จำนวนคนทีมซ่อมบำรุงเทคนิค 1-99 (จำเป็น)'),
  asrsCount: field('จำนวนคนทีม Support ASRS 1-99 (จำเป็น)'),
});

export const lineReportBody = jsonBody({
  content: field('ข้อความที่ส่งใน LINE ไม่เกิน 50,000 ตัวอักษร (จำเป็น)'),
  periodType: field('ช่วงของรายงาน เช่น monthly'),
  periodFrom: field('วันเริ่ม'),
  periodTo: field('วันสิ้นสุด'),
  section: field('maint หรือ asrs ไม่ใส่ = ทุกส่วนงาน'),
  filters: anything('ตัวกรองที่ใช้ตอนสร้างรายงาน'),
});
