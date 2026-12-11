/**
 * Merchant rich text: a small Markdown subset parsed into a tree and
 * rendered by our own React components. Raw HTML is never interpreted, and
 * links are limited to store-relative paths, https URLs and WhatsApp/phone.
 *
 *   ## Heading        ### Smaller heading
 *   **bold**  *italic*  [label](/path or https://…)
 *   - bullet          1. numbered
 *   blank line = new paragraph
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "link"; href: string; c: Inline[] };

export type RichNode =
  | { t: "h2" | "h3" | "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] };

export function safeLink(href: string): string | null {
  const h = href.trim();
  if (/^\/(?!\/)[A-Za-z0-9/_\-.?=&%#]*$/.test(h)) return h;
  if (/^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"']*)?$/.test(h)) return h;
  if (/^(tel:\+?[0-9]{7,15}|https:\/\/wa\.me\/[0-9]{7,15})$/.test(h)) return h;
  return null;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", v: text });
    text = "";
  };
  while (i < src.length) {
    const rest = src.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\*\*(.+?)\*\*/))) {
      flush();
      out.push({ t: "strong", c: parseInline(m[1]!) });
      i += m[0].length;
    } else if ((m = rest.match(/^\*(?!\s)(.+?)\*/))) {
      flush();
      out.push({ t: "em", c: parseInline(m[1]!) });
      i += m[0].length;
    } else if ((m = rest.match(/^\[([^\]]{1,200})\]\(([^)\s]{1,500})\)/))) {
      const href = safeLink(m[2]!);
      flush();
      // Unsafe targets keep their label as plain text.
      out.push(href ? { t: "link", href, c: parseInline(m[1]!) } : { t: "text", v: m[1]! });
      i += m[0].length;
    } else {
      text += src[i];
      i++;
    }
  }
  flush();
  return out;
}

export function parseRichText(src: string): RichNode[] {
  const nodes: RichNode[] = [];
  const lines = src.replace(/\r\n?/g, "\n").slice(0, 20_000).split("\n");
  let para: string[] = [];
  let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
  const endPara = () => {
    if (para.length) nodes.push({ t: "p", c: parseInline(para.join(" ")) });
    para = [];
  };
  const endList = () => {
    if (list) nodes.push(list);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line) {
      endPara();
      endList();
    } else if ((m = line.match(/^(#{2,3})\s+(.+)$/))) {
      endPara();
      endList();
      nodes.push({ t: m[1]!.length === 2 ? "h2" : "h3", c: parseInline(m[2]!) });
    } else if ((m = line.match(/^[-*]\s+(.+)$/)) || (m = line.match(/^\d+[.)]\s+(.+)$/))) {
      endPara();
      const kind = /^\d/.test(line) ? "ol" : "ul";
      if (!list || list.t !== kind) {
        endList();
        list = { t: kind, items: [] };
      }
      list.items.push(parseInline(m[1]!));
    } else {
      endList();
      para.push(line);
    }
  }
  endPara();
  endList();
  return nodes;
}

/** Plain text for search previews and meta descriptions. */
export function plainText(src: string, max = 160): string {
  const flat = (c: Inline[]): string => c.map((n) => (n.t === "text" ? n.v : flat(n.c))).join("");
  const text = parseRichText(src)
    .map((n) => ("c" in n ? flat(n.c) : n.items.map(flat).join(", ")))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
