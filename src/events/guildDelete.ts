import type { Event } from "types";
import { addPendingWipe } from "database/privacy";

export default (async function run(guild) {
  await addPendingWipe({
    guild_id: guild.id,
    wasAwk: false,
    dod: Temporal.Now.instant().add({
      hours: 60 * 24,
    }),
  });
} as Event<"guildDelete">);
