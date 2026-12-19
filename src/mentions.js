// Pure helpers that make Discord mentions and display names meaningful to the model, and turn the
// model's "@Name" back into real Discord mentions. No Discord client, no network: plain data in, plain
// data out (messages are duck-typed so tests can use simple objects).
//
// A "participants" value is `{ names: Map<id, name>, roster: [{ id, name, username }] }`:
// - `names` resolves every known id (the bot included) to the name the model sees;
// - `roster` lists the people the model may address (the bot itself is left out).

const EMPTY_PARTICIPANTS = { names: new Map(), roster: [] };

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function entryFromUser(user, { memberNames, member } = {}) {
  return {
    id: user.id,
    username: user.username,
    name: memberNames?.get(user.id) ?? member?.displayName ?? user.globalName ?? user.username,
  };
}

// Builds the participants value from entries `{ id, name, username }`. Two people sharing a name
// (case-insensitive) get their username appended so the model, and the linker, can tell them apart.
export function createParticipants(entries, { excludeId } = {}) {
  const unique = new Map();
  for (const entry of entries) {
    if (!unique.has(entry.id)) unique.set(entry.id, entry);
  }

  const counts = new Map();
  for (const { name } of unique.values()) {
    const key = name.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const names = new Map();
  const roster = [];
  for (const entry of unique.values()) {
    const name =
      counts.get(entry.name.toLowerCase()) > 1 && entry.username ? `${entry.name} (${entry.username})` : entry.name;
    names.set(entry.id, name);
    if (entry.id !== excludeId) roster.push({ id: entry.id, name, username: entry.username });
  }
  return { names, roster };
}

// Ids of every user whose name may be needed: authors, mentioned users, the author replied to, and the
// person who ran the slash command that produced a bot message.
export function collectUserIds(messages) {
  const ids = new Set();
  for (const msg of messages) {
    if (msg.system) continue;
    ids.add(msg.author.id);
    for (const id of msg.mentions?.users?.keys() ?? []) ids.add(id);
    if (msg.mentions?.repliedUser) ids.add(msg.mentions.repliedUser.id);
    if (msg.interactionMetadata?.user) ids.add(msg.interactionMetadata.user.id);
  }
  return ids;
}

// `memberNames` (id -> server display name) is optional: history messages fetched from the API often
// have no cached member, so the handler looks the names up once and passes them in.
export function buildParticipants(messages, { botUserId, memberNames } = {}) {
  const entries = [];
  for (const msg of messages) {
    if (msg.system) continue;
    entries.push(entryFromUser(msg.author, { memberNames, member: msg.member }));
    for (const user of msg.mentions?.users?.values() ?? []) entries.push(entryFromUser(user, { memberNames }));
    if (msg.mentions?.repliedUser) entries.push(entryFromUser(msg.mentions.repliedUser, { memberNames }));
    if (msg.interactionMetadata?.user) entries.push(entryFromUser(msg.interactionMetadata.user, { memberNames }));
  }
  return createParticipants(entries, { excludeId: botUserId });
}

// Replaces raw mention syntax in a message with readable names: <@id> -> @Name, <@&id> -> @Role,
// <#id> -> #channel. An id we know nothing about is left untouched.
export function resolveMentionsInText(text, msg, names = EMPTY_PARTICIPANTS.names) {
  return text
    .replace(/<@!?(\d+)>/g, (raw, id) => {
      const user = msg.mentions?.users?.get(id);
      const name = names.get(id) ?? (user ? (user.globalName ?? user.username) : undefined);
      return name ? `@${name}` : raw;
    })
    .replace(/<@&(\d+)>/g, (raw, id) => {
      const role = msg.mentions?.roles?.get(id);
      return role ? `@${role.name}` : raw;
    })
    .replace(/<#(\d+)>/g, (raw, id) => {
      const channel = msg.mentions?.channels?.get(id);
      return channel ? `#${channel.name}` : raw;
    });
}

// Name of the author a message replies to, or null when it is not a reply.
export function replyTargetName(msg, names = EMPTY_PARTICIPANTS.names) {
  const user = msg.mentions?.repliedUser;
  if (!user) return null;
  return names.get(user.id) ?? user.globalName ?? user.username;
}

// Text appended to the system instruction so the model knows who is in the thread and under which names.
export function describeParticipants({ roster }) {
  return roster
    .map(({ name, username }) =>
      username && username.toLowerCase() !== name.toLowerCase()
        ? `- ${name} (nom d'utilisateur : ${username})`
        : `- ${name}`,
    )
    .join('\n');
}

// Turns "@Name" written by the model into a real mention "<@id>", for roster members only.
// Longest names first, case-insensitive, whole words only, and never inside code spans or blocks
// (a mention there would show as raw text). The username also works as an alias when it does not
// clash with a display name. Returns the new text and the ids that were linked.
export function linkMentions(text, { roster }) {
  if (roster.length === 0) return { text, mentionedIds: [] };

  const idByName = new Map(roster.map((p) => [p.name.toLowerCase(), p.id]));
  for (const { username, id } of roster) {
    if (username && !idByName.has(username.toLowerCase())) idByName.set(username.toLowerCase(), id);
  }

  const keys = [...idByName.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])@(${keys.map(escapeRegExp).join('|')})(?![\\p{L}\\p{N}_])`,
    'giu',
  );

  const mentioned = new Set();
  const linked = text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(pattern, (_match, name) => {
            const id = idByName.get(name.toLowerCase());
            mentioned.add(id);
            return `<@${id}>`;
          }),
    )
    .join('');

  return { text: linked, mentionedIds: [...mentioned] };
}

// Only the listed users can be pinged: no @everyone, @here or role, and no ping of the replied author.
export function buildAllowedMentions(userIds = []) {
  return { parse: [], users: userIds, repliedUser: false };
}
