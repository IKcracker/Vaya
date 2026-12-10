/**
 * Towns and cities offered as type-ahead suggestions when planning a trip.
 * Suggestions only help with spelling: people can still search for any place.
 */
export const PLACES = [
  "Johannesburg",
  "Pretoria",
  "Cape Town",
  "Durban",
  "Gqeberha",
  "Port Elizabeth",
  "Bloemfontein",
  "East London",
  "Polokwane",
  "Mbombela",
  "Nelspruit",
  "Kimberley",
  "Pietermaritzburg",
  "Rustenburg",
  "George",
  "Mahikeng",
  "Potchefstroom",
  "Klerksdorp",
  "Welkom",
  "eMalahleni",
  "Witbank",
  "Middelburg",
  "Upington",
  "Stellenbosch",
  "Paarl",
  "Worcester",
  "Mossel Bay",
  "Knysna",
  "Plettenberg Bay",
  "Oudtshoorn",
  "Hermanus",
  "Richards Bay",
  "Newcastle",
  "Ladysmith",
  "Harrismith",
  "Bethlehem",
  "Kroonstad",
  "Vereeniging",
  "Sasolburg",
  "Mthatha",
  "Komani",
  "Makhanda",
  "Thohoyandou",
  "Tzaneen",
  "Mokopane",
  "Musina",
  "Bela-Bela",
  "Midrand",
  "Centurion",
  "Soweto",
  "Sandton",
  "Port Shepstone",
  "Ballito",
  "Umhlanga",
  "Jeffreys Bay",
  "Graaff-Reinet",
  "Beaufort West",
  "Springbok",
  "Secunda",
  "Ermelo",
  "Hazyview",
  "White River",
  "Lephalale",
  "Vryburg",
  "Brits",
];

/** Popular intercity routes, used when there are no live rides to suggest. */
export const POPULAR_ROUTES = [
  { from: "Johannesburg", to: "Durban" },
  { from: "Cape Town", to: "George" },
  { from: "Pretoria", to: "Polokwane" },
  { from: "Johannesburg", to: "Bloemfontein" },
  { from: "Durban", to: "Pietermaritzburg" },
  { from: "Johannesburg", to: "Cape Town" },
  { from: "Pretoria", to: "Mbombela" },
  { from: "Cape Town", to: "Gqeberha" },
];

/**
 * Ranks place names against a query: names that start with it first, then
 * names with a word that starts with it, then names that merely contain it.
 */
export function matchPlaces(places: readonly string[], query: string, limit = 6) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored: { place: string; score: number }[] = [];
  for (const place of places) {
    const name = place.toLowerCase();
    if (name === q) continue;
    const score = name.startsWith(q) ? 0 : name.split(/[\s-]+/).some((word) => word.startsWith(q)) ? 1 : name.includes(q) ? 2 : -1;
    if (score >= 0) scored.push({ place, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.place.localeCompare(b.place))
    .slice(0, limit)
    .map((item) => item.place);
}
