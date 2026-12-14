import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://kuotakerja.com/",
      lastModified: new Date("2026-12-14T00:00:00+07:00"),
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: "https://jobs.kuotakerja.com/",
      lastModified: new Date("2026-12-14T00:00:00+07:00"),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: "https://client.kuotakerja.com/",
      lastModified: new Date("2026-12-14T00:00:00+07:00"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}
