import { client } from "botfile";
import type { Satisfies } from "types";
import { db, values } from ".";
import type { TableDefinition, TypeOfDefinition } from "types";
import { errorEmbed } from "embeds/errorEmbed";
import { insertObject } from "utils/insObject";

type Def = Satisfies<
  TableDefinition,
  {
    name: "starboard";
    definition: {
      guild_id: "TEXT";
      message_id: "TEXT";
      channel_id: "TEXT";
      author_id: "TEXT";
      star_message_id: "TEXT";
      stars: "INTEGER";
      timestamp: "TIMESTAMP";
    };
  }
>;

export async function getStarred(
  guildID: string,
  messageID: string,
): Promise<TypeOfDefinition<Def> | null> {
  const res = values<TypeOfDefinition<Def>>(
    await db`SELECT * FROM starboard WHERE "guild_id" = ${guildID} AND "message_id" = ${messageID};`,
  );
  console.debug(res);
  return res.length === 0 ? null : res[0];
}

export async function setStarred(payload: TypeOfDefinition<Def>): Promise<void> {
  await insertObject<Def>("starboard", payload);
}

export async function updateStarCount(
  guildId: string,
  messageId: string,
  updatedCount: number,
): Promise<void> {
  await db`UPDATE starboard SET stars = ${updatedCount} WHERE guild_id = ${guildId} AND message_id = ${messageId}`;
}

export async function deleteStarred(guildID: string, messageID: string): Promise<void> {
  try {
    await db`DELETE FROM starboard WHERE "guild_id" = ${guildID} AND "message_id" = ${messageID}`;
  } catch (error) {
    return await errorEmbed(true, {
      client,
      error,
      fileName: "database/starboard",
    });
  }
}
