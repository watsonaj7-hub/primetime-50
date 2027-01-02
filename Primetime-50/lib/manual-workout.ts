import moves from "./movements.json";

const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const catalogue = new Map(moves.map(move => [key(move.name), move.name]));

// History, notes and draft fields use the exercise name as their key.
export function manualExercise(input: string, existing: string[], previous: string[] = []) {
  const name = input.normalize("NFKC").trim().replace(/\s+/gu, " ");
  const id = key(name);
  if (!/[\p{L}\p{N}]/u.test(name) || name.length > 100 || /[\p{Cc}\p{Cf}]/u.test(name) ||
      Object.hasOwn(Object.prototype, name) || id === "constructor" || id === "__proto__")
    return { error: "Enter an exercise name with letters or numbers, up to 100 characters." } as const;
  if (existing.some(item => key(item) === id))
    return { error: "Already in this workout. Select it to log another set." } as const;
  return { name: catalogue.get(id) ?? previous.find(item => key(item) === id) ?? name } as const;
}

export function moveExercise(names: string[], index: number, direction: -1 | 1) {
  const next = index + direction;
  if (index < 0 || index >= names.length || next < 0 || next >= names.length) return names;
  const result = [...names];
  [result[index], result[next]] = [result[next], result[index]];
  return result;
}
