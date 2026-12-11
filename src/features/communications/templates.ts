const copy = {
  registration: ["Confirm your Academy email", "Confirm your email to finish setting up your Academy account.", "Confirm email"],
  payment_confirmed: ["Payment confirmed", "Stripe verified your sandbox payment. You can review your order with the Academy.", "Visit the Academy"],
  enrolment_pending: ["Enrolment received", "The Academy will review your enrolment before granting learning access.", "Visit the Academy"],
  enrolment_approved: ["Enrolment approved", "Your Academy enrolment has been approved. Use your existing sign-in or follow the private access instructions from our team.", "Visit your workspace"],
  enrolment_invitation: ["Your private Academy invitation", "Use this private link within 24 hours to set up access. If you already have an account, use your existing password. If this was unexpected, ignore this email.", "Accept invitation"],
  password_reset: ["Reset your password", "Use the secure link to choose a new password. If you did not request this, ignore this email.", "Reset password"],
  class_reminder: ["Your next class", "A class starts within the next 24 hours. Open your schedule for the latest time and joining details.", "View schedule"],
  recording_available: ["A recording is available", "Open your Academy workspace to watch the recording securely.", "View recording"],
  assignment_reminder: ["Assignment due soon", "An assignment is due within the next 24 hours. Check the deadline and submission instructions in the lesson.", "Open assignment"],
  assessment_result: ["Your assessment result is ready", "Your published result is available in your private Academy workspace.", "View results"],
  instructor_feedback: ["New instructor feedback", "Your instructor has published feedback on your submission.", "View feedback"],
  course_complete: ["Course completed", "Congratulations on completing the course. Your work and results are available in your workspace.", "View your learning"],
  certificate_available: ["Your certificate is available", "Sign in to view and download your SavvySphere Academy certificate.", "View certificate"],
  announcement: ["New Academy announcement", "An announcement is available in your notification centre.", "View announcement"],
  admin_review: ["An enrolment needs review", "A verified sandbox order is ready for Academy review.", "Review payments"],
} as const;

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char] ?? char);
}

export function safeActionPath(value: string | null | undefined) {
  if (!value || !/^\/(?:[a-z0-9-]+\/?)*(?:\?[a-z0-9=&-]+)?$/i.test(value) || value.startsWith("//")) return null;
  return value;
}

export function renderAcademyEmail(template: string, title: string, url: URL) {
  if (!Object.hasOwn(copy, template)) return null;
  const [subject, body, label] = copy[template as keyof typeof copy];
  const cleanTitle = title.trim().slice(0, 300);
  const href = escapeHtml(url.href);
  return {
    subject,
    text: ["SavvySphere Academy", subject, cleanTitle, body, `${label}: ${url.href}`].filter(Boolean).join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#f6f3f7;color:#261b2c;font-family:Arial,sans-serif">
      <main style="max-width:560px;margin:auto;padding:28px"><div style="background:#fff;border:1px solid #e7ddea;border-radius:18px;padding:32px">
      <p style="font-size:13px;letter-spacing:1px;color:#663677"><strong>SAVVYSPHERE ACADEMY</strong></p>
      <h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.2">${subject}</h1>
      ${cleanTitle ? `<p><strong>${escapeHtml(cleanTitle)}</strong></p>` : ""}<p style="line-height:1.65">${body}</p>
      <p style="margin:26px 0"><a href="${href}" style="display:inline-block;background:#572763;color:white;border-radius:8px;padding:12px 20px">${label}</a></p>
      <p style="border-top:1px solid #e7ddea;padding-top:20px;color:#62576a;font-size:13px">SavvySphere Academy · Professional learning</p>
      </div></main></body></html>`,
  };
}
