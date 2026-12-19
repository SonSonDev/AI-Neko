const DISCORD_EPOCH = 1420070400000n;
const PAGE_SIZE = 100;

// Discord ids embed their creation time: the first id that can exist at a given instant.
export function snowflakeAt(ms) {
  return String((BigInt(Math.trunc(ms)) - DISCORD_EPOCH) << 22n);
}

// Messages of a channel or thread created after `since` (a Date), oldest first.
//
// It pages BACKWARDS from the newest message and stops as soon as a page reaches the start of the
// window, so only the window itself (plus at most one page) is read, however long the channel is.
// When the window holds more than `maxMessages`, the newest ones are kept: `truncated` is then true
// and the caller should say the start of the window was not covered.
export async function fetchMessagesSince(channel, since, { maxMessages = 3000 } = {}) {
  const sinceId = BigInt(snowflakeAt(since.getTime()));
  const collected = []; // newest first
  let before;
  let reachedStart = false;

  while (collected.length <= maxMessages && !reachedStart) {
    const batch = await channel.messages.fetch({ limit: PAGE_SIZE, ...(before ? { before } : {}) });
    const page = [...batch.values()].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1));

    for (const message of page) {
      if (BigInt(message.id) > sinceId) collected.push(message);
      else reachedStart = true;
    }
    if (page.length < PAGE_SIZE) reachedStart = true;
    if (!reachedStart) before = page.at(-1).id;
  }

  const truncated = collected.length > maxMessages;
  return { messages: collected.slice(0, maxMessages).reverse(), truncated };
}
