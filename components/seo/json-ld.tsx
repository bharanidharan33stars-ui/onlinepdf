import type { SchemaObject } from "@/lib/seo";

/**
 * Renders JSON-LD structured data as inline script tags.
 * `<` is escaped so page content can never terminate the script element.
 */
export function JsonLd({ data }: { data: SchemaObject | SchemaObject[] }) {
  const items = Array.isArray(data) ? data : [data];
  return (
    <>
      {items.map((item, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item).replace(/</g, "\\u003c") }}
        />
      ))}
    </>
  );
}
