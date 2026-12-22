import type { MetadataRoute } from "next";
import { SITE } from "@/lib/config";
import { TOOLS } from "@/lib/tools/registry";

// Required for metadata routes when using `output: "export"`.
export const dynamic = "force-static";

/**
 * Static sitemap for every canonical page. Alias routes redirect to these,
 * so they are intentionally left out.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url.replace(/\/$/, "");
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/editor/`, changeFrequency: "monthly", priority: 0.8 },
    ...TOOLS.map((tool) => ({
      url: `${base}/tools/${tool.slug}/`,
      changeFrequency: "monthly" as const,
      priority: tool.popular ? 0.8 : 0.7,
    })),
  ];
}
