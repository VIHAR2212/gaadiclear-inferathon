import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { AstryxThemeProvider } from "@/design-system/astryx/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#EAE7DF" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0E0D" },
  ],
};

export const metadata: Metadata = {
  title: "GaadiClear | Used-Car Document Check & Safe Escrow Payouts",
  description:
    "Check Indian used-car papers, bank loans, traffic fines, and WhatsApp voice notes before safely paying the seller.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/gaadiclear-icon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/brand/gaadiclear-icon.png", type: "image/png", sizes: "180x180" },
    ],
    shortcut: "/favicon.ico",
  },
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
    <html lang="en" data-theme="light" data-ax-theme="ledger" data-ax-mode="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("gaadiclear.astryx.mode.v3");if(m==="light"||m==="dark"){document.documentElement.dataset.theme=m;document.documentElement.dataset.axMode=m;document.documentElement.style.colorScheme=m;}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] selection:bg-[var(--cta-bg)] selection:text-[var(--cta-ink)]">
        <AstryxThemeProvider defaultTheme="ledger" defaultMode="light">
          <ToastProvider>{children}</ToastProvider>
        </AstryxThemeProvider>
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
