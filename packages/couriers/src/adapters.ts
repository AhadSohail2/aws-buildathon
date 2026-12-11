import { createHash } from "node:crypto";
import { mapStatus } from "./status-maps";
import {
  CourierError,
  type BookResult,
  type CourierAdapter,
  type CourierId,
  type Creds,
  type NormalizedEvent,
  type ShipmentInput,
} from "./types";

/**
 * What an adapter needs from the outside world. The live transport (HTTP to
 * the courier API) is added per courier once sandbox credentials arrive; the
 * sandbox transport below simulates a parcel's journey deterministically so
 * dispatch, tracking sync and the ledger can be built and tested end to end.
 */
export interface CourierTransport {
  book(s: ShipmentInput, creds: Creds): Promise<BookResult>;
  /** Raw courier events: status text in the courier's own words. */
  track(trackingNo: string, creds: Creds): Promise<Array<{ status: string; at: Date; location?: string; rider?: { name: string; phoneMasked: string } }>>;
  cancel(trackingNo: string, creds: Creds): Promise<void>;
  verify(creds: Creds): Promise<boolean>;
}

const META: Record<CourierId, { name: string; prefix: string; maxWeightGrams: number; journey: string[] }> = {
  postex: {
    name: "PostEx", prefix: "PE", maxWeightGrams: 30_000,
    journey: ["Booked", "Picked by PostEx", "En-Route to Destination", "Arrived at Destination City", "Out for Delivery", "Delivered"],
  },
  tcs: {
    name: "TCS", prefix: "TCS", maxWeightGrams: 50_000,
    journey: ["Booked", "Shipment Picked", "Departed From TCS Facility", "Arrived at Destination", "Out for Delivery", "Delivered"],
  },
  leopards: {
    name: "Leopards", prefix: "LP", maxWeightGrams: 30_000,
    journey: ["Consignment Booked", "Picked by Courier", "Dispatched", "Arrived at Station", "Assign to Courier", "Delivered"],
  },
  trax: {
    name: "Trax", prefix: "TRX", maxWeightGrams: 25_000,
    journey: ["Shipment Created", "Shipment Picked", "In Transit", "At Destination Hub", "Out for Delivery", "Delivered"],
  },
};

/** Hours after booking at which each journey step happens in the sandbox. */
const STEP_HOURS = [0, 4, 10, 20, 26, 30];

const hash = (s: string) => createHash("sha256").update(s).digest();

/**
 * Deterministic sandbox: the tracking number encodes the booking time, so
 * any process can compute where a parcel is "now". About 1 in 12 parcels
 * fails its first delivery attempt and is returned.
 */
export function sandboxTransport(courier: CourierId, now: () => Date = () => new Date()): CourierTransport {
  const meta = META[courier];
  return {
    async book(s, creds) {
      if (!creds.apiKey) throw new CourierError(courier, "missing API key");
      const bookedAt = now().getTime();
      const ref = hash(`${courier}:${s.orderRef}:${bookedAt}`).readUInt32BE(0) % 1_000_000;
      const trackingNo = `${meta.prefix}-${bookedAt.toString(36).toUpperCase()}${String(ref).padStart(6, "0")}`;
      return { trackingNo, labelUrl: `sandbox://${courier}/labels/${trackingNo}.pdf` };
    },
    async track(trackingNo) {
      const m = trackingNo.match(/^[A-Z]+-([0-9A-Z]+?)(\d{6})$/);
      if (!m) throw new CourierError(courier, `unknown tracking number ${trackingNo}`);
      const bookedAt = parseInt(m[1]!.toLowerCase(), 36);
      // Sandbox numbers encode a booking time; anything else isn't ours.
      if (!(bookedAt > Date.UTC(2024, 0, 1) && bookedAt < now().getTime() + 86_400_000)) {
        throw new CourierError(courier, `unknown tracking number ${trackingNo}`);
      }
      const failed = hash(trackingNo)[0]! % 12 === 0;
      const elapsedH = (now().getTime() - bookedAt) / 3_600_000;
      const events: Array<{ status: string; at: Date; location?: string; rider?: { name: string; phoneMasked: string } }> = [];
      meta.journey.forEach((status, i) => {
        if (failed && i === meta.journey.length - 1) return;
        if (elapsedH >= STEP_HOURS[i]!) {
          events.push({
            status,
            at: new Date(bookedAt + STEP_HOURS[i]! * 3_600_000),
            rider: i === 4 ? { name: "Kamran", phoneMasked: "0321 ••• 4471" } : undefined,
          });
        }
      });
      if (failed && elapsedH >= 30) events.push({ status: "Delivery Attempted - Consignee not available", at: new Date(bookedAt + 30 * 3_600_000) });
      if (failed && elapsedH >= 54) events.push({ status: "Returned", at: new Date(bookedAt + 54 * 3_600_000) });
      return events;
    },
    async cancel() {},
    async verify(creds) {
      return creds.apiKey.trim().length >= 8;
    },
  };
}

export function createAdapter(courier: CourierId, transport: CourierTransport = sandboxTransport(courier)): CourierAdapter {
  const meta = META[courier];
  return {
    id: courier,
    name: meta.name,
    async book(s, creds) {
      if (s.weightGrams <= 0 || s.weightGrams > meta.maxWeightGrams) {
        throw new CourierError(courier, `weight must be between 1 g and ${meta.maxWeightGrams / 1000} kg`);
      }
      if (!Number.isInteger(s.codAmount) || s.codAmount < 0) throw new CourierError(courier, "COD amount must be integer paisa");
      if (!/^\+?92\s?3\d{2}\s?\d{7}$/.test(s.customer.phone.replace(/[\s-]/g, "").replace(/^0/, "+92"))) {
        throw new CourierError(courier, "customer phone must be a Pakistani mobile number");
      }
      return transport.book(s, creds);
    },
    async track(trackingNo, creds): Promise<NormalizedEvent[]> {
      const raw = await transport.track(trackingNo, creds);
      return raw
        .map((e) => ({ status: mapStatus(courier, e.status), at: e.at, description: e.status, location: e.location, rider: e.rider }))
        .sort((a, b) => a.at.getTime() - b.at.getTime());
    },
    cancel: (trackingNo, creds) => transport.cancel(trackingNo, creds),
    verify: (creds) => transport.verify(creds),
  };
}

export const COURIER_NAMES: Record<CourierId, string> = {
  postex: META.postex.name, tcs: META.tcs.name, leopards: META.leopards.name, trax: META.trax.name,
};

/** Latest status from a sorted event list. */
export function currentStatus(events: NormalizedEvent[]) {
  return events.at(-1)?.status ?? "booked";
}
