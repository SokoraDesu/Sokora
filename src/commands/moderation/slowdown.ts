import { ChannelType, type ChatInputCommandInteraction } from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { modEmbed } from "embeds/modEmbed";
import ms from "enhanced-ms";
import { slowdown } from "features/mod/slowdown";
import { assertInteraction } from "types";
import { SubcommandBuilder } from "utils/builders";
import { safeChannel } from "utils/safeThings";
import { shouldModerateSilently } from "utils/silent";

export const data = new SubcommandBuilder({
  name: "slowdown",
  description: "Slows a channel down.",
  arguments: {
    time: {
      type: "TEXT",
      description: "Time to slow the channel down to (e.g 30m, 2h, max - 6h). 0 for no slowdown.",
      required: true,
    },
    reason: { type: "TEXT", description: "The reason for the slowdown.", required: false },
    channel: {
      type: "CHANNEL",
      description: "The channel that you want to slowdown.",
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
    silent: {
      type: "BOOL",
      description:
        "If true, the message saying you slowed the channel won’t be sent (overrides the server setting).",
      required: false,
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const channelOption = interaction.options.getChannel("channel");
  let channel = await safeChannel(interaction.guild, interaction.channel.id);
  if (channelOption) channel = await safeChannel(interaction.guild, channelOption.id);

  const time = interaction.options.getString("time", true);

  const timeMillisec = ms(time) ?? 0;
  const reason = interaction.options.getString("reason");

  const isSilent = await shouldModerateSilently(interaction);

  const result = await slowdown({
    timeMillisec,
    isSilent,
    reason,
    channel,
    moderator: interaction.user,
    guild: interaction.guild,
  });

  return result.success
    ? await modEmbed({ ...result.out, interaction })
    : await errorEmbed(result.reason === "exception", { interaction, ...result.out });
}
