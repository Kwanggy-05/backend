import { field, formBody, jsonBody } from '../../shared/schema';

const ITEMS = 'รายการอะไหล่เป็น JSON เช่น [{"partId":1,"qty":2}] (จำเป็น)';

export const barcodeBody = jsonBody({ barcode: field('บาร์โค้ดหรือรหัสอะไหล่ (จำเป็น)') });

export const batchBody = jsonBody({
  barcode: field('บาร์โค้ดหรือรหัสอะไหล่ (จำเป็น)'),
  qty: field('จำนวนที่รับ (จำเป็น)'),
  refDoc: field('เลขที่เอกสาร ไม่ใส่ = ระบบออกเลข GR ให้'),
});

export const reportBody = jsonBody({
  tab: field('stock = คงเหลือ, in = รับเข้า, out = จ่ายออก, move = ทั้งหมด'),
  period: field('day, monthly, years หรือ custom'),
  date: field('วันที่ สำหรับ day เช่น 2026-12-25'),
  month: field('เดือน สำหรับ monthly และ years เช่น 2026-12'),
  from: field('วันเริ่ม สำหรับ custom'),
  to: field('วันสิ้นสุด สำหรับ custom'),
  search: field('ค้นจากรหัสหรือชื่อ'),
});

export const partForm = formBody(
  {
    name: 'ชื่อ (จำเป็น)',
    unit: 'หน่วยนับ (จำเป็น)',
    code: 'รหัส ไม่ใส่ = ระบบออกเลข SP ให้',
    barcode: 'บาร์โค้ด',
    erpMaterialCode: 'รหัสใน ERP',
    costInput: 'ราคาต่อหน่วย',
    priceMode: 'excl = ราคายังไม่รวม VAT, incl = รวมแล้ว',
    vatRate: 'VAT เป็นเปอร์เซ็นต์ 0-100',
    reorderPoint: 'เกณฑ์แจ้งเตือนสต๊อกต่ำ',
    stockQty: 'จำนวนเริ่มต้น',
    supplierName: 'ผู้ขาย',
    storageLocation: 'ที่เก็บ',
    isExternalPurchase: 'true = ซื้อจากภายนอก',
    categoryId: 'id ประเภทอะไหล่',
  },
  { image: 'รูปอะไหล่ 1 รูป' }
);

export const partUpdateForm = formBody(
  {
    name: 'ชื่อ (จำเป็น)',
    unit: 'หน่วยนับ (จำเป็น)',
    code: 'รหัส (จำเป็น)',
    barcode: 'บาร์โค้ด',
    erpMaterialCode: 'รหัสใน ERP',
    costInput: 'ราคาต่อหน่วย',
    priceMode: 'excl = ราคายังไม่รวม VAT, incl = รวมแล้ว',
    vatRate: 'VAT เป็นเปอร์เซ็นต์ 0-100',
    reorderPoint: 'เกณฑ์แจ้งเตือนสต๊อกต่ำ',
    supplierName: 'ผู้ขาย',
    storageLocation: 'ที่เก็บ',
    isExternalPurchase: 'true = ซื้อจากภายนอก',
    categoryId: 'id ประเภทอะไหล่',
  },
  { image: 'รูปอะไหล่ใหม่ 1 รูป', removeImage: 'true = ลบรูปเดิม' }
);

export const transferForm = formBody(
  {
    mode: 'branch = จ่ายสาขา, loan = ยืมทดสอบ, assembly = นำไปประกอบ (จำเป็น)',
    sourceBranchName: 'ชื่อสาขาต้นทาง (จำเป็น)',
    destBranchName: 'ชื่อสาขาปลายทาง (จำเป็น ยกเว้น assembly)',
    sourceAddress: 'ที่อยู่ต้นทาง',
    transferAt: 'วันเวลา เวลาไทย ไม่ใส่ = ตอนนี้',
    senderName: 'ผู้ส่ง',
    receiverName: 'ผู้รับ',
    note: 'หมายเหตุ',
    items: ITEMS,
  },
  {
    evidence: 'รูปหลักฐาน อย่างน้อย 1 รูป',
    signatureKeyer: 'ลายเซ็นผู้ทำรายการ',
    signatureSender: 'ลายเซ็นผู้ส่ง',
    signatureReceiver: 'ลายเซ็นผู้รับ',
  }
);

export const returnForm = formBody(
  {
    returnType: 'loan_return = คืนของยืม, assembly_receive = รับจากประกอบ, cancel = ยกเลิกเอกสาร (จำเป็น)',
    refDocNo: 'เลขที่เอกสารจ่ายที่อ้างอิง (จำเป็น)',
    returnedAt: 'วันเวลา เวลาไทย ไม่ใส่ = ตอนนี้',
    note: 'หมายเหตุ',
    items: ITEMS,
  },
  {}
);
