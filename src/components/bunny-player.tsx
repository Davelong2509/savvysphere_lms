"use client";

import { useEffect, useRef, useState } from "react";
import { recordVideoPosition, videoPlayback } from "@/features/video/actions";

const origin = "https://player.mediadelivery.net";

export function BunnyPlayer({ lesson, enrolment, position, title }: { lesson: string; enrolment?: string; position: number; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const resume = useRef(position);
  const [source, setSource] = useState("");
  const [message, setMessage] = useState("");
  const [percentage, setPercentage] = useState(0);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!source || !enrolment) return;
    let lastSaved = 0;
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      let payload;
      try { payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
      if (payload?.context !== "player.js") return;
      const send = (method: string, value: string | number, listener?: string) => {
        frame.current?.contentWindow?.postMessage(JSON.stringify({ context: "player.js", version: "0.0.11", method, value, listener }), origin);
      };
      if (payload.event === "ready") {
        if (resume.current > 0) send("setCurrentTime", resume.current);
        for (const name of ["timeupdate", "pause", "ended"]) send("addEventListener", name, `academy-${name}`);
      } else if (["timeupdate", "pause", "ended"].includes(payload.event)) {
        const detail = payload.value;
        if (typeof detail?.seconds === "number" && Number.isFinite(detail.seconds)) resume.current = Math.max(0, Math.floor(detail.seconds));
        if (typeof detail?.duration === "number" && detail.duration > 0) setPercentage(Math.min(100, Math.floor(100 * resume.current / detail.duration)));
        if (payload.event === "ended") setPercentage(100);
        if (payload.event !== "timeupdate" || Date.now() - lastSaved >= 15000) {
          lastSaved = Date.now();
          void recordVideoPosition(lesson, enrolment, resume.current, payload.event === "ended").catch(() => setMessage("Playback position could not be saved."));
        }
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [enrolment, lesson, source]);

  async function open() {
    setPending(true);
    setSource("");
    setMessage("");
    try {
      const authorisation = await videoPlayback(lesson, enrolment);
      if (authorisation) setSource(authorisation.url);
      else setMessage("This video is currently unavailable.");
    } catch {
      setMessage("Video playback could not start.");
    } finally {
      setPending(false);
    }
  }

  return <div className="content-flow">
    <button className="button button--secondary" onClick={open} disabled={pending}>{source ? "Reload secure player" : "Open video player"}</button>
    {message && <p role="status">{message}</p>}
    {source && <iframe ref={frame} src={source} title={title} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin" style={{ width: "100%", aspectRatio: "16 / 9", border: 0 }} />}
    {source && enrolment && <progress aria-label="Video playback position" value={percentage} max={100} />}
  </div>;
}
