import type { Metadata, Viewport } from "next";
import { DM_Sans, Unbounded } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });
const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FOODCODE Kitchen & Bar", template: "%s · FOODCODE" },
  description: "FOODCODE, an Indian kitchen and bar.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${dmSans.variable} ${unbounded.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
