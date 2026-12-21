import type { ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { unban } from "features/mod/unban";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "unban",
  description: "Unbans a user.",
  arguments: {
    id: { type: "USER", description: "The ID of the user that you want to unban.", required: true },
    reason: { type: "TEXT", description: "The reason for the unban.", required: false },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const target = interaction.options.getUser("id", true);
  const reason = interaction.options.getString("reason");

  const isSilent = await shouldModerateSilently(interaction);

  const result = await unban({
    target,
    isSilent,
    guild: interaction.guild,
    moderator: interaction.user,
    reason,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
