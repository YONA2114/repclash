import type { Metadata } from "next";
import { Barlow_Condensed, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { PlayerProvider } from "@/components/PlayerProvider";
import { ToastHost } from "@/components/ToastHost";

const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "REPCLASH — AI Motion Fitness Battle Arena",
  description:
    "Track squats and sit-ups live with browser AI pose detection, matchmake into real-time fitness battles across modes and categories, and crush daily challenges for rewards.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${inter.variable} ${jetbrains.variable} dark`}
    >
      <body className="min-h-screen flex flex-col bg-[#09090B] text-[#F5F5F7] font-sans antialiased">
        <PlayerProvider>
          <Navbar />
          <main className="flex-1 pb-24 md:pb-12">{children}</main>
          <ToastHost />
        </PlayerProvider>
      </body>
    </html>
  );
}
