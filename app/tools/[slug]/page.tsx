import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { SITE } from "@/lib/config";
import { breadcrumbSchema, toolSchema } from "@/lib/seo";
import { TOOLS, getTool } from "@/lib/tools/registry";
import { JsonLd } from "@/components/seo/json-ld";
import { ToolShell } from "@/components/tools/tool-shell";
import { MergeTool } from "@/components/tools/merge-tool";
import { SplitTool } from "@/components/tools/split-tool";
import { CompressTool } from "@/components/tools/compress-tool";
import { PdfToImagesTool } from "@/components/tools/pdf-to-images-tool";
import { ProtectTool } from "@/components/tools/protect-tool";
import { ImagesToPdfTool } from "@/components/tools/images-to-pdf-tool";
import { RotateTool } from "@/components/tools/rotate-tool";
import { DeletePagesTool } from "@/components/tools/delete-pages-tool";
import { ExtractPagesTool } from "@/components/tools/extract-pages-tool";
import { ReorderPagesTool } from "@/components/tools/reorder-pages-tool";
import { PageNumbersTool } from "@/components/tools/page-numbers-tool";
import { WatermarkTool } from "@/components/tools/watermark-tool";
import { UnlockTool } from "@/components/tools/unlock-tool";
import { MetadataTool } from "@/components/tools/metadata-tool";

interface ToolPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams(): { slug: string }[] {
  const slugs: { slug: string }[] = [];
  for (const tool of TOOLS) {
    slugs.push({ slug: tool.slug });
    for (const alias of tool.aliases ?? []) slugs.push({ slug: alias });
  }
  return slugs;
}

export async function generateMetadata({ params }: ToolPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return { title: "Tool not found" };
  const canonical = `/tools/${tool.slug}/`;
  const title = `${tool.name} — Free & Private`;
  return {
    title,
    description: tool.tagline,
    alternates: { canonical },
    openGraph: {
      title: `${tool.name} | ${SITE.name}`,
      description: tool.tagline,
      url: new URL(canonical, SITE.url).toString(),
      type: "website",
    },
    twitter: {
      card: "summary",
      title: `${tool.name} | ${SITE.name}`,
      description: tool.tagline,
    },
  };
}

function ToolBody({ slug }: { slug: string }) {
  switch (slug) {
    case "merge-pdf":
      return <MergeTool />;
    case "split-pdf":
      return <SplitTool />;
    case "compress-pdf":
      return <CompressTool />;
    case "pdf-to-jpg":
      return <PdfToImagesTool format="jpg" />;
    case "pdf-to-png":
      return <PdfToImagesTool format="png" />;
    case "protect-pdf":
      return <ProtectTool />;
    case "images-to-pdf":
      return <ImagesToPdfTool />;
    case "rotate-pdf":
      return <RotateTool />;
    case "delete-pdf-pages":
      return <DeletePagesTool />;
    case "extract-pdf-pages":
      return <ExtractPagesTool />;
    case "reorder-pdf-pages":
      return <ReorderPagesTool />;
    case "add-page-numbers":
      return <PageNumbersTool />;
    case "add-watermark":
      return <WatermarkTool />;
    case "unlock-pdf":
      return <UnlockTool />;
    case "pdf-metadata":
      return <MetadataTool />;
    default:
      return null;
  }
}

export default async function ToolPage({ params }: ToolPageProps) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  if (tool.slug !== slug) permanentRedirect(`/tools/${tool.slug}`);

  return (
    <ToolShell tool={tool}>
      <JsonLd data={[toolSchema(tool), breadcrumbSchema(tool)]} />
      <ToolBody slug={tool.slug} />
    </ToolShell>
  );
}
