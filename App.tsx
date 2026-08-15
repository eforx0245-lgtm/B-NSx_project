import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ProgressCtx } from "@/lib/progress";
import { read, write, clearAll, encode, decode, merge, persistent, relative, type State } from "@/lib/store";
import { config as syncConfig, resolveKey, syncLink, pull, push, type SyncStatus } from "@/lib/sync";
import { downloadIcs } from "@/lib/ics";
import { initialMode, applyMode, type Mode } from "@/lib/theme";
import { phases, portfolio } from "@/data/plan";
import { weeks, currentWeekNumber, currentDayOfWeek } from "@/data/weeks";
import { bankWeeks } from "@/data/q";
import { Daily } from "@/components/Daily";
import { Growth } from "@/components/Growth";
import { Exams } from "@/components/Exam";
import { Curriculum } from "@/components/Curriculum";
import { Strategy } from "@/components/Strategy";
import { Portfolio } from "@/components/Portfolio";
import { Resources } from "@/components/Resources";

type TabId =
  | "daily"
  | "exams"
  | "growth"
  | "curriculum"
  | "strategy"
  | "portfolio"
  | "resources"
  | "settings";

type NavItem = { id: TabId; label: string };

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Study",
    items: [
      { id: "daily", label: "Daily five" },
      { id: "exams", label: "Monthly exams" },
      { id: "growth", label: "Progress" },
    ],
  },
  {
    group: "Plan",
    items: [
      { id: "curriculum", label: "Curriculum" },
      { id: "strategy", label: "Strategy" },
      { id: "portfolio", label: "Portfolio & dates" },
      { id: "resources", label: "Resources" },
    ],
  },
  {
    group: "Settings",
    items: [{ id: "settings", label: "Calendar & sync" }],
  },
];

const ALL_IDS = [
  ...phases.flatMap((p) => p.months.flatMap((m) => m.lanes.flatMap((l) => l.items.map((i) => i.id)))),
  ...portfolio.map((p) => p.id),
];

