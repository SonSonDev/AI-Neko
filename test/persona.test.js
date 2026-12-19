import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemInstruction, currentDateLine, systemInstruction } from '../src/gemini/persona.js';

const NOW = new Date('2026-12-19T18:44:00Z'); // 19:44 in Paris

test('the current date and time come from the clock and the zone, not from the model', () => {
  const line = currentDateLine(NOW, 'Europe/Paris');
  assert.match(line, /samedi 19 décembre 2026/);
  assert.match(line, /19:44/);
  assert.match(line, /Europe\/Paris/);
  assert.match(currentDateLine(NOW, 'Asia/Tokyo'), /20 décembre 2026/);
});

test('the chat instruction holds the persona, the date and its guidance, in that order', () => {
  const text = buildSystemInstruction({ now: NOW, timeZone: 'Europe/Paris' });
  assert.ok(text.startsWith(systemInstruction));
  assert.ok(text.indexOf('Date et heure actuelles') > systemInstruction.length);
  assert.match(text, /Ne contredis jamais cette date/);
  assert.match(text, /vérifie la date de publication/);
  assert.doesNotMatch(text, /Participants du thread/);
});

test('the participants note is appended last when there is one', () => {
  const text = buildSystemInstruction({ participantsNote: '- Alice', now: NOW, timeZone: 'Europe/Paris' });
  assert.ok(text.endsWith('Participants du thread :\n- Alice'));
  assert.ok(text.indexOf('Date et heure actuelles') < text.indexOf('Participants du thread'));
});
