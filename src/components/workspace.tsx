"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell, BookOpen, CalendarDays, ChevronDown, CircleHelp, ClipboardCheck,
  FolderOpen, GraduationCap, LayoutGrid, Menu, Search, Settings, ShieldCheck, UsersRound, X,
} from "lucide-react";
import { signOut } from "@/features/auth/actions";
import { hasRole } from "@/features/auth/policy";
import { usePreviewPreferences } from "@/features/preview/preferences";
import { academyWebsite } from "@/features/preview/data";
import { Brand } from "./branding";
import { Dialog } from "./dialog";
import { EmptyState, Status } from "./ui";

const studentLinks = [
  { title: "Overview", url: "/student", icon: LayoutGrid },
  { title: "My learning", url: "/student/courses", icon: BookOpen },
  { title: "Schedule", url: "/student/calendar", icon: CalendarDays },
  { title: "Resources", url: "/student/resources", icon: FolderOpen },
];
const staffLinks = [
  { title: "Instructor", url: "/instructor", icon: UsersRound },
  { title: "Administration", url: "/admin", icon: ShieldCheck },
];
const searchItems = [
  ...studentLinks,
  ...staffLinks,
  { title: "Data ownership and stewardship", url: "/learn/data-ownership" },
  { title: "Programme checkout", url: "/checkout" },
  { title: "Account settings", url: "/settings" },
  { title: "Sign-in preview", url: "/sign-in" },
];

type Account = { displayName: string; roles: string[]; unread: number; notifications: { id: string; message: string }[] };

