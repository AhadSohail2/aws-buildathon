"use client";

import { Button, Chip } from "@crackastore/ui";
import { Tag } from "lucide-react";
import { useState } from "react";

const INITIAL = ["Winter", "Wool", "Handmade", "Gift"];

/** Client-only demo: removable chips need a click handler. */
export function ChipDemo() {
  const [tags, setTags] = useState(INITIAL);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Chip icon={<Tag aria-hidden />}>Static chip</Chip>
      <Chip selected>Selected</Chip>
      {tags.map((t) => (
        <Chip key={t} onRemove={() => setTags((all) => all.filter((x) => x !== t))}>
          {t}
        </Chip>
      ))}
      {tags.length < INITIAL.length ? (
        <Button size="sm" variant="secondary" onClick={() => setTags(INITIAL)}>
          Reset
        </Button>
      ) : null}
    </div>
  );
}
