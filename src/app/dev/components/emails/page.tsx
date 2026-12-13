import { readFileSync } from "node:fs";
import type { Metadata } from "next";

import { Button } from "@/components/Button";
import { TextLink } from "@/components/TextLink";
import { SelectField } from "@/components/forms";
import { SITE_URL } from "@/lib/metadata";
import { guardDevPage } from "@/server/dev-pages";
import { EMAIL_LOGO } from "@/server/notifications/email-layout";
import { notificationEmail, type EmailTemplate } from "@/server/notifications/email-templates";

import { examples, variants } from "./examples";
import styles from "./preview.module.css";

export const metadata: Metadata = { title: "Emails (dev)", robots: { index: false, follow: false } };
const choices = {
  "price-ready": ["Price ready", "job.priced"],
  "please-check": ["Please check", "job.submitted"],
  "licence-checked": ["Licence checked", "licence.verified"],
} as const;

export default async function EmailsPreview({ searchParams }: { searchParams: Promise<{ template?: string; scheme?: string }> }) {
  guardDevPage();
  const { template, scheme } = await searchParams;
  const selected = template && Object.hasOwn(choices, template) ? choices[template as keyof typeof choices][1]
    : template && Object.hasOwn(examples, template) ? template as EmailTemplate : "job.priced";
  const variant = template && Object.hasOwn(variants, template) ? template as keyof typeof variants : null;
  const [event, facts] = variant ? variants[variant] : [selected, examples[selected]];
  const email = notificationEmail(event, facts);
  // Preview only. Use the exact logo bytes offline and keep all links on the local server.
  const png = readFileSync("supabase/templates/assets/trade-marketplace.png").toString("base64");
  let html = email.html.replace(EMAIL_LOGO, `data:image/png;base64,${png}`).replaceAll(SITE_URL.origin, "");
  if (scheme === "dark" || scheme === "light") {
    html = html.replace("@media(prefers-color-scheme:dark)", scheme === "dark" ? "@media all" : "@media not all");
  }
  return <main className={styles.page} aria-labelledby="email-preview-title">
    <h1 id="email-preview-title" className={styles.title}>Emails</h1>
    <nav aria-label="Emails" className={styles.links}>{Object.entries(choices).map(([value, [label, event]]) =>
      <TextLink key={value} href={`/dev/components/emails?template=${value}`} aria-current={!variant && selected === event ? "page" : undefined}>{label}</TextLink>)}</nav>
    <form key={`${variant ?? selected}-${scheme}`} className={styles.controls}>
      <SelectField label="Template" name="template" defaultValue={variant ?? selected}>
        {[...Object.keys(examples), ...Object.keys(variants)].sort().map(key => <option key={key} value={key}>{key}</option>)}
      </SelectField>
      <SelectField label="Appearance" name="scheme" defaultValue={scheme}>
        <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
      </SelectField>
      <Button type="submit" size="sm">Preview</Button>
    </form>
    <p className={styles.subject}>{email.subject}</p>
    <iframe title={email.subject} srcDoc={html} width="600" height="680" className={styles.frame} />
    <details className={styles.text}><summary>Plain text</summary><p>{email.text}</p></details>
  </main>;
}
