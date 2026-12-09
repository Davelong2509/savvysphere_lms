import { identity } from "@/features/auth/identity";
import { accessStatus, hasRole } from "@/features/auth/policy";
import { csvCell } from "@/features/dashboard/format";

export async function GET() {
  const user = await identity();
  const status = accessStatus(user?.context);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!user || status !== 200) return new Response(null, { status, headers });
  if (!hasRole(user.context.role_codes, "admin")) return new Response(null, { status: 403, headers });
  const { data, error } = await user.client.rpc("lms_dashboard_revenue");
  if (error) return new Response(null, { status: error.code === "42501" ? 403 : 503, headers });
  const rows = [["Month (UTC)", "Currency", "Amount (minor units)", "Successful payments"],
    ...data.map((row) => [row.month, row.currency, row.amount_minor, row.payments])];
  return new Response(rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n", {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="academy-revenue.csv"' },
  });
}
