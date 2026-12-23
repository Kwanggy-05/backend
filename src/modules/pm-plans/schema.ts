import { field, jsonBody } from '../../shared/schema';

export const createBody = jsonBody({
  assetId: field('id เครื่องจักร (จำเป็น)'),
  name: field('ชื่อแผน (จำเป็น)'),
  frequency: field('ทำทุกกี่วัน (จำเป็น)'),
  nextDue: field('ครั้งถัดไป เช่น 2027-01-15'),
  checklist: field('สิ่งที่ต้องตรวจ'),
});
