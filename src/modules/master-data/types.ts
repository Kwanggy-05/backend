// What the frontend sends and receives. Changing these changes the API.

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
