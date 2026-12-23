export type FreshSparePart = {
  code: string;
  barcode: string;
  name: string;
  unit: string;
  costPerUnit: number;
  stockQty: number;
  reorderPoint: number;
  categoryCode: string;
  storageLocation: string;
  supplierName: string;
};

type Group = {
  categoryCode: string;
  prefix: string;
  barcodeBase: string;
  items: [name: string, costPerUnit: number][];
};

const GROUPS: Group[] = [
  {
    categoryCode: 'PART-EL',
    prefix: 'EL',
    barcodeBase: '100',
    items: [
      ['หลอด LED High Bay 120W', 890],
      ['หลอด LED T8 18W', 120],
      ['เบรกเกอร์ MCCB 3P 100A', 1850],
      ['คอนแทคเตอร์ 3P 40A', 1450],
      ['รีเลย์ความร้อน 30-40A', 680],
      ['เซนเซอร์ตรวจสอบกระแสไฟฟ้า', 2200],
      ['สายไฟ THW 2.5 ตร.มม. (ม้วน)', 1250],
      ['ตู้ไฟสำรอง 12 ช่อง', 3200],
    ],
  },
  {
    categoryCode: 'PART-ASRS',
    prefix: 'ASRS',
    barcodeBase: '200',
    items: [
      ['Photoelectric Sensor', 1450],
      ['Proximity Sensor M18', 980],
      ['Encoder ออปติคัล', 4600],
      ['โซ่ลำเลียง ASRS', 3900],
      ['ลูกกลิ้งลำเลียง 50 มม.', 760],
      ['สายพานลำเลียง', 2100],
      ['Limit Switch', 540],
      ['ชุดคลัตช์มอเตอร์', 4800],
    ],
  },
  {
    categoryCode: 'PART-MECH',
    prefix: 'MECH',
    barcodeBase: '300',
    items: [
      ['ตลับลูกปืน 6205', 320],
      ['ตลับลูกปืน 6308', 540],
      ['ซีลกันฝุ่นเพลา', 180],
      ['สายพานจับโหลด', 1350],
      ['ปั๊มไฮดรอลิก', 4900],
      ['กระบอกไฮดรอลิก', 3600],
      ['วาล์วลม 5/2', 890],
      ['เกียร์ทดรอบ', 4200],
    ],
  },
  {
    categoryCode: 'PART-UTIL',
    prefix: 'UTIL',
    barcodeBase: '400',
    items: [
      ['ปั๊มน้ำหอยโข่ง', 2850],
      ['วาล์ว آبประตู 1 นิ้ว', 420],
      ['ท่อ PVC 3/4 นิ้ว', 95],
      ['ข้อต่อทองเหลือง', 150],
      ['แรงดันสวิตช์ปั๊มน้ำ', 650],
      ['พัดลมระบายอากาศ 18 นิ้ว', 1750],
      ['ไส้กรองน้ำ', 380],
      ['เกจวัดแรงดัน', 520],
    ],
  },
  {
    categoryCode: 'PART-IT',
    prefix: 'IT',
    barcodeBase: '500',
    items: [
      ['หัวพิมพ์ Thermal 203 dpi', 2950],
      ['สาย LAN Cat6 1 ม.', 85],
      ['สวิตช์ 8 พอร์ต', 1250],
      ['กล้องวงจรปิด IP', 2200],
      ['ฮาร์ดดิสก์ Surveillance 4TB', 3450],
      ['จอแสดงผล 19 นิ้ว', 3900],
      ['เครื่องอ่านบาร์โค้ด', 2650],
      ['ยูพีเอส 1000VA', 4300],
    ],
  },
];

export const FRESH_SPARE_PARTS: FreshSparePart[] = GROUPS.flatMap((group) =>
  group.items.map(([name, costPerUnit], index) => ({
    code: `FRESH-${group.prefix}-${String(index + 1).padStart(2, '0')}`,
    barcode: `8859${group.barcodeBase}${String(index + 1).padStart(6, '0')}`,
    name,
    unit: 'ชิ้น',
    costPerUnit,
    stockQty: 200,
    reorderPoint: 10,
    categoryCode: group.categoryCode,
    storageLocation: 'คลังอะไหล่กลาง',
    supplierName: 'ผู้จำหน่ายอะไหล่ทดสอบ',
  }))
);
