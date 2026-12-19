import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, formatClock, formatDateTime, isValidTimeZone, parseSince } from '../src/time.js';

const PARIS = 'Europe/Paris';
// 2026-12-19 16:00 in Paris (winter time, UTC+1).
const NOW = new Date('2026-12-19T15:00:00Z');
const parse = (input, options = {}) => parseSince(input, { now: NOW, timeZone: PARIS, ...options });
const iso = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.date.toISOString();
};

test('a clock time means today in the configured time zone', () => {
  assert.equal(iso(parse('14:30')), '2026-12-19T13:30:00.000Z');
  assert.equal(iso(parse('14h30')), '2026-12-19T13:30:00.000Z');
  assert.equal(iso(parse(' 9:05 ')), '2026-12-19T08:05:00.000Z');
});

test('a clock time that has not happened yet today means yesterday', () => {
  assert.equal(iso(parse('17:00')), '2026-12-18T16:00:00.000Z');
});

test('"1h30" without a unit letter is a clock time, not an offset', () => {
  assert.equal(iso(parse('1h30')), '2026-12-19T00:30:00.000Z');
});

test('an offset ending with a unit letter counts back from now', () => {
  assert.equal(iso(parse('2h')), '2026-12-19T13:00:00.000Z');
  assert.equal(iso(parse('45m')), '2026-12-19T14:15:00.000Z');
  assert.equal(iso(parse('45 min')), '2026-12-19T14:15:00.000Z');
  assert.equal(iso(parse('1j')), '2026-12-18T15:00:00.000Z');
  assert.equal(iso(parse('1d')), '2026-12-18T15:00:00.000Z');
  assert.equal(iso(parse('1j2h')), '2026-12-18T13:00:00.000Z');
  assert.equal(iso(parse('1h30m')), '2026-12-19T13:30:00.000Z');
});

test('a full date is taken as written, in the configured time zone', () => {
  assert.equal(iso(parse('2026-12-19 10:00')), '2026-12-19T09:00:00.000Z');
  assert.equal(iso(parse('19/12 10:00')), '2026-12-19T09:00:00.000Z');
  assert.equal(iso(parse('19/12/2025 10h00')), '2025-12-19T09:00:00.000Z');
});

test('a day and month still in the future means last year; an explicit future date is refused', () => {
  assert.equal(iso(parse('19/12 17:00')), '2025-12-19T16:00:00.000Z');
  assert.deepEqual(parse('2026-12-19 17:00'), { ok: false, reason: 'future' });
  assert.deepEqual(parse('20/12/2026 10:00'), { ok: false, reason: 'future' });
});

test('summer time and other zones are handled', () => {
  const summer = new Date('2026-07-01T10:00:00Z');
  assert.equal(iso(parse('09:00', { now: summer })), '2026-07-01T07:00:00.000Z');
  assert.equal(iso(parse('10:00', { timeZone: 'America/New_York' })), '2026-12-19T15:00:00.000Z');
});

test('the hour before the autumn clock change is read with the summer offset', () => {
  assert.equal(iso(parse('2026-10-25 01:30')), '2026-10-24T23:30:00.000Z');
});

test('impossible dates and times are reported as invalid', () => {
  assert.deepEqual(parse('25:00'), { ok: false, reason: 'invalid' });
  assert.deepEqual(parse('12:60'), { ok: false, reason: 'invalid' });
  assert.deepEqual(parse('31/02 10:00'), { ok: false, reason: 'invalid' });
  assert.deepEqual(parse('29/02 10:00'), { ok: false, reason: 'invalid' });
});

test('anything else is a format error, including absurd offsets', () => {
  for (const input of ['', 'abc', '14', 'hier', '10:5', '99999999d', '2 h 3']) {
    assert.deepEqual(parse(input), { ok: false, reason: 'format' }, input);
  }
});

test('formatting helpers use the zone, including across midnight', () => {
  const ms = Date.parse('2026-12-19T23:30:00Z');
  assert.equal(formatClock(ms, PARIS), '00:30');
  assert.equal(dayKey(ms, PARIS), '2026-12-20');
  assert.equal(formatDateTime(ms, PARIS), '20/12 00:30');
  assert.equal(formatDateTime(ms, 'UTC'), '19/12 23:30');
});

test('isValidTimeZone', () => {
  assert.equal(isValidTimeZone('Europe/Paris'), true);
  assert.equal(isValidTimeZone('Mars/Phobos'), false);
});
