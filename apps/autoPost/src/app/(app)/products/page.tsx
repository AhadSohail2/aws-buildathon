"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Package, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media-url";

interface Product {
  id: string;
  name: string;
  price: number;
  compareAtPrice?: number;
  currency: string;
  imageUrl: string;
  description?: string;
  category?: string;
}

interface CreatedPost {
  postId: string;
  imageUrl: string;
  caption: string;
  hashtags: string[];
}

function formatPrice(amount: number, currency: string) {
  const symbol = currency === "PKR" ? "Rs" : currency;
  return `${symbol} ${Math.round(amount).toLocaleString("en-US")}`;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [source, setSource] = useState<"store" | "sample">("sample");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [created, setCreated] = useState<Record<string, CreatedPost>>({});

  useEffect(() => {
    fetch("/api/products")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Failed to load products");
        setProducts(data.products);
        setSource(data.source);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const createPost = async (product: Product) => {
    setBusyId(product.id);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(product.id)}/post`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create the post");
      setCreated((prev) => ({ ...prev, [product.id]: data }));
      toast.success(`Draft post created for ${product.name}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-sage text-xs uppercase tracking-[0.25em]">Products</div>
        <h1 className="mt-1 font-display text-5xl">
          From listing
          <span className="italic font-light text-ink/50"> to post.</span>
        </h1>
        <p className="mt-1 text-ink/60 text-sm">
          Turn a store listing into a branded Instagram post: product photo, price badge and an
          &ldquo;Order on WhatsApp&rdquo; button, with a caption in your brand voice.
          {source === "sample" && " Showing the demo catalog until your Store app is connected."}
        </p>
      </div>

      {loading && (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-sage-deep" />
        </div>
      )}
      {error && <div className="rounded-2xl border border-border p-6 text-sm text-red-600">{error}</div>}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((p) => {
          const post = created[p.id];
          return (
            <div key={p.id} className="rounded-2xl border border-border bg-cream-soft overflow-hidden flex flex-col">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaUrl(post?.imageUrl ?? p.imageUrl)}
                alt={post ? `Instagram post for ${p.name}` : p.name}
                className={post ? "w-full aspect-[4/5] object-cover" : "w-full aspect-square object-cover"}
              />
              <div className="p-5 flex flex-col gap-3 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-ink">{p.name}</div>
                    {p.category && <div className="text-xs text-ink/50">{p.category}</div>}
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{formatPrice(p.price, p.currency)}</div>
                    {p.compareAtPrice && p.compareAtPrice > p.price && (
                      <div className="text-xs text-ink/40 line-through">{formatPrice(p.compareAtPrice, p.currency)}</div>
                    )}
                  </div>
                </div>

                {post ? (
                  <>
                    <p className="text-sm text-ink/70 whitespace-pre-line">{post.caption}</p>
                    {post.hashtags.length > 0 && (
                      <p className="text-xs text-sage-deep">{post.hashtags.map((h) => `#${h}`).join(" ")}</p>
                    )}
                    <Button asChild className="mt-auto rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90">
                      <Link href={`/studio?post=${encodeURIComponent(post.postId)}`}>Review &amp; publish</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    {p.description && <p className="text-sm text-ink/60">{p.description}</p>}
                    <Button
                      onClick={() => createPost(p)}
                      disabled={busyId !== null}
                      className="mt-auto rounded-full bg-sage-deep text-cream hover:bg-sage-deep/90"
                    >
                      {busyId === p.id ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Creating post…</>
                      ) : (
                        <><Sparkles className="h-4 w-4" /> Create Instagram post</>
                      )}
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!loading && !error && products.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-ink/60">
          <Package className="mx-auto h-8 w-8 mb-2" />
          No products found in the store.
        </div>
      )}
    </div>
  );
}
