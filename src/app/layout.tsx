import type { Metadata, Viewport } from "next";
import { Bitter, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const bitter = Bitter({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700"],
  display: "swap",
  preload: true,
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "600"],
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  themeColor: "#0F1E2E",
};

export const metadata: Metadata = {
  title: "PadiBooks | Say who owes you, remind them on WhatsApp",
  description:
    "Speak in Pidgin, English, Igbo, Yoruba, or Hausa—or paste a WhatsApp order. PadiBooks keeps your private credit book, sends WhatsApp reminders, tracks bank transfers and cash, and includes an optional Paystack payment link.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${bitter.variable} ${ibmPlexSans.variable}`}>
      <body className="min-h-dvh bg-bg text-ink font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
