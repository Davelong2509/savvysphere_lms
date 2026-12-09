function currencyFormatter(currency: string) {
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  try { return new Intl.NumberFormat("en-GB", { style: "currency", currency }); } catch { return null; }
}

export function priceInMinorUnits(amount: unknown, value: unknown) {
  if (typeof amount !== "string" || typeof value !== "string") return null;
  const currency = currencyFormatter(value.trim().toUpperCase());
  const parts = /^(\d{1,16})(?:\.(\d{1,4}))?$/.exec(amount.trim());
  if (!currency || !parts) return null;
  const digits = currency.resolvedOptions().maximumFractionDigits ?? 2;
  const fraction = parts[2] ?? "";
  if (fraction.length > digits) return null;
  const result = Number(parts[1] + fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(result) ? result : null;
}

export function displayPrice(minorUnits: number, currencyCode: string) {
  const currency = currencyFormatter(currencyCode);
  if (!currency) return `${minorUnits} ${currencyCode} minor units`;
  return currency.format(minorUnits / 10 ** (currency.resolvedOptions().maximumFractionDigits ?? 2));
}
