"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell, BookOpen, CalendarDays, CircleHelp, ClipboardCheck,
  FolderOpen, GraduationCap, LayoutGrid, Search, Settings, ShieldCheck, UsersRound, Award, Video, Megaphone, ListChecks, Wallet, ChartNoAxesCombined, LibraryBig, PanelLeftClose, PanelLeftOpen,
} from "./academy-icons";
import { ArrowUpRight, ChevronDown, ChevronRight, CornerDownLeft, Menu, X } from "lucide-react";
import { signOut } from "@/features/auth/actions";
import { hasRole } from "@/features/auth/policy";
import { usePreviewPreferences } from "@/features/preview/preferences";
import { academyWebsite } from "@/features/preview/data";
import { Brand } from "./branding";
import { Dialog } from "./dialog";
import { EmptyState, Status } from "./ui";

const studentLinks = [
  { title: "Home", url: "/student", icon: LayoutGrid },
  { title: "My learning", url: "/student/courses", icon: BookOpen },
  { title: "Live classes", url: "/student/live", icon: Video },
  { title: "Assignments", url: "/student?view=assignments", icon: ClipboardCheck },
  { title: "Assessments", url: "/student?view=assessments", icon: ListChecks },
  { title: "Calendar", url: "/student/calendar", icon: CalendarDays },
  { title: "Resources", url: "/student/resources", icon: FolderOpen },
  { title: "Certificates", url: "/student?view=certificates", icon: Award },
];
const staffLinks = [
  { title: "Instructor", url: "/instructor", icon: UsersRound },
  { title: "Administration", url: "/admin", icon: ShieldCheck },
];
const searchItems = [
  ...studentLinks,
  { title: "Overview", url: "/student" },
  ...staffLinks,
  { title: "Data ownership and stewardship", url: "/learn/data-ownership" },
  { title: "Programme checkout", url: "/checkout" },
  { title: "Account settings", url: "/settings" },
  { title: "Sign-in preview", url: "/sign-in" },
];


const adminGroups = [
  { title: "Overview", links: [{title:"Dashboard",url:"/admin",icon:LayoutGrid},{title:"Course performance",url:"/admin?section=performance",icon:ChartNoAxesCombined}] },
  { title: "Academics", links: [{title:"Programmes",url:"/admin?section=programmes",icon:BookOpen},{title:"Curriculum",url:"/curriculum",icon:LibraryBig},{title:"Cohorts",url:"/admin?section=cohorts",icon:UsersRound},{title:"Assessments",url:"/admin?section=assessments",icon:ListChecks},{title:"Assignments",url:"/admin?section=assignments",icon:ClipboardCheck},{title:"Video library",url:"/admin?section=videos",icon:Video},{title:"Resources",url:"/admin?section=resources",icon:FolderOpen}] },
  { title: "People", links: [{title:"Students",url:"/admin?section=students",icon:UsersRound},{title:"Instructors",url:"/admin?section=instructors",icon:GraduationCap},{title:"Enrolments",url:"/admin?section=enrolments",icon:ListChecks},{title:"Account actions",url:"/admin?section=accounts",icon:ShieldCheck}] },
  { title: "Commerce",links:[{title:"Payments",url:"/admin/payments",icon:Wallet},{title:"Payment records",url:"/admin?section=payments",icon:Wallet}]},
  { title: "System",links:[{title:"Communications",url:"/admin/communications",icon:Megaphone},{title:"Certificates",url:"/admin?section=certificates",icon:Award},{title:"Platform settings",url:"/admin?section=settings",icon:Settings},{title:"Audit log",url:"/admin?section=audit",icon:ShieldCheck},{title:"Privacy requests",url:"/admin/privacy",icon:ShieldCheck}]}
];
const teachingLinks = [
  {title:"Teaching home",url:"/instructor",icon:LayoutGrid},
  {title:"Learner roster",url:"/instructor?view=roster",icon:UsersRound},
  {title:"Assignment grading",url:"/instructor?view=grading",icon:ClipboardCheck},
  {title:"Assessment marking",url:"/instructor?view=marking",icon:ListChecks},
  {title:"Curriculum editor",url:"/curriculum",icon:LibraryBig},
];

type Account = { displayName: string; roles: string[]; unread: number; notifications: { id: string; message: string }[] };

