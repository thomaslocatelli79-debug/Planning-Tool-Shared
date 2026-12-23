import type { Metadata, Viewport } from "next";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: PRODUCT_NAME,
    template: `%s - ${PRODUCT_NAME}`,
  },
  description:
    "Pianificazione operativa semplificata multi-fornitore tra Azienda e Installatori.",
  applicationName: PRODUCT_NAME,
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/brand/logo-mark.svg" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1f33",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
