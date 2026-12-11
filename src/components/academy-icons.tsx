import type { ReactNode } from "react";

/** Academy's own two-tone navigation glyphs; consistent 24px optical grid. */
type Glyph = "home" | "learning" | "live" | "assignment" | "assessment" | "calendar" | "library" | "certificate" | "people" | "shield" | "chart" | "wallet" | "announcement" | "settings" | "help" | "teach" | "rail-close" | "rail-open" | "search" | "bell";
const marks: Record<Glyph, ReactNode> = {
  home: <><path className="glyph-fill" d="M3 4h9v7H3zM14 13h7v7h-7z"/><rect x="3" y="4" width="9" height="7" rx="2"/><rect x="14.5" y="4" width="6.5" height="7" rx="2"/><rect x="3" y="13.5" width="9" height="6.5" rx="2"/><rect x="14.5" y="13.5" width="6.5" height="6.5" rx="2"/></>,
  learning: <><path className="glyph-fill" d="M4 5h4.5L12 7v13l-3.5-2H4z"/><path d="M12 7v13M12 7C9 4.5 6 4.5 3 5.5v12.8c3-1 6-.9 9 1.7 3-2.6 6-2.7 9-1.7V5.5c-3-1-6-1-9 1.5Z"/><path d="M6.5 9.3 9 10m6 0 2.5-.7M6.5 13l2.5.7"/></>,
  live: <><rect className="glyph-fill" x="3" y="5" width="13" height="14" rx="3"/><rect x="3" y="5" width="13" height="14" rx="3"/><path d="m16 10 5-3v10l-5-3M8 9l4 3-4 3z"/></>,
  assignment: <><path className="glyph-fill" d="M6 4h12v16H6z"/><rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1M9 9h6m-6 4h6m-6 4h3"/><path d="m15 18 4-4"/></>,
  assessment: <><path className="glyph-fill" d="M4 4h16v16H4z"/><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m7.5 10 2 2 3-4M14 10h3m-9 6h3m3 0h3"/></>,
  calendar: <><path className="glyph-fill" d="M4 5h16v5H4z"/><rect x="3.5" y="5" width="17" height="16" rx="3"/><path d="M3.5 10h17M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2"/></>,
  library: <><path className="glyph-fill" d="M3 7h8l2 2h8v11H3z"/><path d="M3 8V6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm0 2h18M8 14h8m-8 3h5"/></>,
  certificate: <><circle className="glyph-fill" cx="12" cy="9" r="6"/><path d="M8 14 6 21l6-3 6 3-2-7"/><circle cx="12" cy="9" r="6"/><path d="m9.5 9 1.6 1.6 3.4-3.4"/></>,
  people: <><circle className="glyph-fill" cx="9" cy="8" r="3.5"/><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-2a6.5 6.5 0 0 1 13 0v2h-13ZM16 4.8a3.5 3.5 0 0 1 0 6.4m2 2.2a6 6 0 0 1 3.5 5.6v1"/></>,
  shield: <><path className="glyph-fill" d="m12 3 8 3v6c0 4-3.2 7-8 9-4.8-2-8-5-8-9V6z"/><path d="m12 3 8 3v6c0 4-3.2 7-8 9-4.8-2-8-5-8-9V6zM8.5 12l2.5 2.5 4.5-5"/></>,
  chart: <><path className="glyph-fill" d="M5 12h3v8H5zm6-4h3v12h-3zm6-4h3v16h-3z"/><path d="M3 20h18M5 20v-8h3v8m3 0V8h3v12m3 0V4h3v16"/></>,
  wallet: <><path className="glyph-fill" d="M3 7h18v13H3z"/><path d="M18 7V5a2 2 0 0 0-2-2L5 6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5m16 5h-5a2 2 0 0 0 0 4h5"/><path d="M16 14h.1"/></>,
  announcement: <><path className="glyph-fill" d="m4 9 7-1 8-4v16l-8-4-7-1z"/><path d="M4 9h5l10-5v16L9 15H4a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2Zm5 6 2 6H7l-2-6m4-6v6m13-6v6"/></>,
  settings: <><path className="glyph-fill" d="M4 4h16v16H4z"/><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2.6" fill="var(--glyph-cutout,#fcfafb)"/><circle cx="16" cy="12" r="2.6" fill="var(--glyph-cutout,#fcfafb)"/><circle cx="10" cy="18" r="2.6" fill="var(--glyph-cutout,#fcfafb)"/></>,
  help: <><circle className="glyph-fill" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .5-1 1.1-1 2.2m0 3h.01"/></>,
  teach: <><path className="glyph-fill" d="m2 9 10-5 10 5-10 5z"/><path d="m2 9 10-5 10 5-10 5zM6 11v5c4 3 8 3 12 0v-5m4-2v7"/></>,
  "rail-close": <><rect x="3" y="4" width="18" height="16" rx="3"/><path className="glyph-fill" d="M3 4h5v16H3z"/><path d="M8 4v16m8-11-3 3 3 3"/></>,
  "rail-open": <><rect x="3" y="4" width="18" height="16" rx="3"/><path className="glyph-fill" d="M3 4h5v16H3z"/><path d="M8 4v16m5-11 3 3-3 3"/></>,
  search: <><circle className="glyph-fill" cx="10.5" cy="10.5" r="6.5"/><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 5.1 5.1M7.7 10.5a2.8 2.8 0 0 1 2.8-2.8"/></>,
  bell: <><path className="glyph-fill" d="M6 10a6 6 0 0 1 12 0v5l2 2H4l2-2z"/><path d="M6 10a6 6 0 0 1 12 0v5l2 2H4l2-2zM9.5 20a2.5 2.5 0 0 0 5 0"/></>,
};

export function AcademyIcon({ name, size = 22 }: { name: Glyph; size?: number }) {
  return <svg className="academy-glyph" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{marks[name]}</svg>;
}

// Every usage maps to the same visual language while retaining familiar semantics.
function glyph(name: Glyph) {
  return function Symbol({ size }: { size?: number; strokeWidth?: number; "aria-hidden"?: boolean | "true" | "false" }) {
    return <AcademyIcon name={name} size={size}/>;
  };
}
export const LayoutGrid = glyph("home"), BookOpen = glyph("learning"), Video = glyph("live"),
  ClipboardCheck = glyph("assignment"), ListChecks = glyph("assessment"), CalendarDays = glyph("calendar"),
  FolderOpen = glyph("library"), LibraryBig = glyph("library"), Award = glyph("certificate"), UsersRound = glyph("people"),
  ShieldCheck = glyph("shield"), ChartNoAxesCombined = glyph("chart"), Wallet = glyph("wallet"),
  Megaphone = glyph("announcement"), Settings = glyph("settings"), CircleHelp = glyph("help"),
  GraduationCap = glyph("teach"), PanelLeftClose = glyph("rail-close"), PanelLeftOpen = glyph("rail-open"),
  Search = glyph("search"), Bell = glyph("bell");
