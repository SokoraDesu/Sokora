import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { warn } from "features/mod/warn";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "warn",
  description: "Warns a user.",
  arguments: {
    user: { type: "USER", description: "The user that you want to warn.", required: true },
    reason: { type: "TEXT", description: "The reason for the warn.", required: false },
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

  const result = await warn({
    target,
    reason,
    moderator: interaction.user,
    guild: interaction.guild,
    isSilent,
  });
  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
