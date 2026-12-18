import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site/data";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/menu", "/book", "/set-your-table", "/contact", "/privacy", "/terms", "/refunds"].map((path) => ({
    url: `${siteUrl}${path}`,
  }));
}
