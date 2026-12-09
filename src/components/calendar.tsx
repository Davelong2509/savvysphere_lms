"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { schedule } from "@/features/preview/data";
import { ScheduleItem } from "./preview-interactions";
import { EmptyState, Panel, SectionTitle } from "./ui";

const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const eventDateFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function CalendarView() {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const start = new Date(Date.UTC(2026, 11 + offset, 1));
  const monthValue = start.toISOString().slice(0, 7);
  const lead = (start.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const events = schedule.filter((entry) => selected ? entry.date === selected : entry.date.startsWith(monthValue));

  return <div className="calendar-layout">
    <Panel className="calendar">
      <SectionTitle title={monthFormatter.format(start)}><div className="month-actions">
        <button className="icon-button" aria-label="Previous month" onClick={() => { setOffset(offset - 1); setSelected(null); }}><ChevronLeft size={20} /></button>
        <button className="icon-button" aria-label="Next month" onClick={() => { setOffset(offset + 1); setSelected(null); }}><ChevronRight size={20} /></button>
      </div></SectionTitle>
      <div className="calendar-grid" role="group" aria-label="Select a date">
        {dayLabels.map((day) => <span className="weekday" key={day}>{day}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`blank-${i}`} />)}
        {Array.from({ length: count }, (_, dayIndex) => {
          const day = dayIndex + 1;
          const date = `${monthValue}-${String(day).padStart(2, "0")}`;
          const scheduled = schedule.some((entry) => entry.date === date);
          return <button key={date} type="button" className={scheduled ? "calendar-day has-event" : "calendar-day"}
            aria-label={`${eventDateFormatter.format(new Date(date))}${scheduled ? ", scheduled activity" : ""}`}
            aria-pressed={selected === date} onClick={() => setSelected(selected === date ? null : date)}>{day}</button>;
        })}
      </div>
    </Panel>
    <Panel className="upcoming"><SectionTitle title={selected ? eventDateFormatter.format(new Date(selected)) : "This month"} />
      {events.length ? events.map((event) => <ScheduleItem key={event.id} event={event} />) : <EmptyState title="No scheduled events" />}
    </Panel>
  </div>;
}
