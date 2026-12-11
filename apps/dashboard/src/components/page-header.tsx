type PageHeaderProps = {
  title: string;
  description: string;
};

export function PageHeader({ title, description }: PageHeaderProps) {
  return (
    <header className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
        {title}
      </h1>
      <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
    </header>
  );
}
