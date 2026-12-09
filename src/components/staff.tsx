"use client";

import { useState } from "react";
import { cohortRows, orderRows } from "@/features/preview/data";
import { ConfirmDialog, Dialog } from "./dialog";
import { Button, DataTable, Panel, SectionTitle, Status } from "./ui";

export function ActivityChart({ label, points }: { label: string; points: readonly { label: string; value: number }[] }) {
  const max = Math.max(...points.map((point) => point.value), 1);
  return <figure className="activity-chart">
    <figcaption>{label}</figcaption>
    <ul>{points.map((point) => <li key={point.label}>
      <span className="chart-value">{point.value}</span>
      <meter min={0} max={max} value={point.value} aria-label={point.label}>{point.value}</meter>
      <span>{point.label}</span>
    </li>)}</ul>
  </figure>;
}

export function InstructorTable() {
  const [cohort, setCohort] = useState("December 2026");
  const rows = cohortRows.filter((row) => cohort === "All cohorts" || row.cohort === cohort);
  return <Panel className="staff-table">
    <div className="staff-table-header"><SectionTitle title="Student work" />
      <div className="field filter-field"><label htmlFor="cohort-filter">Cohort</label><select id="cohort-filter" value={cohort} onChange={(event) => setCohort(event.target.value)}>
        <option>December 2026</option><option>November 2026</option><option>All cohorts</option>
      </select></div>
    </div>
    <DataTable caption="Student work by cohort" columns={["Learner", "Assignment", "Status", "Details"]} rows={rows.map((row) => ({
      key: row.name,
      cells: [row.name, row.work, <Status tone={row.state === "Ready for review" ? "plum" : "neutral"} key="status">{row.state}</Status>,
        <Dialog title={row.work} key="review" trigger={(open) => <Button aria-label={`View ${row.name}'s sample submission`} tone="secondary" onClick={open}>View</Button>}>
          {() => <><p><strong>{row.name}</strong> · {row.cohort}</p><p>Review state: {row.state}. This sample record has no attached student file.</p></>}
        </Dialog>],
    }))} />
  </Panel>;
}

export function AdminTable() {
  const [filter, setFilter] = useState("");
  const [approved, setApproved] = useState(false);
  const rows = orderRows.filter((row) => `${row.name} ${row.reference} ${row.programme}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <Panel className="staff-table">
    <div className="staff-table-header"><SectionTitle title="Orders and access" />
      <div className="field filter-field"><label htmlFor="order-filter">Find an order</label><input id="order-filter" type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Name or reference" /></div>
    </div>
    <DataTable caption="Sample order and access records" columns={["Reference", "Learner", "Payment", "Access", "Action"]} rows={rows.map((row) => {
      const isApproval = row.reference === "DEMO-1042";
      const access = approved && isApproval ? "Active" : row.access;
      return {
        key: row.reference,
        cells: [row.reference, row.name, <Status tone={row.payment === "Paid" ? "positive" : "neutral"} key="payment">{row.payment}</Status>,
          <Status tone={access === "Awaiting approval" ? "plum" : "neutral"} key="access">{access}</Status>,
          isApproval && !approved ?
            <ConfirmDialog key="approval" title="Preview access approval" description="Approve this sample enrolment for this session. No account or payment record will change." confirmLabel="Approve sample" onConfirm={() => setApproved(true)}>Review approval</ConfirmDialog> : <span className="muted" key="none">—</span>],
      };
    })} />
    {approved && <p className="inline-notice" role="status">Sample access was approved for this session.</p>}
  </Panel>;
}
