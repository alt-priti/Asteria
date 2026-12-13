import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "./globals.css";

export const metadata: Metadata = {
  title: "Asteria — Interactive Star Map",
  description: "Fly through a sky of more than 119,000 stars. Explore constellations, name stars and draw your own patterns with Asteria.",
};

export const viewport: Viewport = {
  themeColor: "#05071a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
