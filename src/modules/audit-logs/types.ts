// What the frontend sends and receives. Changing these changes the API.

export type AuditLogItem = {
  date: string;
  time: string;
  actor: string;
  action: string;
  data: string;
  detail: string;
};
