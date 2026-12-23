import { field, jsonBody } from '../../shared/schema';

export const createBody = jsonBody({
  code: field('รหัสทรัพย์สิน ห้ามซ้ำ (จำเป็น)'),
  name: field('ชื่ออุปกรณ์ (จำเป็น)'),
  model: field('รุ่น'),
  serial: field('หมายเลขเครื่อง'),
  locationId: field('id สถานที่'),
  location: field('ชื่อสถานที่ ใช้เมื่อไม่ได้ใส่ locationId ถ้ายังไม่มีจะเพิ่มให้'),
  zoneId: field('id โซน'),
  zone: field('ชื่อโซน ใช้เมื่อไม่ได้ใส่ zoneId ถ้ายังไม่มีจะเพิ่มให้'),
  warrantyEnd: field('วันหมดประกัน เช่น 2027-01-31'),
});