export default function App() {
  const boot = useRef(read()).current;

  const [tab, setTab] = useState<TabId>("daily");
  const [navOpen, setNavOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(() => initialMode());
  const [state, setState] = useState<State>({
    done: boot.done,
    scores: boot.scores,
    answers: boot.answers,
    history: boot.history,
    exams: boot.exams,
  });
  const [savedAt, setSavedAt] = useState(boot.updated);
  const [sync, setSync] = useState<SyncStatus>(syncConfig() ? "idle" : "off");
  const [jump, setJump] = useState<{ week: number; day: number } | undefined>();

  const key = useRef(syncConfig() ? resolveKey() : "").current;
  const first = useRef(true);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    applyMode(mode);
  }, [mode]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSavedAt(write(state));
  }, [state]);

  const pullMerge = useCallback(async () => {
    if (!syncConfig() || !key) return;
    setSync("syncing");
    try {
      const remote = await pull(key);
      setState((local) => {
        const next = remote ? merge(local, remote.state) : local;
        push(key, next).catch(() => {});
        return next;
      });
      setSync("ok");
    } catch {
      setSync("error");
    }
  }, [key]);

  useEffect(() => {
    if (!syncConfig()) return;
    pullMerge();
    const onFocus = () => pullMerge();
    window.addEventListener("focus", onFocus);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") pullMerge();
    }, 60000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(t);
    };
  }, [pullMerge]);

  useEffect(() => {
    if (!syncConfig() || !key || first.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => {
      setSync("syncing");
      push(key, state).then(() => setSync("ok")).catch(() => setSync("error"));
    }, 1500);
    return () => {
      if (pushTimer.current) clearTimeout(pushTimer.current);
    };
  }, [state, key]);

  const ctx = useMemo(
    () => ({
      done: new Set(state.done),
      toggle: (id: string) =>
        setState((s) => ({
          ...s,
          done: s.done.includes(id) ? s.done.filter((x) => x !== id) : [...s.done, id],
        })),
      scores: state.scores,
      answers: state.answers,
      history: state.history,
      exams: state.exams,
      recordAnswer: (qid: string, picked: number) =>
        setState((s) => (qid in s.answers ? s : { ...s, answers: { ...s.answers, [qid]: picked } })),
      recordDay: (week: number, day: number, correct: number, total: number) =>
        setState((s) => {
          const k = `w${week}d${day}`;
          const already = s.history.some((h) => h.key === k);
          return {
            ...s,
            scores: { ...s.scores, [k]: correct },
            history: already
              ? s.history.map((h) => (h.key === k ? { ...h, correct, total, t: new Date().toISOString() } : h))
              : [...s.history, { t: new Date().toISOString(), key: k, week, day, correct, total }],
          };
        }),
      recordExam: (month: number, correct: number, total: number) =>
        setState((s) => ({ ...s, exams: [...s.exams, { t: new Date().toISOString(), month, correct, total }] })),
      clearDay: (qids: string[], k: string) =>
        setState((s) => {
          const answers = { ...s.answers };
          qids.forEach((q) => delete answers[q]);
          const scores = { ...s.scores };
          delete scores[k];
          return { ...s, answers, scores, history: s.history.filter((h) => h.key !== k) };
        }),
      replaceAll: (next: State) => setState(next),
      savedAt,
      persistent,
      sync,
      syncNow: pullMerge,
    }),
    [state, savedAt, sync, pullMerge],
  );

  const pct = Math.round((ctx.done.size / ALL_IDS.length) * 100);
  const wk = currentWeekNumber();
  const dy = currentDayOfWeek();
  const meta = weeks.find((w) => w.n === wk)!;
  const daysDone = Object.keys(state.scores).length;

  function goTo(week: number, day: number) {
    setJump({ week, day });
    setTab("daily");
    setNavOpen(false);
    window.scrollTo({ top: 0 });
  }

  const statusText = !syncConfig()
    ? persistent
      ? savedAt
        ? `Saved ${relative(savedAt)}`
        : "Saves locally"
      : "Session only"
    : sync === "error"
      ? "Offline — saved locally"
      : sync === "syncing"
        ? "Syncing"
        : "Synced";

  return (
    <ProgressCtx.Provider value={ctx}>
      <div className="min-h-screen lg:flex">
        {/* ===================== SIDEBAR ===================== */}
        <aside
          className={`no-print fixed inset-y-0 left-0 z-40 w-[236px] shrink-0 border-r bg-card transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            navOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-full flex-col">
            <div className="border-b px-6 pb-4 pt-5">
              <p className="eyebrow mb-1.5">The</p>
              <p className="font-display text-[19px] leading-[1.1]">
                Neurosurgery
                <br />
                Year Plan
              </p>
              <p className="mt-2 border-t pt-2 text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                Final year · 2026/27
              </p>
            </div>

            <button
              onClick={() => goTo(wk, dy)}
              className="border-b px-6 py-3.5 text-left transition-colors hover:bg-muted"
            >
              <p className="eyebrow mb-1">Today</p>
              <p className="num text-[12.5px] font-semibold">
                Week {wk} · day {dy}
              </p>
              <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground" title={meta.topic}>
                {meta.topic}
              </p>
            </button>

            <nav className="flex-1 overflow-y-auto py-2">
              {NAV.map((g) => (
                <div key={g.group} className="mb-1">
                  <p className="eyebrow px-6 pb-1.5 pt-3.5">{g.group}</p>
                  {g.items.map((it) => (
                    <button
                      key={it.id}
                      onClick={() => {
                        setTab(it.id);
                        setNavOpen(false);
                        window.scrollTo({ top: 0 });
                      }}
                      className={`block w-full border-l-2 px-6 py-[7px] text-left text-[13.5px] transition-colors ${
                        tab === it.id
                          ? "border-primary font-semibold text-foreground"
                          : "border-transparent text-muted-foreground hover:border-[hsl(var(--hairline))] hover:text-foreground"
                      }`}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              ))}
            </nav>

            <div className="border-t px-6 py-3.5">
              <div className="mb-1.5 flex items-baseline justify-between">
                <p className="eyebrow">Days done</p>
                <p className="num text-[11.5px] font-semibold">
                  {daysDone}/{bankWeeks.length * 7}
                </p>
              </div>
              <div className="h-[3px] bg-[hsl(var(--hairline))]">
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${Math.round((daysDone / (bankWeeks.length * 7)) * 100)}%` }}
                />
              </div>
              <div className="mb-1.5 mt-3 flex items-baseline justify-between">
                <p className="eyebrow">Plan</p>
                <p className="num text-[11.5px] font-semibold">
                  {ctx.done.size}/{ALL_IDS.length}
                </p>
              </div>
              <div className="h-[3px] bg-[hsl(var(--hairline))]">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        </aside>

        {navOpen && (
          <div
            className="no-print fixed inset-0 z-30 bg-foreground/20 lg:hidden"
            onClick={() => setNavOpen(false)}
          />
        )}

        {/* ===================== MAIN ===================== */}
        <div className="min-w-0 flex-1">
          <header className="no-print sticky top-0 z-20 flex items-center gap-2.5 border-b bg-background/95 px-5 py-2.5 backdrop-blur sm:px-8">
            <button
              onClick={() => setNavOpen((v) => !v)}
              aria-label="Menu"
              className="border px-2 py-1 text-[12px] font-semibold lg:hidden"
            >
              Menu
            </button>
            <p className="flex-1 truncate text-[12.5px] font-semibold">
              {NAV.flatMap((g) => g.items).find((i) => i.id === tab)?.label}
            </p>
            <button
              onClick={ctx.syncNow}
              className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <span
                className={`h-[5px] w-[5px] rounded-full ${
                  sync === "error" ? "bg-[hsl(var(--wrong))]" : "bg-primary"
                }`}
              />
              <span className="hidden sm:inline">{statusText}</span>
            </button>
            <button
              onClick={() => setMode(mode === "dark" ? "light" : "dark")}
              aria-label={mode === "dark" ? "Switch to light" : "Switch to dark"}
              title={mode === "dark" ? "Daylight" : "After hours"}
              className="shrink-0 border px-2 py-[3px] text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:border-primary hover:text-foreground"
            >
              {mode === "dark" ? "Day" : "Night"}
            </button>
          </header>

          <main className="mx-auto max-w-[820px] px-5 py-10 sm:px-9">
            {tab === "daily" && <Daily jump={jump} />}
            {tab === "exams" && <Exams />}
            {tab === "growth" && <Growth onJump={goTo} />}
            {tab === "curriculum" && <Curriculum />}
            {tab === "strategy" && <Strategy />}
            {tab === "portfolio" && <Portfolio />}
            {tab === "resources" && <Resources />}
            {tab === "settings" && (
              <Settings
                state={state}
                setState={setState}
                syncKey={key}
                syncNow={ctx.syncNow}
                savedAt={savedAt}
              />
            )}
          </main>

          <footer className="mx-auto max-w-[820px] border-t px-5 py-6 text-[11.5px] italic leading-relaxed text-muted-foreground sm:px-9">
            Question bank written for weeks {bankWeeks[0]}–{bankWeeks[bankWeeks.length - 1]} of 52.
            SCFHS scoring and dates are approximate — verify against the official matching booklet.
          </footer>
        </div>
      </div>
    </ProgressCtx.Provider>
  );
}

