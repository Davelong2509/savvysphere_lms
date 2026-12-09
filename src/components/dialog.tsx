"use client";

import { useId, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./ui";

export function Dialog({ title, trigger, children }: {
  title: string;
  trigger: (open: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const dialogId = useId();
  const titleId = `${dialogId}-title`;

  function open() {
    const dialog = document.getElementById(dialogId);
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
  }

  function close() {
    const dialog = document.getElementById(dialogId);
    if (dialog instanceof HTMLDialogElement) dialog.close();
  }
  return <>
    {trigger(open)}
    <dialog id={dialogId} aria-labelledby={titleId} className="dialog">
      <header className="dialog-header"><h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={close}><X size={20} /></button>
      </header>
      {children(close)}
    </dialog>
  </>;
}

export function ConfirmDialog({ title, description, onConfirm, children, confirmLabel }: {
  title: string;
  description: string;
  onConfirm: () => void;
  children: string;
  confirmLabel: string;
}) {
  return <Dialog title={title} trigger={(open) => <Button tone="secondary" onClick={open}>{children}</Button>}>
    {(close) => <><p>{description}</p><div className="dialog-actions">
      <Button tone="secondary" onClick={close}>Cancel</Button>
      <Button onClick={() => { onConfirm(); close(); }}>{confirmLabel}</Button>
    </div></>}
  </Dialog>;
}