export function Workspace({ children, account }: { children: ReactNode; account?: Account }) {
  const path = usePathname();
  const { name } = usePreviewPreferences();
  const initials = (account?.displayName ?? name).split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const [sidebar, setSidebar] = useState(false);
  const [search, setSearch] = useState("");
  const profileMenu = useRef<HTMLDetailsElement>(null);
  const navigationTrigger = useRef<HTMLButtonElement>(null);
  const closeNavigationTrigger = useRef<HTMLButtonElement>(null);

  function closeNavigation() {
    setSidebar(false);
    requestAnimationFrame(() => navigationTrigger.current?.focus());
  }

  useEffect(() => {
    if (!sidebar) return;
    closeNavigationTrigger.current?.focus();
    const desktop = window.matchMedia("(min-width: 801px)");
    const resetDesktop = () => { if (desktop.matches) setSidebar(false); };
    desktop.addEventListener("change", resetDesktop);
    return () => desktop.removeEventListener("change", resetDesktop);
  }, [sidebar]);
  const surface = path.startsWith("/admin") ? "Administration" :
    path.startsWith("/instructor") ? "Instructor workspace" :
    path.startsWith("/learn") ? "Course room" :
    path === "/settings" ? "Account settings" : "Student workspace";

  const isCurrent = (url: string) => path === url || (url === "/student/courses" && path.startsWith("/learn/"));
  const scopedStaff = staffLinks.filter((link) => !account || hasRole(account.roles, link.url === "/admin" ? "admin" : "instructor"));
  const curriculumLink = scopedStaff.length && account ? [{ title: "Curriculum editor", url: "/curriculum", icon: ClipboardCheck }] : [];
  const scopedSearch = account ? [...studentLinks, ...scopedStaff, ...curriculumLink, { title: "Account settings", url: "/settings" }] : searchItems;
  const matches = scopedSearch.filter((item) => item.title.toLowerCase().includes(search.trim().toLowerCase()));

  useEffect(() => {
    function closeProfile(event: PointerEvent) {
      if (!profileMenu.current?.contains(event.target as Node)) profileMenu.current?.removeAttribute("open");
    }
    function closeMenus(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (profileMenu.current?.open) {
        profileMenu.current.open = false;
        profileMenu.current.querySelector("summary")?.focus();
      } else if (sidebar) {
        closeNavigation();
      }
    }
    document.addEventListener("pointerdown", closeProfile);
    document.addEventListener("keydown", closeMenus);
    return () => {
      document.removeEventListener("pointerdown", closeProfile);
      document.removeEventListener("keydown", closeMenus);
    };
  }, [sidebar]);

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    {sidebar && <button className="mobile-scrim" aria-hidden="true" tabIndex={-1} onClick={closeNavigation} />}
    <aside id="workspace-navigation" className={`sidebar ${sidebar ? "sidebar--open" : ""}`}>
      <div className="sidebar-brand">
        <Brand />
        <button ref={closeNavigationTrigger} type="button" className="icon-button mobile-nav-close" aria-label="Close navigation" onClick={closeNavigation}><X size={21} /></button>
      </div>
      <nav aria-label="Workspace navigation">
        <p className="nav-label">Learning</p>
        {studentLinks.map(({ title, url, icon: Icon }) => <Link key={url} href={url} aria-current={isCurrent(url) ? "page" : undefined} onClick={() => setSidebar(false)}>
          <Icon size={18} strokeWidth={1.7} aria-hidden="true" />{title}
        </Link>)}
        {scopedStaff.length > 0 && <p className="nav-label nav-label--section">{account ? "Staff workspace" : "Staff preview"}</p>}
        {[...scopedStaff, ...curriculumLink].map(({ title, url, icon: Icon }) => <Link key={url} href={url} aria-current={isCurrent(url) ? "page" : undefined} onClick={() => setSidebar(false)}>
          <Icon size={18} strokeWidth={1.7} aria-hidden="true" />{title}
        </Link>)}
      </nav>
      <div className="sidebar-bottom">
        <nav aria-label="Account and help">
          <Link href="/settings" aria-current={isCurrent("/settings") ? "page" : undefined} onClick={() => setSidebar(false)}><Settings size={18} aria-hidden="true" />Settings</Link>
          <a href={academyWebsite}><CircleHelp size={18} aria-hidden="true" />Academy website</a>
        </nav>
        {!account && <div className="rail-foot"><span className="preview-dot" />Design preview</div>}
      </div>
    </aside>
    <div className="workspace-body" inert={sidebar}>
      <header className="topbar">
        <div className="topbar-location">
          <button ref={navigationTrigger} className="icon-button mobile-toggle" aria-label="Toggle navigation" aria-controls="workspace-navigation" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><Menu size={23} /></button>
          <span className="topbar-icon"><GraduationCap size={19} strokeWidth={1.7} aria-hidden="true" /></span><span>{surface}{!account && <small className="mobile-preview-label">Design preview</small>}</span>
        </div>
        <div className="topbar-actions">
          <Dialog title="Find in Academy" trigger={(open) => <button className="topbar-search" aria-label="Search workspace" onClick={() => { setSearch(""); open(); }}><Search size={18} /><span>Search workspace</span></button>}>
            {(close) => <>
              <input className="search-input" aria-label="Search pages and lessons" placeholder="Search pages and lessons" value={search} onChange={(event) => setSearch(event.target.value)} />
              <div className="search-results">{matches.length ? matches.map((item) =>
                <Link key={item.url} href={item.url} onClick={close}>{item.title}</Link>,
              ) : <EmptyState title="No matching pages" />}</div>
            </>}
          </Dialog>
          {account ? <Link href="/notifications" className="icon-button bell" aria-label={`Notifications, ${account.unread} unread`}>
            <Bell size={20} aria-hidden="true" />{account.unread > 0 && <span className="notification-count" aria-hidden="true">{account.unread>99 ? "99+" : account.unread}</span>}
          </Link> : <Dialog title="Notifications" trigger={(open) => <button className="icon-button bell" aria-label="Open notifications" onClick={open}><Bell size={20} strokeWidth={1.7} /></button>}>
            {() => <div className="notification-row"><div className="tile-icon"><ClipboardCheck size={20} /></div><div><strong>Ownership worksheet</strong><p>Preview assignment due 14 December at 17:00 GMT.</p></div></div>}
          </Dialog>}
          <details className="profile-menu" ref={profileMenu}>
            <summary aria-label={`${initials} account menu`}><span className="avatar">{initials}</span><ChevronDown size={14} /></summary>
            <div className="profile-options">{!account && <Status tone="plum">Preview account</Status>}
              <Link href="/settings" onClick={() => profileMenu.current?.removeAttribute("open")}>Account settings</Link>
              {account ? <form action={signOut}><button type="submit" className="profile-sign-out">Sign out</button></form> : <>
                <Link href="/sign-in" onClick={() => profileMenu.current?.removeAttribute("open")}>Sign-in preview</Link>
                <Link href="/checkout" onClick={() => profileMenu.current?.removeAttribute("open")}>Checkout preview</Link>
              </>}
            </div>
          </details>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="workspace-main" key={path}>{children}</main>
    </div>
  </div>;
}
