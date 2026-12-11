export type CourierId = "postex" | "tcs" | "leopards" | "trax";

/** Merchant credentials, decrypted on the server only for the duration of a call. */
export interface Creds {
  apiKey: string;
  /** Account number or pickup address, depending on the courier. */
  account?: string;
}

export interface ShipmentInput {
  /** Merchant order reference, e.g. "4821". */
  orderRef: string;
  customer: { name: string; phone: string; address: string; city: string };
  /** Cash to collect, integer paisa. */
  codAmount: number;
  weightGrams: number;
  pieces: number;
}

export type ShipmentStatus =
  | "booked"
  | "picked_up"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "attempt_failed"
  | "returned";

export interface NormalizedEvent {
  status: ShipmentStatus;
  at: Date;
  description: string;
  location?: string;
  rider?: { name: string; phoneMasked: string };
}

export interface BookResult {
  trackingNo: string;
  labelUrl?: string;
}

/** The contract every courier integration implements. */
export interface CourierAdapter {
  id: CourierId;
  name: string;
  book(s: ShipmentInput, creds: Creds): Promise<BookResult>;
  track(trackingNo: string, creds: Creds): Promise<NormalizedEvent[]>;
  cancel(trackingNo: string, creds: Creds): Promise<void>;
  /** Cheap authenticated call used by "Test connection". */
  verify(creds: Creds): Promise<boolean>;
}

export class CourierError extends Error {
  constructor(
    public courier: CourierId,
    message: string,
    public retryable = false,
  ) {
    super(`${courier}: ${message}`);
  }
}
