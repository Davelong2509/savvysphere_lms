export const filePolicies = {
  cover: { scope: "programme", bucket: "lms-programme-covers", maxBytes: 3 * 1024 ** 2,
    formats: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } },
  media: { scope: "lesson", bucket: "lms-lesson-media", maxBytes: 500 * 1024 ** 2,
    formats: { "video/mp4": "mp4", "video/webm": "webm" } },
  resource: { scope: "lesson", bucket: "lms-learning-resources", maxBytes: 25 * 1024 ** 2,
    formats: { "application/pdf": "pdf", "application/msword": "doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "application/vnd.ms-excel": "xls",
      "text/csv": "csv", "application/sql": "sql", "application/zip": "zip", "application/octet-stream": "pbix",
      "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } },
} as const;

export type UploadKind = keyof typeof filePolicies;

export function fileExtension(kind: UploadKind, mime: string, bytes: number) {
  const policy = filePolicies[kind];
  if (!policy || !Number.isSafeInteger(bytes) || bytes <= 0 || bytes > policy.maxBytes) return null;
  const formats: Readonly<Record<string, string>> = policy.formats;
  return Object.hasOwn(formats, mime) ? formats[mime] : null;
}

export function byteRange(value: string | null) {
  if (!value) return undefined;
  return /^bytes=(?:\d{1,16}-\d{0,16}|-\d{1,16})$/.test(value) ? value : null;
}

export function resourceUploadFormat(name: string, size: number) {
  const extension = name.split(".").pop()?.toLowerCase().replace(/^jpeg$/, "jpg");
  const format = Object.entries(filePolicies.resource.formats).find(([, suffix]) => suffix === extension);
  return format && fileExtension("resource",format[0],size) ? { mime: format[0], extension: format[1] } : null;
}
