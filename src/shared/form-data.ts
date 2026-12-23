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
