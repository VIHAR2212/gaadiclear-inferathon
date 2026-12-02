import type { Metadata } from "next";
import "./globals.css";
import { AstryxThemeProvider } from "@/design-system/astryx/ThemeProvider";

export const metadata: Metadata = {
  title: "GaadiClear | Used-Car Document Check & Safe Escrow Payouts",
  description:
    "Check Indian used-car papers, bank loans, traffic fines, and WhatsApp voice notes before safely paying the seller.",
  openGraph: {
    title: "GaadiClear | Used-Car Document Check & Safe Escrow Payouts",
    description:
      "Check Indian used-car papers, bank loans, traffic fines, and WhatsApp voice notes before safely paying the seller.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-ax-theme="neutral" data-ax-mode="light">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[var(--ax-canvas)] text-[var(--ax-text-primary)] selection:bg-[var(--ax-accent)] selection:text-[var(--ax-accent-fg)]">
        <AstryxThemeProvider defaultTheme="neutral" defaultMode="light">
          {children}
        </AstryxThemeProvider>
      </body>
    </html>
  );
}
