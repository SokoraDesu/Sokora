import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import ms from "enhanced-ms";
import { ban } from "features/mod/ban";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { SECONDS_7D } from "utils/constants";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "ban",
  description: "Bans a user.",
  arguments: {
    user: {
      type: "USER",
      description: "The user that you want to ban. (you can provide a user ID)",
      required: true,
    },
    reason: { type: "TEXT", description: "The reason for the ban.", required: false },
    duration: {
      type: "TEXT",
      description: "The duration of the ban (e.g 2mo, 1y).",
      required: false,
    },
    del: {
      type: "TEXT",
      description: "Time of messages to delete (e.g 6h, 30m, max - 7d).",
      required: false,
    },
    silent: {
      type: "BOOL",
      description:
        "If true, the user won’t be notified about this action (overrides the server setting).",
      required: false,
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const target = interaction.options.getUser("user", true);
  const duration = interaction.options.getString("duration");
  const reason = interaction.options.getString("reason");
  const del = interaction.options.getString("del");

  let durationMillisec: number | undefined;
  let delMessageSeconds: number | undefined;

  if (duration) {
    durationMillisec = ms(duration) ?? undefined;
    if (!durationMillisec || durationMillisec <= 0)
      return await errorEmbed(false, {
        interaction,
        title: `You can’t ban ${target.username} temporarily.`,
        reason: "The duration is invalid.",
      });
  }

  if (del) {
    // this has to be in seconds, thanks to whoever made the change
    delMessageSeconds = (ms(del) ?? 0) / 1000;
    if (!delMessageSeconds || delMessageSeconds <= 0)
      return await errorEmbed(false, {
        interaction,
        title: `The bot can’t remove messages of ${target.username} while banning.`,
        reason: "The duration is invalid.",
      });

    if (delMessageSeconds > SECONDS_7D)
      return await errorEmbed(false, {
        interaction,
        title: `The bot can’t remove messages of ${target.username} while banning.`,
        reason: "The duration is longer than 7 days.",
      });
  }

  const isSilent = await shouldModerateSilently(interaction);

  const result = await ban({
    delMessageSeconds,
    target,
    reason,
    guild: interaction.guild,
    moderator: interaction.user,
    durationMillisec,
    isSilent,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
