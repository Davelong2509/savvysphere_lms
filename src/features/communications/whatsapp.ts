export function whatsappContact(number: string | null | undefined, text: string) {
  const digits = number?.replace(/^\+/, "");
  return digits && /^[1-9][0-9]{7,14}$/.test(digits) ? `https://wa.me/${digits}?${new URLSearchParams({ text })}` : null;
}

export function formatPaymentMessage(template: string, name: string, programme: string, reference: string) {
  return template.replace(/\{(name|programme|reference)\}/g, (_, key: "name" | "programme" | "reference") =>
    ({ name, programme, reference })[key]);
}
