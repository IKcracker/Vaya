/** Formats cents the same way the Vaya backend does: "R450" or "R450.50". */
export function formatRand(cents: number) {
  return `R${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
