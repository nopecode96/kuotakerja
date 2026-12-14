export type FaqItem = {
  q: string;
  a: string;
};

export const LANDING_FAQS: readonly FaqItem[] = [
  {
    q: "Apa itu KuotaKerja dan untuk siapa platform ini dibuat?",
    a: "KuotaKerja adalah platform SaaS B2B untuk otomatisasi rekrutmen massal berbasis WhatsApp dan verifikasi dokumen AI. Platform ini dibuat khusus bagi agensi rekrutmen, penyedia tenaga kerja alih daya (outsourcing), dan tim HR dengan volume pelamar tinggi (high-volume hiring) di Indonesia.",
  },
  {
    q: "Bagaimana cara kerja sistem kredit kuota per pelamar?",
    a: "Setiap 1 nomor WhatsApp pelamar unik yang mendaftar pada sebuah proyek lowongan memotong tepat 1 kredit secara atomik di database. Jika pelamar yang sama mengirim pesan ulang pada proyek yang sama, sistem mengirim kembali Magic Link tanpa memotong kredit kedua kali.",
  },
  {
    q: "Bagaimana integrasi WhatsApp Cloud API bekerja untuk multi-agensi?",
    a: "Setiap agensi dapat menghubungkan nomor WhatsApp Business miliknya. Webhook multi-tenant KuotaKerja merutekan pesan berdasarkan phone_number_id Meta Cloud API, mengenali kode kampanye seperti #SATPAM-BDG, dan membalas tautan pendaftaran tanpa perlu tim IT.",
  },
  {
    q: "Bagaimana keamanan data KTP, SKCK, dan privasi dokumen pelamar?",
    a: "Token akses Meta WhatsApp tiap agensi dienkripsi dengan AES-256-GCM sebelum disimpan, cookie sesi dilindungi tanda tangan HMAC-SHA256, dokumen terisolasi per tenant dan kandidat, serta portal shortlist klien hanya menampilkan data terkurasi secara read-only.",
  },
  {
    q: "Bagaimana klien korporat meninjau kandidat dan mencatat hasil closing?",
    a: "Agensi membagikan tautan unik di client.kuotakerja.com/shortlist/[token]. Klien dapat melihat status dokumen terverifikasi (KTP, SKCK, Sertifikat), jadwal wawancara WIB, dan status keputusan closing (SHORTLISTED atau HIRED) dengan jejak audit lengkap.",
  },
];
