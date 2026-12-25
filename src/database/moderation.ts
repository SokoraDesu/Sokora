import type { Channel, Guild, User } from "discord.js";
import { db, values } from ".";
import type { Satisfies, TableDefinition, TypeOfDefinition } from "types";
import { insertObject } from "utils/insObject";
import { MILLISEC_12H } from "utils/constants";

export type Case = Satisfies<
  TableDefinition,
  {
    name: "moderation";
    definition: {
      guild_id: "TEXT";
      target_id: "TEXT";
      type: "TEXT";
      moderator_id: "TEXT";
      reason: "mTEXT";
      id: "INTEGER";
      timestamp: "TIMESTAMP";
      expires_at: "mTIMESTAMP";
    };
  }
>;

export type ModTypeChannelTimeless = "UNLOCK" | "CLEAR";
export type ModTypeChannelTimeful = "LOCK" | "SLOWDOWN";
export type ModTypeChannel = ModTypeChannelTimeful | ModTypeChannelTimeless;
export type ModTypeUserTimeless = "UNMUTE" | "WARN" | "KICK" | "UNBAN";
export type ModTypeUserTimeful = "MUTE" | "BAN";
export type ModTypeUser = ModTypeUserTimeful | ModTypeUserTimeless;
export type ModType = ModTypeChannel | ModTypeUser;

export async function createCase(
  guild: Guild,
  target: Channel | User,
  modType: ModType,
  moderator: User,
  reason: string | null,
  expires_at?: Temporal.Instant,
): Promise<TypeOfDefinition<Case>> {
  const id: number =
    (values<number>(
      await db`SELECT id FROM moderation WHERE "guild_id" = ${guild.id} ORDER BY "id" DESC LIMIT 1;`,
      true,
    )[0] ?? 0) + 1;

  const newCase: TypeOfDefinition<Case> = {
    guild_id: guild.id,
    target_id: target.id,
    type: modType,
    moderator_id: moderator.id,
    reason: reason ?? undefined,
    id,
    timestamp: Temporal.Now.instant(),
    expires_at,
  };
  await insertObject<Case>("moderation", newCase); // Rare conflict possible if two mods add a case at the approx same moment ?
  return newCase;
}

export async function listGuildCases(
  guildID: number | string,
  modType?: ModType,
): Promise<TypeOfDefinition<Case>[]> {
  const typeFilter = db`AND "type" = ${modType}`;
  return values<TypeOfDefinition<Case>>(
    await db`
      SELECT * FROM moderation
      WHERE "guild_id" = ${guildID}
      ${modType ? typeFilter : db``}
      ORDER BY "id" DESC;`,
  );
}

/**
 * Filters cases by `target_id`, i.e. a CHANNEL or USER id. Can also filter by mod type.
 */
export async function listTargetedCases(
  guildID: number | string,
  targetId: number | string,
  modType?: ModType,
): Promise<TypeOfDefinition<Case>[]> {
  const typeFilter = db`AND "type" = ${modType}`;
  return values<TypeOfDefinition<Case>>(
    await db`
      SELECT * FROM moderation
      WHERE "guild_id" = ${guildID}
      AND "target_id" = ${targetId}
      ${modType ? typeFilter : db``}
      ORDER BY "id" DESC;`,
  );
}

export async function getCase(
  guildID: number | string,
  filter?: number | ModType,
): Promise<TypeOfDefinition<Case>[]> {
  return values<TypeOfDefinition<Case>>(
    filter
      ? (typeof filter === "number"
        ? await db`SELECT * FROM moderation WHERE "guild_id" = ${guildID} AND "id" = ${filter};`
        : await db`SELECT * FROM moderation WHERE "guild_id" = ${guildID} AND "type" = ${filter};`)
      : await db`SELECT * FROM moderation WHERE "guild_id" = ${guildID}`,
  );
}

export async function editCase(
  guildID: number | string,
  id: number,
  reason: string,
  expiresAt?: Date | null,
): Promise<void> {
  await db`UPDATE moderation SET reason = ${reason}, expires_at = ${expiresAt} WHERE "guild_id" = ${guildID} AND "id" = ${id};`;
}

export async function removeCase(guildID: string | number, id: number): Promise<void> {
  await db`DELETE FROM moderation WHERE "guild_id" = ${guildID} AND id = ${id};`;
}

export async function getPendingUnbans(
  now: Temporal.Instant,
): Promise<{ timeLeft: number; payload: TypeOfDefinition<Case> }[]> {
  const data = values<TypeOfDefinition<Case>>(
    await db`SELECT * FROM moderation t WHERE t.type = ${"BAN"} AND t.expires_at IS NOT NULL AND t.expires_at > now() AND NOT EXISTS (
    SELECT 1
    FROM moderation t2
    WHERE t2.target_id = t.target_id
      AND t2.timestamp > t.timestamp
      AND (t2.type = ${"BAN"} OR t2.type = ${"UNBAN"})
      AND t2.guild_id = t.guild_id
    )
    ORDER BY t.timestamp DESC`,
  );
  return data
    .map(payload => {
      if (!payload.expires_at) return null;
      const timeLeft = now.until(payload.expires_at).total("milliseconds");
      return timeLeft < MILLISEC_12H
        ? {
            timeLeft,
            payload,
          }
        : null;
    })
    .filter(item => item != null);
}
