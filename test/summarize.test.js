import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSummaryContents,
  buildSummaryInstruction,
  DEFAULT_SUMMARY_MODE,
  SUMMARY_MODES,
  summaryInstruction,
} from '../src/gemini/summarize.js';

test('the summary request is one user turn: header, blank line, transcript', () => {
  const contents = buildSummaryContents('[14:00] Alice: hi', {
    channelName: 'general',
    from: '19/12 14:00',
    to: '19/12 15:00',
    count: 12,
  });
  assert.equal(contents.length, 1);
  assert.equal(contents[0].role, 'user');
  assert.equal(
    contents[0].parts[0].text,
    'Salon : general\nPériode : du 19/12 14:00 au 19/12 15:00\nMessages : 12\n\n[14:00] Alice: hi',
  );
});

test('the summary instruction forbids "@" for names and markdown headings', () => {
  assert.match(summaryInstruction, /SANS "@"/);
  assert.match(summaryInstruction, /jamais de titres markdown/);
});

test('the neutral mode is the default and uses the plain summary instruction', () => {
  assert.equal(DEFAULT_SUMMARY_MODE, 'summary');
  assert.equal(buildSummaryInstruction('summary'), summaryInstruction);
  assert.equal(buildSummaryInstruction('nonsense'), summaryInstruction);
  assert.equal(buildSummaryInstruction(undefined), summaryInstruction);
});

test('the avis mode keeps the summary first and adds a separate, labelled section without teasing', () => {
  const text = buildSummaryInstruction('opinion');
  assert.ok(text.startsWith(summaryInstruction));
  assert.match(text, /Le mot de Neko/);
  assert.match(text, /Précisions/);
  assert.match(text, /Critique/);
  assert.match(text, /à vérifier/);
  assert.doesNotMatch(text, /remettre les participants à leur place/);
});

test('the recadrage mode adds teasing with explicit limits', () => {
  const text = buildSummaryInstruction('roast');
  assert.ok(text.startsWith(buildSummaryInstruction('opinion')));
  assert.match(text, /remettre les participants à leur place/);
  assert.match(text, /UNIQUEMENT leurs arguments et leur comportement/);
  assert.match(text, /Interdit : les insultes/);
  assert.match(text, /vraie dispute/);
});

test('every mode has an instruction and the modes are the three announced ones', () => {
  assert.deepEqual(SUMMARY_MODES, ['summary', 'opinion', 'roast']);
  assert.equal(new Set(SUMMARY_MODES.map(buildSummaryInstruction)).size, 3);
});

test('the date helper used by the summary modes names the day and the zone', async () => {
  const { currentDateLine } = await import('../src/gemini/persona.js');
  assert.match(currentDateLine(new Date('2026-12-19T18:44:00Z'), 'Europe/Paris'), /19 décembre 2026.*Europe\/Paris/);
});
