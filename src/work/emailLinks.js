const endpoints = {
  gmail: "https://mail.google.com/mail/?view=cm&fs=1",
  outlookWork: "https://outlook.office.com/mail/deeplink/compose",
  outlookPersonal: "https://outlook.live.com/mail/0/deeplink/compose",
};
const hasControl = (value) => [...value].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);

export function emailRecipients(value) {
  if (hasControl(value)) throw new Error("Use comma-separated email addresses.");
  const addresses = value.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
  for (const address of addresses) {
    const [local, domain] = address.split("@");
    if (address.length > 254 || local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")
      || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)
      || domain.split(".").some((label) => label.length > 63 || label.startsWith("-") || label.endsWith("-"))) {
      throw new Error("Enter valid email addresses separated by commas or semicolons.");
    }
  }
  return addresses;
}

export function validateEmailDraft(draft) {
  const errors = {};
  const fields = {};
  for (const field of ["to", "cc", "bcc"]) {
    try { fields[field] = emailRecipients(draft[field]); }
    catch (error) { errors[field] = error.message; }
    if (field === "to" && !errors.to && !fields.to.length) errors.to = "Enter at least one recipient.";
  }
  if (hasControl(draft.subject) || !draft.subject.trim()) errors.subject = "Enter a subject on one line.";
  if (!draft.body.trim()) errors.body = "Enter a message.";
  return { errors, fields: { ...fields, subject: draft.subject.trim(), body: draft.body } };
}

export function emailComposeLink(provider, draft) {
  const { errors, fields } = validateEmailDraft(draft);
  if (Object.keys(errors).length) throw new Error("Check the email fields before opening a draft.");
  const { to, cc, bcc, subject, body } = fields;
  const compose = { to: to.join(","), cc: cc.join(","), bcc: bcc.join(","), [provider === "gmail" ? "su" : "subject"]: subject, body };
  if (provider === "default") {
    delete compose.to;
    compose.body = body.replace(/\r\n|\r|\n/g, "\r\n");
    const query = Object.entries(compose).filter(([, value]) => value)
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join("&");
    const target = to.map((address) => encodeURIComponent(address).replace("%40", "@")).join(",");
    return `mailto:${target}?${query}`;
  }
  if (!Object.hasOwn(endpoints, provider)) throw new Error("Choose a supported email application.");
  const url = new URL(endpoints[provider]);
  for (const [key, value] of Object.entries(compose)) if (value) url.searchParams.set(key, value);
  return url.href;
}
