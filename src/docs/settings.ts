import { serverSettingsKeys, settingsDefinition, userSettingsKeys } from "database/settings";
import type { SingleSettingDefinition } from "types";

export function documentSettings(category: "user" | "server"): string {
  // TODO: improve doc gen, then remove the "messy" warning
  const result: string[] = [
    "!!!note This is built from source",
    "    This reference is built directly from our source code, so it’s always up to date. Do note that the format is a bit messy, we’re still working on improving it.\n",
  ];

  for (const [key, value] of Object.entries(settingsDefinition)) {
    if (
      (category === "user" && !userSettingsKeys.includes(key as "topgg")) ||
      (category === "server" && !serverSettingsKeys.includes(key as "topgg"))
    )
      continue;

    result.push(`## ${key}`, `> ${value.description}`);
    const subs = Object.entries(value.settings) as [string, SingleSettingDefinition][];
    for (const [subKey, subValue] of subs)
      result.push(
        `### <span style="font-weight: 300">${key}.</span>${subKey}`,
        `${subValue.emoji} • \`${subValue.type}\` type • ${subValue.val ? `defaults to **${subValue.val}**` : "no default"}:`,
        `\n${subValue.desc}`,
      );
  }

  return result.join("\n");
}
