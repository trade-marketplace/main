"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { SkeletonText } from "@/components/feedback/Skeleton";
import { useOnlineStatus } from "@/components/feedback/OfflineBanner";
import { boardDistanceLabel, boardJobHref, type BoardCard } from "@/lib/job-board";
import { formatCents } from "@/lib/map/pins";
import { useNow } from "@/lib/motion/hooks";
import { nextJobPingAction } from "@/server/jobs/job-ping-actions";
import type { JobPing } from "@/server/jobs/job-ping";
import styles from "./job-ping.module.css";

type Props = { ownerId: string; back: string; cards: readonly BoardCard[]; preview?: string };
type State = { ping: JobPing | null; error?: boolean };

function demo(cards: readonly BoardCard[], bounty: boolean, now: number): JobPing | null {
  const candidates = cards.filter(item => item.status === (bounty ? "QUOTE_BOUNTY" : "BOOKABLE"));
  const card = candidates.find(item => item.photoUrl) ?? candidates[0];
  if (!card) return null;
  return { id: card.id, sentAt: now, jobId: card.id, jobNumber: card.jobNumber, title: card.title, suburb: card.suburb,
    trade: card.tradeLabel, distanceKm: card.distanceKm, bounty, earnCents: card.bounty?.amountCents ?? card.earnCents!,
    endsAt: card.bounty?.endsAt ?? now + 23 * 3_600_000 };
}

export function JobPingCard({ ownerId, back, cards, preview }: Props) {
  const connected = useOnlineStatus();
  const online = connected && preview !== "ping-offline";
  const [state, setState] = useState<State>({ ping: null });
  const [busy, setBusy] = useState(false);
  const [index, setIndex] = useState(0);
  const latest = useRef(0);
  const saving = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const [start, setStart] = useState(0);
  useEffect(() => {
    if (preview) { const timer = setTimeout(() => setStart(Date.now()), 0); return () => clearTimeout(timer); }
    if (!online) return;
    let loading = false, active = true;
    const poll = async () => {
      if (document.hidden || loading || saving.current) return;
      loading = true;
      const turn = ++latest.current;
      try {
        const result = await nextJobPingAction(ownerId);
        if (active && turn === latest.current) setState(result.ok ? { ping: result.ping } : { ping: null, error: true });
      } catch {
        if (active && turn === latest.current) setState({ ping: null, error: true });
      } finally { loading = false; }
    };
    void poll();
    const timer = setInterval(poll, 30_000);
    window.addEventListener("focus", poll);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", poll); };
  }, [ownerId, online, preview]);

  const demoStart = preview === "ping-error" ? 1 : 0;
  const isQueued = preview === "ping-queued" && index === 1;
  const ping = preview ? (start && preview !== "ping-empty" && (index === demoStart || isQueued)
    ? demo(cards, preview === "ping-bounty" || isQueued, start) : null) : state.ping;
  const now = useNow();
  const remaining = ping && now ? Math.max(0, ping.endsAt - now) : 0;
  const age = ping && now ? Math.floor((now - ping.sentAt) / 60_000) : 0;
  const received = age < 1 ? "Just now" : age < 60 ? age + " min ago" : Math.floor(age / 60) + "h ago";
  const error = preview ? index < demoStart : state.error;

  async function advance() {
    if (busy) return;
    if (preview) { setIndex(index + 1); }
    else {
      const turn = ++latest.current;
      saving.current = true;
      setBusy(true);
      try {
        const result = await nextJobPingAction(ownerId, ping?.id);
        if (turn === latest.current) setState(result.ok ? { ping: result.ping } : { ping, error: true });
      } catch {
        if (turn === latest.current) setState({ ping, error: true });
      } finally { saving.current = false; setBusy(false); }
    }
    requestAnimationFrame(() => (panel.current ?? document.getElementById("board-cards"))?.focus());
  }

  const loading = preview === "ping-loading";
  if (!loading && !error && (!ping || !remaining)) return null;
  const minutes = Math.ceil(remaining / 60_000);
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)}h` : `${minutes} min`;
  const photo = cards.find(item => item.id === ping?.jobId)?.photoUrl;
  const href = ping && (preview
    ? `${back.split("?")[0]}?state=detail&job=${ping.jobId}&back=${encodeURIComponent(back)}`
    : boardJobHref(ping.jobId, back));
  return <section ref={panel} tabIndex={-1} aria-label="Nearby job alert" className={`${styles.card} tm-anim-rise`} data-bounty={ping?.bounty}>
    {loading ? <div role="status" aria-label="Loading nearby jobs"><SkeletonText lines={3} /></div>
      : !online ? <p role="status">You’re offline. Check your connection to see nearby jobs.</p>
      : error ? <><p role="alert">Couldn’t update your alerts.</p><Button size="sm" loading={busy} onClick={advance}>Try again</Button></>
      : ping && href && <>
        <div className={styles.header}><div className={styles.badge}><Icon name={ping.bounty ? "paid" : "bolt"} size="sm" decorative />
          {ping.bounty ? "New bounty" : "New job"} · {boardDistanceLabel(ping.distanceKm)}</div><span>{received}</span></div>
        <div className={styles.details}>
          {photo && <div className={styles.photo} style={{ backgroundImage: `url("${photo}")` }} />}
          <div><strong>{ping.title}</strong>
            <p>{ping.suburb} · {ping.trade} · {time} left</p>
            <p>{ping.bounty ? "Quote it in person, earn" : "You earn"}</p>
            <strong className={styles.earn}>{formatCents(ping.earnCents)}</strong>
          </div>
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" size="sm" width="full" loading={busy} onClick={advance}>Skip</Button>
          <Button size="sm" width="full" href={href}>{ping.bounty ? "See bounty" : "See job"}</Button>
        </div>
      </>}
  </section>;
}
