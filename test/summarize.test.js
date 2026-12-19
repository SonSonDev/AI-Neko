import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummaryContents, summaryInstruction } from '../src/gemini/summarize.js';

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
