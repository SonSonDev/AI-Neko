import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllowedMentions,
  buildParticipants,
  collectUserIds,
  createParticipants,
  describeParticipants,
  linkMentions,
  replyTargetName,
  resolveMentionsInText,
} from '../src/mentions.js';

const user = (id, username, globalName = null) => ({ id, username, globalName });
const alice = user('1', 'alice_01', 'Alice G');
const bob = user('2', 'bob_02');

function msg({ author, content = '', mentions = {}, member = null, system = false }) {
  return {
    system,
    content,
    author,
    member,
    mentions: {
      users: new Map((mentions.users ?? []).map((u) => [u.id, u])),
      roles: new Map((mentions.roles ?? []).map((r) => [r.id, r])),
      channels: new Map((mentions.channels ?? []).map((c) => [c.id, c])),
      repliedUser: mentions.repliedUser ?? null,
    },
  };
}

test('createParticipants lists everyone but the excluded id, and still resolves that id', () => {
  const p = createParticipants(
    [
      { id: '1', name: 'Alice', username: 'alice_01' },
      { id: '9', name: 'Neko', username: 'neko' },
    ],
    { excludeId: '9' },
  );
  assert.deepEqual(
    p.roster.map((r) => r.name),
    ['Alice'],
  );
  assert.equal(p.names.get('9'), 'Neko');
});

test('createParticipants tells apart two people with the same name', () => {
  const p = createParticipants([
    { id: '1', name: 'Sam', username: 'sam_a' },
    { id: '2', name: 'sam', username: 'sam_b' },
    { id: '3', name: 'Bob', username: 'bob' },
  ]);
  assert.equal(p.names.get('1'), 'Sam (sam_a)');
  assert.equal(p.names.get('2'), 'sam (sam_b)');
  assert.equal(p.names.get('3'), 'Bob');
});

test('buildParticipants prefers the looked-up nickname, then the member, then global name, then username', () => {
  const messages = [
    msg({ author: alice }),
    msg({ author: bob, member: { displayName: 'Bobby' } }),
    msg({ author: user('3', 'carol'), content: 'x' }),
  ];
  const withLookup = buildParticipants(messages, { memberNames: new Map([['1', 'Alice Nick']]) });
  assert.equal(withLookup.names.get('1'), 'Alice Nick');
  assert.equal(withLookup.names.get('2'), 'Bobby');
  assert.equal(withLookup.names.get('3'), 'carol');
  const withoutLookup = buildParticipants(messages);
  assert.equal(withoutLookup.names.get('1'), 'Alice G');
});

test('buildParticipants includes people who are only mentioned or replied to, and ignores system messages', () => {
  const carol = user('3', 'carol');
  const dave = user('4', 'dave');
  const p = buildParticipants([
    msg({ author: alice, mentions: { users: [carol], repliedUser: dave } }),
    msg({ author: user('5', 'ghost'), system: true }),
  ]);
  assert.deepEqual(
    p.roster.map((r) => r.id).sort(),
    ['1', '3', '4'],
  );
});

test('buildParticipants keeps the bot out of the roster but resolves its name', () => {
  const neko = user('9', 'neko_bot', 'Neko');
  const p = buildParticipants([msg({ author: alice }), msg({ author: neko })], { botUserId: '9' });
  assert.deepEqual(
    p.roster.map((r) => r.id),
    ['1'],
  );
  assert.equal(p.names.get('9'), 'Neko');
});

test('collectUserIds gathers authors, mentioned users and the replied author', () => {
  const ids = collectUserIds([
    msg({ author: alice, mentions: { users: [bob], repliedUser: user('3', 'carol') } }),
    msg({ author: user('4', 'sys'), system: true }),
  ]);
  assert.deepEqual([...ids].sort(), ['1', '2', '3']);
});

test('resolveMentionsInText turns user, nickname-form, role and channel mentions into names', () => {
  const m = msg({
    author: alice,
    mentions: { users: [bob], roles: [{ id: '70', name: 'Modos' }], channels: [{ id: '80', name: 'general' }] },
  });
  const names = new Map([['2', 'Bobby']]);
  assert.equal(
    resolveMentionsInText('hey <@2> and <@!2>, ping <@&70> in <#80>', m, names),
    'hey @Bobby and @Bobby, ping @Modos in #general',
  );
});

