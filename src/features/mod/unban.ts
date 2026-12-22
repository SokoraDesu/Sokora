import { createCase } from "database/moderation";
import type { Guild, User } from "discord.js";
import { errorCheck } from "utils/errorCheck";
import type { FeatureOutput, ModActionResult } from "types";
import { errorToFeature } from "utils/errorType";
import { feature, type MethodParameters } from "utils/feature";

interface P {
  guild: Guild;
  moderator: User;
  isSilent: boolean;
  target: User;
  reason: string | null;
}

async function method(
  ...parameters: MethodParameters<P, ModActionResult>
): Promise<FeatureOutput<ModActionResult>> {
  const [ok, fail, options] = parameters;
  const { target, reason, guild, moderator, isSilent } = options;

  const error = await errorCheck(["BanMembers"], {
    target,
    action: "UNBAN",
    guild,
    moderator,
    errorOptions: { allErrors: false, botError: true, banCheckError: true },
  });

  if (error) return fail(errorToFeature(error));

  // TODO: figure out what to do if unbanning a user with a scheduled unban
  // not critical since scheduler is wrapped on a try/catch and unbanning a non-banned user is not descructive
  // but it still makes no sense so it should be fixed
  const [{ id }] = await Promise.all([
    createCase(guild, target, "UNBAN", moderator, reason),
    guild.members.unban(target.id, reason ?? undefined),
  ]);

  return ok({
    title: "Unbanned user.",
    reason,
    isSilent,
    moderator,
    guild,
    action: "UNBAN",
    target,
    caseId: id,
    error: null,
  });
}

export const unban = feature("mod/unban", method);
