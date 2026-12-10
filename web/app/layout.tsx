import type { Metadata, Viewport } from "next";
import { Anton, Plus_Jakarta_Sans } from "next/font/google";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

// Condensed display face for the big uppercase headlines, matching the app.
// Anton is not a variable font, so it needs an explicit weight.
const anton = Anton({
  weight: "400",
  variable: "--font-anton",
  subsets: ["latin"],
  display: "swap",
});

const siteUrl = getSiteUrl();
const shouldIndex = process.env.VERCEL_ENV !== "preview";

const siteDescription =
  "Vaya connects passengers with verified drivers travelling between cities, towns and provinces across South Africa.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "Vaya | Shared trips across South Africa",
    template: "%s | Vaya",
  },
  description: siteDescription,
  applicationName: "Vaya",
  keywords: [
    "Vaya",
    "shared trips South Africa",
    "intercity travel South Africa",
    "interprovincial rides",
    "ride sharing South Africa",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_ZA",
    siteName: "Vaya",
    title: "Vaya | Shared trips across South Africa",
    description: siteDescription,
  },
  twitter: {
    card: "summary",
    title: "Vaya | Shared trips across South Africa",
    description: siteDescription,
  },
  robots: {
    index: shouldIndex,
    follow: shouldIndex,
    googleBot: {
      index: shouldIndex,
      follow: shouldIndex,
    },
  },
  category: "travel",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0B0C",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-ZA" className={`${jakarta.variable} ${anton.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
