export const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
export const MIN_YEAR = 1900;
export const MAX_YEAR = 9999;

const DAY_MS = 86_400_000;
const RESET_PATTERN = /^(?:Reset\s+Time\s*[:：]?\s*)?(?:(\d{4})([-/.])(\d{1,2})\2(\d{1,2})[ T]+)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/i;

export interface ParsedResetTime {
  date: Date;
  hasSeconds: boolean;
}

export function parseResetTime(text: string, nowMs: number = Date.now()): ParsedResetTime | null {
  const match = RESET_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, yearText, , monthText, dayText, hourText, minuteText, secondText] = match;
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = secondText === undefined ? 0 : Number(secondText);
  if (hour > 23 || minute > 59 || second > 59) return null;

  const hasDate = yearText !== undefined;
  const singapore = new Date(nowMs + UTC8_OFFSET_MS);
  const year = hasDate ? Number(yearText) : singapore.getUTCFullYear();
  const month = hasDate ? Number(monthText) - 1 : singapore.getUTCMonth();
  const day = hasDate ? Number(dayText) : singapore.getUTCDate();
  if (hasDate && (year < MIN_YEAR || year > MAX_YEAR)) return null;

  const sourceMs = Date.UTC(year, month, day, hour, minute, second);
  const source = new Date(sourceMs);
  if (source.getUTCFullYear() !== year || source.getUTCMonth() !== month
    || source.getUTCDate() !== day || source.getUTCHours() !== hour
    || source.getUTCMinutes() !== minute || source.getUTCSeconds() !== second) return null;

  let timestamp = sourceMs - UTC8_OFFSET_MS;
  if (!hasDate && timestamp <= nowMs) timestamp += DAY_MS;
  return { date: new Date(timestamp), hasSeconds: secondText !== undefined };
}

const formatters = new Map<string, Intl.DateTimeFormat>();

export function formatLocalTime(
  date: Date,
  hasSeconds = false,
  locale?: string,
  timeZone?: string,
): string {
  const key = `${locale ?? ''}|${timeZone ?? ''}|${hasSeconds ? 's' : ''}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: 'numeric', minute: '2-digit',
      ...(hasSeconds ? { second: '2-digit' } : {}),
      timeZoneName: 'short',
      ...(timeZone ? { timeZone } : {}),
    });
    formatters.set(key, formatter);
  }
  return formatter.format(date);
}

export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
