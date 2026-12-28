// What the frontend sends and receives. Changing these changes the API.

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

export type DirectIssuedPart = {
  requestNo: string;
  erpDocNo: string;
  partId: string;
  partCode: string;
  partName: string;
  qty: number;
  unit: string;
  unitCost: number;
  amount: number;
  stockAfter: number;
};
