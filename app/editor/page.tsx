import type { Metadata } from "next";
import { SITE } from "@/lib/config";
import { editorSchema } from "@/lib/seo";
import { EditorApp } from "@/components/editor/editor-app";
import { JsonLd } from "@/components/seo/json-ld";

export const metadata: Metadata = {
  title: "PDF Editor",
  description: "Edit, annotate, organize and export PDF files directly in your browser. Free, private and without registration.",
  alternates: { canonical: "/editor/" },
  openGraph: {
    title: `PDF Editor | ${SITE.name}`,
    description: "Edit, annotate, organize and export PDF files directly in your browser.",
    url: new URL("/editor/", SITE.url).toString(),
    type: "website",
  },
};

export default function EditorPage() {
  return (
    <>
      <EditorApp />
      <JsonLd data={editorSchema()} />
    </>
  );
}
