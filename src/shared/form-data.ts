import type { McUser } from '../types';

/**
 * Reads the form in a request. Without a form, or before the sender is known, it is empty:
 * uploads from strangers are not worth reading, and the action will refuse them anyway.
 */
export async function readForm(request: Request, user: McUser | null): Promise<FormData> {
  const type = request.headers.get('content-type') ?? '';
  const isForm = /multipart\/form-data|application\/x-www-form-urlencoded/.test(type);
  return user && isForm ? ((await request.formData()) as unknown as FormData) : new FormData();
}

export function isFileEntry(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).arrayBuffer === 'function' &&
    typeof (value as File).size === 'number'
  );
}

export function formFiles(formData: FormData, key: string) {
  return formData.getAll(key).filter(isFileEntry);
}

export function formFile(formData: FormData, key: string) {
  const value = formData.get(key);
  return isFileEntry(value) ? value : null;
}

export function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}
