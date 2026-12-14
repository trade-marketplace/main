import "server-only";

import { SITE_URL } from "@/lib/metadata";
import { tokenColour, type TokenMode } from "@/server/brand-colours";
import { CONTACT_SENDER, type ContactEmail } from "@/server/contact";

export type NotificationEmail = ContactEmail & { html: string };
export type EmailContent = {
  mode: TokenMode;
  subject?: string;
  heading: string;
  hero?: string;
  body: string;
  button: string;
  path: string;
};

// The transparent PNG also used by the verification email. See supabase/templates/README.md.
export const EMAIL_LOGO = "https://assets.trademarketplace.nz/email/trade-marketplace-40e29c402400.png";
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]!);

/** G05. Only the renderer supplies markup. The same copy and links are used in both MIME parts. */
export function renderEmail(to: string, { mode, subject, heading, body, button, path, hero }: EmailContent): NotificationEmail {
  const url = new URL(path, SITE_URL);
  if (url.origin !== SITE_URL.origin) throw new Error("Invalid email destination");
  const href = url.href;
  const settings = new URL(mode === "office" ? "/admin/notifications" : "/profile/notifications", SITE_URL).href;
  const footer = mode === "office" ? "Office notifications" : "Notification settings";
  const font = new URL("/fonts/roboto-flex/RobotoFlex.woff2", SITE_URL).href;
  const forest = tokenColour("forest"), raised = tokenColour("forest-2"), paper = tokenColour("paper");
  const surface = tokenColour("surface"), muted = tokenColour("text-2"), action = tokenColour("signature", mode);
  // A solid first layer keeps the wordmark legible in clients that invert plain backgrounds.
  const corner = `color-mix(in srgb, ${action} 18%, ${forest})`;
  const text = `${heading}\n\n${hero ? `${hero}\n\n` : ""}${body}\n\n${button}: ${href}\n\nTrade Marketplace Ltd · Invercargill · ${footer}: ${settings}\n`;
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(heading)}</title>
<style>
@font-face{font-family:'Trade UI';src:url('${escapeHtml(font)}') format('woff2');font-weight:100 1000}
@font-face{font-family:'Trade Display';src:url('${escapeHtml(font)}') format('woff2');font-weight:100 1000}
a:focus-visible{outline:3px solid ${tokenColour("focus")};outline-offset:4px}
@media(max-width:420px){h1{font-size:26px!important}.email-copy{padding:24px 16px!important}}
@media(prefers-color-scheme:dark){
  body,.email-page{background:${forest}!important}
  .email-card{background:${raised}!important}
  .email-copy{color:${surface}!important}
  .email-footer{color:${paper}!important}
}
</style></head>
<body style="margin:0;background:${paper};color:${forest};font-family:'Trade UI',Arial,sans-serif">
<main><table class="email-page" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${paper}">
<tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table class="email-card" role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${surface};border-radius:12px;overflow:hidden;table-layout:fixed;text-align:left">
<tr><td bgcolor="${forest}" style="padding:20px 24px;background:${forest};background:linear-gradient(${forest},${forest});background:linear-gradient(135deg,${forest} calc(100% - 42px),${corner} 0);color:${surface}">
<img src="${EMAIL_LOGO}" width="136" height="34" alt="Trade Marketplace" style="display:block;border:0;color:${surface}">
</td></tr>
<tr><td class="email-copy" style="padding:32px 24px;color:${forest};overflow-wrap:anywhere;word-break:break-word">
<h1 style="margin:0 0 16px;font-family:'Trade Display',Arial,sans-serif;font-size:32px;font-weight:900;font-stretch:125%;line-height:1.1">${escapeHtml(heading)}</h1>
${hero ? `<p style="margin:0 0 16px;font-size:28px;font-weight:800">${escapeHtml(hero)}</p>` : ""}
<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${escapeHtml(body)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td bgcolor="${action}" style="border-radius:11px;background:${action};text-align:center;mso-padding-alt:16px 24px">
<a href="${escapeHtml(href)}" style="display:block;padding:16px;color:${forest};font-size:16px;font-weight:800;text-decoration:none;mso-padding-alt:0">${escapeHtml(button)}</a>
</td></tr></table></td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${paper}">
<p class="email-footer" style="margin:0;color:${muted};font-size:13px;line-height:1.5">Trade Marketplace Ltd · Invercargill · <a class="email-footer" href="${settings}" style="color:${muted};white-space:nowrap">${footer}</a></p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></main></body></html>`;
  return { from: CONTACT_SENDER, to, replyTo: "hello@trademarketplace.nz", subject: (subject ?? heading).replace(/[\r\n]+/g, " "), text, html };
}
