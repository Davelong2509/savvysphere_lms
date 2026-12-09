"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, FileUp, Video } from "lucide-react";
import { schedule } from "@/features/preview/data";
import { previewTimeZones, updatePreviewPreferences, usePreviewPreferences } from "@/features/preview/preferences";
import { ConfirmDialog, Dialog } from "./dialog";
import { Button, ErrorState, PageTitle, Status } from "./ui";

export function StudentWelcome() {
  const { name } = usePreviewPreferences();
  return <PageTitle eyebrow="Student workspace" title={`Welcome back, ${name.split(/\s+/)[0]}.`} description="Pick up where you left off in your Data Governance Programme.">
    <span className="overview-date"><CalendarDays size={17} aria-hidden="true" /> Tuesday, 8 December 2026</span>
  </PageTitle>;
}

export function ScheduleItem({ event }: { event: (typeof schedule)[number] }) {
  const { zone } = usePreviewPreferences();
  const monthDay = Number(event.date.slice(8));
  const formatter = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone, timeZoneName: "short" });
  const startsAt = new Date(event.startsAt);
  const localTime = event.endsAt ? formatter.formatRange(startsAt, new Date(event.endsAt)) : `Due ${formatter.format(startsAt)}`;
  return <Dialog title={event.title} trigger={(open) => <button className="schedule-row" onClick={open}>
    <span className="date-tile"><span>{event.day}</span><strong>{monthDay}</strong></span>
    <span className="schedule-info"><strong>{event.title}</strong><span>{localTime}</span><span>{event.format}</span></span>
  </button>}>
    {() => <>
      <p className="event-time">{event.day} {monthDay} December · {localTime}</p>
      <p>{event.description}</p>
      {event.format === "Live workshop" && <p className="event-note">{event.joinUrl ? "Join at the scheduled time." : "A meeting link will appear here when the Academy schedules the live session."}</p>}
      <div className="dialog-actions">
        <a className="button button--secondary" href={event.calendarFile} download><CalendarDays size={17} aria-hidden="true" />Add to calendar</a>
        {event.joinUrl && <a className="button button--primary" href={event.joinUrl}><Video size={17} aria-hidden="true" />Join class</a>}
      </div>
    </>}
  </Dialog>;
}

export function AssignmentUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const maxBytes = 25 * 1024 * 1024;

  function choose(candidate: File | null) {
    setError("");
    setSaved("");
    if (candidate && (!/\.(pdf|doc|docx)$/i.test(candidate.name) || candidate.size > maxBytes || candidate.size === 0)) {
      setFile(null);
      setError("Choose a non-empty PDF or Word document up to 25 MB.");
      return;
    }
    setFile(candidate);
  }

  return <div className="assignment-upload">
    <div className="file-control">
      <FileUp size={23} strokeWidth={1.6} aria-hidden="true" />
      <div><label htmlFor="assignment-file">Choose a submission file</label>
        <input id="assignment-file" type="file" accept=".pdf,.doc,.docx" aria-describedby="assignment-file-hint" onChange={(event) => {
          choose(event.target.files?.[0] ?? null);
          event.target.value = "";
        }} />
        <p id="assignment-file-hint">PDF or Word · 25 MB maximum · preview only</p>
      </div>
    </div>
    {error && <ErrorState>{error}</ErrorState>}
    {file && <div className="file-selection"><span>{file.name}</span>
      <ConfirmDialog title="Confirm preview submission" description="This records the filename for this page session. The document stays on your device." confirmLabel="Confirm" onConfirm={() => { setSaved(file.name); setFile(null); }}>Review submission</ConfirmDialog>
    </div>}
    {saved && <p className="inline-notice" role="status"><Status tone="positive">Preview submitted</Status>{saved}</p>}
  </div>;
}

export function SettingsForm() {
  const [status, setStatus] = useState("");
  const { name, zone } = usePreviewPreferences();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const selectedZone = String(data.get("time-zone"));
    if (updatePreviewPreferences(String(data.get("display-name")), selectedZone)) {
      setStatus("Preferences updated for this preview session.");
    } else {
      setStatus("Enter a display name and choose a time zone.");
    }
  }
  return <form className="settings-form" onSubmit={save}>
    <div className="field"><label htmlFor="display-name">Display name</label><input id="display-name" name="display-name" defaultValue={name} required maxLength={120} /></div>
    <div className="field"><label htmlFor="time-zone">Time zone</label><select id="time-zone" name="time-zone" defaultValue={zone}>
      {previewTimeZones.map(([value, city]) => <option value={value} key={value}>{city} ({value})</option>)}
    </select></div>
    <div className="settings-actions"><Button type="submit">Apply preview preferences</Button>{status && <span role="status">{status}</span>}</div>
  </form>;
}
