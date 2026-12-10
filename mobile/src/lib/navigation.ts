import { Alert, Linking, Platform } from "react-native";

export type NavigationTarget = {
  /** Where to go, as a place name the maps app can search for, e.g. "Durban". */
  place: string;
  /** Exact point when known (from the route on the map); otherwise the place name is searched. */
  coordinate?: { latitude: number; longitude: number } | null;
};

// Turn-by-turn directions are handed to a navigation app the driver already has. These apps give
// the fastest route with live traffic, voice guidance and rerouting at no cost to Vaya. The links
// are plain https URLs: each opens its app when installed, otherwise the website.
function destination({ place, coordinate }: NavigationTarget) {
  return coordinate
    ? `${coordinate.latitude},${coordinate.longitude}`
    : encodeURIComponent(`${place}, South Africa`);
}

function googleMapsUrl(target: NavigationTarget) {
  return `https://www.google.com/maps/dir/?api=1&destination=${destination(target)}&travelmode=driving&dir_action=navigate`;
}

function wazeUrl(target: NavigationTarget) {
  return target.coordinate
    ? `https://waze.com/ul?ll=${destination(target)}&navigate=yes`
    : `https://waze.com/ul?q=${destination(target)}&navigate=yes`;
}

function appleMapsUrl(target: NavigationTarget) {
  return `https://maps.apple.com/?daddr=${destination(target)}&dirflg=d`;
}

function open(url: string) {
  Linking.openURL(url).catch(() =>
    Alert.alert("Couldn't open directions", "Try again, or open your maps app and search for the place."),
  );
}

/** Ask which navigation app to use, then start directions to the target there. */
export function startNavigation(target: NavigationTarget) {
  // Alert buttons don't work on the web, so go straight to Google Maps there.
  if (Platform.OS === "web") {
    open(googleMapsUrl(target));
    return;
  }
  Alert.alert(`Directions to ${target.place}`, "Choose an app for turn-by-turn directions with live traffic.", [
    { text: "Google Maps", onPress: () => open(googleMapsUrl(target)) },
    { text: "Waze", onPress: () => open(wazeUrl(target)) },
    ...(Platform.OS === "ios" ? [{ text: "Apple Maps", onPress: () => open(appleMapsUrl(target)) }] : []),
    { text: "Cancel", style: "cancel" as const },
  ]);
}
