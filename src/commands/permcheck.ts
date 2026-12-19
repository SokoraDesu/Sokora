import {
  ContainerBuilder,
  GuildMember,
  InteractionContextType,
  PermissionFlagsBits,
  PermissionsBitField,
  TextDisplayBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { colorize, Sokolors } from "utils/colorize";
import { mention } from "utils/mention";
import { pluralOrNot } from "utils/pluralOrNot";
import { assertInteraction } from "types";
import { CommandBuilder } from "utils/builders";
import { getRoleError, permCheckFormat, lacksPerm } from "utils/permChecks";

export const data = new CommandBuilder({
  name: "permcheck",
  description: "Helps you see if Sokora has the permissions it needs to work.",
  contexts: [InteractionContextType.Guild],
  arguments: {
    user: {
      type: "USER",
      description: "Check permissions over a specific user.",
      required: false,
    },
    channel: {
      type: "CHANNEL",
      description: "Check permissions over a specific channel.",
      required: false,
    },
  },
});

const CHANNEL_PERMS = new PermissionsBitField([
  PermissionFlagsBits.AttachFiles,
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.SendMessagesInThreads,
]);

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const container = new ContainerBuilder();
  const user = interaction.options.getMember("user");

  if (user && !(user instanceof GuildMember))
    throw new Error(
      `Unsafe guild member (instead of GuildMember type it has this weird APIWhatever type). ${interaction.guildId} while running permcheck.`,
    );

  const channel = interaction.options.getChannel("channel");

  let errorCount = 0;
  let warningCount = 0;
  const genericComponents: TextDisplayBuilder[] = [];
  const userComponents: TextDisplayBuilder[] = [];
  const channelComponents: TextDisplayBuilder[] = [];

  if (user || channel) {
    if (user)
      if (user.moderatable)
        userComponents.push(
          new TextDisplayBuilder().setContent(
            `✅ • Sokora **can** moderate ${mention(user.id, "USER")}.\n-# Checked for \`GuildMember#moderatable\`.`,
          ),
        );
      else if (user.id === interaction.guild.ownerId) {
        userComponents.push(
          new TextDisplayBuilder().setContent(
            `🟡 • Sokora **can’t** moderate ${mention(user.id, "USER")}, but **it’s not an issue since they own the guild**.`,
          ),
        );
        warningCount++;
      } else if (user.permissions.has(PermissionFlagsBits.Administrator)) {
        userComponents.push(
          new TextDisplayBuilder().setContent(
            `🟡 • Sokora **can’t** moderate ${mention(user.id, "USER")}, but **it’s not an issue since they are a guild administrator**.`,
          ),
        );
        warningCount++;
      } else {
        const roleCheck = getRoleError(interaction.guild.members.me, user);
        const reason = roleCheck
          ? `**This is because they have a higher role position.**\n${mention(roleCheck.botHighest.id, "ROLE")} is Sokora’s highest role, which compared to ${mention(roleCheck.targetHighest.id, "ROLE")} (user’s highest), is ${roleCheck.issues.length} roles below`
          : `**Weirdly, there’s no clear explanation for this error.** If you report this issue to us you’d do us a great favor`;
        userComponents.push(
          new TextDisplayBuilder().setContent(
            `❌ • Sokora **can’t** moderate ${mention(user.id, "USER")}. ${reason}.`,
          ),
        );
        errorCount++;
      }

    if (channel) {
      const [component, sum] = permCheckFormat(
        CHANNEL_PERMS,
        "work with this channel",
        "Needed to work with this channel.",
        lacksPerm(interaction.guild.members.me.permissionsIn(channel.id), CHANNEL_PERMS),
      );
      channelComponents.push(component);
      errorCount += sum;
    }
  } else
    for (const tuple of [
      [
        CHANNEL_PERMS,
        "read and send messages and attachments",
        "Needed for the bot to properly function!",
      ],
      [
        new PermissionsBitField([
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.UseExternalEmojis,
        ]),
        "add reactions",
        "Needed for properly communicating.",
      ],
      [
        new PermissionsBitField([
          PermissionFlagsBits.ModerateMembers,
          PermissionFlagsBits.BanMembers,
          PermissionFlagsBits.KickMembers,
        ]),
        "moderate members",
        "Needed for moderation features.",
      ],
      [
        new PermissionsBitField([
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ManageMessages,
          PermissionFlagsBits.ManageRoles,
          PermissionFlagsBits.ManageGuild,
        ]),
        "manage channels and messages",
        "Needed for moderation features.",
      ],
      [
        new PermissionsBitField([PermissionFlagsBits.CreateInstantInvite]),
        "create invites",
        "Needed for setting `serverboard.show_invite`",
      ],
    ] as const) {
      const [component, sum] = permCheckFormat(
        tuple[0],
        tuple[1],
        tuple[2],
        lacksPerm(interaction.guild.members.me.permissions, tuple[0]),
      );
      genericComponents.push(component);
      errorCount += sum;
    }

  const totalIssues = errorCount + warningCount;
  if (totalIssues == 0)
    container
      .addTextDisplayComponents(new TextDisplayBuilder().setContent("## Everything seems good!"))
      .setAccentColor(await colorize({ hue: Sokolors.Green }));
  else
    container
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `## Found${errorCount > 0 ? ` ${errorCount} permission ${pluralOrNot("issue", errorCount)}` : ""}${warningCount > 0 ? ` ${errorCount > 0 ? "and " : ""}${warningCount} ${pluralOrNot("warning", warningCount)}` : ""}`,
        ),
      )
      .setAccentColor(await colorize({ hue: errorCount == 0 ? Sokolors.Yellow : Sokolors.Red }));

  if (genericComponents.length === 0)
    if (userComponents.length > 0 && channelComponents.length > 0)
      container
        .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Issues with the user"))
        .addTextDisplayComponents(userComponents)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent("### Issues with the channel"),
        )
        .addTextDisplayComponents(channelComponents);
    else
      container.addTextDisplayComponents(
        userComponents.length > 0 ? userComponents : channelComponents,
      );
  else container.addTextDisplayComponents(genericComponents);

  await interaction.reply({ components: [container], flags: ["Ephemeral", "IsComponentsV2"] });
}
