import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands } from '../src/discord/commands.js';
import { SUMMARY_MODES } from '../src/gemini/summarize.js';

// Discord limits: names 1-32 lowercase characters, descriptions 1-100 characters.
test('every command and option respects Discord naming and length limits', () => {
  assert.ok(commands.length >= 2);
  for (const command of commands) {
    for (const item of [command, ...(command.options ?? [])]) {
      assert.match(item.name, /^[\p{Ll}\p{Lo}\p{N}_-]{1,32}$/u, item.name);
      assert.ok(item.description.length >= 1 && item.description.length <= 100, `${item.name}: ${item.description.length}`);
    }
  }
});

test('command names are unique', () => {
  const names = commands.map((c) => c.name);
  assert.equal(new Set(names).size, names.length);
});

test('/synthese takes a required `depuis` and an optional `mode` limited to the supported modes', () => {
  const synthese = commands.find((c) => c.name === 'synthese');
  assert.deepEqual(
    synthese.options.map((o) => o.name),
    ['depuis', 'mode'],
  );
  assert.equal(synthese.options[0].required, true);
  assert.ok(!synthese.options[1].required);
  assert.deepEqual(
    synthese.options[1].choices.map((c) => c.value),
    SUMMARY_MODES,
  );
  for (const choice of synthese.options[1].choices) assert.ok(choice.name.length <= 100);
});
