"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, ClipboardCheck, Video } from "lucide-react";
import { EmptyState, Panel, SectionTitle } from "./ui";

export type PlannerEvent = { id: string; title: string; date: string; detail: string; kind: "class" | "assignment" | "assessment"; href?: string };

export function AcademicPlanner({ events, today }: { events: PlannerEvent[]; today: string }) {
  const [cursor,setCursor]=useState(today.slice(0,7));
  const [selected,setSelected]=useState<string|null>(null);
  const [weekStart,setWeekStart]=useState(today);
  const [view,setView]=useState<"month"|"week"|"agenda">("month");
  const first = new Date(cursor+"-01T12:00:00Z");
  const dateLabel=new Intl.DateTimeFormat("en-GB",{dateStyle:"full",timeZone:"UTC"});
  const monthLabel=new Intl.DateTimeFormat("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
  const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const padding=(first.getUTCDay()+6)%7;
  const shiftDate=(value:string,days:number)=>{const date=new Date(value+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
  const weekDays=Array.from({length:7},(_,index)=>shiftDate(weekStart,index));
  const visible=events.filter(event=>selected ? event.date===selected : view==="agenda" ? event.date>=today : view==="week" ? weekDays.includes(event.date) : event.date.startsWith(cursor)).sort((a,b)=>a.date.localeCompare(b.date));
  function move(amount:number){
    setCursor(new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+amount,1)).toISOString().slice(0,7));
    setSelected(null);
  }
  return <div className="academic-planner">
    <div className="planner-toolbar"><div className="segmented-control" aria-label="Calendar display">
      <button type="button" aria-pressed={view==="month"} onClick={()=>{setView("month");setSelected(null);}}>Month</button>
      <button type="button" aria-pressed={view==="week"} onClick={()=>{setView("week");setSelected(null);}}>Week</button>
      <button type="button" aria-pressed={view==="agenda"} onClick={()=>{setView("agenda");setSelected(null);}}>Upcoming</button>
    </div><button type="button" className="button button--secondary" onClick={()=>{setCursor(today.slice(0,7));setSelected(today);setView("month");}}>Today</button></div>
    <div className={view!=="agenda"?"calendar-layout planner-layout":"planner-agenda"}>
      {view==="month" && <Panel className="calendar">
        <SectionTitle title={monthLabel.format(first)}><div className="month-actions"><button type="button" className="icon-button" aria-label="Previous month" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><button type="button" className="icon-button" aria-label="Next month" onClick={()=>move(1)}><ChevronRight size={20}/></button></div></SectionTitle>
        <div className="calendar-grid" role="group" aria-label="Select a date">
          {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=><span className="weekday" key={day}>{day}</span>)}
          {Array.from({length:padding},(_,index)=><span key={index}/>)}
          {Array.from({length:days},(_,index)=>{
            const date=cursor+"-"+String(index+1).padStart(2,"0");
            const count=events.filter(event=>event.date===date).length;
            return <button type="button" key={date} aria-label={dateLabel.format(new Date(date))+(count?`, ${count} activities`:"")} aria-pressed={selected===date} aria-current={date===today?"date":undefined} className={`calendar-day ${count?"has-event":""}`} onClick={()=>setSelected(selected===date?null:date)}>{index+1}{count>0 && <small>{count}</small>}</button>
          })}
        </div>
      </Panel>}
      {view==="week" && <Panel className="calendar"><SectionTitle title="Seven-day schedule"><div className="month-actions"><button type="button" className="icon-button" aria-label="Previous week" onClick={()=>{setWeekStart(shiftDate(weekStart,-7));setSelected(null)}}><ChevronLeft size={20}/></button><button type="button" className="icon-button" aria-label="Next week" onClick={()=>{setWeekStart(shiftDate(weekStart,7));setSelected(null)}}><ChevronRight size={20}/></button></div></SectionTitle>
        <div className="week-list">{weekDays.map(date=><button key={date} type="button" className="week-day" aria-pressed={selected===date} onClick={()=>setSelected(selected===date?null:date)}><strong>{dateLabel.format(new Date(date))}</strong><span>{events.filter(item=>item.date===date).length} activities</span></button>)}</div>
      </Panel>}
      <Panel className="content-panel"><SectionTitle title={selected?dateLabel.format(new Date(selected)):view==="agenda"?"Upcoming activities":view==="week"?"This week":"Activities this month"}/>
        {visible.length ? <ul className="planner-events">{visible.map(event=>{
          const Icon=event.kind==="class"?Video:event.kind==="assignment"?ClipboardCheck:CalendarDays;
          return <li key={event.id}><span className="tile-icon"><Icon size={18}/></span><div><strong>{event.href?<a className="text-link" href={event.href}>{event.title}</a>:event.title}</strong><p>{event.detail}</p><small>{event.kind==="class"?"Live class":event.kind==="assignment"?"Assignment":"Assessment"}</small></div></li>
        })}</ul>:<EmptyState title="No scheduled activities"/>}
      </Panel>
    </div>
  </div>
}
