import { getPendingBans } from "database/moderation";
import {
  type Client,
  ContainerBuilder,
  DiscordAPIError,
  type Guild,
  RESTJSONErrorCodes,
  TextDisplayBuilder,
  type User,
} from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { colorize, Sokolors } from "./colorize";
import { logChannel } from "./logChannel";
import { safeGuild, safeUser } from "./safeThings";
import { mention } from "./mention";
import { MILLISEC_1H } from "./constants";
import { client } from "botfile";
import { unban } from "features/mod/unban";

// TODO: unschedule bans on manual user unban or on guild remove
const scheduledUnbans = new Map<string, Timer>();

async function unbanUser(
  guild: Guild,
  target_id: string,
  moderator_id: string,
  caseId?: number,
): Promise<void> {
  if (!client.guilds.cache.has(guild.id)) {
    await errorEmbed(false, {
      client,
      title: `Sokora’s not in the guild ${guild.id}, yet there are scheduled bans in here.`,
      fileName: "unbanScheduler",
    });
    return;
  }

  let target: User;
  try {
    target = (await guild.bans.fetch(target_id)).user;
  } catch {
    return await errorEmbed(false, {
      client,
      title: `Failed to unban user ${target_id} in guild ${guild.id}.`,
      reason: "User not found in the guild’s ban list.",
      fileName: "unbanScheduler",
    });
  }

  const reason = `Temporary ban by <@${moderator_id}> has expired (cf. case ${caseId})`;

  await unban({
    guild,
    moderator: await safeUser(guild.client, moderator_id),
    isSilent: false,
    target: await safeUser(guild.client, target_id),
    reason,
  });

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## Unbanned ${mention(target.id, "USER")}`),
      new TextDisplayBuilder().setContent(reason),
      new TextDisplayBuilder().setContent(`-# User ID: ${target.id}`),
    )
    .setAccentColor(await colorize({ hue: Sokolors.Green }));

  await logChannel(guild, { components: [container], flags: "IsComponentsV2" });
}

export function scheduleUnban(
  client: Client,
  guild: Guild,
  user_id: string,
  moderator_id: string,
  delay: number,
  caseId?: number,
): Map<string, Timer> {
  const key = `${guild.id}-${user_id}`;
  if (scheduledUnbans.has(key)) clearTimeout(scheduledUnbans.get(key));

  const timeout = setTimeout(
    async () => {
      try {
        await unbanUser(guild, user_id, moderator_id, caseId);
      } catch (error) {
        await errorEmbed(true, {
          client,
          error,
          title: `Failed to unban user ${user_id} in guild ${guild.id}.`,

          fileName: "unbanScheduler",
        });
      }
      scheduledUnbans.delete(key);
    },
    // this math.min exists because apparently "delay" may surpass the limit
    // by being bigger than a signed int32 in some cases
    Math.min(delay, 2_147_483_646),
  );

  return scheduledUnbans.set(key, timeout);
}

export async function rescheduleUnbans(client: Client): Promise<void> {
  // hopefully a bot restart is faster than an hour lol, otherwise it might miss scheduled unbans
  const now = Temporal.Now.instant().epochMilliseconds - MILLISEC_1H;
  const bans = await getPendingBans(now);
  for (const ban of bans) {
    if (!ban.expires_at) continue;
    if (!ban.expires_at || !(ban.expires_at instanceof Temporal.Instant)) {
      await errorEmbed(true, {
        client,
        title: `Invalid expires_at value for ban: ${ban.expires_at}.`,
        fileName: "unbanScheduler",
      });
      continue;
    }

    try {
      const guild = await safeGuild(client, ban.guild_id);
      const guildBan = await guild.bans.fetch(ban.target_id);
      console.log("Rescheduling", ban.id);
      const delay = ban.expires_at.epochMilliseconds - now;
      if (delay > 0)
        scheduleUnban(client, guildBan.guild, ban.target_id, ban.moderator_id, delay, ban.id);
      else
        try {
          await unbanUser(guildBan.guild, ban.target_id, ban.moderator_id, ban.id);
        } catch (error) {
          await errorEmbed(true, {
            client,
            error,
            title: `Failed to unban user ${ban.target_id} in guild ${ban.guild_id}.`,
            fileName: "unbanScheduler",
          });
        }
    } catch (error) {
      if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.UnknownBan)
        console.warn(`User ${ban.target_id} is not banned.`);
      else console.error(`Failed to fetch ban of ${ban.target_id}:\n${error}`);
    }
  }
  console.log("Rescheduled bans.");
}
