export const submissionFormats = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  sql: "application/sql",
  pbix: "application/octet-stream",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  zip: "application/zip",
} as const;

export const submissionLimit = 3 * 1024 ** 2;

export function submissionFormat(name: string, content: Buffer, allowZip: boolean) {
  const extension = name.split(".").pop()?.toLowerCase().replace(/^jpeg$/, "jpg");
  if (!extension || !Object.hasOwn(submissionFormats, extension) || content.length < 1 || content.length > submissionLimit
    || name.length > 200 || /[/\\]/u.test(name) || [...name].some((char) => char.charCodeAt(0) < 32)) return null;
  const ext = extension as keyof typeof submissionFormats;
  const starts = (value: string) => content.subarray(0, value.length).toString("latin1") === value;
  let valid: boolean;
  switch (ext) {
    case "pdf": valid = starts("%PDF-"); break;
    case "png": valid = content.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")); break;
    case "jpg": valid = content.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex")); break;
    case "webp": valid = starts("RIFF") && content.subarray(8, 12).toString() === "WEBP"; break;
    case "csv":
    case "sql":
      try { valid = !new TextDecoder("utf-8", { fatal: true }).decode(content).includes("\0"); }
      catch { valid = false; }
      break;
    default:
      valid = starts("PK\x03\x04") && (ext !== "zip" || allowZip);
      if (ext === "docx") valid &&= content.includes("word/document.xml") && !content.includes("vbaProject.bin");
      if (ext === "xlsx") valid &&= content.includes("xl/workbook.xml") && !content.includes("vbaProject.bin");
      if (ext === "pbix") valid &&= content.includes("DataModel") || content.includes("Report/Layout");
  }
  return valid ? { extension: ext, mime: submissionFormats[ext] } : null;
}
