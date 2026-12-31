import {
  getCase,
  listGuildCases,
  listTargetedCases,
  type Case,
  type ModType,
} from "database/moderation";
import type { TypeOfDefinition } from "types";
import {
  type AnySelectMenuInteraction,
  ContainerBuilder,
  type InteractionCollector,
  TextDisplayBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type User,
} from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import ms from "enhanced-ms";
import { capitalize } from "utils/capitalize";
import { colorize, Sokolors } from "utils/colorize";
import { MOD_ACTIONS, MOD_ACTIONS_COMMAND_FILTER } from "utils/constants";
import { mention } from "utils/mention";
import { handlePages, pagedButtons } from "utils/pagination";
import { pluralOrNot } from "utils/pluralOrNot";
import { randomize } from "utils/randomize";
import { safeChannel, safeEdit, safeMember, safeUser } from "utils/safeThings";
import { isButtonErrory } from "utils/buttonCheck";
import { SubcommandBuilder } from "utils/builders";
import { collect } from "utils/collector";

// IDEA(v0.4)(@ZakaHaceCosas): figure out how to MVC this
// since cases are DB i think i won't make a case feature, but instead move all the filtering done here to cases model
// and keep this UI-code only

async function generateContainer(options: {
  client: Client;
  cases: TypeOfDefinition<Case>[];
  page: number;
  type: ModType | null;
  guildID: string;
  user: User | null;
  id: number | null;
  disabled: boolean;
}): Promise<ContainerBuilder> {
  const { client, cases, page, type, guildID, user, id, disabled } = options;

  const nothingMessage = [
    "Nothing to see here…",
    "Ayay, no cases on this horizon cap’n!",
    "Clean as a whistle!",
    "0 + 0 = ?",
  ];

  const casesPerPage = 5;
  const start = page * casesPerPage;
  const displayedCases = cases.toSorted((a, b) => b.id - a.id).slice(start, start + casesPerPage);
  let fields = await Promise.all(
    displayedCases.map(async c => {
      const value = [
        `**Moderator**: ${(await safeUser(client, c.moderator_id)).username}`,
        c.reason ? `**Reason**: ${c.reason}` : "*No reason provided*",
        `**Time of action**: ${mention(c.timestamp.epochMilliseconds, "SIMPLE_TIMESTAMP")}`,
      ];
      let title = `**${MOD_ACTIONS[c.type as ModType].emoji} • ${capitalize(c.type.toLowerCase())} #${c.id}**`;

      if (!user)
        title += ` • ${c.type === "SLOWDOWN" || c.type === "CLEAR" ? await safeChannel(client, c.target_id) : await safeUser(client, c.target_id)}`;

      if (c.expires_at) value.push(`**Duration**: ${ms(Number(c.expires_at), "fullPrecision")}`);

      return new TextDisplayBuilder().setContent([title, value.join("\n")].join("\n"));
    }),
  );

  if (cases.length === 0)
    fields = [
      new TextDisplayBuilder().setContent(
        [
          `**💨 • ${randomize(nothingMessage)}**`,
          type
            ? `*No ${type.toLowerCase()}s were made in the entire server!*`
            : "*No actions were taken in the entire server. How clean!*",
        ].join("\n"),
      ),
    ];

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `## ${id ? capitalize(displayedCases[0].type?.toLowerCase()) : (type ? `${capitalize(type.toLowerCase())} cases` : pluralOrNot("Case", cases.length))} ${id ? `#${id}` : (user ? `of ${user.username}` : "in the server")}`,
      ),
    )
    .setAccentColor(await colorize({ hue: Sokolors.Blue }));

  container.addTextDisplayComponents(id ? [fields[0]] : fields);

  const pages = Math.ceil(cases.length / 5);
  if (pages > 1) container.addActionRowComponents(pagedButtons(pages, page, disabled));

  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(
      user ? `-# User ID: ${user.id} • Server ID: ${guildID}` : `-# Server ID: ${guildID}`,
    ),
  );

  return container;
}

export const data = new SubcommandBuilder({
  name: "cases",
  description: "Lists all cases of a user (or in a server).",
  arguments: {
    user: {
      type: "USER",
      description: "The user’s cases that you want to see.",
    },
    id: {
      type: "INTEGER",
      description: "The ID of a specific case that you want to see.",
    },
    type: {
      type: "TEXT",
      description: "The specific type of action you’d like to see.",
      choices: MOD_ACTIONS_COMMAND_FILTER,
    },
    page: {
      type: "INTEGER",
      description: "Page number to display.",
    },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  const guild = interaction.guild;
  if (!guild) return;
  if (!(await safeMember(guild, interaction.user.id)).permissions.has("ModerateMembers"))
    return await errorEmbed(false, {
      interaction,
      title: "You can’t execute this command.",
      reason: "You need the **Moderate Members** permission.",
    });

  const client = interaction.client;
  const guildID = guild.id;
  const user = interaction.options.getUser("user");
  const modType = interaction.options.getString("type") as ModType;
  const actionID = interaction.options.getInteger("id");
  let cases;

  if (actionID) cases = await getCase(guildID, actionID);
  else if (user) cases = await listTargetedCases(guildID, user.id, modType);
  else cases = await listGuildCases(guildID, modType);

  const pages = Math.ceil(cases.length / 5);
  let page = Math.max(0, Math.min(interaction.options.getInteger("page") ?? 0, pages) - 1);
  const reply = await interaction.reply({
    components: [
      await generateContainer({
        client,
        cases,
        page,
        guildID,
        type: modType,
        user,
        id: actionID,
        disabled: false,
      }),
    ],
    flags: ["Ephemeral", "IsComponentsV2"],
  });

  if (pages <= 1) return;
  collect(
    interaction,
    reply,
    async (buttonInteraction: ButtonInteraction, _halt, resetTime, collector) => {
      if (await isButtonErrory({ i: buttonInteraction, interaction, reply })) return;
      resetTime();
      if (buttonInteraction.customId == "please") return;

      page = await handlePages({
        i: buttonInteraction,
        page,
        pages,
        collector: collector as InteractionCollector<ButtonInteraction | AnySelectMenuInteraction>,
      });
      await safeEdit({
        interaction: buttonInteraction,
        editOptions: {
          components: [
            await generateContainer({
              client,
              cases,
              page,
              guildID,
              type: modType,
              user,
              id: actionID,
              disabled: false,
            }),
          ],
        },
      });
    },
    async () => {
      try {
        await interaction.editReply({
          components: [
            await generateContainer({
              client,
              cases,
              page,
              guildID,
              type: modType,
              user,
              id: actionID,
              disabled: true,
            }),
          ],
        });
      } catch (error) {
        if (Error.isError(error) && error.message.toLowerCase().includes("unknown message")) return;
        throw error;
      }
    },
  );
}
