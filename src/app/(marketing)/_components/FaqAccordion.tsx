"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "Bagaimana integrasi WhatsApp Cloud API bekerja untuk multi-agensi?",
    a: "Setiap agensi menggunakan nomor WhatsApp Business miliknya sendiri. Webhook multi-tenant kami merutekan pesan berdasarkan phone_number_id Meta Cloud API, mengenali kode lowongan (misal #SATPAM-BDG), dan langsung mengirim Magic Link unik ke pelamar tanpa butuh tim IT.",
  },
  {
    q: "Bagaimana keamanan dan privasi data KTP/SKCK pelamar sesuai UU PDP?",
    a: "Token akses Meta WhatsApp dienkripsi dengan AES-256-GCM sebelum disimpan, dokumen pelamar tersimpan terisolasi per tenant dan kandidat, serta portal shortlist klien hanya menampilkan kandidat terkurasi secara read-only dengan token proyek unik.",
  },
  {
    q: "Apakah data kandidat antar proyek dan antar klien terpisah?",
    a: "Ya. Setiap proyek memiliki kode kampanye, daftar syarat mutlak, daftar dokumen wajib, slot jadwal wawancara, dan shortlistToken tersendiri. Namun kandidat potensial yang belum ditempatkan dapat Anda kelola di Warm Talent Pool lintas proyek milik agensi Anda.",
  },
  {
    q: "Bagaimana cara klien korporat meninjau dan menyetujui kandidat?",
    a: "Anda cukup membagikan tautan read-only di client.kuotakerja.com/shortlist/[token]. Klien langsung melihat kandidat berstatus VERIFIED/SHORTLISTED, validitas KTP/SKCK/Sertifikat, jadwal interview WIB, serta status closing HIRED secara transparan.",
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="space-y-3">
      {FAQS.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={item.q}
            className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-bold text-slate-900 hover:bg-slate-50/70"
            >
              <span>{item.q}</span>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                  isOpen ? "rotate-180 text-emerald-700" : ""
                }`}
              />
            </button>
            {isOpen && (
              <div className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600 leading-relaxed">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
