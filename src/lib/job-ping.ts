export const PING_EVENTS = ["job.ready_to_claim", "bounty.available"];

export function jobPingQuietHours(now: Date): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-NZ", { timeZone: "Pacific/Auckland", hour: "numeric", hourCycle: "h23" }).format(now));
  return hour >= 21 || hour < 7;
}
