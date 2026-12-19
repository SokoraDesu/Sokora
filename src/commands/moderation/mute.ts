import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import ms from "enhanced-ms";
import { mute } from "features/mod/mute";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "mute",
  description: "Mutes a user.",
  arguments: {
    user: { type: "USER", description: "The user that you want to mute.", required: true },
    duration: {
      type: "TEXT",
      description: "The duration of the mute (e.g 30m, 1d, 2h).",
      required: true,
    },
    reason: { type: "TEXT", description: "The reason for the mute.", required: false },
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
  const duration = interaction.options.getString("duration", true);
  const reason = interaction.options.getString("reason");

  const durationMillisec = ms(duration);

  if (!durationMillisec)
    return await errorEmbed(false, {
      interaction,
      title: `You can’t mute ${target.username}.`,
      reason: "The duration is invalid.",
    });

  const isSilent = await shouldModerateSilently(interaction);

  const result = await mute({
    target,
    durationMillisec,
    reason,
    moderator: interaction.user,
    guild: interaction.guild,
    isSilent,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
