// What the frontend sends and receives. Changing these changes the API.

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  refType: string | null;
  /** The ticket number for a ticket, otherwise the id. */
  refId: string | null;
  read: boolean;
  createdAt: string;
};
