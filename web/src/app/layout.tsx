import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { Playfair_Display } from "next/font/google";

import { Providers } from "@/components/providers";

import "./globals.css";

const Playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Azmark",
  description: "Azmark — 行迹，记录每一次出发。Personal Travel OS.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=localStorage.getItem('azmark-palette');if(p!=='tidal'&&p!=='harbor'&&p!=='moss'&&p!=='dune'&&p!=='dusk'&&p!=='plum')p='tidal';document.documentElement.dataset.palette=p;var t=localStorage.getItem('azmark-theme');var d=t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){document.documentElement.dataset.palette='tidal'}})();`,
          }}
        />
      </head>
      <body
        className={`${GeistSans.variable} ${Playfair.variable} min-h-screen bg-background text-foreground antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
