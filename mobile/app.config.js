// Google Maps keys are read at build time (EAS environment variables, or `.env` locally) and
// passed to react-native-maps. They never go into the JavaScript bundle.
// - GOOGLE_MAPS_API_KEY: one key for both Android and iPhone (Maps SDK for Android + iOS enabled).
// - GOOGLE_MAPS_ANDROID_API_KEY / GOOGLE_MAPS_IOS_API_KEY: separate keys per platform, if you
//   prefer; each overrides the shared key on its platform.
// Without a key for iPhone, the iPhone uses Apple Maps. Android needs a key for maps.
// EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is still accepted for Android, for older setups.
module.exports = ({ config }) => {
  const shared = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const androidKey = (
    process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim() ||
    shared ||
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
  )?.trim();
  const iosKey = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim() || shared;

  if (!androidKey && !iosKey) {
    return config;
  }

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      [
        "react-native-maps",
        {
          ...(androidKey ? { androidGoogleMapsApiKey: androidKey } : {}),
          ...(iosKey ? { iosGoogleMapsApiKey: iosKey } : {}),
        },
      ],
    ],
    extra: {
      ...config.extra,
      // Tells the app it may use the Google provider on iPhone (the SDK is only linked with a key).
      googleMapsOnIos: Boolean(iosKey),
    },
  };
};
