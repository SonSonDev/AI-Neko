// Looks up the server display name (nickname) of each user id, once per answer. Messages fetched from
// the API often carry no cached member, so without this the model would see plain usernames while
// people write to each other with their nicknames. A user who left the server, or any failed lookup,
// is simply absent from the result: the caller falls back to the global name or username.
export async function loadMemberNames(guild, userIds) {
  const names = new Map();
  if (!guild) return names;

  await Promise.all(
    [...userIds].map(async (id) => {
      try {
        const member = guild.members.cache.get(id) ?? (await guild.members.fetch(id));
        names.set(id, member.displayName);
      } catch {
        // fallback described above
      }
    }),
  );
  return names;
}
