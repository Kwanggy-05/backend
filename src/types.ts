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

