import type { Metadata } from "next";

import { BoltMark } from "@/components/BoltMark";
import { TextLink } from "@/components/TextLink";
import { guardDevPage } from "@/server/dev-pages";
import { shortMessage, shortMessageGroups } from "@/server/notifications/short-messages";

import styles from "./preview.module.css";

export const metadata: Metadata = { title: "Texts & push (dev)", robots: { index: false, follow: false } };

const sections = [
  ["account", "Account"],
  ["customer", "Customers"],
  ["trade", "Tradies"],
] as const;
const exampleJob = "11000000-0000-4000-8000-000000000001";

export default async function ShortMessagesPreview({ searchParams }: { searchParams: Promise<{ channel?: string }> }) {
  guardDevPage();
  const sms = (await searchParams).channel === "sms";
  return (
    <main className={styles.page} data-mode="customer">
      <div className={styles.container}>
        <header className={styles.header}>
          <h1>Texts &amp; push</h1>
          <nav aria-label="Channel">
            <TextLink href="/dev/components/short-messages" aria-current={!sms ? "page" : undefined}>Push</TextLink>
            <TextLink href="/dev/components/short-messages?channel=sms" aria-current={sms ? "page" : undefined}>SMS</TextLink>
          </nav>
        </header>
        <div className={styles.columns}>
          {sections.map(([group, heading]) => (
            <section key={group} data-mode={group === "trade" ? "trade" : "customer"} aria-labelledby={group}>
              <h2 id={group}>{heading}</h2>
              <ul className={styles.cards}>
                {shortMessageGroups[group].map(template => {
                  const message = shortMessage(template, exampleJob);
                  return (
                    <li key={template} className={styles.card}>
                      <span className={styles.badge}><BoltMark /></span>
                      <div>
                        <strong>{sms ? message.sms.sender : message.push.title}</strong>
                        <p>{sms ? message.sms.text : message.push.body}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
