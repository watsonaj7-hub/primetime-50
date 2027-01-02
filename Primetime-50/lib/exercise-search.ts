import { matchingNames } from "./movement-match";
import moves from "./movements.json";
import type { Slot } from "./weekly-plan";
import { sampleTarget } from "./draft-examples";

export const extraSets = 3;
const library = moves.slice().sort((a,b) => a.name.localeCompare(b.name));

export function searchExercises(query: string) {
  return matchingNames(library, query);
}

export function extraSlot(move: Slot["move"]): Slot {
  const style = move.styles.includes("Strength") ? "Strength" :
    move.styles.includes("Functional") ? "Functional" : "HIIT";
  return { move, style, minutes: 0 };
}

export function sessionTarget(slot: Slot, added: boolean) {
  const target = sampleTarget(slot);
  return added ? { ...target, count: extraSets } : target;
}
