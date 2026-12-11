import Image from "next/image";
import type { ReactNode } from "react";

type ArtworkTheme = "sql" | "analytics" | "quality" | "general";
const illustrations: Record<ArtworkTheme, ReactNode> = {
  general: <>
    <path d="m130 37 48 24-48 24-48-24z" fill="#d5a8d1" fillOpacity=".25"/>
    <path d="M82 61v45l48 26 48-26V61M130 85v47" fill="#b48cac" fillOpacity=".13"/>
    <path d="m46 102 24-13 24 13-24 13zM46 102v26l24 13 24-13v-26m-24 13v26M166 102l24-13 24 13-24 13zM166 102v26l24 13 24-13v-26m-24 13v26" fill="#e9cbe5" fillOpacity=".12"/>
    <path d="m70 89 27-15m66 0 27 15m-60 43v13m-60-4 60 27 60-27" strokeDasharray="3 5"/>
    <circle cx="130" cy="168" r="3.5" fill="#f1d1ed"/>
    <path d="m108 63 22-11 22 11-22 11z" strokeOpacity=".8"/>
  </>,
  sql: <>
    {[32,66,100].map((y,i)=><g key={y}><path d={`M78 ${y+13}v24c0 15 104 15 104 0v-24`} fill="#d9c8d6" fillOpacity={.1+i*.035}/><ellipse cx="130" cy={y+13} rx="52" ry="15" fill="#ac8fae" fillOpacity=".25"/><path d={`M78 ${y+28}c0 15 104 15 104 0`} strokeOpacity=".4"/><circle cx="168" cy={y+26} r="2.2" fill="#e6c7e0"/></g>)}
    <path d="M50 54v79m160-79v79M50 93h28m104 0h28" strokeDasharray="4 5"/><circle cx="50" cy="93" r="3"/><circle cx="210" cy="93" r="3"/>
  </>,
  analytics: <>
    <path d="m50 132 72 38 94-42-72-40z" fill="#eacbe5" fillOpacity=".1"/>
    {[{x:78,y:91,h:34},{x:114,y:60,h:80},{x:150,y:29,h:125}].map(({x,y,h})=><g key={x}><path d={`M${x} ${y}l24-12 22 12-24 12z`} fill="#e9b8e0" fillOpacity=".42"/><path d={`M${x} ${y}v${h}l22 12v-${h}z`} fill="#bc8db9" fillOpacity=".29"/><path d={`M${x+22} ${y+12}l24-12v${h}l-24 12z`} fill="#e5c2e0" fillOpacity=".12"/></g>)}
    <path d="m57 85 38-32 37 0 56-35" strokeDasharray="4 4"/>
  </>,
  quality: <>
    <path d="m130 24 55 29v40c0 29-21 48-55 69-34-21-55-40-55-69V53z" fill="#d7a7cf" fillOpacity=".14"/>
    <path d="m130 41 39 21v30c0 22-14 38-39 53-25-15-39-31-39-53V62z" fill="#c99ac3" fillOpacity=".15"/>
    <path d="m110 92 14 14 29-33" strokeWidth="4"/>
    <circle cx="130" cy="98" r="72" strokeDasharray="2 7" opacity=".6"/>
    <path d="M37 98h16m154 0h16M130 12v12m0 144v12"/>
  </>,
};

export function CourseArtwork({ title, cover, className = "programme-art" }: { title: string; cover?: string; className?: string }) {
  const name=title.toLowerCase();
  if(cover || /governance/.test(name)) {
    const hero = className === "resume-art";
    const artwork = hero ? "/academy/learning-orbit.webp" : "/academy/course-feature.webp";
    return <div className={className}><Image src={cover ?? artwork} alt="" fill sizes={hero ? "(max-width: 800px) 100vw, 1000px" : "(max-width: 800px) 100vw, 320px"} unoptimized={!!cover}/></div>;
  }
  const theme: ArtworkTheme=/sql|database/.test(name)?"sql":/power bi|analytics/.test(name)?"analytics":/quality/.test(name)?"quality":"general";
  return <div className={`${className} artwork-fallback artwork-${theme}`} aria-hidden="true">
    <span className="artwork-grid"/>
    <svg className="course-illustration" viewBox="0 0 260 190" fill="none" stroke="#e7cfe2" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d="M26 27h14m-7-7v14m187 129h14m-7-7v14" opacity=".45"/>
      <ellipse cx="130" cy="163" rx="88" ry="19" strokeOpacity=".18"/>
      {illustrations[theme]}
    </svg>
  </div>;
}
