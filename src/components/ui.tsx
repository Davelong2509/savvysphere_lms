import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { CircleAlert, Inbox } from "lucide-react";

type Tone = "primary" | "secondary" | "plain";

export function ButtonLink({ href, children, tone = "primary" }: {
  href: string;
  children: ReactNode;
  tone?: Tone;
}) {
  return <Link href={href} className={`button button--${tone}`}>{children}</Link>;
}

export function Button({ tone = "primary", className = "", type = "button", ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button type={type} className={`button button--${tone} ${className}`} {...props} />;
}

export function Field({ label, hint, id, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  hint?: string;
}) {
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
    {hint && <small id={`${id}-hint`}>{hint}</small>}
  </div>;
}

export function Status({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "plum" | "positive" | "error" }) {
  return <span className={`status status--${tone}`}>{children}</span>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  return <progress className="progress" value={value} max={100} aria-label={label}>{value}%</progress>;
}

export function LearningProgress({ value, label, detail }: { value: number; label: string; detail: string }) {
  return <div className="learning-progress">
    <div className="learning-progress-heading"><small>{label}</small><strong>{value}%</strong></div>
    <Progress value={value} label={label} />
    <small>{detail}</small>
  </div>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`panel ${className}`}>{children}</div>;
}

export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="section-title"><h2>{title}</h2>{children}</div>;
}

export function PageTitle({ eyebrow, title, description, children }: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return <header className="page-title">
    <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>
      {description && <p className="page-description">{description}</p>}
    </div>
    {children}
  </header>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><Inbox aria-hidden="true" size={26} /><h3>{title}</h3>{children}</div>;
}

export function ErrorState({ children }: { children: ReactNode }) {
  return <p className="error-state" role="alert"><CircleAlert aria-hidden="true" size={18} />{children}</p>;
}

export function Skeleton() {
  return <div className="skeleton-shell" role="status" aria-label="Loading workspace">
    <span className="skeleton skeleton-title" /><span className="skeleton skeleton-card" /><span className="skeleton skeleton-card" />
  </div>;
}

export function DataTable({ caption, columns, rows }: {
  caption: string;
  columns: readonly string[];
  rows: readonly { key: string; cells: readonly ReactNode[] }[];
}) {
  if (!rows.length) return <EmptyState title="No matching records"><p>Try a different search or filter.</p></EmptyState>;
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
    <table><caption className="sr-only">{caption}</caption><thead><tr>{columns.map((column) =>
      <th key={column} scope="col">{column}</th>,
    )}</tr></thead><tbody>{rows.map((row) =>
      <tr key={row.key}>{row.cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}</tr>,
    )}</tbody></table>
  </div>;
}
