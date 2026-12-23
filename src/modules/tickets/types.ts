// What the frontend sends and receives. Changing these changes the API.

export type TicketStatus =
  | 'waiting'
  | 'accepted'
  | 'repairing'
  | 'waiting_parts'
  | 'waiting_vendor'
  | 'done'
  | 'need_replace'
  | 'waiting_inspect'
  | 'closed'
  | 'cancelled';

export type JobCategory =
  | 'งานซ่อมบำรุงทั่วไป'
  | 'งานไอที'
  | 'งานสาธารณูปโภค'
  | 'งานไฟฟ้า'
  | 'งานซ่อม ASRS'
  | 'งาน PM ASRS';

export type RepairLog = {
  id: string;
  by: string;
  at: string;
  detail: string;
};

export type TicketPhoto = {
  id: string;
  type: 'reporter_photo' | 'closing_photo';
  url: string;
  fileName?: string;
};

export type RepairTicket = {
  id: string;
  queueNo: number | null;
  createdAt: string;
  createdShort: string;
  reporterId?: string;
  reporterName: string;
  reporterDept: string;
  technicianName: string;
  technicianId?: string;
  closerName?: string;
  reporterPhone?: string;
  technicianPhone?: string;
  deviceName?: string;
  zone?: string;
  assetCode?: string;
  breakdownGroup?: string;
  urgency?: 'ปกติ' | 'เร่งด่วน' | 'วิกฤต';
  workingWith?: string;
  serviceReceiver?: string;
  repairLogs?: RepairLog[];
  photos?: TicketPhoto[];
  section: 'ส่วนงานซ่อมบำรุงเทคนิค' | 'ส่วนงาน Support ASRS';
  category: JobCategory;
  categoryId?: string;
  sectionId?: string;
  zoneId?: string;
  assetId?: string;
  categoryShort: string;
  issue: string;
  location: string;
  durationText: string;
  durationHours: number;
  status: TicketStatus;
  carriedOver?: boolean;
  critical?: boolean;
  partsCost: number;
  extraCost: number;
  vatCost: number;
  laborCost?: number;
  externalServiceCost?: number;
  travelCost?: number;
  repairResult?: string;
  inspectionResult?: string;
  inspectionNote?: string;
  reporterSignatureUrl?: string;
  reporterSignatureName?: string;
  reporterSignedAt?: string;
  inspectedAt?: string;
  vendorName?: string;
  vendorPhone?: string;
  vendorAppointmentAt?: string;
  vendorQuoteNo?: string;
  vendorCost?: number;
  vendorNote?: string;
  replacementReason?: string;
  replacementItems?: string;
  replacementBudget?: number;
  replacementApprover?: string;
  acceptedAt?: string;
  closedAt?: string;
};

export type TicketFormOptions = {
  categories: { id: string; code: string; name: string }[];
  zones: { id: string; code: string; name: string }[];
  sections: { id: string; code: string; name: string }[];
  assets: { id: string; code: string; name: string }[];
  technicians: { id: string; name: string; phone?: string }[];
};

export type UpdateTicketDetailsPayload = {
  categoryId: string;
  deviceName?: string;
  location?: string;
  zoneId?: string;
  assetId?: string;
  assetCode?: string;
  breakdownGroup?: string;
  urgency?: string;
  issue: string;
};

export type TicketExpenseType = 'labor' | 'external' | 'travel' | 'other';

export type TicketExpenseInput = {
  type: TicketExpenseType;
  detail?: string;
  amount: number;
};

export type VendorDetailsPayload = {
  vendorName: string;
  vendorPhone?: string;
  appointmentAt?: string;
  quoteNo?: string;
  cost?: number | string;
  note?: string;
};

export type ReplacementDetailsPayload = {
  reason: string;
  items?: string;
  budget?: number | string;
  approver?: string;
};
