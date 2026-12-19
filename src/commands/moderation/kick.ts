import type { ChatInputCommandInteraction } from "discord.js";
import { assertInteraction } from "types";
import { shouldModerateSilently } from "utils/silent";
import { kick } from "features/mod/kick";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { SubcommandBuilder } from "utils/builders";

export const data = new SubcommandBuilder({
  name: "kick",
  description: "Kicks a user.",
  arguments: {
    user: { type: "USER", description: "The user that you want to kick.", required: true },
    reason: { type: "TEXT", description: "The reason for the kick.", required: false },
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
  const reason = interaction.options.getString("reason");

  const isSilent = await shouldModerateSilently(interaction);

  const result = await kick({
    target,
    isSilent,
    reason,
    moderator: interaction.user,
    guild: interaction.guild,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
