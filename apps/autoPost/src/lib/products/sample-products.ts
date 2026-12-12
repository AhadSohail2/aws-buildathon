import type { Product } from "./types";

/**
 * Demo catalog used until the Store app is connected (set STORE_PRODUCTS_URL).
 * Photos are from Unsplash (free for commercial use under the Unsplash
 * License); replace them with real store listings before going live.
 */
const unsplash = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=1200&q=80&fm=jpg`;

export const SAMPLE_PRODUCTS: Product[] = [
  {
    id: "sample-knit-poncho",
    name: "Hand-Knit Fringe Poncho",
    price: 3800,
    compareAtPrice: 4500,
    currency: "PKR",
    imageUrl: unsplash("1434389677669-e08b4cac3105"),
    description: "Soft cream open-knit poncho with fringe hem. One size, lightweight for winter evenings.",
    category: "Knitwear",
  },
  {
    id: "sample-rust-bomber",
    name: "Rust Satin Bomber Jacket",
    price: 6500,
    currency: "PKR",
    imageUrl: unsplash("1591047139829-d91aecb6caea"),
    description: "Satin-finish bomber in a warm rust tone with ribbed cuffs and zip front. Unisex fit, S to XL.",
    category: "Outerwear",
  },
  {
    id: "sample-white-tee",
    name: "Everyday Cotton Tee",
    price: 1200,
    currency: "PKR",
    imageUrl: unsplash("1521572163474-6864f9cf17ab"),
    description: "100% combed cotton crew-neck tee in pure white. Breathable, pre-shrunk, sizes S to XXL.",
    category: "Basics",
  },
  {
    id: "sample-yellow-tracksuit",
    name: "Sunshine Fleece Tracksuit",
    price: 5200,
    compareAtPrice: 5900,
    currency: "PKR",
    imageUrl: unsplash("1515886657613-9f3515b0c78f"),
    description: "Cropped hoodie and jogger set in bright yellow brushed fleece. Cosy, relaxed fit.",
    category: "Loungewear",
  },
];
