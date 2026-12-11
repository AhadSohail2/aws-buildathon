import { ButtonLink, Card, CardDescription, CardTitle, PageHeader } from "@crackastore/ui";
import { ArrowLeft } from "lucide-react";

/** Honest placeholder for routes the nav links to but that are not designed yet. */
export function NotDesignedYet({
  eyebrow,
  title,
  description,
  backHref = "/admin",
}: {
  eyebrow: string;
  title: string;
  description: string;
  backHref?: string;
}) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader eyebrow={eyebrow} title={title} />
      <Card className="max-w-2xl">
        <CardTitle>Not designed yet</CardTitle>
        <CardDescription>{description}</CardDescription>
        <ButtonLink href={backHref} variant="secondary" className="mt-5" icon={<ArrowLeft aria-hidden />}>
          Go back
        </ButtonLink>
      </Card>
    </div>
  );
}
