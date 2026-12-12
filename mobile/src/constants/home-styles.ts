import { StyleSheet } from "react-native";
import { Palettes, VOLT, type Palette } from "./design";
import { PILL_HEIGHT, PILL_RADIUS } from "@/components/search-sheet";
import { useColorScheme } from "@/hooks/use-color-scheme";

/** Home styles for one palette. Both sheets are built once; `useHomeStyles` picks by appearance. */
function makeHomeStyles(p: Palette) {
  const onHero = p.onAccent;
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.page },
    root: { flex: 1, backgroundColor: p.dark ? "#000000" : "#E9E2DC" },
    stage: { flex: 1, overflow: "hidden", backgroundColor: p.page },
    flex: { flex: 1 },
    hidden: { opacity: 0 },
    content: { paddingHorizontal: 16 },

    // Greeting.
    head: { flexDirection: "row", alignItems: "center", gap: 12, height: 56 },
    who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
    ring: { width: 50, height: 50, borderRadius: 25, padding: 2, borderWidth: 2, borderColor: p.mark, boxShadow: p.glow },
    avatar: { flex: 1, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: p.raised },
    avatarImage: { width: "100%", height: "100%" },
    avatarText: { color: p.text, fontSize: 14, fontWeight: "700" },
    hello: { color: p.text, fontSize: 21, fontWeight: "800", letterSpacing: -0.5 },
    helloSub: { color: p.muted, fontSize: 13.5, marginTop: 1 },
    round: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: p.card,
      borderWidth: 1,
      borderColor: p.line,
      boxShadow: p.shadow,
    },

    // Sticky bar that fills in once the search capsule scrolls away.
    bar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
    barFill: { ...StyleSheet.absoluteFill, backgroundColor: p.page, borderBottomWidth: 1, borderBottomColor: p.line },
    barSlot: { flex: 1, height: 44, justifyContent: "center" },
    mini: { height: 42, borderRadius: 21, backgroundColor: p.card, borderWidth: 1, borderColor: p.line },
    miniInner: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 },
    miniText: { color: p.text, fontSize: 15, fontWeight: "600" },

    // Search and quick destinations.
    pill: { height: PILL_HEIGHT, marginTop: 18, borderRadius: PILL_RADIUS, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    quick: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
    bleed: { marginHorizontal: -16 },
    quickChip: { height: 34, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 13, borderRadius: 17, backgroundColor: p.card, borderWidth: 1, borderColor: p.line },
    quickText: { color: p.text, fontSize: 13.5, fontWeight: "600" },

    // Sections.
    block: { marginTop: 18 },
    section: { marginTop: 28 },
    sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
    sectionTitle: { color: p.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.5 },
    link: { color: p.accentText, fontSize: 14, fontWeight: "700" },
    notice: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: p.card, borderWidth: 1, borderColor: p.line },
    noticeText: { flex: 1, color: p.muted, fontSize: 13.5, lineHeight: 19 },

    // Hero: the one bright card on the screen.
    hero: { padding: 16, borderRadius: 28, overflow: "hidden", backgroundColor: p.accent, backgroundImage: VOLT, boxShadow: "0px 18px 40px rgba(212, 255, 58, " + (p.dark ? 0.28 : 0.32) + ")" },
    heroSkeleton: { height: 196, borderRadius: 28 },
    heroTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    eyebrow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(11, 11, 12, 0.12)" },
    eyebrowDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: onHero },
    eyebrowText: { color: onHero, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
    heroTitle: { color: onHero, fontSize: 21, lineHeight: 26, fontWeight: "800", letterSpacing: -0.6, marginTop: 10 },
    heroMeta: { color: onHero, fontSize: 13, fontWeight: "600", marginTop: 4 },
    ringValue: { color: onHero, fontSize: 21, fontWeight: "800", letterSpacing: -0.6 },
    ringUnit: { color: onHero, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5, marginTop: -2 },
    legs: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
    legTime: { color: onHero, fontSize: 20, fontWeight: "800", letterSpacing: -0.4 },
    legRule: { flex: 1, height: 0, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(11, 11, 12, 0.4)" },
    legCar: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: onHero },
    heroFoot: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 },
    heroButton: { height: 42, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 6, borderRadius: 21, backgroundColor: onHero },
    heroButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
    heroButtonArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: p.accent },
    heroDriver: { flexShrink: 1, color: onHero, fontSize: 13, fontWeight: "700" },

    // Week strip: rides per day as dots; the chosen day filters the rides.
    week: { flexDirection: "row", gap: 6 },
    weekIndicator: { position: "absolute", top: 0, bottom: 0, left: 0, borderRadius: 16, borderWidth: 1.5, borderColor: p.mark, backgroundColor: p.accentSoft, boxShadow: p.glow },
    day: { flex: 1, height: 72, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: 16, backgroundColor: p.card, borderWidth: 1, borderColor: p.line },
    dayChosen: { backgroundColor: "transparent", borderColor: "transparent" },
    dayEmpty: { opacity: 0.45 },
    dayTop: { color: p.muted, fontSize: 11.5, fontWeight: "600" },
    dayNumber: { color: p.text, fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"] },
    dots: { flexDirection: "row", gap: 3, height: 5, alignItems: "center" },
    dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: p.mark },
    dotNone: { width: 4, height: 4, borderRadius: 2, backgroundColor: p.lineStrong },

    // Ride tickets.
    rides: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 12 },
    ticket: { padding: 14, borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    ticketHead: { flexDirection: "row", alignItems: "center", gap: 10 },
    ticketDriverRow: { flexDirection: "row", alignItems: "center", gap: 4 },
    ticketDriver: { flexShrink: 1, color: p.text, fontSize: 14.5, fontWeight: "700" },
    ticketVehicle: { color: p.muted, fontSize: 12, marginTop: 1 },
    // A rank taxi has no driver photo: a taxi tile stands in for the avatar.
    ticketTaxi: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: p.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    ticketFill: { width: 54, height: 5, borderRadius: 3, backgroundColor: p.lineStrong, overflow: "hidden" },
    ticketFillBar: { height: 5, borderRadius: 3, backgroundColor: p.mark },
    ticketPrice: { alignItems: "flex-end" },
    ticketFare: { color: p.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.5, fontVariant: ["tabular-nums"] },
    ticketPer: { color: p.faint, fontSize: 11 },
    ticketLegs: { flexDirection: "row", alignItems: "flex-end", gap: 4, marginTop: 14 },
    ticketLeg: { width: 78 },
    ticketLegEnd: { alignItems: "flex-end" },
    ticketTime: { color: p.text, fontSize: 21, fontWeight: "800", letterSpacing: -0.6 },
    ticketUnknown: { color: p.faint, height: 26, lineHeight: 26 },
    ticketCity: { color: p.muted, fontSize: 12.5, fontWeight: "600", marginTop: 2 },
    ticketCityEnd: { textAlign: "right" },
    ticketShape: { flex: 1, alignItems: "center" },
    ticketDuration: { color: p.faint, fontSize: 11, fontWeight: "600" },
    perforation: { flexDirection: "row", alignItems: "center", height: 20, marginHorizontal: -15, marginTop: 12 },
    notch: { width: 20, height: 20, borderRadius: 10, backgroundColor: p.page, borderWidth: 1, borderColor: p.line },
    notchLeft: { marginLeft: -10 },
    notchRight: { marginRight: -10 },
    perforationLine: { flex: 1, height: 0, marginHorizontal: 6, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: p.lineStrong },
    ticketFoot: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
    dayChip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: p.accentSoft },
    dayChipText: { color: p.accentText, fontSize: 11.5, fontWeight: "700" },
    ticketMeta: { color: p.faint, fontSize: 12 },
    seatIcons: { flexDirection: "row", gap: 1 },
    ticketSeats: { color: p.text, fontSize: 12.5, fontWeight: "700" },

    // Driver invitation.
    drive: { padding: 18, borderRadius: 28, overflow: "hidden", backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    driveGlow: { ...StyleSheet.absoluteFill, backgroundImage: "radial-gradient(circle at 100% 0%, rgba(212, 255, 58, " + (p.dark ? 0.38 : 0.22) + ") 0%, rgba(212, 255, 58, 0) 60%)" },
    driveHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    driveKicker: { color: p.accentText, fontSize: 12.5, fontWeight: "700" },
    driveTitle: { color: p.text, fontSize: 19, lineHeight: 24, fontWeight: "800", letterSpacing: -0.5, marginTop: 3 },
    driveIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: p.accent, boxShadow: p.glow },
    driveFigure: { flexDirection: "row", alignItems: "flex-end", gap: 10, marginTop: 12 },
    driveAmount: { color: p.text, fontSize: 34, fontWeight: "800", letterSpacing: -1.2 },
    driveNote: { flex: 1, color: p.muted, fontSize: 12.5, lineHeight: 17, paddingBottom: 6 },
    driveCta: { height: 42, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", marginTop: 14, paddingLeft: 16, paddingRight: 6, borderRadius: 21, backgroundColor: p.accent },
    driveCtaText: { color: p.onAccent, fontSize: 14, fontWeight: "700" },
    driveCtaArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: p.onAccent },

    // Light on the hero card that moves with the phone's tilt.
    lights: { ...StyleSheet.absoluteFill, overflow: "hidden", borderRadius: 28 },
    lightWarm: { ...StyleSheet.absoluteFill, backgroundImage: "linear-gradient(135deg, #F2FF9E 0%, #D4FF3A 45%, #A8E000 100%)" },
    lightRose: { ...StyleSheet.absoluteFill, backgroundImage: "linear-gradient(135deg, #7CFFD4 0%, #3BE8B0 40%, #BDF01C 100%)" },
    lightSun: {
      position: "absolute",
      top: -150,
      right: -110,
      width: 300,
      height: 300,
      borderRadius: 150,
      backgroundImage: "radial-gradient(circle, rgba(250, 255, 225, 0.8) 0%, rgba(250, 255, 225, 0) 62%)",
    },
    lightSheen: {
      position: "absolute",
      top: -80,
      bottom: -80,
      left: "38%",
      width: 70,
      backgroundImage: "linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.35) 50%, rgba(255, 255, 255, 0) 100%)",
    },

    // Location chip at the front of the quick destinations.
    hereChip: { height: 34, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 13, borderRadius: 17, backgroundColor: p.accentSoft, borderWidth: 1, borderColor: p.dark ? "rgba(212, 255, 58, 0.35)" : "#D9F09A" },
    hereText: { color: p.accentText, fontSize: 13.5, fontWeight: "700" },

    // Suggested routes.
    routeList: { borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow, overflow: "hidden" },
    routeRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingLeft: 12, paddingRight: 14 },
    routeDivider: { position: "absolute", top: 0, left: 80, right: 0, height: 1, backgroundColor: p.line },
    routeTile: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: p.raised, overflow: "hidden" },
    routeRank: { position: "absolute", left: 5, top: 4, color: p.faint, fontSize: 10, fontWeight: "800" },
    routeCity: { color: p.text, fontSize: 14.5, fontWeight: "700", letterSpacing: -0.2 },
    routeArrow: { color: p.faint, fontSize: 13, fontWeight: "700" },
    routeMeta: { color: p.muted, fontSize: 12.5, marginTop: 2 },
    routeTags: { flexDirection: "row", gap: 6, marginTop: 6 },
    routeTag: { flexDirection: "row", alignItems: "center", gap: 3, height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: p.accentSoft },
    routeTagText: { color: p.accentText, fontSize: 11, fontWeight: "700" },
    routeTagQuiet: { backgroundColor: p.raised },
    routeTagQuietText: { color: p.muted },
    routePrice: { alignItems: "flex-end", gap: 1 },
    routeFrom: { color: p.faint, fontSize: 10.5, fontWeight: "600" },
    routeFare: { color: p.text, fontSize: 17, fontWeight: "800", letterSpacing: -0.4 },

    // The week at a glance: rides per day as bars, then three figures.
    glance: { gap: 10 },
    glanceCard: { padding: 16, borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    glanceHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    glanceLabel: { color: p.muted, fontSize: 13, fontWeight: "600" },
    glanceCount: { color: p.text, fontSize: 34, fontWeight: "800", letterSpacing: -1.2 },
    glancePeak: { flexDirection: "row", alignItems: "center", gap: 4, height: 26, maxWidth: "60%", paddingHorizontal: 10, borderRadius: 13, backgroundColor: p.accentSoft },
    glancePeakText: { flexShrink: 1, color: p.accentText, fontSize: 12, fontWeight: "700" },
    glanceBars: { flexDirection: "row", gap: 6, height: 128, marginTop: 12 },
    glanceColumn: { flex: 1, alignItems: "center", gap: 5 },
    glanceBarCount: { color: p.muted, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"], marginBottom: 4 },
    glanceBarCountPeak: { color: p.accentText },
    glanceTrack: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "flex-end" },
    glanceBar: { width: "74%", maxWidth: 30, borderRadius: 8, backgroundColor: p.accentSoft, transformOrigin: "bottom" },
    glanceBarPeak: { backgroundColor: p.accent, backgroundImage: VOLT, boxShadow: p.glow },
    glanceBarEmpty: { backgroundColor: p.lineStrong },
    glanceDay: { color: p.muted, fontSize: 11, fontWeight: "600" },
    glanceDayPeak: { color: p.text, fontWeight: "800" },
    // One card split into three columns by hairlines, like an activity summary.
    glanceTiles: { flexDirection: "row", paddingVertical: 16, borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    glanceTile: { flex: 1, alignItems: "center", gap: 4, paddingHorizontal: 8 },
    glanceTileDivider: { borderLeftWidth: 1, borderLeftColor: p.line },
    glanceValue: { color: p.text, fontSize: 20, fontWeight: "800", letterSpacing: -0.6 },
    glanceTileLabel: { color: p.muted, fontSize: 12, marginTop: 4 },
    glanceNote: { color: p.faint, fontSize: 11, textAlign: "center" },

    // How Vaya works: three numbered steps joined by a rail.
    steps: { padding: 16, borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    stepRow: { flexDirection: "row", gap: 14 },
    stepRail: { width: 30, alignItems: "center" },
    stepNumber: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: p.accent, boxShadow: p.glow },
    stepNumberText: { color: p.onAccent, fontSize: 13, fontWeight: "800" },
    stepLine: { flex: 1, width: 2, borderRadius: 1, marginVertical: 5, backgroundColor: p.accentSoft },
    stepGap: { paddingBottom: 18 },
    stepTitleRow: { minHeight: 30, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    stepTitle: { flexShrink: 1, color: p.text, fontSize: 15, fontWeight: "800", letterSpacing: -0.3 },
    stepText: { color: p.muted, fontSize: 13, lineHeight: 18.5 },

    // Ride with confidence: cards that open the page behind each promise.
    trustRow: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8, gap: 12 },
    trustCard: { width: 220, minHeight: 192, padding: 16, borderRadius: 24, backgroundColor: p.card, borderWidth: 1, borderColor: p.line, boxShadow: p.shadow },
    trustIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: p.accentSoft },
    trustTitle: { color: p.text, fontSize: 15.5, fontWeight: "800", letterSpacing: -0.3, marginTop: 12 },
    trustText: { color: p.muted, fontSize: 12.5, lineHeight: 17.5, marginTop: 4 },
    trustAction: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 12 },
    trustActionText: { color: p.accentText, fontSize: 13, fontWeight: "700" },
  });
}

export type HomeStyles = ReturnType<typeof makeHomeStyles>;

const sheets = { light: makeHomeStyles(Palettes.light), dark: makeHomeStyles(Palettes.dark) };

/** Home styles for the phone's current appearance. */
export function useHomeStyles(): HomeStyles {
  return sheets[useColorScheme() === "dark" ? "dark" : "light"];
}
