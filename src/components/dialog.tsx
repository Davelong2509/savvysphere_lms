"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./ui";

export function Dialog({ title, trigger, children, shortcut, onOpen, className = "" }: {
  title: string;
  shortcut?: string;
  onOpen?: () => void;
  className?: string;
  trigger: (open: () => void) => ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const dialogId = useId();
  const titleId = `${dialogId}-title`;
  const ref = useRef<HTMLDialogElement>(null);
  const openCallback = useRef(onOpen);
  useEffect(()=>{ openCallback.current = onOpen; },[onOpen]);
  useEffect(()=>{
    if (!shortcut) return;
    function keydown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== shortcut || event.altKey || event.repeat) return;
      if (document.querySelector("dialog[open]") || !ref.current || ref.current.closest("[inert]") || !ref.current.parentElement?.getClientRects().length) return;
      event.preventDefault();
      openCallback.current?.();
      ref.current.showModal();
      ref.current.querySelector<HTMLElement>("[data-dialog-focus]")?.focus();
    }
    document.addEventListener("keydown",keydown);
    return ()=>document.removeEventListener("keydown",keydown);
  },[shortcut]);

  function open() {
    const dialog = document.getElementById(dialogId);
    if (dialog instanceof HTMLDialogElement && !dialog.open) {
      onOpen?.();
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-dialog-focus]")?.focus();
    }
  }

  function close() {
    const dialog = document.getElementById(dialogId);
    if (dialog instanceof HTMLDialogElement) dialog.close();
  }
  return <>
    {trigger(open)}
    <dialog ref={ref} id={dialogId} aria-labelledby={titleId} className={`dialog ${className}`}>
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
