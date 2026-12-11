import { Fragment, type ReactNode } from "react";
import { parseRichText, type Inline } from "@/lib/storefront/richtext";

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text":
        return <Fragment key={i}>{n.v}</Fragment>;
      case "strong":
        return <strong key={i}>{renderInline(n.c)}</strong>;
      case "em":
        return <em key={i}>{renderInline(n.c)}</em>;
      case "link": {
        const external = n.href.startsWith("http") || n.href.startsWith("tel:");
        return (
          <a
            key={i}
            href={n.href}
            className="font-medium text-store-primary underline underline-offset-2"
            {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
          >
            {renderInline(n.c)}
          </a>
        );
      }
    }
  });
}

/** Renders merchant rich text. Never interprets HTML. */
export function RichText({ source, className }: { source: string; className?: string }) {
  return (
    <div dir="auto" className={className}>
      {parseRichText(source).map((n, i) => {
        switch (n.t) {
          case "h2":
            return (
              <h2 key={i} className="mt-6 font-display text-title font-semibold tracking-display first:mt-0">
                {renderInline(n.c)}
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="mt-5 text-lg font-semibold first:mt-0">
                {renderInline(n.c)}
              </h3>
            );
          case "p":
            return (
              <p key={i} className="mt-3 text-md leading-relaxed first:mt-0">
                {renderInline(n.c)}
              </p>
            );
          case "ul":
          case "ol": {
            const List = n.t;
            return (
              <List key={i} className={`mt-3 flex flex-col gap-1.5 ps-5 text-md ${n.t === "ul" ? "list-disc" : "list-decimal"}`}>
                {n.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </List>
            );
          }
        }
      })}
    </div>
  );
}