test('resolveMentionsInText falls back to the mentioned user object, and leaves unknown ids alone', () => {
  const m = msg({ author: alice, mentions: { users: [bob] } });
  assert.equal(resolveMentionsInText('<@2> <@999> <@&5> <#6>', m, new Map()), '@bob_02 <@999> <@&5> <#6>');
});

test('replyTargetName returns the replied author name, or null', () => {
  const names = new Map([['2', 'Bobby']]);
  assert.equal(replyTargetName(msg({ author: alice, mentions: { repliedUser: bob } }), names), 'Bobby');
  assert.equal(replyTargetName(msg({ author: alice, mentions: { repliedUser: bob } }), new Map()), 'bob_02');
  assert.equal(replyTargetName(msg({ author: alice }), names), null);
});

test('describeParticipants shows the username only when it adds information', () => {
  const p = createParticipants([
    { id: '1', name: 'Alice', username: 'alice_01' },
    { id: '2', name: 'bob', username: 'Bob' },
  ]);
  assert.equal(describeParticipants(p), "- Alice (nom d'utilisateur : alice_01)\n- bob");
});

const roster = (...entries) => createParticipants(entries.map(([id, name, username]) => ({ id, name, username })));

test('linkMentions turns @Name into a real mention, case-insensitively', () => {
  const p = roster(['1', 'Alice', 'alice_01'], ['2', 'Bob', 'bob_02']);
  const { text, mentionedIds } = linkMentions('Salut @alice et @BOB !', p);
  assert.equal(text, 'Salut <@1> et <@2> !');
  assert.deepEqual(mentionedIds.sort(), ['1', '2']);
});

test('linkMentions accepts names with spaces and the username as an alias', () => {
  const p = roster(['1', 'Alice Nick', 'alice_01']);
  assert.equal(linkMentions('@Alice Nick puis @alice_01', p).text, '<@1> puis <@1>');
});

test('linkMentions prefers the longest name and never matches a prefix of a longer word', () => {
  const p = roster(['1', 'Al', 'al'], ['2', 'Alice', 'alice']);
  assert.equal(linkMentions('@Alice et @Al', p).text, '<@2> et <@1>');
  assert.equal(linkMentions('@Alicia', p).text, '@Alicia');
});

test('linkMentions ignores unknown names, e-mail addresses, everyone and here', () => {
  const p = roster(['1', 'Alice', 'alice']);
  const input = '@Zed, mail me@Alice.example, @everyone, @here';
  assert.equal(linkMentions(input, p).text, input);
  assert.deepEqual(linkMentions(input, p).mentionedIds, []);
});

test('linkMentions leaves code spans and blocks untouched', () => {
  const p = roster(['1', 'Alice', 'alice']);
  const input = 'a @Alice, `@Alice`, ```\n@Alice\n```, @Alice';
  assert.equal(linkMentions(input, p).text, 'a <@1>, `@Alice`, ```\n@Alice\n```, <@1>');
});

test('linkMentions escapes regular-expression characters in names', () => {
  const p = roster(['1', 'a.b (x)', 'ab']);
  assert.equal(linkMentions('@a.b (x) ok, @aXb (x) no', p).text, '<@1> ok, @aXb (x) no');
});

test('linkMentions does nothing with an empty roster', () => {
  assert.deepEqual(linkMentions('@Alice', { roster: [] }), { text: '@Alice', mentionedIds: [] });
});

test('buildAllowedMentions only allows the listed users: no everyone, here, roles or reply ping', () => {
  assert.deepEqual(buildAllowedMentions(['1', '2']), { parse: [], users: ['1', '2'], repliedUser: false });
  assert.deepEqual(buildAllowedMentions(), { parse: [], users: [], repliedUser: false });
});

test('the person who ran a slash command is a participant, even if they never wrote in the thread', () => {
  const starter = { ...msg({ author: user('9', 'neko_bot', 'Neko') }), interactionMetadata: { user: alice } };
  assert.ok(collectUserIds([starter]).has('1'));
  const p = buildParticipants([starter], { botUserId: '9' });
  assert.deepEqual(
    p.roster.map((r) => r.id),
    ['1'],
  );
});
