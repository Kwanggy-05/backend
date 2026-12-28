import { field, formBody, jsonBody, list } from '../../shared/schema';

const URGENCY = 'ปกติ, เร่งด่วน หรือ วิกฤต (ไม่ใส่ = ปกติ)';

export const statusBody = jsonBody({
  status: field('สถานะใหม่ เช่น repairing, waiting_parts, waiting_vendor, done, need_replace'),
});

export const detailsBody = jsonBody({
  categoryId: field('id ประเภทงาน (จำเป็น)'),
  issue: field('อาการที่พบ (จำเป็น)'),
  deviceName: field('ชื่ออุปกรณ์'),
  location: field('สถานที่'),
  zoneId: field('id โซน'),
  assetId: field('id เครื่องจักร'),
  assetCode: field('รหัสเครื่องจักร ใช้เมื่อไม่ได้เลือก assetId'),
  breakdownGroup: field('กลุ่ม Breakdown'),
  urgency: field(URGENCY),
});

export const assignBody = jsonBody({
  technicianId: field('id ช่าง (จำเป็น)'),
  urgency: field(URGENCY),
});

export const cancelBody = jsonBody({ reason: field('เหตุผล (จำเป็น)') });

export const expensesBody = jsonBody({
  items: list('ค่าใช้จ่ายทั้งหมดของใบงาน แทนที่รายการเดิม', {
    type: field('labor, external, travel หรือ other'),
    amount: field('จำนวนเงิน'),
    detail: field('รายละเอียด'),
  }),
});

export const repairLogBody = jsonBody({ detail: field('สิ่งที่ทำ (จำเป็น)') });

export const repairTeamBody = jsonBody({
  workingWith: field('ผู้ร่วมงาน'),
  serviceReceiver: field('ผู้รับบริการ'),
});

export const vendorBody = jsonBody({
  vendorName: field('ชื่อผู้รับเหมา (จำเป็น)'),
  vendorPhone: field('เบอร์โทร'),
  appointmentAt: field('วันเวลานัด เวลาไทย เช่น 2026-12-25T09:30'),
  quoteNo: field('เลขที่ใบเสนอราคา'),
  cost: field('ค่าบริการ'),
  note: field('หมายเหตุ'),
});

export const replacementBody = jsonBody({
  reason: field('สาเหตุที่ซ่อมไม่ได้ (จำเป็น)'),
  items: field('รายการที่ต้องเปลี่ยน'),
  budget: field('งบประมาณ'),
  approver: field('ผู้อนุมัติ'),
});

export const createForm = formBody(
  {
    categoryId: 'id ประเภทงาน (จำเป็น)',
    issue: 'ปัญหาที่พบ (จำเป็น)',
    location: 'สถานที่',
    deviceName: 'ชื่ออุปกรณ์',
    urgency: URGENCY,
    zoneId: 'id โซน',
    zoneName: 'ชื่อโซน (ใช้เมื่อไม่ได้เลือก zoneId หรือพิมพ์โซนใหม่ ระบบจะเพิ่มให้)',
    assetId: 'id เครื่องจักร',
  },
  { photos: 'รูปงาน 1-4 รูป รูปละไม่เกิน 10 MB' }
);

export const submitForm = formBody(
  { password: 'รหัสผ่านบัญชีผู้ส่ง (จำเป็น)' },
  { photos: 'รูปหลังซ่อม 1-4 รูป นับรวมที่เคยส่ง' }
);

export const inspectionForm = formBody(
  {
    result: 'accepted หรือ rejected (จำเป็น)',
    note: 'หมายเหตุ จำเป็นเมื่อไม่ผ่าน',
    signerName: 'ชื่อผู้ลงนาม ไม่ใส่ = ชื่อผู้ใช้ที่ login',
  },
  { signature: 'รูปลายเซ็น (จำเป็น)' }
);
