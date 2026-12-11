/** Dev seed: storefront home pages as JSON blocks (see apps/web/lib/storefront/blocks.ts). */

export const homePage = [
        { id: "b-ann", type: "announcement", visible: true, text: "Cash on delivery across Pakistan · Free shipping over Rs 10,000" },
        {
          id: "b-head", type: "header", visible: true,
          links: [
            { label: "Shawls", href: "/collections/shawls" },
            { label: "Suits", href: "/collections/suits" },
            { label: "Kurtas", href: "/collections/kurtas" },
            { label: "Sale", href: "/collections/sale" },
          ],
        },
        {
          id: "b-hero", type: "hero", visible: true, eyebrow: "Winter ’26 collection",
          headline: "Shawls woven for long Lahore nights.",
          subheading: "Hand-finished wool from Faisalabad looms, delivered to your door.",
          buttonLabel: "Shop shawls", buttonHref: "/collections/shawls", layout: "text-left", color: "primary",
          image: { name: "shawl-pattern.webp", sizeKb: 84 },
        },
        { id: "b-feat", type: "featured", visible: true, title: "New this week", limit: 4 },
        {
          id: "b-banner", type: "banner", visible: true, title: "Made in Faisalabad, sent everywhere",
          text: "Every piece is checked by hand before it leaves our workshop.", color: "secondary",
        },
        {
          id: "b-rev", type: "reviews", visible: true, title: "What customers say",
          reviews: [
            { name: "Hira", city: "Lahore", text: "Soft, warm and arrived in two days. Paid the rider at the door." },
            { name: "Usman", city: "Karachi", text: "Exactly the colour in the photos. Ordering another for my mother." },
            { name: "Ayesha", city: "Islamabad", text: "Beautiful finishing. The WhatsApp updates were really helpful." },
          ],
        },
        { id: "b-foot", type: "footer", visible: true, text: "© Noor Textiles · Faisalabad" },
      ];

export const zariHomePage = [
        { id: "z-ann", type: "announcement", visible: true, text: "Cash on delivery · 3–5 day delivery" },
        { id: "z-head", type: "header", visible: true, links: [{ label: "Bags", href: "/collections/bags" }, { label: "Dupattas", href: "/collections/dupattas" }] },
        {
          id: "z-hero", type: "hero", visible: true, eyebrow: "Handmade in Multan", headline: "Gota work for every occasion.",
          subheading: "Clutches and dupattas finished by hand.", buttonLabel: "Shop now", buttonHref: "/collections/bags",
          layout: "centered", color: "primary", image: { name: "gota.webp", sizeKb: 61 },
        },
        { id: "z-feat", type: "featured", visible: true, title: "Bestsellers", limit: 4 },
        { id: "z-foot", type: "footer", visible: true, text: "© Zari Studio · Multan" },
      ];
