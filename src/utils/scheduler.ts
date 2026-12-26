import {
  deleteGuildData,
  delPendingWipe,
  getPendingWipes,
  type PendingWipe,
} from "database/privacy";
import { type Case, getPendingUnbans } from "database/moderation";
import { MILLISEC_12H } from "./constants";
import { type Client, ContainerBuilder, TextDisplayBuilder, type User } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { colorize, Sokolors } from "./colorize";
import { safeGuild, safeUser } from "./safeThings";
import type { TypeOfDefinition } from "types";
import { unban } from "features/mod/unban";
import { logChannel } from "./logChannel";
import { mention } from "./mention";
import { Timeouts } from "states";

/**
 * Sets a timeout and stores it in state machine.
 *
 * @param key - On which state tracker to store it.
 * @param timeoutKey - Key to store it with.
 * @param callback - Callback of the timeout.
 * @param duration - Duration of the timeout.
 */
export function registerTimeout(
  key: keyof typeof Timeouts,
  timeoutKey: string,
  callback: () => void,
  duration: number,
): NodeJS.Timeout {
  // just in case
  discardTimeout(key, timeoutKey);
  const timeout = setTimeout(callback, duration);
  return Timeouts[key].set(timeoutKey, timeout);
}

/**
 * Discards a timeout.
 *
 * @param key - On which state tracker it is.
 * @param timeoutKey - Key its stored with.
 */
export function discardTimeout(key: keyof typeof Timeouts, timeoutKey: string): void {
  Timeouts[key].runOn(
    timeoutKey,
    timeout => {
      timeout.close();
    },
    true,
  );
}

/**
 * Sets an interval to schedule various things.
 */
export function scheduleTheSchedules(client: Client): void {
  setInterval(async () => {
    const now = Temporal.Now.instant();

    const pendingWipes = await getPendingWipes(now);
    const pendingUnbans = await getPendingUnbans(now);

    for (const wipe of pendingWipes)
      registerTimeout(
        "GuildWipes",
        wipe.payload.guild_id,
        async () => {
          await execPendingWipe(wipe.payload, client);
        },
        wipe.timeLeft,
      );

    for (const unban of pendingUnbans)
      registerTimeout(
        "Unbans",
        `${unban.payload.guild_id}-${unban.payload.target_id}`,
        async () => {
          await execPendingUnban(unban.payload, client);
        },
        unban.timeLeft,
      );
  }, MILLISEC_12H);
}

async function execPendingWipe(payload: PendingWipe, client: Client): Promise<void> {
  const { guild_id } = payload;
  try {
    await deleteGuildData(guild_id);
    await delPendingWipe(guild_id);

    const guild = await safeGuild(client, guild_id).catch(() => null);

    if (!guild) {
      console.warn("Guild", guild_id, "no longer exists. Cannot warn owner. Data already gone :c");
      return;
    }

    const container = new ContainerBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`## Guild data has been deleted for ${guild.name}`),
        new TextDisplayBuilder().setContent(
          "Complying with our privacy policy, and as we warned you, all data has been deleted permanently. You can add Sokora back, but it will remember no setting, starred message, moderation case, whatsoever.",
        ),
        new TextDisplayBuilder().setContent(`-# Guild ID: ${guild.id}`),
      )
      .setAccentColor(await colorize({ hue: Sokolors.Yellow }));

    const owner = await guild.fetchOwner().catch(() => null);
    const dm = await owner?.createDM().catch(() => null);

    if (dm)
      await dm.send({
        components: [container],
        flags: "IsComponentsV2",
      });
  } catch (error) {
    await errorEmbed(true, {
      client,
      error,
      title: `Failed to wipe guild ${guild_id}.`,
      fileName: "privacyScheduler",
    });
  }
}

/**
 * (Exported because a ban could last less than 12 hours, in which case you'd have to timeout it directly)
 */
export async function execPendingUnban(
  payload: TypeOfDefinition<Case>,
  client: Client,
): Promise<void> {
  const { target_id, moderator_id, id } = payload;
  const guild = await safeGuild(client, payload.guild_id);
  if (!guild) {
    await errorEmbed(false, {
      client,
      title: `Guild ${payload.guild_id} no longer exists.`,
      fileName: "unbanScheduler",
    });
    return;
  }
  try {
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

    const reason = `Temporary ban by <@${moderator_id}> has expired (cf. case ${id})`;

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
  } catch (error) {
    await errorEmbed(true, {
      client,
      error,
      title: `Failed to unban user ${target_id} in guild ${guild.id}.`,
      fileName: "unbanScheduler",
    });
  }
}
