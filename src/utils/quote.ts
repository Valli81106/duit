import quotes from "../data/quotes.json";

// A stable shuffled order: reloads keep today's quote, midnight advances it.
// The supplied list repeats only after all its quotes have appeared.
export function dailyQuote(date: Date): string {
  const order = quotes.map((quote, index) => ({ quote, index }));
  let seed = date.getFullYear() >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const day = Math.floor(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(date.getFullYear(), 0, 1)) /
      86400000,
  );
  return order[day % order.length].quote;
}
