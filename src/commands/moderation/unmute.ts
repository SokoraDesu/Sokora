import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { unmute } from "features/mod/unmute";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "unmute",
  description: "Unmutes a user.",
  arguments: {
    user: { type: "USER", required: true, description: "The user that you want to unmute." },
    reason: {
      type: "TEXT",
      required: false,
      description: "The reason for unmuting the user.",
    },
    silent: {
      type: "BOOL",
      required: false,
      description:
        "If true, the user won’t be notified about this action (overrides the server setting).",
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const target = interaction.options.getUser("user", true);
  const reason = interaction.options.getString("reason");

  const isSilent = await shouldModerateSilently(interaction);

  const result = await unmute({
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
