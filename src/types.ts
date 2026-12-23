export type McUser = {
  id: number;
  employeeCode: string;
  fullName: string;
  nickname: string | null;
  department: string | null;
  position: string | null;
  sectionId: number | null;
  sectionName: string | null;
  phone: string | null;
  mustChangePassword: boolean;
  roles: {
    reporter: boolean;
    technician: boolean;
    supervisor: boolean;
    admin: boolean;
  };
};

export type McRole = keyof McUser['roles'];

export type AuthUserPayload = McUser & {
  name: string;
  role: string;
  roleLabel: string;
};

// ----------------------------------------------------------------------
// Domain types (mirrored from the frontend)
// ----------------------------------------------------------------------

export type MaterialRequestItem = {
  id: string;
  jobId: string;
  partCode: string;
  partName: string;
  qty: number;
  unit: string;
  requester: string;
  status: 'รออนุมัติ' | 'อนุมัติแล้ว' | 'เบิก ERP แล้ว' | 'ปฏิเสธ';
  erpDocNo: string;
  createdAt: string;
  note: string;
  amount?: number;
};

export type SparePartItem = {
  id: string;
  code: string;
  barcode: string;
  name: string;
  unit: string;
  costPerUnit: number;
  reorderPoint: number;
  stockQty: number;
  category: string;
  imageUrl?: string;
  erpMaterialCode?: string;
  supplierName?: string;
  storageLocation?: string;
  isExternalPurchase?: boolean;
  priceMode?: 'excl' | 'incl';
  vatRate?: number | null;
  costInclVat?: number;
};

export type StockMovement = {
  id: string;
  timestamp: string;
  partName: string;
  type:
    | 'รับเข้า'
    | 'เบิกใช้'
    | 'จ่ายสาขา'
    | 'ยืมทดสอบ'
    | 'นำไปประกอบ'
    | 'คืนคลัง'
    | 'ยกเลิกใบเบิก'
    | 'ปรับยอด';
  change: number;
  balance: number;
  refDoc: string;
  actor: string;
};

export type MachineReliability = {
  id: string;
  name: string;
  subtitle: string;
  breakdowns: number;
  closed: number;
  mttrHours: number;
  mtbfHours: number | null;
  repeatCount: number;
  pmIntervalDays: number;
  pmNote: string;
};

export type MemberAccount = {
  id: string;
  employeeCode: string;
  fullName: string;
  nickname: string;
  department: string;
  position: string;
  section: string;
  phone: string;
  online: boolean;
  lastSeen: string;
  accountStatus: 'ใช้งาน' | 'ระงับชั่วคราว';
  roles: {
    reporter: boolean;
    technician: boolean;
    supervisor: boolean;
    admin: boolean;
  };
};

export type MasterDataGroup =
  | 'สถานที่'
  | 'โซน'
  | 'ประเภทงาน'
  | 'หัวข้องาน'
  | 'หน่วยนับ'
  | 'แผนก'
  | 'ตำแหน่ง'
  | 'ส่วนงาน'
  | 'กลุ่ม Breakdown'
  | 'ประเภทอะไหล่';

export type MasterDataItem = {
  id: string;
  group: MasterDataGroup;
  code: string;
  name: string;
  parentCode: string;
  order: number;
};

export type NasTokenItem = {
  id: string;
  name: string;
  maskedToken: string;
  createdAt: string;
  lastUsed: string;
  lastUsedIp?: string;
  revokedAt?: string;
  status: 'ใช้งานอยู่' | 'ยกเลิกแล้ว';
};

export type SettingsAsset = {
  id: string;
  code: string;
  name: string;
  model: string;
  serial: string;
  location: string;
  zone: string;
  warrantyEnd: string;
};

export type SettingsPmPlan = {
  id: string;
  asset: string;
  name: string;
  frequency: number;
  nextDue: string;
  checklist: string;
};

export type AuditLogItem = {
  date: string;
  time: string;
  actor: string;
  action: string;
  data: string;
  detail: string;
};

export type MemberSectionOption = {
  id: string;
  code: string;
  name: string;
};

export type BackupSummary = {
  tableCount: number;
  totalRows: number;
  imageCount: number;
  imageSizeBytes: number;
  lastBackup: {
    finishedAt: string;
    mode: 'manual' | 'auto_pull';
    sizeBytes: number;
  } | null;
};

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  refType: string | null;
  refId: string | null;
  read: boolean;
  createdAt: string;
};

export type IntelligenceSummary = {
  breakdowns: number;
  linkedMachines: number;
  repeatBreakdowns: number;
  avgMttrHours: number;
};

export type IntelligenceData = {
  machines: MachineReliability[];
  summary: IntelligenceSummary;
};

export type BranchOption = {
  id: string;
  code: string;
  name: string;
};

export type BranchTransferItemView = {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  barcode: string;
  qty: number;
  unit: string;
  unitCost: number;
  amount: number;
};

export type BranchTransferDocView = {
  id: string;
  docNo: string;
  mode: 'branch' | 'loan' | 'assembly';
  sourceBranchName: string;
  destBranchName: string;
  sourceAddress: string;
  transferAt: string;
  keyerName: string;
  senderName: string;
  receiverName: string;
  note: string;
  status: 'draft' | 'confirmed' | 'cancelled';
  totalQty: number;
  totalAmount: number;
  items: BranchTransferItemView[];
};

export type StockReportFilters = {
  tab: 'stock' | 'in' | 'out' | 'move';
  period: 'day' | 'monthly' | 'years' | 'custom';
  date?: string;
  month?: string;
  from?: string;
  to?: string;
  search?: string;
};

export type StockReportRow = {
  key: string;
  date: string;
  code: string;
  name: string;
  unit: string;
  movementType: string;
  qty: number;
  change: number;
  balance: number;
  stockQty: number;
  reorderPoint: number;
  costPerUnit: number;
  value: number;
  refDoc: string;
  actor: string;
};

export type StockReportData = {
  summary: {
    skuCount: number;
    totalStockQty: number;
    receivedQty: number;
    issuedQty: number;
    totalStockValue: number;
  };
  range: { from: string; to: string };
  rows: StockReportRow[];
};

export type BranchIssueInitialData = {
  branches: BranchOption[];
  parts: SparePartItem[];
  docs: BranchTransferDocView[];
  initialReport: StockReportData;
  today: string;
  month: string;
};

export type MemberFormInput = {
  employeeCode: string;
  fullName: string;
  nickname?: string;
  department?: string;
  position?: string;
  sectionId?: string;
  phone?: string;
  roles?: Partial<MemberAccount['roles']>;
  password?: string;
};
