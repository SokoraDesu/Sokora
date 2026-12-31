/**
 * Store here state machines shared across several files.
 */

import { StateTracker } from "utils/stateMachine";

export interface PotatoStateEntry {
  started: number;
  startedBy: string;
  heldBy: string;
  lastPass: number;
  passes: number;
}

/** TODO(v0.4.x): impl this */
export const PotatoState = new StateTracker<PotatoStateEntry>();

export const MultiReactState = new StateTracker<Temporal.Instant>();

export const Timeouts = {
  Unbans: new StateTracker<NodeJS.Timeout>(),
  GuildWipes: new StateTracker<NodeJS.Timeout>(),
};
