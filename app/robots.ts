import type { MetadataRoute } from "next";
import { SITE } from "@/lib/config";

// Required for metadata routes when using `output: "export"`.
export const dynamic = "force-static";

/** Allows crawling of the whole site and points search engines at the sitemap. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: `${SITE.url.replace(/\/$/, "")}/sitemap.xml`,
  };
}
