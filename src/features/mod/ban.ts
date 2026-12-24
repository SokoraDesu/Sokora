import { createCase } from "database/moderation";
import type { Guild, User } from "discord.js";
import { errorCheck } from "utils/errorCheck";
import type { FeatureOutput, ModActionResult } from "types";
import { errorToFeature } from "utils/errorType";
import { feature, type MethodParameters } from "utils/feature";
import { safeMembers } from "utils/safeThings";
import { MILLISEC_12H } from "utils/constants";
import { execPendingUnban, registerTimeout } from "utils/scheduler";

interface P {
  isSilent: boolean;
  guild: Guild;
  /** Moderator who bans. */
  moderator: User;
  /** Banned user. */
  target: User;
  /** Duration of the ban in millisec. Leave empty for non-expiring bans. */
  durationMillisec: number | undefined;
  /** Reason of the ban. */
  reason: string | null;
  /** Time-frame to delete messages from in **seconds**, not millisec. */
  delMessageSeconds: number | undefined;
}

async function method(
  ...parameters: MethodParameters<P, ModActionResult>
): Promise<FeatureOutput<ModActionResult>> {
  const [ok, fail, options] = parameters;
  const { guild, target, isSilent, moderator, durationMillisec, reason, delMessageSeconds } =
    options;

  const isMember = (await safeMembers(guild)).has(target.id);

  const error = await errorCheck(["BanMembers"], {
    target,
    guild,
    moderator,
    action: "BAN",
    errorOptions: {
      allErrors: isMember,
      banCheckError: true,
      botError: true,
    },
  });

  if (error) return fail(errorToFeature(error));

  const expiresAt = durationMillisec
    ? Temporal.Now.instant().add({
        milliseconds: durationMillisec,
      })
    : undefined;

  const [newCase] = await Promise.all([
    createCase(guild, target, "BAN", moderator, reason, expiresAt),
    guild.members.ban(target.id, {
      reason: reason ?? undefined,
      deleteMessageSeconds: delMessageSeconds,
    }),
  ]);

  if (durationMillisec && durationMillisec < MILLISEC_12H)
    registerTimeout(
      "Unbans",
      `${guild.id}-${String(newCase.id)}`,
      async () => {
        await execPendingUnban(newCase, guild.client);
      },
      durationMillisec,
    );

  return ok({
    error: null,
    target,
    guild,
    moderator,
    caseId: newCase.id,
    action: "BAN",
    duration: durationMillisec ?? undefined,
    shouldDm: isMember,
    expiresAt,
    isSilent,
    reason,
    title: `Banned ${target.username}.`,
  });
}

export const ban = feature("mod/ban", method);
