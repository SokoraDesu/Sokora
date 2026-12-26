/* eslint-disable unicorn/prefer-temporal */
/* eslint-disable unicorn/string-content */
// migration script
// moves SQLite 0.3 to PgSQL 0.4
// old SQLite schema derived from commit 98cd08d7bdcbae1359cdc07f77807c1ea1ecc052

import { Database } from "bun:sqlite";
import { settingsDefinition } from "database/settings";
import type { SingleSettingDefinition } from "types";

/** SQLite TIMESTAMPs are just TEXT/INTEGER, so normalize them to Date for TIMESTAMPTZ. */
function convertTimestamp(value: unknown, context: string): Date | null {
  if (([null, undefined, ""] as unknown[]).includes(value)) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime()))
      throw new TypeError(`[migration] Invalid Date in ${context}: ${JSON.stringify(value)}`);

    return value;
  }

  try {
    const numeric =
      typeof value === "number"
        ? value
        : (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))
          ? Number(value)
          : null);

    let parsed: Date;
    if (numeric === null) parsed = new Date(String(value));
    else {
      const ms = numeric < 1e12 ? numeric * 1000 : numeric;
      if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15)
        throw new RangeError(
          `[migration] Timestamp out of range in ${context}: ${JSON.stringify(value)}`,
        );

      parsed = new Date(ms);
    }

    if (Number.isNaN(parsed.getTime()))
      throw new TypeError(
        `[migration] Unparseable timestamp in ${context}: ${JSON.stringify(value)}`,
      );

    return parsed;
  } catch (error) {
    console.error(error);
    throw new Error("Failed to convert timestamp", { cause: error });
  }
}

/**
 * Safely migrate data from the old SQLite to the new PgSQL.
 *
 * @param oldDbPath - Path to the .db file for SQLite to read old data from.
 * @param newDb - Bun:SQL for the NEW database (PgSQL).
 */
