import assert from "node:assert/strict";
import test from "node:test";
import { emailComposeLink, validateEmailDraft } from "../src/work/emailLinks.js";

const draft = {
  to: "lead+delivery@example.com; manager@example.com",
  cc: "hr@example.com, accounts@example.com",
  bcc: "archive@example.com",
  subject: "Monthly Timesheet Submission - Zoë & 李 - December 2026",
  body: "Dear Team,\n\nProject A & B? 100% complete. + #\nRegards,\nZoë",
};

test("Gmail and both Outlook links carry the full draft as encoded query parameters", () => {
  for (const [provider, host, path, subject] of [
    ["gmail", "mail.google.com", "/mail/", "su"],
    ["outlookWork", "outlook.office.com", "/mail/deeplink/compose", "subject"],
    ["outlookPersonal", "outlook.live.com", "/mail/0/deeplink/compose", "subject"],
  ]) {
    const url = new URL(emailComposeLink(provider, draft));
    assert.equal(url.protocol, "https:");
    assert.equal(url.host, host);
    assert.equal(url.pathname, path);
    assert.equal(url.searchParams.get("to"), "lead+delivery@example.com,manager@example.com");
    assert.equal(url.searchParams.get("cc"), "hr@example.com,accounts@example.com");
    assert.equal(url.searchParams.get("bcc"), draft.bcc);
    assert.equal(url.searchParams.get(subject), draft.subject);
    assert.equal(url.searchParams.get("body"), draft.body);
    assert.equal(url.searchParams.has("attachment"), false);
    if (provider === "gmail") assert.equal(url.searchParams.get("view"), "cm");
  }
});

test("mailto escapes plus signs, spaces, and CRLF without losing recipients", () => {
  const link = emailComposeLink("default", draft);
  const [target, query] = link.split("?");
  const fields = new URLSearchParams(query);
  assert.equal(target, "mailto:lead%2Bdelivery@example.com,manager@example.com");
  assert.match(query, /%20/);
  assert.match(query, /%0D%0A%0D%0A/);
  assert.equal(fields.get("cc"), "hr@example.com,accounts@example.com");
  assert.equal(fields.get("bcc"), draft.bcc);
  assert.equal(fields.get("subject"), draft.subject);
  assert.equal(fields.get("body"), draft.body.replaceAll("\n", "\r\n"));
});

test("invalid addresses and injected header lines prevent launch", () => {
  const bad = { ...draft, to: "", cc: "x@-example.com", bcc: "x@example.com\r\nBcc:other@example.com", subject: "Header\nInjection" };
  assert.deepEqual(Object.keys(validateEmailDraft(bad).errors), ["to", "cc", "bcc", "subject"]);
  assert.throws(() => emailComposeLink("default", bad));
  assert.throws(() => emailComposeLink("unknown", draft));
});
