import {
  getSetting,
  setSetting,
  settingsDefinition,
  userSettingsKeys,
  type TS,
} from "database/settings";
import type { ChatInputCommandInteraction } from "discord.js";
import { settingsEmbed } from "embeds/settingsEmbed";
import { assertInteraction } from "types";
import { SubcommandBuilder, SubcommandGroupBuilder } from "utils/builders";

export const data = new SubcommandGroupBuilder({
  name: "settings",
  description: "Configure Sokora to your liking.",
  subcommands: userSettingsKeys.map(key => {
    return new SubcommandBuilder({
      name: key,
      description: settingsDefinition[key].description,
    });
  }) as [SubcommandBuilder],
});

export async function run(interaction: ChatInputCommandInteraction): Promise<void> {
  assertInteraction(interaction);

  const key = interaction.options.getSubcommand() as keyof TS;
  await settingsEmbed(interaction, key, {
    setSettingPlease: async (key, setting, value) => {
      await setSetting(interaction.user.id, key, setting, value);
    },
    getSettingPlease: async (key, setting) => {
      const value = await getSetting(interaction.user.id, key, setting);
      return value;
    },
  });
}
