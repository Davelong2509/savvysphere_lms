"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, PanelRightClose, PanelRightOpen } from "lucide-react";
import { Progress } from "./ui";

export function Classroom({ back, backLabel, course, completed, total, outline, children }: {
  back: string; backLabel: string; course: string; completed?: number; total?: number; outline: ReactNode; children: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return <section className={`classroom ${focused ? "classroom--focus" : ""}`}>
    <header className="classroom-bar">
      <Link href={back} className="classroom-back"><ArrowLeft size={18} aria-hidden="true" />{backLabel}</Link>
      <div className="classroom-course"><strong>{course}</strong>{!!total && <span>{completed ?? 0} / {total} lessons <Progress label="Course completion" value={Math.round((completed ?? 0)*100/total)} /></span>}</div>
      <button type="button" className="button button--secondary focus-control" aria-pressed={focused} onClick={() => setFocused(!focused)}>
        {focused ? <PanelRightOpen size={18} /> : <PanelRightClose size={18} />}{focused ? "Show curriculum" : "Focus mode"}
      </button>
    </header>
    <div className="learning-layout">
      <details className="mobile-outline"><summary>Course outline</summary>{outline}</details>
      <article className="classroom-content content-flow">{children}</article>
      <aside className="desktop-outline" aria-label="Course outline">{outline}</aside>
    </div>
  </section>;
}
