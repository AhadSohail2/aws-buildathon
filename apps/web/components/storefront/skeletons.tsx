/** Placeholders shown while a store page streams in after navigation. */

export function GridSkeleton({ title = true }: { title?: boolean }) {
  return (
    <div aria-busy aria-label="Loading" className="mx-auto w-full max-w-7xl px-5 py-8 md:px-8 lg:py-12">
      {title ? <div className="h-10 w-56 animate-pulse rounded-input bg-ink/8" /> : null}
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i}>
            <div className="aspect-square animate-pulse rounded-input bg-ink/8" />
            <div className="mt-3 h-4 w-3/4 animate-pulse rounded-badge bg-ink/8" />
            <div className="mt-2 h-4 w-1/3 animate-pulse rounded-badge bg-ink/8" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ProductSkeleton() {
  return (
    <div aria-busy aria-label="Loading" className="mx-auto grid w-full max-w-7xl gap-6 md:px-8 md:pt-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
      <div className="aspect-square animate-pulse bg-ink/8 md:rounded-card" />
      <div className="px-5 md:px-0">
        <div className="h-4 w-32 animate-pulse rounded-badge bg-ink/8" />
        <div className="mt-4 h-12 w-4/5 animate-pulse rounded-input bg-ink/8" />
        <div className="mt-4 h-7 w-40 animate-pulse rounded-input bg-ink/8" />
        <div className="mt-8 h-13 w-full animate-pulse rounded-pill bg-ink/8" />
        <div className="mt-6 h-20 w-full animate-pulse rounded-row bg-ink/8" />
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div aria-busy aria-label="Loading" className="mx-auto w-full max-w-3xl px-5 py-10 md:px-8 lg:py-16">
      <div className="h-12 w-2/3 animate-pulse rounded-input bg-ink/8" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="mt-4 h-4 animate-pulse rounded-badge bg-ink/8" style={{ width: `${90 - i * 8}%` }} />
      ))}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div aria-busy aria-label="Loading">
      <div className="h-96 animate-pulse bg-ink/8" />
      <GridSkeleton />
    </div>
  );
}
