import { InteractionContextType, type ChatInputCommandInteraction } from "discord.js";
import { serverEmbed } from "embeds/serverEmbed";
import { CommandBuilder } from "utils/builders";

export const data = new CommandBuilder({
  name: "server",
  description: "Shows this server’s info.",
  contexts: [InteractionContextType.Guild],
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  if (!interaction.guild) return;
  const container = await serverEmbed({ guild: interaction.guild, roles: true });
  await interaction.reply({ components: [container], flags: "IsComponentsV2" });
}
