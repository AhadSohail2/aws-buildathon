import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import { CourierChip } from "./CourierChip";
import { DataCell, DataRow, DataTable } from "./DataTable";
import { Field, SelectField } from "./Field";
import { Menu } from "./Menu";
import { Money } from "./Money";
import { PipelineBar } from "./PipelineBar";
import { Segmented } from "./Segmented";
import { STATUS_META, StatusPill, type Status } from "./StatusPill";
import { StoreSwitcher } from "./StoreSwitcher";
import { Timeline } from "./Timeline";
import { Toggle } from "./Toggle";

describe("StatusPill", () => {
  it.each(Object.keys(STATUS_META) as Status[])("renders a label for %s", (status) => {
    render(<StatusPill status={status} />);
    expect(screen.getByText(STATUS_META[status].label)).toBeInTheDocument();
  });
});

describe("Button", () => {
  it("defaults to type=button so it never submits forms by accident", () => {
    render(<Button>Book 5 parcels</Button>);
    expect(screen.getByRole("button", { name: "Book 5 parcels" })).toHaveAttribute("type", "button");
  });
});

describe("Money", () => {
  it("renders paisa as rupees in mono", () => {
    render(<Money amount={665000} />);
    const el = screen.getByText("Rs 6,650");
    expect(el.className).toContain("font-mono");
  });
});

describe("CourierChip", () => {
  it("keeps the courier name for screen readers when hidden", () => {
    render(<CourierChip courier="leopards" hideName />);
    expect(screen.getByText("Leopards")).toHaveClass("sr-only");
  });
});

describe("Field", () => {
  it("links label, hint and error to the input", () => {
    render(<Field label="Phone (rider will call)" hint="We never share it" error="Enter 10 digits" />);
    const input = screen.getByLabelText("Phone (rider will call)");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter 10 digits We never share it");
  });

  it("renders select options with a placeholder", () => {
    render(
      <SelectField
        label="City"
        placeholder="Pick a city…"
        defaultValue=""
        options={[
          { value: "lhr", label: "Lahore" },
          { value: "khi", label: "Karachi" },
        ]}
      />,
    );
    expect(screen.getByLabelText("City")).toHaveDisplayValue("Pick a city…");
  });
});

describe("Toggle", () => {
  it("is a switch that flips on click and reports changes", async () => {
    const onChange = vi.fn();
    render(<Toggle label="Book parcels automatically" onCheckedChange={onChange} />);
    const sw = screen.getByRole("switch", { name: "Book parcels automatically" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await userEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Checkbox", () => {
  it("supports the indeterminate bulk-select state", () => {
    render(<Checkbox aria-label="Select all orders" indeterminate />);
    expect((screen.getByRole("checkbox") as HTMLInputElement).indeterminate).toBe(true);
  });
});

describe("Segmented", () => {
  it("moves selection with arrow keys", async () => {
    render(
      <Segmented
        aria-label="Filter products"
        options={[
          { value: "all", label: "All", count: 48 },
          { value: "active", label: "Active", count: 41 },
        ]}
      />,
    );
    const all = screen.getByRole("radio", { name: "All 48" });
    expect(all).toHaveAttribute("aria-checked", "true");
    all.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Active 41" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Active 41" })).toHaveFocus();
  });
});

describe("Timeline", () => {
  it("marks the current step for assistive tech", () => {
    render(
      <Timeline
        label="Parcel journey"
        steps={[
          { id: "a", title: "Order placed", status: "done" },
          { id: "b", title: "Handed to courier", status: "current" },
          { id: "c", title: "Delivered", status: "upcoming" },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]).not.toHaveAttribute("aria-current");
  });
});

describe("PipelineBar", () => {
  it("describes every segment in its accessible name", () => {
    render(
      <PipelineBar
        label="Parcels by stage"
        segments={[
          { key: "booked", label: "Booked", value: 12, tone: "sand" },
          { key: "delivered", label: "Delivered", value: 167, tone: "green" },
        ]}
      />,
    );
    expect(screen.getByRole("img", { name: "Parcels by stage: Booked 12, Delivered 167" })).toBeInTheDocument();
  });
});

describe("DataTable", () => {
  it("exposes table semantics", () => {
    render(
      <DataTable label="Ready to ship" columns="40px 1fr">
        <DataRow state="selected">
          <DataCell>#1001</DataCell>
          <DataCell>Customer</DataCell>
        </DataRow>
      </DataTable>,
    );
    expect(screen.getByRole("table", { name: "Ready to ship" })).toBeInTheDocument();
    expect(screen.getByRole("row")).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("cell")).toHaveLength(2);
  });
});

describe("StoreSwitcher", () => {
  const stores = [
    { id: "a", name: "Noor Textiles", host: "noortextiles.crackastore.com" },
    { id: "b", name: "Zari Studio", host: "zaristudio.crackastore.com" },
  ];

  it("opens a menu of stores and switches to the chosen one", async () => {
    const onSelect = vi.fn();
    render(<StoreSwitcher stores={stores} activeId="a" onSelect={onSelect} createHref="/start" />);
    const trigger = screen.getByRole("button", { name: /Current store: Noor Textiles/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);
    expect(screen.getByRole("menuitemradio", { name: /Noor Textiles/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitem", { name: "Create a new store" })).toHaveAttribute("href", "/start");

    await userEvent.click(screen.getByRole("menuitemradio", { name: /Zari Studio/ }));
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("does not switch when the current store is picked, and closes on Escape", async () => {
    const onSelect = vi.fn();
    render(<StoreSwitcher stores={stores} activeId="a" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: /Current store/ }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Noor Textiles/ }));
    expect(onSelect).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: /Current store/ }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Current store/ })).toHaveFocus();
  });
});

describe("Menu", () => {
  it("runs the chosen action, skips disabled items and closes", async () => {
    const pack = vi.fn();
    const cancel = vi.fn();
    render(
      <Menu
        label="Order actions"
        trigger="Actions"
        entries={[
          { id: "pack", label: "Confirm & mark packed", onSelect: pack },
          { kind: "separator", id: "s" },
          { id: "cancel", label: "Cancel order", onSelect: cancel, disabled: true },
          { id: "vip", label: "VIP", checked: true },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("menu", { name: "Order actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemcheckbox", { name: "VIP" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("menuitem", { name: "Cancel order" }));
    expect(cancel).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("menuitem", { name: "Confirm & mark packed" }));
    expect(pack).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
