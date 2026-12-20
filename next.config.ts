import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully static site: `next build` writes the deployable site to `out/`.
  // Cloudflare Pages (or any static host) serves that folder directly.
  output: "export",
  // Emit `route/index.html` instead of `route.html`: every static host (Cloudflare
  // Pages included) serves that unambiguously, even next to RSC payload folders.
  trailingSlash: true,
  reactStrictMode: true,
  poweredByHeader: false,
  // Everything runs in the browser. No API routes, no server actions, no image optimizer needed.
  images: { unoptimized: true },
  turbopack: {
    resolveAlias: {
      // PDF.js optionally requires the Node "canvas" package; it is unused in the browser.
      canvas: "./lib/empty-module.ts",
    },
  },
  webpack: (config) => {
    config.resolve.alias = { ...config.resolve.alias, canvas: false };
    return config;
  },
  // Static export has no server, so HTTP headers are configured on the host instead.
  // For Cloudflare Pages this lives in public/_headers (copied into out/).
};

export default nextConfig;
