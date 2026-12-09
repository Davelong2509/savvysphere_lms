import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, Panel, SectionTitle, Status } from "./ui";
import { label } from "@/features/dashboard/format";

export function DashboardPanel({ title, icon: Icon, action, children }: {
  title: string; icon: LucideIcon; action?: ReactNode; children: ReactNode;
}) {
  return <Panel className="content-panel dashboard-panel">
    <SectionTitle title={title}><span className="dashboard-panel-actions">{action}<Icon size={20} aria-hidden="true" /></span></SectionTitle>
    {children}
  </Panel>;
}

export function DashboardEmpty({ children }: { children: string }) {
  return <EmptyState title={children} />;
}

export function DashboardStatus({ value }: { value: string }) {
  const tone = ["active", "approved", "published", "ready", "issued", "succeeded", "graded"].includes(value) ? "positive"
    : ["suspended", "revoked", "failed", "rejected", "disputed"].includes(value) ? "error" : "neutral";
  return <Status tone={tone}>{label(value)}</Status>;
}

export function Pagination({ page, total, href }: { page: number; total: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.min(100000, Math.ceil(total / 20)));
  if (page === 1 && pages === 1) return null;
  return <nav className="dashboard-pagination" aria-label="Page controls">
    <span>Page {page} of {pages}</span>
    {page > 1 && <Link className="button button--secondary" href={href(page - 1)}>Previous</Link>}
    {page > pages && <Link className="button button--secondary" href={href(pages)}>Last page</Link>}
    {page < pages && <Link className="button button--secondary" href={href(page + 1)}>Next</Link>}
  </nav>;
}

export function DashboardList({ items }: { items: { key: string; title: ReactNode; detail?: ReactNode; action?: ReactNode }[] }) {
  return <ul className="dashboard-list">{items.map(({ key, title, detail, action }) =>
    <li key={key}><div><strong>{title}</strong>{detail && <div className="dashboard-list-detail">{detail}</div>}</div>{action}</li>,
  )}</ul>;
}
