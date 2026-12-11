import Link from "next/link";
import { ActionForm } from "@/components/auth-forms";
import { EmptyState, PageTitle, Panel, SectionTitle, Status } from "@/components/ui";
import { previewMode } from "@/features/auth/config";
import { requireIdentity } from "@/features/auth/identity";
import { acknowledgeNotice, updatePreferences } from "@/features/communications/actions";
import { safeActionPath } from "@/features/communications/templates";
import { notFound } from "next/navigation";

export default async function NotificationCentre({ searchParams }: { searchParams: Promise<{ page?: string; filter?: string }> }) {
  if (previewMode()) notFound();
  const { client, id } = await requireIdentity();
  const query = await searchParams;
  const page = Math.min(1000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));
  const unreadOnly = query.filter === "unread";
  const request = client.from("notifications").select("id,kind,message,created_at,read_at,action_path", { count: "exact" })
    .eq("recipient_id", id).order("created_at", { ascending: false }).order("id").range((page-1)*20,page*20-1);
  if (unreadOnly) request.is("read_at", null);
  const [notices, preferences, announcements] = await Promise.all([
    request, client.from("notification_preferences").select("*").eq("user_id", id).maybeSingle(),
    client.from("announcements").select("id,title,body,publishes_at,cohort_id,programme_id").eq("status", "published")
      .lte("publishes_at", new Date().toISOString()).order("publishes_at", { ascending: false }).limit(20),
  ]);
  if (notices.error || preferences.error || announcements.error) throw new Error("Notifications could not be loaded");
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
  const pageLink = (next: number) => `/notifications?page=${next}${unreadOnly ? "&filter=unread" : ""}`;
  return <div className="content-flow dashboard-live">
    <PageTitle title="Notifications" description="Keep track of your Academy updates and announcements." />
    <Panel className="content-panel">
      <SectionTitle title="Inbox"><Link href={unreadOnly ? "/notifications" : "/notifications?filter=unread"} className="text-link">
        {unreadOnly ? "Show all" : "Show unread"}</Link></SectionTitle>
      {!!notices.data.length && <ActionForm action={acknowledgeNotice} label="Mark all as read">
        <input type="hidden" name="target" value="all" /></ActionForm>}
      {notices.data.length ? <ul className="learning-notices">{notices.data.map((notice) => {
        const href = safeActionPath(notice.action_path);
        return <li key={notice.id} className="notification-row">
          <div><small>{notice.kind.replaceAll("_", " ")} · {date.format(new Date(notice.created_at))} (UK time)</small>
            <p>{href && href !== "/notifications" ? <Link className="text-link" href={href}>{notice.message}</Link> : notice.message}</p>
            {!notice.read_at && <Status tone="plum">Unread</Status>}</div>
          {!notice.read_at && <ActionForm action={acknowledgeNotice} label="Mark as read">
            <input type="hidden" name="target" value={notice.id} /></ActionForm>}
        </li>;
      })}</ul> : <EmptyState title="No notifications"><p>Updates will appear here as they arrive.</p></EmptyState>}
      <nav className="actions-row" aria-label="Notification pages">
        {page>1 && <Link className="text-link" href={pageLink(page-1)}>Previous</Link>}
        {page*20<(notices.count ?? 0) && <Link className="text-link" href={pageLink(page+1)}>Next</Link>}
      </nav>
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Announcements" />
      {announcements.data.length ? announcements.data.map((item) => <details className="editor-details" key={item.id}>
        <summary>{item.title}</summary><small>{item.cohort_id ? "Cohort" : item.programme_id ? "Programme" : "Academy"}</small>
        <p className="curriculum-reading">{item.body}</p>
      </details>) : <p>No current announcements.</p>}
    </Panel>
    <Panel className="content-panel"><SectionTitle title="Preferences" />
      <ActionForm action={updatePreferences} label="Save preferences">
        <label><input type="checkbox" name="reminders" defaultChecked={preferences.data?.reminders ?? true} /> Class and assignment reminders</label>
        <label><input type="checkbox" name="announcements" defaultChecked={preferences.data?.announcements ?? true} /> Announcement alerts</label>
        <label><input type="checkbox" name="learning_email" defaultChecked={preferences.data?.learning_email ?? false} /> Email me learning updates</label>
      </ActionForm>
      <p className="muted">Account security and payment messages are handled separately.</p>
    </Panel>
  </div>;
}
