import { createCase } from "database/moderation";
import type { Guild, User } from "discord.js";
import { errorCheck } from "utils/errorCheck";
import type { FeatureOutput, ModActionResult } from "types";
import { errorToFeature } from "utils/errorType";
import { feature, type MethodParameters } from "utils/feature";
import { Timeouts } from "states";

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

  const [{ id }] = await Promise.all([
    createCase(guild, target, "UNBAN", moderator, reason),
    guild.members.unban(target.id, reason ?? undefined),
  ]);
  Timeouts.Unbans.runOn(
    `${guild.id}-${id}`,
    timeout => {
      timeout.close();
    },
    true,
  );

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
