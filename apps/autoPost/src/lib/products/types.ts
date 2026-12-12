/** A product listing from the Store app (or the built-in sample catalog). */
export interface Product {
  /** Stable id from the store; used in URLs and S3 keys. */
  id: string;
  name: string;
  /** Price in major units (e.g. 4500 = Rs 4,500). */
  price: number;
  /** ISO currency code, e.g. "PKR". */
  currency: string;
  /** Public URL of the product photo from the store listing. */
  imageUrl: string;
  description?: string;
  category?: string;
  /** Optional sale/compare-at price to show as "was" on the badge. */
  compareAtPrice?: number;
}
