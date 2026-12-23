import { beforeAll, describe, expect, test, setSystemTime, spyOn } from "bun:test";
import {
  ContainerBuilder,
  type RGBTuple,
  SectionBuilder,
  TextDisplayBuilder,
  ThumbnailBuilder,
} from "discord.js";
import { buildModEmbed } from "embeds/modEmbed";
import { setup, state } from "./utilities";
import type { ModEmbedOptions } from "types";
import { mention } from "utils/mention";
import * as ColorIsOverengineeredHere from "utils/colorize";
import ms from "enhanced-ms";

const colorizeMock = spyOn(ColorIsOverengineeredHere, "colorize").mockImplementation(
  async (): Promise<RGBTuple> => {
    await Promise.resolve(() => {
      setTimeout(() => undefined, 100);
    });
    // arbitrarily chosen color lol
    return [125, 176, 126];
  },
);

beforeAll(async () => {
  await setup();

  setSystemTime(
    Temporal.Now.instant().add({
      minutes: 15,
    }).epochMilliseconds,
  );
});

describe("serverEmbed", () => {
  test("modEmbed", async () => {
    const { guild, moderator, target } = state;

    const testCaseOne = {
      guild,
      moderator,
      action: "WARN",
      target,
      error: null,
      caseId: 55,
      title: "Warned someone",
      reason: "They were mean",
      isSilent: false,
    } satisfies ModEmbedOptions;

    const expected = new ContainerBuilder()
      .setAccentColor(await colorizeMock({ hue: ColorIsOverengineeredHere.Sokolors.Yellow }))
      .addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents([
            new TextDisplayBuilder().setContent(`## Warned ${mention(target.id, "USER")}  •  #55`),
            new TextDisplayBuilder().setContent(
              [`**Moderator**: ${moderator.displayName}`, `**Reason**: ${testCaseOne.reason}`].join(
                "\n",
              ),
            ),
          ])
          .setThumbnailAccessory(new ThumbnailBuilder().setURL(target.displayAvatarURL())),
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `-# User ID: ${target.id} • ${mention(Date.now(), "DEFAULT_TIMESTAMP")}`,
        ),
      );

    const embed = await buildModEmbed(testCaseOne);

    expect(embed).toStrictEqual(expected);

    const today = Temporal.Now.instant();
    const tomorrow = today.add({
      hours: 24,
    });
    // TODO: an error for not having `duration` but having `expiresAt` made me realize that
    // knowing that the timestamp of the action is always saved
    // storing BOTH the duration AND when it expires (for slowdowns, tempbans, …)
    // is error-prone and wasteful
    // this will have to be fixed at some point
    // (more proof that testing suite is useful lol)
    const duration = today.until(tomorrow, {
      largestUnit: "milliseconds",
      smallestUnit: "milliseconds",
    }).milliseconds;

    const testCaseTwo = {
      guild,
      moderator,
      action: "BAN",
      target,
      error: null,
      caseId: 55,
      title: "Banned someone",
      reason: "They were too mean!",
      isSilent: false,
      duration,
      expiresAt: tomorrow,
    } satisfies ModEmbedOptions;

    const expectedTwo = new ContainerBuilder()
      .setAccentColor(await colorizeMock({ hue: ColorIsOverengineeredHere.Sokolors.Green }))
      .addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents([
            new TextDisplayBuilder().setContent(`## Banned ${mention(target.id, "USER")}  •  #55`),
            new TextDisplayBuilder().setContent(
              [
                `**Moderator**: ${moderator.displayName}`,
                `**Reason**: ${testCaseTwo.reason}`,
                `**Duration**: ${ms(duration, "fullPrecision")}`,
              ].join("\n"),
            ),
          ])
          .setThumbnailAccessory(new ThumbnailBuilder().setURL(target.displayAvatarURL())),
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `-# User ID: ${target.id} • ${mention(Date.now(), "DEFAULT_TIMESTAMP")}`,
        ),
      );

    const embedTwo = await buildModEmbed(testCaseTwo);

    expect(embedTwo).toStrictEqual(expectedTwo);
  });
});
