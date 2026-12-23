// What the frontend sends and receives. Changing these changes the API.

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