export function Workspace({ children, account }: { children: ReactNode; account?: Account }) {
  const path = usePathname();
  const params = useSearchParams();
  const [collapsed, setCollapsed] = useState(false);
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

  const canAdmin = !account || hasRole(account.roles, "admin");
  const canTeach = !account || hasRole(account.roles, "instructor");
  const personal = path.startsWith("/settings") || path === "/notifications";
  const isAdmin = path.startsWith("/admin") || (path === "/curriculum" && canAdmin) || (personal && !!account && canAdmin && !hasRole(account.roles,"student"));
  const isTeaching = path.startsWith("/instructor") || (path === "/curriculum" && !canAdmin) || (personal && !!account && !canAdmin && canTeach && !hasRole(account.roles,"student"));
  const classroom = path.startsWith("/learn/");
  const roleGroups = account && isAdmin ? adminGroups.map(group=>({...group,links:group.links.filter(link=>account.roles.includes("super_admin") || !["Platform settings","Audit log","Privacy requests"].includes(link.title))}))
    : account && isTeaching ? [{title:"Teaching",links:teachingLinks}]
    : !account && isAdmin ? [{title:"Operations",links:[{title:"Administration",url:"/admin",icon:LayoutGrid}]}]
    : !account && isTeaching ? [{title:"Teaching",links:[{title:"Instructor workspace",url:"/instructor",icon:LayoutGrid}]}]
    : [{title:"Learning",links:studentLinks.slice(0,3)}, {title:"Coursework",links:studentLinks.slice(3)}];
  const scopedStaff = staffLinks.filter(link => link.url === "/admin" ? canAdmin : canTeach);
  const isCurrent = (url: string) => {
    const [base, query] = url.split("?");
    if (url.includes("#")) return false;
    if (base !== path) return base === "/student/courses" && classroom;
    const values = new URLSearchParams(query);
    if (base === "/admin" || base === "/student" || base === "/instructor") {
      const key = base === "/admin" ? "section" : "view";
      return (values.get(key) ?? "") === (params.get(key) ?? "");
    }
    return true;
  };
  const scopedSearch = account ? [...roleGroups.flatMap(group=>group.links), ...scopedStaff, { title: "Account settings", url: "/settings" }, ...(!isAdmin && !isTeaching ? [{title:"Announcements",url:"/student?view=announcements"}] : [])] : searchItems;
  const matches = scopedSearch.filter((item) => item.title.toLowerCase().includes(search.trim().toLowerCase()));
  const activePage = roleGroups.flatMap(group => group.links).find(link => isCurrent(link.url))?.title
    ?? (personal ? path === "/notifications" ? "Notifications" : "Settings" : undefined);
  const locationLabel = activePage && activePage !== "Home" && activePage !== surface ? activePage : null;
  const pageKey = path + (params.get("view") ?? "") + (params.get("section") ?? "");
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

  return <div className={`workspace ${classroom ? "workspace--classroom" : ""} ${collapsed ? "workspace--collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {sidebar && <button className="mobile-scrim" aria-hidden="true" tabIndex={-1} onClick={closeNavigation} />}
    <aside id="workspace-navigation" className={`sidebar ${sidebar ? "sidebar--open" : ""}`}>
      <div className="sidebar-brand">
        <Brand href={isAdmin ? "/admin" : isTeaching ? "/instructor" : "/student"} />
        <button type="button" className="icon-button rail-collapse" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}</button>
        <button ref={closeNavigationTrigger} type="button" className="icon-button mobile-nav-close" aria-label="Close navigation" onClick={closeNavigation}><X size={21} /></button>
      </div>
      <nav aria-label="Workspace navigation">
        {roleGroups.map(group=><div className="nav-group" key={group.title}><p className="nav-label">{group.title}</p>
          {group.links.map(({title,url,icon:Icon})=><Link key={url} title={title} href={url.startsWith("/instructor?view=")&&path==="/instructor" ? url+["cohort","course"].map(key=>params.get(key)?"&"+key+"="+encodeURIComponent(params.get(key)!):"").join(""):url} aria-current={isCurrent(url)?"page":undefined} onClick={()=>setSidebar(false)}>
            <Icon size={22}/><span>{title}</span>
          </Link>)}</div>)}
        {!!scopedStaff.length && <div className="nav-group"><p className="nav-label">{account ? "Workspaces" : "Staff preview"}</p>
          {scopedStaff.filter(link=>!isAdmin || link.url!="/admin").filter(link=>!isTeaching || link.url!="/instructor").map(({title,url,icon:Icon})=><Link key={url} title={title} href={url} onClick={()=>setSidebar(false)}><Icon size={22}/><span>{title}</span></Link>)}
          {account && (isAdmin || isTeaching) && hasRole(account.roles,"student") && <Link href="/student" title="Student workspace" onClick={()=>setSidebar(false)}><GraduationCap size={18}/><span>Student workspace</span></Link>}
          {(!account && (isAdmin || isTeaching)) && <Link href="/student" title="Student workspace" onClick={()=>setSidebar(false)}><GraduationCap size={18}/><span>Student workspace</span></Link>}
        </div>}
      </nav>
      <div className="sidebar-bottom">
        <nav aria-label="Account and help">
          {!isAdmin && !isTeaching && <Link title="Announcements" href="/student?view=announcements" onClick={()=>setSidebar(false)} aria-current={isCurrent("/student?view=announcements")?"page":undefined}><Megaphone size={18}/><span>Announcements</span></Link>}
          {!isAdmin && !isTeaching && <Link title="Payment history" href="/student?view=payments" onClick={()=>setSidebar(false)} aria-current={isCurrent("/student?view=payments")?"page":undefined}><Wallet size={18}/><span>Payment history</span></Link>}
          <Link title="Account settings" href="/settings" aria-current={isCurrent("/settings") ? "page" : undefined} onClick={() => setSidebar(false)}><Settings size={18} aria-hidden="true" /><span>Settings</span></Link>
          <a href={academyWebsite} title="Academy website"><CircleHelp size={18} aria-hidden="true" /><span>Academy website</span></a>
        </nav>
        {!account && <div className="rail-foot"><span className="preview-dot" />Design preview</div>}
      </div>
    </aside>
    <div className="workspace-body" inert={sidebar}>
      <header className="topbar">
        <div className="topbar-location">
          <button ref={navigationTrigger} className="icon-button mobile-toggle" aria-label="Toggle navigation" aria-controls="workspace-navigation" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><Menu size={23} /></button>
          <span className="topbar-icon"><GraduationCap size={19} strokeWidth={1.7} aria-hidden="true" /></span><span className="workspace-location-label">{surface}{!account && <small className="mobile-preview-label">Design preview</small>}</span>{locationLabel && <span className="location-crumb"><ChevronRight size={14} aria-hidden="true"/><span>{locationLabel}</span></span>}
        </div>
        <div className="topbar-actions">
          <Dialog title="Find in Academy" shortcut="k" onOpen={()=>setSearch("")} className="command-palette" trigger={(open) => <button className="topbar-search" aria-keyshortcuts="Control+K Meta+K" onClick={() => { setSearch(""); open(); }}><Search size={20} /><span className="search-label">Search workspace</span><kbd aria-hidden="true">Ctrl K</kbd></button>}>
            {(close) => <>
              <div className="command-input"><Search size={22}/><input className="search-input" data-dialog-focus aria-label="Search pages and lessons" placeholder="Where would you like to go?" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
                if (event.key === "ArrowDown") { event.preventDefault(); event.currentTarget.closest("dialog")?.querySelector<HTMLAnchorElement>(".search-results a")?.focus(); }
                if (event.key === "Enter" && matches.length === 1) { event.preventDefault(); event.currentTarget.closest("dialog")?.querySelector<HTMLAnchorElement>(".search-results a")?.click(); }
              }}/></div>
              <div className="command-caption">{search.trim() ? "Search results" : "Quick navigation"}</div>
              <div className="search-results" onKeyDown={(event) => {
                const options = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a")];
                const index = options.indexOf(document.activeElement as HTMLAnchorElement);
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  const next = index + (event.key === "ArrowDown" ? 1 : -1);
                  if (next < 0) event.currentTarget.closest("dialog")?.querySelector<HTMLInputElement>("input")?.focus();
                  else options[Math.min(next, options.length - 1)]?.focus();
                }
              }}>{matches.length ? matches.map((item) =>
                <Link key={item.title+item.url} href={item.url} onClick={close}><span className="command-symbol">{"icon" in item && typeof item.icon === "function" ? <item.icon size={20}/> : <ArrowUpRight size={18}/>}</span><span>{item.title}</span><CornerDownLeft className="command-enter" size={15} aria-hidden="true"/></Link>,
              ) : <EmptyState title="No matching pages" />}</div><div className="command-footer"><span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span><span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></div>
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
      <main id="main-content" tabIndex={-1} className="workspace-main" key={pageKey}>{children}</main>
    </div>
  </div>;
}
