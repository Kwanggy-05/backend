// What the frontend sends and receives. Changing these changes the API.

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
  returnedQty: number;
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

export type BranchTransferEvidenceView = {
  id: string;
  url: string;
  fileName: string;
};

export type BranchTransferDetailView = BranchTransferDocView & {
  evidence: BranchTransferEvidenceView[];
  signatures: {
    keyerUrl: string | null;
    senderUrl: string | null;
    receiverUrl: string | null;
  };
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
