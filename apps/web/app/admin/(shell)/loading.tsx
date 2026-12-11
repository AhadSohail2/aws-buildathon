/**
 * Every admin page reads the session, which is request data. This boundary
 * lets navigations between admin pages show instantly (the sidebar stays,
 * this placeholder fills the content area) while the page streams in.
 */
export default function AdminPageLoading() {
  return (
    <div aria-busy aria-label="Loading">
      <div className="h-20 w-96 max-w-full animate-pulse rounded-card bg-sand" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-card bg-sand" />
        ))}
      </div>
      <div className="mt-6 h-72 animate-pulse rounded-card bg-sand" />
    </div>
  );
}
