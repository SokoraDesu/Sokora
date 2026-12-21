import { MILLISEC_12H, MILLISEC_28D } from "utils/constants";
import { db, values } from ".";
import { client } from "botfile";
import { ContainerBuilder, TextDisplayBuilder } from "discord.js";
import { colorize, Sokolors } from "utils/colorize";
import { safeGuild } from "utils/safeThings";

export interface PendingWipe {
  guild_id: string;
  /** Date of deletion. */
  dod: Temporal.Instant;
  /** Whether the owner has already been sent the warning DM. */
  wasAwk: boolean;
}

/**
 * Complies with our privacy policy. If someone kicks Sokora, this deletes all data.
 *
 * Should only be called in privacy scheduler.
 *
 * @param db - Bun.SQL
 * @param guild_id - ID of the guild to wipe out from existance
 */
export async function deleteGuildData(guild_id: string): Promise<void> {
  await db.begin(async tx => {
    await tx`DELETE FROM news WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM settings WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM leveling WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM starboard WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM moderation WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM itk_requestors WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM itk_held_moderation WHERE guild_id = ${guild_id};`;
    await tx`DELETE FROM pp_guilds_to_wipe WHERE guild_id = ${guild_id};`;
  });
}

/**
 * For schedule management, returns wipes pending for the next 12 hours.
 *
 * @param now - Current time.
 * @returns - Array of pending wipes
 */
export async function getPendingWipes(
  now: Temporal.Instant,
): Promise<{ payload: PendingWipe; timeLeft: number }[]> {
  const data = values<PendingWipe>(await db`SELECT * FROM pp_guilds_to_wipe;`);
  const result = await Promise.all(
    data.map(async (payload): Promise<null | { payload: PendingWipe; timeLeft: number }> => {
      const timeLeft = now.until(payload.dod).total("milliseconds");
      const wasAwk = payload.wasAwk;

      // TODO: this breaks MVC in a non-sensical way
      // done it this way since it's getting urgent to comply with our own policies (and writing it like this is faster) :sob:
      if (!wasAwk && timeLeft < MILLISEC_28D) {
        await awkPendingWipe(payload.guild_id);
        const guild = await safeGuild(client, payload.guild_id).catch(() => null);

        if (!guild) {
          console.warn(
            "Guild",
            payload.guild_id,
            "no longer exists. Cannot warn owner. Data already gone :c",
          );
          return null;
        }

        const container = new ContainerBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `## Guild data will be deleted for ${guild.name} in ~28 days`,
            ),
            new TextDisplayBuilder().setContent(
              `Complying with our privacy policy, we warn you that all data that Sokora stored for the **${guild.name}** server will be **deleted permanently**. If you wish to avoid this, simply re-add the bot to this server before the time runs out.`,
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
      }

      return timeLeft < MILLISEC_12H
        ? {
            timeLeft,
            payload,
          }
        : null;
    }),
  );
  return result.filter(item => item != null);
}

export async function addPendingWipe(wipe: PendingWipe): Promise<void> {
  await db`
    INSERT INTO pp_guilds_to_wipe (guild_id, dod, awk)
    VALUES (${wipe.guild_id}, ${wipe.dod.toString()}, ${wipe.wasAwk})
    ON CONFLICT (guild_id)
    DO UPDATE SET dod = EXCLUDED.dod, awk = false;
  `;
}

export async function delPendingWipe(guild_id: string): Promise<void> {
  return await db`DELETE FROM pp_guilds_to_wipe WHERE guild_id = ${guild_id};`;
}

export async function awkPendingWipe(guild_id: string): Promise<void> {
  await db`UPDATE pp_guilds_to_wipe SET awk = true WHERE guild_id = ${guild_id};`;
}
