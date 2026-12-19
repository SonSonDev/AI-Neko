import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands } from '../src/discord/commands.js';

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

test('/synthese takes one required string option named depuis', () => {
  const synthese = commands.find((c) => c.name === 'synthese');
  assert.equal(synthese.options.length, 1);
  assert.equal(synthese.options[0].name, 'depuis');
  assert.equal(synthese.options[0].required, true);
});
