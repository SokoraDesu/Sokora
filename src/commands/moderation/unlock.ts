import { ChannelType, type ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import { unlock } from "features/mod/unlock";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { safeChannel } from "utils/safeThings";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "unlock",
  description: "Unlocks a channel.",
  arguments: {
    reason: { type: "TEXT", description: "The reason for unlocking the chanel.", required: false },
    channel: {
      type: "CHANNEL",
      description: "The channel that you want to unlock.",
      required: false,
      acceptChannelTypes: [
        ChannelType.GuildText,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildVoice,
        ChannelType.GuildStageVoice,
      ],
    },
    silent: {
      type: "BOOL",
      description:
        "If true, the message saying you unlocked the channel won’t be sent (overrides the server setting).",
      required: false,
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const channelOption = interaction.options.getChannel("channel");
  const reason = interaction.options.getString("reason");
  let channel = await safeChannel(interaction.guild, interaction.channel.id);
  if (channelOption) channel = await safeChannel(interaction.guild, channelOption.id);

  const isSilent = await shouldModerateSilently(interaction);

  const result = await unlock({
    channel,
    reason,
    isSilent,
    guild: interaction.guild,
    moderator: interaction.user,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
