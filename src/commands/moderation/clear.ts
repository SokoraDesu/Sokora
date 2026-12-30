import { ChannelType, type ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { clear } from "features/mod/clear";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { safeChannel } from "utils/safeThings";

export const data = new SubcommandBuilder({
  name: "clear",
  description: "Clears messages.",
  arguments: {
    amount: {
      type: "INTEGER",
      description: "The amount of messages that you want to clear (maximum is 100).",
      required: true,
    },
    channel: {
      type: "CHANNEL",
      description: "The channel that has the messages that you want to clear.",
      required: false,
      acceptChannelTypes: [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement,
        ChannelType.PublicThread,
        ChannelType.PrivateThread,
        ChannelType.GuildVoice,
        ChannelType.GuildStageVoice,
      ],
    },
    user: {
      type: "USER",
      description: "Only clear messages from this specific user.",
      required: false,
    },
    reason: { type: "USER", description: "The reason for clearing the messages.", required: false },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const reason = interaction.options.getString("reason");
  const channelOption = interaction.options.getChannel("channel");
  let targetChannel = await safeChannel(interaction.guild, interaction.channel.id);
  if (channelOption) targetChannel = await safeChannel(interaction.guild, channelOption.id);
  const amount = interaction.options.getInteger("amount", true);

  const targetUser = interaction.options.getUser("user") ?? undefined;
  if (!targetChannel.isTextBased() || targetChannel.isDMBased())
    return await errorEmbed(false, {
      interaction,
      title: "You have provided a channel that can’t have messages to clear.",
    });

  const result = await clear({
    targetUser,
    amount,
    reason,
    target: targetChannel,
    moderator: interaction.user,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
