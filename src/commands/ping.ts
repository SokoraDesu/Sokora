import {
  ContainerBuilder,
  InteractionContextType,
  TextDisplayBuilder,
  type ChatInputCommandInteraction,
} from "discord.js";
import ms from "enhanced-ms";
import { CommandBuilder } from "utils/builders";
import { colorize, Sokolors } from "utils/colorize";
import { replace } from "utils/replace";

export const data = new CommandBuilder({
  name: "ping",
  description: "Shows the current ping and uptime of Sokora.",
  explanation:
    "A simple command that shows ping, i.e. the latency between you and the bot. If it’s very high it means either Discord servers or our own servers are having a bad time, which is an explanation if you start having bot errors.\nNormal values are around 400 to 500 milliseconds for latency and 100 to 300 milliseconds for heartbeat.\nYou can also see uptime, if it’s very low (e.g. just a few hours or days) it means the bot restarted recently, which means either a new update or a sudden failure (which could also explain issues).",
  contexts: [InteractionContextType.Guild],
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  const sent = await interaction.reply({ content: "a", withResponse: true });
  if (!sent.resource) return;

  const message = sent.resource.message;
  if (!message) return;

  const client = interaction.client;
  const user = client.user;
  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("## Pong!"),
      new TextDisplayBuilder().setContent(
        [
          `\`Latency\` **${message.createdTimestamp - interaction.createdTimestamp}ms**.`,
          `\`WebSocket heartbeat\` **${client.ws.ping}ms**.`,
          `\`Bot uptime\` **${ms(client.uptime, "short")}**.`,
        ].join("\n"),
      ),
      new TextDisplayBuilder().setContent(`-# ${replace("(madeWith)")}`),
    )
    .setAccentColor(
      await colorize({ user, avatar: user.displayAvatarURL(), hue: Sokolors.Purple }),
    );

  await interaction.editReply({ content: "", components: [container], flags: "IsComponentsV2" });
}
