import { cx } from "@crackastore/ui";
import type { ProductArt, ProductImage } from "@/lib/data/types";
import { StripeArt } from "./stripe-art";

/**
 * A product's photo when it has one (pre-sized WebP, no optimizer),
 * otherwise the woven placeholder art.
 */
export function ProductMedia({
  image,
  art,
  alt,
  sizes = "(min-width: 768px) 25vw, 50vw",
  className,
}: {
  image?: ProductImage;
  art: ProductArt;
  alt: string;
  sizes?: string;
  className?: string;
}) {
  if (!image) return <StripeArt art={art} label={alt} className={className} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- merchant images are resized on upload
    <img
      src={`/media/${image.key}-800.webp`}
      srcSet={`/media/${image.key}-400.webp 400w, /media/${image.key}-800.webp 800w, /media/${image.key}-1200.webp 1200w`}
      sizes={sizes}
      alt={image.alt || alt}
      loading="lazy"
      decoding="async"
      className={cx("object-cover", className)}
    />
  );
}
