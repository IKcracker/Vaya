import { useEffect, useRef, useState } from "react";
import { getPlaceDetails, getPlaceSuggestions, type PlaceSuggestion } from "./api";
import { rememberTown } from "./location";

export type { PlaceSuggestion };

const DEBOUNCE_MS = 250;
const CACHE_FOR = 10 * 60_000;

/** Suggestions already fetched this session, by what was typed, so going back over a word is instant. */
const cache = new Map<string, { at: number; suggestions: PlaceSuggestion[] }>();
/** False once the server said it has no Google key; the app's own town list is used from then on. */
let googleAvailable = true;

/** A UUID-shaped token: Google groups the keystrokes of one search under it and bills them as one lookup. */
function newSessionToken() {
  const hex = "0123456789abcdef";
  let value = "";
  for (let index = 0; index < 32; index += 1) {
    const digit = index === 12 ? 4 : index === 16 ? 8 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 16);
    value += hex[digit];
  }
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

/**
 * Google place suggestions (towns and suburbs in South Africa) for what is being typed, nearest
 * first when the person's position is known. `suggestions` is null while there is nothing from
 * Google for this text yet, or when the server has no Google key; show the app's own town list then.
 * Call `choose` when one is picked: it closes the search session and remembers where the place is.
 */
export function usePlaceSuggestions(query: string, near?: { latitude: number; longitude: number } | null) {
  const text = query.trim();
  const key = text.toLowerCase();
  const [enabled, setEnabled] = useState(googleAvailable);
  const [result, setResult] = useState<{ key: string; suggestions: PlaceSuggestion[] } | null>(null);
  const session = useRef<string | null>(null);
  // Rounded to about a kilometre so small movements do not search again.
  const nearLat = near ? Math.round(near.latitude * 100) / 100 : null;
  const nearLng = near ? Math.round(near.longitude * 100) / 100 : null;

  useEffect(() => {
    if (!enabled || key.length < 2) return;
    const controller = new AbortController();
    const cached = cache.get(key);
    const fresh = cached && Date.now() - cached.at < CACHE_FOR ? cached : null;
    const timer = setTimeout(
      () => {
        if (fresh) {
          setResult({ key, suggestions: fresh.suggestions });
          return;
        }
        session.current ??= newSessionToken();
        const position = nearLat !== null && nearLng !== null ? { latitude: nearLat, longitude: nearLng } : null;
        getPlaceSuggestions({ query: text, session: session.current, near: position }, controller.signal)
          .then((response) => {
            if (!response.enabled) {
              googleAvailable = false;
              setEnabled(false);
              return;
            }
            cache.set(key, { at: Date.now(), suggestions: response.suggestions });
            setResult({ key, suggestions: response.suggestions });
          })
          .catch(() => {
            // Offline or Google is unavailable: the app's own town list stays on screen.
          });
      },
      fresh ? 0 : DEBOUNCE_MS,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, key, text, nearLat, nearLng]);

  function choose(suggestion: PlaceSuggestion) {
    const token = session.current;
    session.current = null;
    if (!token) return;
    getPlaceDetails(suggestion.id, token)
      .then(({ place }) => {
        if (place) rememberTown(suggestion.title, place.location);
      })
      .catch(() => {});
  }

  return {
    suggestions: enabled && key.length >= 2 && result?.key === key ? result.suggestions : null,
    choose,
  };
}
