import Image from "next/image";
import { Blocks, ChartNoAxesCombined, Database, Network, ShieldCheck } from "lucide-react";

export function CourseArtwork({ title, cover, className = "programme-art" }: { title: string; cover?: string; className?: string }) {
  const name=title.toLowerCase();
  if(cover || /governance/.test(name)) {
    const hero = className === "resume-art";
    const artwork = hero ? "/academy/learning-orbit.webp" : "/academy/course-feature.webp";
    return <div className={className}><Image src={cover ?? artwork} alt="" fill sizes={hero ? "(max-width: 800px) 100vw, 1000px" : "(max-width: 800px) 100vw, 320px"} unoptimized={!!cover}/></div>;
  }
  const theme=/sql|database/.test(name)?"sql":/power bi|analytics/.test(name)?"analytics":/quality/.test(name)?"quality":"general";
  const Icon=theme==="sql"?Database:theme==="analytics"?ChartNoAxesCombined:theme==="quality"?ShieldCheck:Network;
  return <div className={`${className} artwork-fallback artwork-${theme}`} aria-hidden="true">
    <span className="artwork-grid"/><span className="artwork-shape"/><Icon size={64} strokeWidth={1.1}/><Blocks className="artwork-corner" size={26} strokeWidth={1.3}/>
  </div>;
}
