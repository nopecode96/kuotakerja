import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/jobs", "/client"],
        disallow: [
          "/api/",
          "/admin/",
          "/dev/",
          "/apply/",
          "/shortlist/",
          "/overview/",
          "/projects/",
          "/candidates/",
          "/talent-pool/",
          "/billing/",
        ],
      },
    ],
    sitemap: "https://kuotakerja.com/sitemap.xml",
  };
}
