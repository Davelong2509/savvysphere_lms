"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { prepareCurriculumUpload, saveCurriculum } from "@/features/curriculum/actions";
import { filePolicies, type UploadKind } from "@/features/curriculum/files";
import type { FormResult } from "@/features/auth/actions";
import { ActionForm, FormFeedback } from "./auth-forms";
import { Button } from "./ui";

type OrderedItem = { id: string; title: string };

export function CurriculumOrder({ area, parent, initial }: { area: string; parent: string; initial: OrderedItem[] }) {
  const [items, setItems] = useState(initial);
  const [dragging, setDragging] = useState<string | null>(null);
  const dirty = items.some((item, position) => item.id !== initial[position]?.id);

  function move(id: string, index: number) {
    setItems((current) => {
      const from = current.findIndex((item) => item.id === id);
      if (from < 0 || index === from || index < 0 || index >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(index, 0, item);
      return next;
    });
  }
  if (!items.length) return null;
  return <div className="content-flow">
    <ol className="editor-order" aria-label="Curriculum order">
      {items.map((item, index) => (
        <li key={item.id} draggable={items.length > 1} onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
          setDragging(item.id);
        }} onDragEnd={() => setDragging(null)} onDragOver={(event) => {
          if (dragging) event.preventDefault();
        }} onDrop={(event) => {
          event.preventDefault();
          if (dragging) move(dragging, index);
          setDragging(null);
        }}>
          <GripVertical size={18} aria-hidden="true" /><span>{item.title}</span>
          <button type="button" className="icon-button" disabled={index === 0} aria-label={`Move ${item.title} up`} onClick={() => move(item.id, index - 1)}><ArrowUp size={16} /></button>
          <button type="button" className="icon-button" disabled={index === items.length - 1} aria-label={`Move ${item.title} down`} onClick={() => move(item.id, index + 1)}><ArrowDown size={16} /></button>
        </li>
      ))}
    </ol>
    {dirty && <ActionForm action={saveCurriculum} label="Save order">
      <input type="hidden" name="operation" value="reorder" /><input type="hidden" name="area" value={area} />
      <input type="hidden" name="parent" value={parent} /><input type="hidden" name="order" value={JSON.stringify(items.map((item) => item.id))} />
    </ActionForm>}
  </div>;
}

export function CurriculumUpload({ kind, parent, label }: { kind: UploadKind; parent: string; label: string }) {
  const [result, setResult] = useState<FormResult>({});
  const [busy, setBusy] = useState(false);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setResult({ error: "Choose a file." });
      return;
    }
    setBusy(true);
    setResult({});
    try {
      const ticket = await prepareCurriculumUpload(kind, parent, file.type, file.size, file.name);
      if ("error" in ticket) { setResult({ error: ticket.error }); return; }
      const supabase = createClient(ticket.url, ticket.key, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error } = await supabase.storage.from(ticket.bucket).uploadToSignedUrl(ticket.path, ticket.token, file, { contentType: ticket.mime });
      if (error) { setResult({ error: "Storage did not accept the upload. Check file and project limits." }); return; }
      data.delete("file");
      data.set("object_key", ticket.path);
      data.set("operation", kind);
      data.set("parent", parent);
      const saved = await saveCurriculum({}, data);
      setResult(saved);
      if (!saved.error) form.reset();
    } catch {
      setResult({ error: "The upload could not finish." });
    } finally { setBusy(false); }
  }

  const policy = filePolicies[kind];
  return <form className="settings-form" onSubmit={upload}>
    <label className="field"><span>{label}</span><input name="file" type="file" accept={kind === "resource" ? Object.values(policy.formats).map((suffix) => `.${suffix}`).join(",") : Object.keys(policy.formats).join(",")} required /></label>
    {kind === "resource" && <>
      <label className="field"><span>Resource title</span><input name="title" required maxLength={200} /></label>
      <label className="field"><span>Status</span><select name="status"><option value="draft">Draft</option><option value="published">Published</option></select></label>
    </>}
    <Button type="submit" disabled={busy}>{busy ? "Uploading" : "Upload and save"}</Button>
    <FormFeedback result={result} />
  </form>;
}
