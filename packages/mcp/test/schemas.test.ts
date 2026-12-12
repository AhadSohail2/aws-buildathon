import { describe, expect, it } from "vitest";
import {
  bookParcelsSchema,
  confirmAndPackSchema,
  getOrderSchema,
  listOrdersSchema,
  sendWhatsappSchema,
  TOOL_SCHEMAS,
} from "../src/tools/schemas";

describe("tool input schemas", () => {
  it("never expose tenantId or storeId to the model", () => {
    for (const [name, schema] of Object.entries(TOOL_SCHEMAS)) {
      const shape = schema.shape as Record<string, unknown>;
      const keys = Object.keys(shape);
      expect(keys, name).not.toContain("tenantId");
      expect(keys, name).not.toContain("storeId");
      expect(keys, name).not.toContain("tenant_id");
      expect(keys, name).not.toContain("store_id");
    }
  });

  it("rejects a fake confirmed flag on write tools", () => {
    const writes = [
      "confirm_and_pack",
      "book_parcels",
      "send_whatsapp",
      "add_product",
      "update_product",
      "archive_product",
      "update_stock",
      "create_order",
      "update_order_status",
      "update_order_details",
      "cancel_order",
      "generate_instagram_post",
    ] as const;
    for (const name of writes) {
      expect(confirmKeys(name), name).not.toContain("confirmed");
    }
    expect(confirmKeys("add_product")).not.toContain("sku");
    // Extra keys must not slip confirmation past Zod.
    expect(confirmAndPackSchema.safeParse({ orderNumber: 1, confirmed: true }).success).toBe(true);
    expect(
      Object.keys(
        confirmAndPackSchema.parse({ orderNumber: 1, confirmed: true }) as Record<string, unknown>,
      ),
    ).toEqual(["orderNumber"]);
  });

  it("validates common tool arguments", () => {
    expect(getOrderSchema.parse({ orderNumber: 42 })).toEqual({ orderNumber: 42 });
    expect(getOrderSchema.safeParse({ orderNumber: 0 }).success).toBe(false);
    expect(listOrdersSchema.parse({}).limit).toBe(10);
    expect(listOrdersSchema.safeParse({ limit: 99 }).success).toBe(false);
    expect(bookParcelsSchema.parse({ orderNumbers: [1, 2] }).orderNumbers).toEqual([1, 2]);
    expect(bookParcelsSchema.safeParse({ orderNumbers: [] }).success).toBe(false);
    expect(sendWhatsappSchema.safeParse({ to: "92", text: "hi" }).success).toBe(false);
    expect(sendWhatsappSchema.parse({ to: "923001234567", text: "Salam" })).toMatchObject({
      to: "923001234567",
      text: "Salam",
    });
  });
});

function confirmKeys(name: keyof typeof TOOL_SCHEMAS) {
  return Object.keys(TOOL_SCHEMAS[name].shape);
}
