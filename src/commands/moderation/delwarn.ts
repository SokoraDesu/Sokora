import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { delwarn } from "features/mod/delwarn";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "delwarn",
  description: "Removes a warning from a user.",
  arguments: {
    user: {
      type: "USER",
      description: "The user that you want to free from the warning.",
      required: true,
    },
    id: { type: "INTEGER", description: "The id of the warn.", required: true },
    reason: { type: "TEXT", description: "The reason for removing the warning.", required: false },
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
  const warnId = interaction.options.getInteger("id", true);
  const reason = interaction.options.getString("reason");

  const result = await delwarn({
    target,
    moderator: interaction.user,
    guild: interaction.guild,
    warnId,
    reason,
    isSilent: await shouldModerateSilently(interaction),
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
