import type { Metadata, Viewport } from "next";
import "./globals.css";
import { assetUrl } from "@/lib/basePath";

export const metadata: Metadata = {
  title: "Prüfprotokoll aus Zeichnung",
  description: "Fotos technischer Zeichnungen per KI in ein druckbares Prüfprotokoll umwandeln.",
  applicationName: "Prüfprotokoll",
  manifest: assetUrl("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "Prüfprotokoll", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: assetUrl("/icons/icon.svg"), type: "image/svg+xml" }, { url: assetUrl("/icons/icon-192.png"), sizes: "192x192" }],
    apple: assetUrl("/icons/apple-touch-icon.png"),
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1b2430",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
