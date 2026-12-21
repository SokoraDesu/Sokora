import { getNews } from "database/news";
import { ContainerBuilder, TextDisplayBuilder, type ChatInputCommandInteraction } from "discord.js";
import { colorize, Sokolors } from "utils/colorize";
import { newsModal } from "utils/newsModal";
import { safeMember } from "utils/safeThings";
import { assertInteraction } from "types";
import { errorEmbed } from "embeds/errorEmbed";
import { edit } from "features/news/edit";
import { SubcommandBuilder } from "utils/builders";

export const data = new SubcommandBuilder({
  name: "edit",
  description: "Edits a news post.",
  arguments: {
    id: {
      type: "INTEGER",
      description: "The ID of the news post that you want to edit. (Found in the footer)",
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const member = await safeMember(interaction.guild, interaction.user.id);

  if (member.permissions.has("ManageGuild"))
    return await errorEmbed(false, {
      title: "You can’t execute this command.",
      reason: "You need the **Manage Server** permission.",
    });

  const id = interaction.options.getNumber("id", true);
  const guild = interaction.guild;
  const previousPost = await getNews(guild.id, id);
  if (!previousPost)
    return await errorEmbed(false, { title: "The specified news post doesn’t exist." });

  try {
    await interaction.showModal(await newsModal(previousPost));
  } catch (error) {
    return await errorEmbed(true, { interaction, error, fileName: "edit" });
  }

  interaction.client.once("interactionCreate", async modalInteraction => {
    if (
      !modalInteraction.isModalSubmit() ||
      !interaction.channel.isTextBased() ||
      interaction.channel.isVoiceBased() ||
      interaction.channel.isDMBased() ||
      interaction.channel.isThread()
    )
      return;

    const rawTitle = modalInteraction.fields.getTextInputValue("title");
    const rawBody = modalInteraction.fields.getTextInputValue("body");

    const result = await edit({
      userMember: member,
      rawBody,
      rawTitle,
      previousPost,
      guild,
      id,
      fallbackChannel: interaction.channel,
    });

    if (!result.success) return await errorEmbed(false, { interaction, ...result.out });

    const editedContainer = new ContainerBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent("## News post edited."))
      .setAccentColor(await colorize({ hue: Sokolors.Green }));

    await modalInteraction.reply({
      components: [editedContainer],
      flags: ["Ephemeral", "IsComponentsV2"],
    });
  });
}
