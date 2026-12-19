import {
  codeBlock,
  EmbedBuilder,
  InteractionContextType,
  type ChatInputCommandInteraction,
} from "discord.js";
import { colorize, Sokolors } from "utils/colorize";
import { assertInteraction } from "types";
import { CommandBuilder } from "utils/builders";

export const data = new CommandBuilder({
  name: "test",
  description: "Run the Sokora test suite.",
  contexts: [InteractionContextType.Guild],
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  await interaction.deferReply();

  const output = (await Bun.$`bun test --timeout 15000`.nothrow()).stderr.toString();
  const delim = "-------------------------------|---------|---------|-------------------";

  const res = output.split(delim, 4)[3].trim();

  await interaction.editReply({
    embeds: [
      new EmbedBuilder()
        .setTitle("Test suite executed")
        .setDescription(
          [
            "Check attachment for full output",
            "## overall result",
            codeBlock("typescript", res),
          ].join("\n"),
        )
        .setFooter({ text: `Running on \`bun:test\` ${Bun.version_with_sha}` })
        .setColor((await colorize({ hue: Sokolors.Yellow })) ?? null),
    ],
    files: [{ attachment: Buffer.from(output, "utf8"), name: "output.txt" }],
  });
}
