"use client";

import { DataCell, DataRow, DataRowGroup, DataTable, Pill, SelectField, col, columns } from "@crackastore/ui";
import { ArrowRight } from "lucide-react";
import { useState, useTransition } from "react";
import { setCityMapping } from "@/lib/admin/actions";
import type { CityMapping } from "@/lib/data/types";

const cols = columns(col.fill(), col.fixed(20), col.fixed(176), col.fixed(112));

export function CityMappingList({ mappings: initial, cities }: { mappings: CityMapping[]; cities: string[] }) {
  const [mappings, setMappings] = useState(initial);
  const options = cities.map((c) => ({ value: c, label: c }));
  const [note, setNote] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <div data-surface="paper" className="mt-5">
    <DataTable label="City mappings" columns={cols} className="gap-2">
      <DataRowGroup className="gap-2">
        {mappings.map((m) => (
          <DataRow key={m.id} state={m.mappedTo ? "default" : "error"} className={m.mappedTo ? "bg-paper" : undefined}>
            <DataCell mono muted>
              “{m.input}”
            </DataCell>
            <DataCell>
              <ArrowRight aria-hidden className="size-4 stroke-[1.75] text-mute" />
            </DataCell>
            <DataCell>
              <SelectField
                label={`Courier city for “${m.input}”`}
                hideLabel
                size="sm"
                invalid={!m.mappedTo}
                placeholder="Pick a city…"
                value={m.mappedTo ?? ""}
                options={options}
                onChange={(e) => {
                  const city = e.target.value;
                  setMappings((all) => all.map((x) => (x.id === m.id ? { ...x, mappedTo: city, auto: false } : x)));
                  startTransition(async () => {
                    const { ordersFixed } = await setCityMapping(m.id, city);
                    setNote(ordersFixed ? `${ordersFixed} waiting order${ordersFixed === 1 ? "" : "s"} can ship now.` : `Saved ${m.input} as ${city}.`);
                  });
                }}
              />
            </DataCell>
            <DataCell>
              {!m.mappedTo ? <Pill tone="red">Needs a fix</Pill> : m.auto ? <Pill tone="green">Auto-fixed</Pill> : <Pill tone="blue">You fixed</Pill>}
            </DataCell>
          </DataRow>
        ))}
      </DataRowGroup>
    </DataTable>
    <p aria-live="polite" className="mt-2 min-h-5 text-xs text-green">{note}</p>
    </div>
  );
}
