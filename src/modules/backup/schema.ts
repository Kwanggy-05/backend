import { field, jsonBody } from '../../shared/schema';

export const tokenBody = jsonBody({ name: field('ชื่อ เช่น ชื่อเครื่อง NAS (จำเป็น)') });
