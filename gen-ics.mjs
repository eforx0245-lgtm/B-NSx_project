/**
 * Generates public/study.ics from src/data/weeks.json.
 *
 * Runs as part of `npm run build`, so the subscribable calendar is regenerated
 * every deploy — when new week topics land, subscribers see them without doing
 * anything. Deliberately dependency-free so it also runs in CI on a bare Node.
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

const weeks = JSON.parse(readFileSync(resolve(root, "src/data/weeks.json"), "utf8"));

// Must match WEEK_ONE_START in src/data/weeks.ts
const WEEK_ONE = new Date(Date.UTC(2026, 7, 3));
const HOUR = 7;
const MINUTE = 0;
const DURATION = 20;
const SITE = process.env.NSX_SITE_URL || "";

const pad = (n) => String(n).padStart(2, "0");
const esc = (s) =>
  String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

/** RFC 5545 line folding, measured in OCTETS not characters — em dashes and
 *  accented names are multi-byte, and a naive character count silently emits
 *  over-long lines that some parsers reject. */
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 73) return line;
  const out = [];
  let cur = "";
  let curBytes = 0;
  let limit = 73;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) {
      out.push(cur);
      cur = " ";
      curBytes = 1;
      limit = 73;
    }
    cur += ch;
    curBytes += b;
  }
  if (cur) out.push(cur);
  return out.join("\r\n");
}

const now = new Date();
const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(
  now.getUTCHours(),
)}${pad(now.getUTCMinutes())}00Z`;

const lines = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//NSx Year Plan//Daily Five//EN",
  "CALSCALE:GREGORIAN",
  "METHOD:PUBLISH",
  "X-WR-CALNAME:Neurosurgery — the daily five",
  "X-WR-TIMEZONE:Asia/Riyadh",
  "X-PUBLISHED-TTL:PT12H",
  "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
  // Minimal VTIMEZONE so Apple/Google place the events correctly.
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Riyadh",
  "BEGIN:STANDARD",
  "DTSTART:19700101T000000",
  "TZOFFSETFROM:+0300",
  "TZOFFSETTO:+0300",
  "TZNAME:+03",
  "END:STANDARD",
  "END:VTIMEZONE",
];

let events = 0;
for (const w of weeks) {
  for (let d = 0; d < 7; d++) {
    const start = new Date(WEEK_ONE);
    start.setUTCDate(start.getUTCDate() + (w.n - 1) * 7 + d);
    const ymd = `${start.getUTCFullYear()}${pad(start.getUTCMonth() + 1)}${pad(start.getUTCDate())}`;
    const endMin = MINUTE + DURATION;
    const endH = HOUR + Math.floor(endMin / 60);

    const desc =
      `Week ${w.n}, day ${d + 1} — ${w.topic}.` +
      (w.blurb ? ` ${w.blurb}` : "") +
      (SITE ? `\n\nOpen: ${SITE}` : "");

    lines.push(
      "BEGIN:VEVENT",
      `UID:nsx-w${w.n}d${d + 1}@year-plan`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Riyadh:${ymd}T${pad(HOUR)}${pad(MINUTE)}00`,
      `DTEND;TZID=Asia/Riyadh:${ymd}T${pad(endH)}${pad(endMin % 60)}00`,
      `SUMMARY:${esc(`Daily five — ${w.topic}`)}`,
      `DESCRIPTION:${esc(desc)}`,
      ...(SITE ? [`URL:${SITE}`] : []),
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Daily five",
      "END:VALARM",
      "END:VEVENT",
    );
    events++;
  }
}
lines.push("END:VCALENDAR");

mkdirSync(resolve(root, "public"), { recursive: true });
const folded = lines.map(fold).join("\r\n") + "\r\n";
writeFileSync(resolve(root, "public/study.ics"), folded, "utf8");
console.log(`study.ics — ${events} events across ${weeks.length} weeks`);
