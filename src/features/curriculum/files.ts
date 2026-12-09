export const filePolicies = {
  cover: { scope: "programme", bucket: "lms-programme-covers", maxBytes: 3 * 1024 ** 2,
    formats: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } },
  media: { scope: "lesson", bucket: "lms-lesson-media", maxBytes: 500 * 1024 ** 2,
    formats: { "video/mp4": "mp4", "video/webm": "webm" } },
  resource: { scope: "lesson", bucket: "lms-learning-resources", maxBytes: 25 * 1024 ** 2,
    formats: { "application/pdf": "pdf", "application/msword": "doc",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx" } },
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