export async function moveV03toV04(oldDbPath: string, newDb: Bun.SQL): Promise<void> {
  console.warn("[migration] runs? 1", oldDbPath);
  const backupPath = `${oldDbPath}.bak`;
  console.log({ backupPath, exists: await Bun.file(oldDbPath).exists() });
  await Bun.write(backupPath, Bun.file(oldDbPath));
  console.log(`[migration] Backup written to ${backupPath}`);

  // ensure the new schema exists
  const statements = (await Bun.file("migrations/1_init.sql").text())
    .split(";")
    .map(s => s.trim())
    .filter(Boolean);
  for (const statement of statements) await newDb.unsafe(statement);

  console.log("[migration] Target schema ensured");

  type SqlRow = Record<string, unknown>;

  // back up the migrated rows from PgSQL to a .bak file, then clear the DB
  // helps with re-testing (in prod this should only run once)
  const exportedTables: Record<string, SqlRow[]> = {};
  for (const table of ["settings", "user_settings", "leveling", "moderation", "news", "starboard"])
    exportedTables[table] = await newDb.unsafe(`SELECT * FROM ${table}`);

  const pgBackupPath = `${oldDbPath}.pg.bak`;
  await Bun.write(pgBackupPath, JSON.stringify(exportedTables, null, 2));

  const backupStat = await Bun.file(pgBackupPath).exists();
  if (!backupStat) throw new Error(`[migration] PgSQL backup not found at ${pgBackupPath}`);

  console.log(
    `[migration] PgSQL backup written to ${pgBackupPath} ` +
      `(settings=${exportedTables.settings.length}, user_settings=${exportedTables.user_settings.length}, ` +
      `leveling=${exportedTables.leveling.length}, moderation=${exportedTables.moderation.length}, ` +
      `news=${exportedTables.news.length}, starboard=${exportedTables.starboard.length})`,
  );

  try {
    await newDb.begin(async tx => {
      for (const table of [
        "settings",
        "user_settings",
        "leveling",
        "moderation",
        "news",
        "starboard",
      ])
        await tx.unsafe(`DELETE FROM ${table};`);
    });

    console.log("[migration] PgSQL tables wiped after backup");
    console.log("[migration] check", await newDb`SELECT * FROM moderation;`);
  } catch (error) {
    console.error("[migration] error", error);
  }

  // temp block to fix corrupted old data
  // duplicate so i can do next block readonly
  {
    using temporaryOldDb = new Database(oldDbPath, { readonly: false });

    console.log("[migration] patching known issue #1");
    temporaryOldDb.run(`UPDATE moderation
    SET expiresAt = NULL
    WHERE typeof(expiresAt) = 'real'
      AND (CAST(expiresAt AS REAL) > 8.64e15 OR CAST(expiresAt AS REAL) < -8.64e15);`);

    console.log("[migration] patching known issue #2");
    temporaryOldDb.run(
      `DELETE FROM moderation WHERE guild = '903852579837059113' AND id = '3' AND timestamp = 1732032078484`,
    );

    console.log("[migration] PATCHED");
  }

  {
    using oldDb = new Database(oldDbPath, { readonly: true });
    console.log("[migration] runs? 2");

    const doesTableExist = (name: string): boolean => {
      return (
        oldDb
          .query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
          .get(name) !== null
      );
    };

    const fetchAll = (table: string): SqlRow[] => {
      if (!doesTableExist(table)) {
        console.warn(`[migration] Old DB has no "${table}" table, skipping`);
        return [];
      }
      const returnValue = oldDb.query(`SELECT * FROM ${table}`).all() as SqlRow[];

      return returnValue;
    };

    const requireField = (row: SqlRow, field: string, table: string): unknown => {
      if (row[field] === null || row[field] === undefined)
        throw new Error(
          `[migration] ${table} row without "${field}" (guild=${row.guild ?? row.guildID})`,
        );

      return row[field];
    };

    console.log("[migration] PRE SETTINGS");
    const settings = fetchAll("settings")
      .map(r => {
        const base = [
          requireField(r, "guildID", "settings"), // -> guild_id
          requireField(r, "key", "settings"),
          r.value,
        ];

        console.log(base[1]);
        const [k, s] = (base[1] as string).split(".") as [keyof typeof settingsDefinition, string];
        const defBase = settingsDefinition[k].settings;
        if (!Object.hasOwn(defBase, s)) return null;
        // @ts-expect-error: it works and TS is dumb
        const def = defBase[s] as unknown as SingleSettingDefinition;

        if (def.type === "BOOL") return [base[0], base[1], base[2] == "1" ? true : false];

        return base;
      })
      .filter(v => v != null);

    console.log("[migration] PRE USR SETTINGS");
    const userSettings = fetchAll("user_settings").map(r => {
      return [
        requireField(r, "userID", "user_settings"), // -> user_id
        requireField(r, "key", "user_settings"),
        r.value,
      ];
    });

    console.log("[migration] PRE LEVEL");
    const leveling = fetchAll("leveling").map(r => {
      const xp = Number(r.xp);
      if (!Number.isFinite(xp))
        throw new TypeError(
          `[migration] leveling row with non-numeric xp (guild=${r.guild}, user=${r.user}): ${JSON.stringify(r.xp)}`,
        );

      if (xp > 2_147_483_647)
        console.warn(
          `[migration] leveling xp clamped (guild=${r.guild}, user=${r.user}): ${xp} -> 2147483647`,
        );

      return [
        requireField(r, "guild", "leveling"), // -> guild_id
        requireField(r, "user", "leveling"), // -> user_id
        Math.min(xp, 2_147_483_647),
      ];
    });

    console.log("[migration] PRE MODERATION");
    const moderation = fetchAll("moderation").map(r => {
      return [
        requireField(r, "guild", "moderation"), // -> guild_id
        requireField(r, "user", "moderation"), // -> target_id
        requireField(r, "type", "moderation"),
        r.moderator, // -> moderator_id
        r.reason,
        requireField(r, "id", "moderation"),
        convertTimestamp(r.timestamp, "moderation.timestamp"),
        convertTimestamp(r.expiresAt, "moderation.expiresAt"), // -> expires_at
      ];
    });

    console.log("[migration] PRE NEWS");
    // authorPFP is dropped in v0.4
    // category_id did not exist so it will be NULL
    const news = fetchAll("news").map(r => {
      if (r.id === null || r.id === undefined)
        throw new Error(`[migration] news row without id (guild=${r.guildID})`);

      return [
        requireField(r, "guildID", "news"), // -> guild_id
        r.title,
        r.body,
        r.author, // -> author_id
        convertTimestamp(r.createdAt, "news.createdAt"), // -> created_at
        convertTimestamp(r.updatedAt, "news.updatedAt"), // -> updated_at
        r.messageID, // -> message_id
        r.imageURL, // -> image_url
        requireField(r, "id", "news"),
      ];
    });
    console.log("[migration] post-2nd time");

    console.log("[migration] PRE STARBOARD");
    // content is dropped in v0.4.
    const starboard = fetchAll("starboard").map(r => {
      return [
        requireField(r, "guild", "starboard"), // -> guild_id
        requireField(r, "message", "starboard"), // -> message_id
        r.channel, // -> channel_id
        r.author, // -> author_id
        r.star_message, // -> star_message_id
        r.stars,
        convertTimestamp(r.timestamp, "starboard.timestamp"),
      ];
    });

    console.log("[migration] post-3rd time");

    console.log(
      `[migration] Extracted: settings=${settings.length}, user_settings=${userSettings.length}, ` +
        `leveling=${leveling.length}, moderation=${moderation.length}, news=${news.length}, ` +
        `starboard=${starboard.length}`,
    );

    await newDb
      .begin(async tx => {
        const insert = async (
          table: string,
          columns: string[],
          rows: unknown[][],
        ): Promise<void> => {
          const chunkSize = 200;
          for (let offset = 0; offset < rows.length; offset += chunkSize) {
            const chunk = rows.slice(offset, offset + chunkSize);
            const parameters: unknown[] = [];
            const tuples = chunk
              // eslint-disable-next-line unicorn/no-return-array-push
              .map(row => `(${row.map(v => `$${parameters.push(v)}`).join(", ")})`)
              .join(", ");
            await tx.unsafe(
              `INSERT INTO ${table} (${columns.join(", ")}) VALUES ${tuples}`,
              parameters,
            );
          }
        };

        await insert("settings", ["guild_id", "key", "value"], settings);
        await insert("user_settings", ["user_id", "key", "value"], userSettings);
        await insert("leveling", ["guild_id", "user_id", "xp"], leveling);
        await insert(
          "moderation",
          [
            "guild_id",
            "target_id",
            "type",
            "moderator_id",
            "reason",
            "id",
            "timestamp",
            "expires_at",
          ],
          moderation,
        );
        await insert(
          "news",
          [
            "guild_id",
            "title",
            "body",
            "author_id",
            "created_at",
            "updated_at",
            "message_id",
            "image_url",
            "id",
          ],
          news,
        );
        await insert(
          "starboard",
          [
            "guild_id",
            "message_id",
            "channel_id",
            "author_id",
            "star_message_id",
            "stars",
            "timestamp",
          ],
          starboard,
        );
      })
      .then(() => console.log("[migration] Done"));

    console.log(
      "[migration] Migration completed, CHECK ABOVE!! (absence of an error is success, this log alone does not mean anything)",
    );
  }
}
