const normalize = (value: string) => value.normalize("NFKD").toLowerCase()
  .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function matchingNames<T extends { name: string }>(items: readonly T[], query: string): T[] {
  if (!query.trim()) return [...items];
  const phrase = normalize(query);
  if (!phrase) return [];
  const words = phrase.split(" ");
  const compact = phrase.replaceAll(" ", "");
  return items.map(item => {
    const name = normalize(item.name);
    const joined = name.replaceAll(" ", "");
    const rank = name === phrase ? 0 : name.startsWith(phrase) ? 1 :
      joined.includes(compact) || words.every(word => name.includes(word)) ? 2 : 3;
    return {item, rank};
  }).filter(row => row.rank < 3).sort((a,b) => a.rank - b.rank).map(row => row.item);
}
