import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/branding";
import { Status } from "@/components/ui";

export default function EntryLayout({ children }: { children: ReactNode }) {
  return <div className="entry-shell">
    <header className="entry-header"><Brand /><div><Status tone="plum">Design preview</Status><Link href="/student" className="text-link">Back to workspace</Link></div></header>
    <main className="entry-main" id="main-content">{children}</main>
  </div>;
}
