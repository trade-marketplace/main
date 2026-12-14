"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { Button, IconButton } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { LiveMessage, SkeletonText, useOnlineStatus } from "@/components/feedback";
import { TextField } from "@/components/forms";
import { SEARCH_LIMIT, searchSuggestionHref, type SearchPreview, type SearchSuggestion } from "@/lib/global-search";
import { MOTION_MS } from "@/lib/motion/timings";
import { canFocusQueueSearch } from "@/lib/office-queues";
import { searchAction } from "@/server/global-search-action";
import styles from "./global-search.module.css";

const label = "Search your jobs and help";
type SearchProps = { customer: boolean; preview?: SearchPreview };

export function GlobalSearch({ customer, preview }: SearchProps) {
  const [open, setOpen] = useState(Boolean(preview?.state));
  const host = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const shortcut = (event: globalThis.KeyboardEvent) => {
      // Only one of the two responsive headers is visible.
      if (!host.current?.getClientRects().length || event.isComposing ||
        !canFocusQueueSearch(event, event.target instanceof Element ? event.target : null, !!document.querySelector('[aria-modal="true"]'))) return;
      event.preventDefault();
      setOpen(true);
      host.current.querySelector("input")?.focus();
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !host.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", shortcut);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", shortcut);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);

  function dismiss() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <div className={styles.host} ref={host} data-open={open}
      onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); dismiss(); } }}>
      <button ref={trigger} type="button" className={styles.trigger} aria-label={label} aria-keyshortcuts="/"
        title={label + " (/)"} hidden={open} onClick={() => setOpen(true)}>
        <Icon name="search" decorative size="sm" />
        <span>{label}</span><kbd>/</kbd>
      </button>
      {open && <SearchField customer={customer} preview={preview} dismiss={dismiss} navigate={() => setOpen(false)} />}
    </div>
  );
}

function SearchField({ customer, preview, dismiss, navigate }: SearchProps & { dismiss: () => void; navigate: () => void }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(preview?.state === "no-results" ? "zzz" : preview?.state ? "wiring" : "");
  const query = value.trim();
  const [active, setActive] = useState(-1);
  const [attempt, setAttempt] = useState(0);
  const [results, setResults] = useState<SearchSuggestion[] | "error" | null>(null);
  const online = useOnlineStatus() && preview?.state !== "offline";

  useEffect(() => { input.current?.focus(); }, []);
  // Ignore late responses when the query changes, the menu closes or the connection drops.
  useEffect(() => {
    if (!query || !online) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (preview) {
        if (preview.state === "loading") return;
        if (preview.state === "error" && !attempt) { setResults("error"); return; }
        setResults(preview.suggestions.filter(item =>
          `${item.title} TM-${item.jobNumber ?? ""}`.toLowerCase().includes(query.toLowerCase())));
        return;
      }
      try {
        const response = await searchAction(query);
        if (!cancelled) setResults(response.ok ? response.suggestions : "error");
      } catch {
        if (!cancelled) setResults("error");
      }
    }, MOTION_MS.m08Debounce);
    return () => { clearTimeout(timer); cancelled = true; };
  }, [query, attempt, online, preview]);

  const items = online && Array.isArray(results) ? results : [];
  const selected = items[active] ? `${id}-${active}` : undefined;
  useEffect(() => {
    if (selected) document.getElementById(selected)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  function choose(item: SearchSuggestion) {
    navigate();
    router.push(searchSuggestionHref(item, customer, window.location.pathname + window.location.search));
  }
  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !items.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(index => event.key === "ArrowDown" ? (index + 1) % items.length : index <= 0 ? items.length - 1 : index - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(items[active] ?? items[0]);
    }
  }

  const status = !query ? null : !online ? "You’re offline." : results === "error" ? "Couldn’t search."
    : !results ? "Searching…" : !items.length ? "No results" : null;
  return (
    <div className={styles.search} role="search" aria-label={label}>
      <div className={styles.row}>
        <TextField ref={input} label={label} labelHidden placeholder={label} icon="search" type="search" value={value}
          maxLength={SEARCH_LIMIT} autoComplete="off" role="combobox" aria-autocomplete="list"
          aria-expanded={items.length > 0} aria-controls={items.length ? id : undefined} aria-activedescendant={selected}
          onKeyDown={key} onChange={event => {
            const next = event.target.value;
            if (next.trim() !== query) { setResults(null); setActive(-1); }
            setValue(next);
          }} />
        <IconButton label="Close search" icon="close" onClick={dismiss} />
      </div>
      <LiveMessage message={status ?? (items.length ? `${items.length} results` : null)} />
      {!!query && <div className={`${styles.dropdown} tm-anim-suggest`}>
        {status ? (
          <div className={styles.status}>
            {status}
            {online && results === null && <SkeletonText lines={2} />}
            {online && results === "error" && <Button variant="tertiary" width="auto" onClick={() => {
              input.current?.focus(); setResults(null); setAttempt(n => n + 1);
            }}>Try again</Button>}
          </div>
        ) : (
          <ul role="listbox" id={id} aria-label="Search suggestions">
            {items.map((item, index) => (
              <li key={item.href} id={`${id}-${index}`} role="option" aria-selected={index === active}
                onMouseDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={() => choose(item)}>
                <Icon name={item.jobNumber ? "work" : "help"} decorative />
                <div><strong>{item.title}</strong><small>{item.jobNumber ? `TM-${item.jobNumber}` : "Help"}</small></div>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </div>
  );
}
