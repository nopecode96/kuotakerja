import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#065f46",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://kuotakerja.com"),
  title: {
    default:
      "KuotaKerja — Platform Rekrutmen Massal Otomatis via WhatsApp & AI",
    template: "%s | KuotaKerja",
  },
  description:
    "Platform SaaS B2B untuk agensi outsourcing dan HR high-volume hiring di Indonesia. Otomatisasi screening syarat mutlak via WhatsApp, verifikasi dokumen KTP/SKCK/Sertifikat, booking jadwal wawancara mandiri, hingga shortlist klien siap closing.",
  keywords: [
    "rekrutmen massal",
    "otomasi rekrutmen whatsapp",
    "software outsourcing indonesia",
    "screening kandidat ai",
    "verifikasi ktp skck otomatis",
    "kuotakerja",
    "ats indonesia",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "https://kuotakerja.com",
    siteName: "KuotaKerja",
    title:
      "KuotaKerja — Rekrut Ribuan Kandidat Siap Kerja dalam Hitungan Jam",
    description:
      "Otomatisasi screening WhatsApp, verifikasi dokumen Gemini AI Vision, self-service interview booking WIB, hingga portal shortlist klien dengan sistem kuota kredit transparan.",
    images: [
      {
        url: "/images/landing/hero-operations.webp",
        width: 1600,
        height: 1000,
        alt: "Tim HR dan operasional rekrutmen menggunakan dashboard KuotaKerja",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "KuotaKerja — Rekrutmen Massal Otomatis via WhatsApp & AI",
    description:
      "Screening syarat mutlak, verifikasi KTP/SKCK/Sertifikat, dan booking jadwal wawancara otomatis dalam satu alur WhatsApp.",
    images: ["/images/landing/hero-operations.webp"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} ${plusJakarta.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#faf8f5] text-slate-900 text-base leading-relaxed overflow-x-clip">
        {children}
      </body>
    </html>
  );
}
