import type { Event, TypeOfDefinition } from "types";
import { db, values } from "database/index";
import { createCase, type Case } from "database/moderation";
import { discardTimeout } from "utils/scheduler";
import { AuditLogEvent } from "discord.js";
import { safeUser } from "utils/safeThings";

export default (async function run(ban) {
  try {
    // sleep just in case Discord audit logs are a bit slow
    Bun.sleepSync(900);

    const userId = ban.user.id;

    const bans = values<TypeOfDefinition<Case>>(
      await db`SELECT t.*
      FROM moderation t
      WHERE t.type = ${"BAN"}
        AND t.target_id = ${userId}
        AND t.guild_id = ${ban.guild.id}
        AND t.expires_at IS NOT NULL
        AND t.expires_at > now()
        AND NOT EXISTS (
          SELECT 1
          FROM moderation t2
          WHERE t2.target_id = t.target_id
            AND t2.timestamp > t.timestamp
            AND t2.type = ${"BAN"}
            AND t2.guild_id = t.guild_id
        )
        AND NOT EXISTS (
          SELECT 1
          FROM moderation t3
          WHERE t3.type = ${"UNBAN"}
            AND t3.target_id = t.target_id
            AND t3.guild_id = t.guild_id
            AND t3.timestamp > t.timestamp
        )
      ORDER BY t.timestamp DESC
      LIMIT 1`,
    );

    if (bans.length === 0) return;

    // if there's more we likely don't care about them, 1st is latest
    const foundBan = bans[0];

    discardTimeout("Unbans", `${ban.guild.id}-${ban.user.id}`);

    const banAuditLogs = await ban.guild.fetchAuditLogs({
      limit: 5,
      type: AuditLogEvent.MemberBanRemove,
    });
    const banAuditLog = banAuditLogs.entries.find(entry => {
      return (
        entry.targetId === userId &&
        entry.createdTimestamp >= foundBan.timestamp.epochMilliseconds - 5000
      );
    });
    const author = banAuditLog?.executorId
      ? await safeUser(ban.client, banAuditLog.executorId)
      : ban.client.user;
    await createCase(
      ban.guild,
      ban.user,
      "UNBAN",
      author,
      `Unbanned early (tempban issued in #${foundBan.id}, revoked now without Sokora).${banAuditLog?.executorId ? "" : " Unable to fetch author of the unban, so Sokora is shown."}`,
    );
  } catch (error) {
    console.error("Failed to patch guildBanRemove:", error, ban.toJSON());
  }
} as Event<"guildBanRemove">);
