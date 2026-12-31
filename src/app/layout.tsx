import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ErrorMonitor } from "@/components/ErrorMonitor";
import { Navbar } from "@/components/Navbar";
import { PlayerProvider } from "@/components/PlayerProvider";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export const metadata: Metadata = {
  title: "REPCLASH — AI Motion Fitness Battle Arena",
  description:
    "Track squats, sit-ups, and push-ups live with browser AI pose detection, matchmake into real-time fitness battles across modes and categories, and crush daily challenges for rewards.",
  applicationName: "REPCLASH",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "REPCLASH",
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('repclash_theme');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);document.documentElement.classList.toggle('dark',t==='dark');}else{document.documentElement.setAttribute('data-theme','dark');}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${barlow.variable} ${inter.variable} ${jetbrains.variable} dark`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-[100dvh] bg-[#09090B] text-[#F5F5F7] font-sans antialiased">
        <PlayerProvider>
          <ErrorMonitor />
          <Navbar />
          <main className="w-full min-w-0 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-12">
            {children}
          </main>
          <ToastHost />
          <ServiceWorkerRegister />
        </PlayerProvider>
      </body>
    </html>
  );
}
