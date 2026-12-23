// What the frontend sends and receives. Changing these changes the API.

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

export type MemberSectionOption = {
  id: string;
  code: string;
  name: string;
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
