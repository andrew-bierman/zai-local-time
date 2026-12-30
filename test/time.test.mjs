import assert from 'node:assert/strict';
import { test } from 'bun:test';
import { formatLocalTime, parseResetTime, UTC8_OFFSET_MS } from '../src/time.ts';

const utc = (text) => Date.parse(text);
const parsed = (text, now = utc('2026-10-24T03:00:00Z')) => parseResetTime(text, now);
const local = (text, zone, now) => formatLocalTime(parsed(text, now).date, false, 'en-US', zone);

test('parses consistent date separators and preserves explicit seconds', () => {
  for (const text of ['2026-10-24 12:15', '2026/10/24 12:15', '2026.10.24 12:15', 'Reset Time: 2026-10-24T12:15:30']) {
    assert.ok(parsed(text));
  }
  assert.equal(parsed('2026-10-24 12:15').date.getTime(), utc('2026-10-24T04:15:00Z'));
  assert.equal(parsed('2026-10-24 12:15').hasSeconds, false);
  assert.equal(parsed('2026-10-24 12:15:30').date.getTime(), utc('2026-10-24T04:15:30Z'));
  assert.equal(parsed('2026-10-24 12:15:30').hasSeconds, true);
  assert.match(formatLocalTime(parsed('2026-10-24 12:15:30').date, true, 'en-US', 'Asia/Singapore'), /12:15:30/);
  assert.doesNotMatch(formatLocalTime(parsed('2026-10-24 12:15').date, false, 'en-US', 'Asia/Singapore'), /12:15:00/);
});

test('rejects mixed separators, invalid dates, times and out-of-range years', () => {
  for (const text of [
    '2026-10/24 12:15', '2026.10-24 12:15', '2026/10.24 12:15',
    '2026-02-29 12:00', '2026-04-31 12:00', '2100-02-29 12:00',
    '1899-12-31 12:00', '0000-01-01 12:00', '2026-10-24 24:00',
    '2026-10-24 12:60', '2026-10-24 12:00:60', '10-24 12:00',
  ]) assert.equal(parsed(text), null, text);
  for (const text of ['2024-02-29 12:00', '2000-02-29 12:00', '1900-01-01 12:00', '9999-12-31 12:00']) {
    assert.ok(parsed(text), text);
  }
  for (const text of ['2024-02-29 00:00', '2000-02-29 23:59:59']) {
    assert.equal(parsed(text).date.getTime(), utc(`${text.slice(0, 10)}T${text.slice(11)}Z`) - UTC8_OFFSET_MS);
  }
});

test('time-only rollover reads the clock once and crosses Singapore midnight deterministically', () => {
  assert.equal(parsed('23:30', utc('2026-10-24T15:29:59Z')).date.getTime(), utc('2026-10-24T15:30:00Z'));
  assert.equal(parsed('23:30', utc('2026-10-24T15:30:00Z')).date.getTime(), utc('2026-10-25T15:30:00Z'));
  assert.equal(parsed('00:15', utc('2026-12-31T15:59:00Z')).date.getTime(), utc('2026-12-31T16:15:00Z'));

  const originalNow = Date.now;
  let calls = 0;
  Date.now = () => {
    calls += 1;
    return utc('2026-10-24T15:29:59Z') + (calls - 1) * 1000;
  };
  try {
    assert.equal(parseResetTime('23:30').date.getTime(), utc('2026-10-24T15:30:00Z'));
    assert.equal(calls, 1);
  } finally {
    Date.now = originalNow;
  }
});

test('formats DST transitions including gaps, ambiguous hours and Southern Hemisphere zones', () => {
  assert.match(local('2026-03-08 16:59', 'America/Denver'), /Mar 8, 2026.*1:59.*MST/);
  assert.match(local('2026-03-08 17:00', 'America/Denver'), /Mar 8, 2026.*3:00.*MDT/);

  const firstOneAM = local('2026-11-01 15:00', 'America/Denver');
  const secondOneAM = local('2026-11-01 16:00', 'America/Denver');
  assert.match(firstOneAM, /Nov 1, 2026.*1:00.*AM MDT/);
  assert.match(secondOneAM, /Nov 1, 2026.*1:00.*AM MST/);

  const sydneyBefore = local('2026-04-04 23:30', 'Australia/Sydney');
  const sydneyAfter = local('2026-04-05 00:30', 'Australia/Sydney');
  assert.match(sydneyBefore, /Apr 5, 2026.*2:30/);
  assert.match(sydneyAfter, /Apr 5, 2026.*2:30/);
  assert.notEqual(sydneyBefore, sydneyAfter);

  assert.match(local('2026-12-31 19:30', 'Pacific/Auckland'), /Jan 1, 2027.*12:30/);
});

test('formats half/fractional offsets, same-zone UTC+8 and date-line rollovers', () => {
  assert.match(local('2026-10-24 12:15', 'Asia/Singapore'), /Oct 24, 2026.*12:15.*PM/);
  assert.match(local('2026-10-24 12:15', 'Asia/Kolkata'), /Oct 24, 2026.*9:45.*AM/);
  assert.match(local('2026-10-24 12:15', 'Pacific/Chatham'), /Oct 24, 2026.*6:00.*PM/);
  assert.match(local('2026-10-24 12:15', 'America/St_Johns'), /Oct 24, 2026.*1:45.*AM/);
  assert.match(local('2026-01-01 00:30', 'America/Denver'), /Dec 31, 2025.*9:30.*AM/);
});
