import type { Metadata } from "next";

import { Contact } from "@/components/contact/Contact";
import { contactViewer } from "@/server/contact-viewer";
import { boardReturn } from "@/lib/job-board";

import { sendContactMessage } from "./actions";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with Trade Marketplace. We reply within one working day.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage({ searchParams = Promise.resolve({}) }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : null;
  return <Contact submit={sendContactMessage} boardReturnHref={next?.startsWith("/jobs") ? boardReturn(next) : undefined} {...await contactViewer(typeof params.job === "string" ? params.job : undefined)} />;
}
