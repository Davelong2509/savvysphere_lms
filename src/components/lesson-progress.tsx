"use client";

import { useActionState, useRef } from "react";
import { FormFeedback } from "./auth-forms";
import { Button } from "./ui";
import { saveProgress } from "@/features/curriculum/actions";

export function LessonProgress({ lesson, enrolment, position, completed, hasMedia }: {
  lesson: string; enrolment?: string; position: number; completed: boolean; hasMedia: boolean;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [result, action, pending] = useActionState(async (_previous: Awaited<ReturnType<typeof saveProgress>>, fields: FormData) => {
    if (player.current) fields.set("seconds", String(Math.floor(player.current.currentTime)));
    return saveProgress({}, fields);
  }, {});

  return <div className="content-flow">
    {hasMedia && <div className="video-wrap"><video ref={player} controls controlsList="nodownload" playsInline preload="metadata"
      src={`/api/curriculum-assets/media/${lesson}`}
      aria-label="Lesson video"
      onLoadedMetadata={(event) => {
        if (position > 0 && position < event.currentTarget.duration) event.currentTarget.currentTime = position;
      }} /></div>}
    {enrolment && <form action={action} className="editor-row">
      <input type="hidden" name="lesson" value={lesson} /><input type="hidden" name="enrolment" value={enrolment} />
      <Button type="submit" name="completed" value="false" tone="secondary" disabled={pending}>{hasMedia ? "Save position" : "Save for later"}</Button>
      {!completed && <Button type="submit" name="completed" value="true" disabled={pending}>Mark lesson complete</Button>}
      <FormFeedback result={result} />
    </form>}
  </div>;
}
