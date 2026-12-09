export type Query = Record<string, string | string[] | undefined>;

export function queryValue(query: Query, key: string) {
  const value = query[key];
  return typeof value === "string" ? value : "";
}

export function pageNumber(value: string) {
  return /^\d{1,6}$/.test(value) ? Math.min(100000, Math.max(1, Number(value))) : 1;
}

export function timeFormatter(zone = "Europe/London") {
  const options = { dateStyle: "medium", timeStyle: "short" } as const;
  try { return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone }); }
  catch { return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }); }
}

export function money(minor: string | number, currency: string) {
  const formatter = new Intl.NumberFormat("en-GB", { style: "currency", currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10n ** BigInt(digits);
  const amount = BigInt(minor);
  return formatter.formatToParts(amount / factor)
    .map((part) => part.type === "fraction" ? String(amount % factor).padStart(digits, "0") : part.value).join("");
}

export function label(value: string) {
  return value.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function safeSupportUrl(value: string | null) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function csvCell(value: string | number) {
  const text = String(value);
  const guarded = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + guarded.replace(/"/g, '""') + '"';
}
