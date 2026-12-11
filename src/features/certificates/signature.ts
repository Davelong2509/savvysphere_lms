export function signaturePng(bytes: Buffer) {
  if (bytes.length < 33 || bytes.length > 98_304) return false;
  if (bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    bytes.readUInt32BE(8) !== 13 || bytes.subarray(12, 16).toString() !== "IHDR") return false;
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return width > 0 && width <= 1000 && height > 0 && height <= 400;
}
