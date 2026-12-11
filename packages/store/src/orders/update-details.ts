import { withTenant } from "@crackastore/db";
import { matchCity } from "../courier-routing";
import { normalisePkMobile } from "../phone";

export type UpdateOrderDetailsPatch = {
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  notes?: string;
};

export type UpdateOrderDetailsResult =
  | {
      ok: true;
      message: string;
      changes: Record<string, { from: string; to: string }>;
    }
  | { ok: false; error: string };

/** Update customer fields on a pending order (to confirm or packed). Not after booking. */
export async function updateOrderDetails(
  tenantId: string,
  number: number,
  patch: UpdateOrderDetailsPatch,
): Promise<UpdateOrderDetailsResult> {
  if (!Number.isInteger(number) || number <= 0) return { ok: false, error: "Order not found" };

  const has =
    patch.name !== undefined ||
    patch.phone !== undefined ||
    patch.address !== undefined ||
    patch.city !== undefined ||
    patch.notes !== undefined;
  if (!has) return { ok: false, error: "Nothing to update." };

  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (name.length < 2 || name.length > 80) {
      return { ok: false, error: "Customer name must be 2–80 characters." };
    }
  }
  if (patch.address !== undefined) {
    const address = patch.address.trim();
    if (address.length < 8 || address.length > 300) {
      return { ok: false, error: "Address must be 8–300 characters." };
    }
  }
  if (patch.notes !== undefined && patch.notes.trim().length > 1000) {
    return { ok: false, error: "Keep notes under 1,000 characters." };
  }
  if (patch.city !== undefined) {
    const cityMatch = matchCity(patch.city);
    if (!cityMatch) return { ok: false, error: "City must be a courier city we cover (e.g. Lahore)." };
  }
  if (patch.phone !== undefined) {
    const phone = normalisePkMobile(patch.phone);
    if (!phone) return { ok: false, error: "Enter a valid Pakistani mobile number." };
  }

  return withTenant(tenantId, async (tx) => {
    const o = await tx.order.findFirst({ where: { number } });
    if (!o) return { ok: false as const, error: "Order not found" };
    if (o.status !== "pending") {
      return {
        ok: false as const,
        error: "Customer details can only be changed before the parcel is booked.",
      };
    }

    const data: {
      customerName?: string;
      customerPhone?: string;
      customerAddress?: string;
      customerCity?: string;
      cityInput?: string;
      cityMatch?: string;
      internalNote?: string | null;
    } = {};
    const changes: Record<string, { from: string; to: string }> = {};

    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (name !== o.customerName) {
        data.customerName = name;
        changes.name = { from: o.customerName, to: name };
      }
    }
    if (patch.phone !== undefined) {
      const phone = normalisePkMobile(patch.phone)!;
      if (
        await tx.customerProfile.findFirst({
          where: { phone, blocked: true },
          select: { id: true },
        })
      ) {
        return { ok: false as const, error: "That number is blocked for cash on delivery." };
      }
      if (phone !== o.customerPhone) {
        data.customerPhone = phone;
        changes.phone = { from: o.customerPhone, to: phone };
      }
    }
    if (patch.address !== undefined) {
      const address = patch.address.trim();
      if (address !== o.customerAddress) {
        data.customerAddress = address;
        changes.address = { from: o.customerAddress, to: address };
      }
    }
    if (patch.city !== undefined) {
      const cityMatch = matchCity(patch.city)!;
      const cityInput = patch.city.trim();
      if (cityMatch !== o.cityMatch || cityInput !== o.cityInput) {
        data.cityInput = cityInput;
        data.cityMatch = cityMatch;
        data.customerCity = cityMatch;
        changes.city = { from: o.cityMatch ?? o.customerCity, to: cityMatch };
      }
    }
    if (patch.notes !== undefined) {
      const notes = patch.notes.trim() || null;
      const prev = o.internalNote ?? "";
      if ((notes ?? "") !== prev) {
        data.internalNote = notes;
        changes.notes = { from: prev || "(empty)", to: notes || "(empty)" };
      }
    }

    if (!Object.keys(data).length) {
      return { ok: true as const, message: "No changes.", changes: {} };
    }

    await tx.order.update({ where: { id: o.id }, data });
    return { ok: true as const, message: "Order details updated.", changes };
  });
}
