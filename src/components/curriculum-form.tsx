import type { ReactNode } from "react";
import { saveCurriculum } from "@/features/curriculum/actions";
import { ActionForm } from "./auth-forms";

export type Option = readonly [value: string, label: string];

export function EditForm({ operation, id, parent, related, options, children, label = "Save changes" }: {
  operation: string; id?: string; parent?: string; related?: string; options?: Record<string, string>;
  children?: ReactNode; label?: string;
}) {
  return <ActionForm action={saveCurriculum} label={label}>
    <input type="hidden" name="operation" value={operation} />
    {id && <input type="hidden" name="id" value={id} />}
    {parent && <input type="hidden" name="parent" value={parent} />}
    {related && <input type="hidden" name="related" value={related} />}
    {Object.entries(options ?? {}).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
    {children}
  </ActionForm>;
}

export function EditorInput({ name, label, value, type = "text", required = false, min, max }: {
  name: string; label: string; value?: string | number | null; type?: string; required?: boolean;
  min?: number; max?: number;
}) {
  const initial = value && type === "datetime-local" ? new Date(value).toISOString().slice(0, 16) : value;
  return <label className="field"><span>{label}</span><input name={name} type={type} defaultValue={initial ?? undefined} required={required} min={min} max={max}
    {...(name === "slug" ? { pattern: "[a-z0-9]+(-[a-z0-9]+)*" } : {})} /></label>;
}

export function EditorText({ name, label, value, required = false }: { name: string; label: string; value?: string | null; required?: boolean }) {
  return <label className="field"><span>{label}</span><textarea name={name} rows={4} defaultValue={value ?? undefined} required={required} /></label>;
}

export function EditorSelect({ name, label, choices, value, placeholder, required }: {
  name: string; label: string; choices: readonly Option[]; value?: string | null; placeholder?: string; required?: boolean;
}) {
  return <label className="field"><span>{label}</span><select name={name} defaultValue={value ?? ""} required={required}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {choices.map(([id, title]) => <option value={id} key={id}>{title}</option>)}
  </select></label>;
}

export function Publication({ value = "draft" }: { value?: string }) {
  return <EditorSelect name="status" label="Publication status" value={value}
    choices={[["draft","Draft / unpublished"],["published","Published"],["archived","Archived"]]} />;
}

export function EditorDetails({ title, children }: { title: string; children: ReactNode }) {
  return <details className="editor-details"><summary>{title}</summary><div className="content-flow">{children}</div></details>;
}
