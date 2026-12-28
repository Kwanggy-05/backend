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
  | 'pending_cancel'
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

export type CancelRequestStatus = 'pending' | 'approved' | 'rejected';

export type TicketCancelRequest = {
  id: string;
  status: CancelRequestStatus;
  reason: string;
  previousStatus: TicketStatus;
  requestedById?: string;
  requestedByName: string;
  requestedAt: string;
  reviewedByName?: string;
  reviewedAt?: string;
};

/** A request as listed on the approval page, with the ticket it is about. */
export type CancelRequestItem = TicketCancelRequest & {
  ticketNo: string;
  ticketIssue: string;
  ticketStatus: TicketStatus;
  ticketCategory: string;
  ticketLocation: string;
  reporterName: string;
  technicianName: string;
};

export type TicketDurationStepKey = 'waiting' | 'working' | 'inspecting' | 'closed';

export type TicketDurationStepState = 'done' | 'active' | 'pending';

export type TicketDurationStep = {
  key: TicketDurationStepKey;
  seconds: number;
  state: TicketDurationStepState;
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
  durationSteps: TicketDurationStep[];
  totalDurationSeconds: number;
  /** Open for longer than the limit in sla.ts. */
  overdue: boolean;
  /** Open, and overdue or marked as urgent. */
  needsAttention: boolean;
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
  cancelRequests?: TicketCancelRequest[];
};

export type TicketFormOptions = {
  categories: { id: string; code: string; name: string }[];
  zones: { id: string; code: string; name: string }[];
  sections: { id: string; code: string; name: string }[];
  assets: { id: string; code: string; name: string }[];
  technicians: { id: string; name: string; phone?: string }[];
  /** Branch names, in the order to show them. */
  branches: string[];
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