/* ========================== settings ========================== */

function Settings({
  state,
  setState,
  syncKey,
  syncNow,
  savedAt,
}: {
  state: State;
  setState: React.Dispatch<React.SetStateAction<State>>;
  syncKey: string;
  syncNow: () => void;
  savedAt: string;
}) {
  const [io, setIo] = useState("");
  const [msg, setMsg] = useState("");
  const [link, setLink] = useState("");
  const configured = !!syncConfig();

  return (
    <div className="max-w-[640px] space-y-10">
      <section>
        <h2 className="font-display mb-1 text-[17px]">Calendar</h2>
        <p className="mb-4 text-[13px] leading-relaxed text-muted-foreground">
          A 20-minute event each morning at 07:00 Riyadh, named with the week's topic, with a
          10-minute reminder. Subscribing keeps it current as later weeks are written; importing the
          file does not.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadIcs({ siteUrl: window.location.href })}
            className="border border-primary bg-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary-foreground hover:opacity-90"
          >
            Download .ics
          </button>
          <button
            onClick={() => {
              const url = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}study.ics`;
              navigator.clipboard?.writeText(url);
              setMsg(url);
            }}
            className="border border-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-accent"
          >
            Copy subscription URL
          </button>
        </div>
      </section>

      <section>
        <h2 className="font-display mb-1 text-[17px]">Devices</h2>
        {configured ? (
          <>
            <p className="mb-4 text-[13px] leading-relaxed text-muted-foreground">
              Open your personal link once on each device and progress follows you. There is no
              password — the link is the credential, so treat it as one.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  const l = syncLink(syncKey);
                  navigator.clipboard?.writeText(l);
                  setLink(l);
                  setMsg("");
                }}
                className="border border-primary bg-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary-foreground hover:opacity-90"
              >
                Copy personal link
              </button>
              <button
                onClick={syncNow}
                className="border border-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary hover:bg-accent"
              >
                Sync now
              </button>
            </div>
            {link && (
              <p className="mt-3 break-all border bg-card p-2.5 font-mono text-[11px] text-muted-foreground">
                {link}
              </p>
            )}
          </>
        ) : (
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {persistent
              ? "Progress is saved in this browser. Cross-device sync activates once a Supabase project is set in index.html — see the README."
              : "This viewer blocks browser storage, so progress lasts only for this session. Use the backup code below."}
          </p>
        )}
      </section>

      <section>
        <h2 className="font-display mb-1 text-[17px]">Backup</h2>
        <p className="mb-3 text-[13px] leading-relaxed text-muted-foreground">
          {savedAt ? `Last saved ${relative(savedAt)}. ` : ""}A copyable snapshot of everything —
          ticks, scores and answers.
        </p>
        <div className="flex flex-wrap items-start gap-2">
          <textarea
            value={io}
            onChange={(e) => setIo(e.target.value)}
            spellCheck={false}
            placeholder="Snapshot code"
            className="min-h-[56px] min-w-[220px] flex-1 border bg-card px-2.5 py-2 font-mono text-[11px] text-muted-foreground"
          />
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => {
                const c = encode(state);
                setIo(c);
                navigator.clipboard?.writeText(c);
                setMsg("Copied.");
              }}
              className="border border-primary px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-accent"
            >
              Copy
            </button>
            <button
              onClick={() => {
                const parsed = decode(io);
                if (!parsed) return setMsg("Not a valid snapshot code.");
                setState((s) => merge(parsed, s));
                setMsg("Restored and merged.");
              }}
              className="border border-primary px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-accent"
            >
              Restore
            </button>
            <button
              onClick={() => {
                clearAll();
                setState({ done: [], scores: {}, answers: {}, history: [], exams: [] });
                setMsg("Cleared.");
              }}
              className="border px-3 py-1.5 text-[12px] font-semibold text-muted-foreground hover:border-primary hover:text-foreground"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {msg && <p className="break-all text-[12px] font-semibold">{msg}</p>}
    </div>
  );
}
