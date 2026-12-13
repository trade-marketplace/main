import type { Metadata } from "next";

import { Contact } from "@/components/contact/Contact";
import { Avatar } from "@/components/media/Avatar";
import { contactViewer } from "@/server/contact-viewer";

import { sendContactMessage } from "../contact/actions";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About us",
  description: "Meet the brothers who started Trade Marketplace in Invercargill to make it easier to get any job sorted.",
  alternates: { canonical: "/about" },
};

const people = [
  { name: "Matt", role: "Co-founder & CEO" },
  { name: "William", role: "Co-founder" },
  { name: "Henri", role: "COO" },
];

function Story() {
  return <div className={styles.story}>
    <p className={styles.label}>About us</p>
    <h1>Built by brothers who got sick of ringing around.</h1>
    <p className={styles.lead}>We started Trade Marketplace four years ago in Invercargill. We wanted to make it easy to get any job sorted. One fair price, a good tradie, no runaround.</p>
    <ul className={styles.people}>
      {people.map(({ name, role }) => <li key={name}>
        <Avatar name={`${name} L`} size="lg" decorative className={styles.avatar} />
        <strong>{name}</strong>
        <span>{role}</span>
      </li>)}
    </ul>
    <p className={styles.press}>Press enquiries? Choose “Something else” in the form.</p>
  </div>;
}

export default async function AboutPage() {
  return <Contact introduction={<Story />} submit={sendContactMessage} {...await contactViewer()} />;
}
