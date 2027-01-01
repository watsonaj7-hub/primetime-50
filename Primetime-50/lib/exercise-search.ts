import moves from "./movements.json";
import type { Slot } from "./weekly-plan";
import { sampleTarget } from "./draft-examples";

export const extraSets = 3;
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const library = moves.slice().sort((a,b) => a.name.localeCompare(b.name));

export function searchExercises(query: string) {
  const phrase = normalize(query);
  const words = phrase.split(" ");
  return library.filter(m => {
    const name = normalize(m.name);
    return words.every(word => name.includes(word));
  }).sort((a,b) => Number(normalize(b.name).startsWith(phrase)) -
    Number(normalize(a.name).startsWith(phrase)));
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
