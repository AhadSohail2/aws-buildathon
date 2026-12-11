export function PageFallback() {
  return (
    <div aria-busy className="flex flex-col gap-6">
      <div className="h-16 w-full max-w-96 animate-pulse rounded-card bg-sand" />
      <div className="h-64 animate-pulse rounded-card bg-sand" />
    </div>
  );
}
