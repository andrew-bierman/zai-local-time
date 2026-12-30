---
title: Time zone and DST handling
date: 2026-10-24
---

## Source times are fixed UTC+8

z.ai displays Coding Plan reset times in Singapore time (UTC+8). Singapore observes
no daylight saving time, so the script treats the source zone as the fixed offset
`UTC8_OFFSET_MS = +8 hours` rather than an IANA zone. Parsing converts the source
wall-clock value to an instant with `Date.UTC(...) - UTC8_OFFSET_MS`.

The clock is read once per parse (`nowMs`, defaulting to `Date.now()`). Time-only
values are interpreted as their next occurrence in Singapore: the current Singapore
calendar date is derived from that same `nowMs`, and a time at or before `nowMs` rolls
forward by one day. This keeps behaviour deterministic at Singapore midnight and makes
pure unit tests possible without patching the global clock.

## Parsing and validation

Recognized input is an optional `Reset Time:` label followed by either:

- `YYYY-MM-DD HH:mm[:ss]`, using the same separator (`-`, `/`, or `.`) for both date
  parts, or
- `HH:mm[:ss]`, interpreted against the Singapore calendar date as above.

Validation rejects mixed date separators, years outside `1900..9999`, and impossible
calendar dates such as `2026-02-29` or `2100-02-29`. Round-tripping the constructed
timestamp through UTC checks that day, month, hour, minute, and second values are all
in range, so leap years (`2024-02-29`, `2000-02-29`) are accepted while non-leap
century years (`1900`, `2100`) are rejected. Explicit seconds are preserved and
formatted; sources without seconds omit seconds from the annotation.

## Local formatting across zones and DST

Formatting uses `Intl.DateTimeFormat` with the browser's locale and resolved local
time zone by default, or an explicit zone in tests. Because conversion starts from an
absolute instant, local output always reflects the offset in effect at the reset date:

- **Spring-forward gaps**: a source time landing inside a nonexistent local wall-clock
  hour formats using the post-transition offset (for example, Denver `16:59` UTC+8
  formats as 1:59 AM MST and `17:00` as 3:00 AM MDT).
- **Fall-back ambiguous hours**: the two instants that share a local wall-clock time
  format with their respective offsets (`MDT` then `MST`), so they remain distinct.
- **Southern Hemisphere DST**: transitions such as Sydney's April fall-back and
  Auckland's New Year rollover follow the zone rules for the target instant.
- **Fractional and half-hour offsets**: `Asia/Kolkata` (+05:30), `Pacific/Chatham`
  (+12:45/+13:45), and `America/St_Johns` (-03:30/-02:30) are delegated to the
  runtime's IANA time-zone database.
- **Same-zone and date-line rollovers**: UTC+8 formatting stays on the source wall
  clock, while zones west or east of the date line can show the previous or next
  calendar day and year.

Short zone names (`timeZoneName: 'short'`) come from the runtime's locale data.
Formatters are cached by locale, zone, and seconds precision to keep rescans cheap.

## DOM and SPA lifecycle

The userscript only annotates reset labels under `/manage-apikey` and its subpaths,
including the exact `/manage-apikey` route. It observes page mutations with a
coalesced scan, disconnects while writing its own labels, and re-scans on
`popstate` and `hashchange` so client-side navigation works without DOM mutations.
Startup waits for `DOMContentLoaded` if `document.body` is unavailable.

Each source text node maps to one separate `<span data-zai-local-time>` annotation.
Rescans update text, `title`, and `aria-label` only when changed and insert the label
only when it is not already the next sibling, avoiding redundant DOM writes.
Annotation text is excluded from reset-label detection, and existing annotations are
stripped from ancestor label checks so multiple identical reset values in one
container each receive exactly one annotation. Removed or invalidated sources have
their annotations removed.

## Verification

`test/time.test.mjs` covers parsing rules, leap years, single-clock rollover, DST gap
and ambiguous instants, fractional offsets, same-zone output, and date-line/year
rollovers. `test/userscript.test.mjs` exercises the built artifact in jsdom for DOM
idempotence, multiple annotations, route matching, SPA events, and accessibility.
Run `bun run check`, `bun run build`, and `bun test`.
