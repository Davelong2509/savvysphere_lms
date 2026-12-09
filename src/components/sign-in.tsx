"use client";

import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { Button, Field } from "./ui";

export function SignInForm() {
  const [status, setStatus] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.currentTarget.reset();
    setStatus(true);
  }

  return <form className="settings-form" onSubmit={submit}>
    <Field id="signin-email" label="Email address" placeholder="learner@example.com" type="email" autoComplete="email" required hint="Use a sample address to preview the form." />
    <Button type="submit"><Mail size={18} aria-hidden="true" /> Preview sign-in request</Button>
    {status && <p className="inline-notice" role="status">Email format verified. This preview does not send an email or open a session.</p>}
  </form>;
}
