import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "kuotakerja.id — Screening AI & Penjadwalan Rekrutmen Massal",
  description:
    "Platform B2B SaaS kuotakerja.id untuk agensi outsourcing Indonesia: screening WhatsApp otomatis, verifikasi dokumen Gemini AI Vision, dan penjadwalan interview.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#faf8f5] text-slate-900">
        {children}
      </body>
    </html>
  );
}
