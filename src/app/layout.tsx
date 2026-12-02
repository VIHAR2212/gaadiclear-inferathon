import type { Metadata } from "next";
import Script from "next/script";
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
    <html lang="en" data-ax-theme="neutral" data-ax-mode="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem("gaadiclear.astryx.mode");if(m==="light"||m==="dark"){document.documentElement.dataset.axMode=m;document.documentElement.style.colorScheme=m;}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased min-h-screen bg-[var(--ax-canvas)] text-[var(--ax-text-primary)] selection:bg-[var(--ax-accent)] selection:text-[var(--ax-accent-fg)]">
        <AstryxThemeProvider defaultTheme="neutral" defaultMode="dark">
          {children}
        </AstryxThemeProvider>
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
      </body>
    </html>
  );
}
