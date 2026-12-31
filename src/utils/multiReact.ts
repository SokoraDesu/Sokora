import type { Message } from "discord.js";
import { safeMember } from "./safeThings";
import { MultiReactState } from "states";
import { MILLISEC_15M } from "./constants";

/**
 * Reacts to a message with multiple emojis.
 * @param message - Message to react to.
 * @param emojis - Emojis that will be used to react.
 */
export async function multiReact(message: Message, ...emojis: string[]): Promise<void> {
  const guild = message.guild;
  if (!guild || !(await safeMember(guild, message.client.user.id)).permissions.has("AddReactions"))
    return;

  const key = message.author.id;
  const timer = MultiReactState.get(key);

  if (timer) {
    const now = Temporal.Now.instant();
    if (
      now.since(timer, {
        largestUnit: "milliseconds",
        smallestUnit: "milliseconds",
      }).milliseconds < MILLISEC_15M
    )
      return;

    MultiReactState.delete(key);
  }

  for (const index of emojis) {
    if (typeof index == "object") {
      await message.react(index);
      continue;
    }
    for (const reaction of index) if (reaction != " ") await message.react(reaction);
  }
}
