import type { Metadata, Viewport } from "next";
import { DM_Sans, Oswald, Unbounded } from "next/font/google";

import { siteUrl } from "@/lib/site/data";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"] });
const oswald = Oswald({ variable: "--font-oswald", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FOOD CODE · Code it. Crave it.", template: "%s · FOOD CODE" },
  description: "FOOD CODE menu: veg and non-veg soups, starters, rice and noodles.",
  metadataBase: new URL(siteUrl),
  openGraph: { type: "website", siteName: "FOOD CODE", locale: "en_IN" },
};

/*
 * Runs before the page is drawn, so returning visitors never see the opening
 * animation flash. The first visit marks it seen once it has played.
 */
const INTRO_SCRIPT = `(function(){var d=document.documentElement;if(location.pathname.indexOf("/admin")===0)return;try{if(localStorage.getItem("fc-intro")){d.dataset.intro="seen";return}localStorage.setItem("fc-intro","1")}catch(e){}setTimeout(function(){d.dataset.intro="seen"},1600)})()`;

/* The white or dark screen chosen on this device, before anything is drawn. */
const LOOK_SCRIPT = `try{var l=localStorage.getItem("fc-look");if(l)document.documentElement.dataset.look=l}catch(e){}`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The scripts below add attributes to <html> before React takes over.
    <html
      lang="en"
      className={`${dmSans.variable} ${unbounded.variable} ${oswald.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
