import {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  TextDisplayBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import { errorEmbed } from "embeds/errorEmbed";
import { graph } from "features/math/graph";
import { SubcommandBuilder } from "utils/builders";
import { colorize, Sokolors } from "utils/colorize";

export const data = new SubcommandBuilder({
  name: "graph",
  description: "Graph a mathematical function.",
  arguments: {
    function: {
      type: "TEXT",
      description: "The function to graph (e.g., ’x^2’ or ’sin(x)’)",
      required: true,
    },
    xmin: { type: "NUMBER", description: "Minimum x value", required: false },
    xmax: { type: "NUMBER", description: "Maximum x value", required: false },
    ymin: { type: "NUMBER", description: "Minimum y value", required: false },
    ymax: { type: "NUMBER", description: "Maximum y value", required: false },
  },
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  const function_ = interaction.options.getString("function", true);
  const xmin = interaction.options.getNumber("xmin") ?? -10;
  const xmax = interaction.options.getNumber("xmax") ?? 10;
  const ymin = interaction.options.getNumber("ymin") ?? -10;
  const ymax = interaction.options.getNumber("ymax") ?? 10;

  const result = await graph({
    function: function_,
    xmin,
    xmax,
    ymin,
    ymax,
  });

  if (!result.success)
    return await errorEmbed(false, {
      interaction,
      ...result.out,
    });

  const attachment = new AttachmentBuilder(result.out, {
    name: "graph.png",
  });
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("## Function graph"),
      new TextDisplayBuilder().setContent(`\`f(x) = ${function_}\``),
    )
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL("attachment://graph.png"),
      ),
    )
    .setAccentColor(await colorize({ hue: Sokolors.Blue }));

  await interaction.reply({
    components: [container],
    files: [attachment],
    flags: "IsComponentsV2",
  });
}
