import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TEXT } from "@/config/texts";
import { ENV } from "@/config/env";
import { buildThemeScript } from "@/config/settings";
import { SettingsProvider } from "@/hooks/use-settings";
import ServiceWorkerRegistration from "@/components/widget/service-worker-registration";
import SettingsDialog from "@/components/widget/settings-dialog";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: TEXT.app.title,
  description: TEXT.app.description,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: TEXT.app.title,
  },
  icons: {
    icon: "/favicon-32x32.png",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang={ENV.locale}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: buildThemeScript() }}
        />
      </head>
      <body className="h-full font-sans">
        <SettingsProvider>
          <ServiceWorkerRegistration />
          {children}
          <SettingsDialog />
        </SettingsProvider>
      </body>
    </html>
  );
}
