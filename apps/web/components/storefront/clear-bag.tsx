"use client";

import { useEffect } from "react";
import { setBagCount } from "./bag-count";

/** After an order is placed the cart is gone; reset the header badge. */
export function ClearBag() {
  useEffect(() => setBagCount(0), []);
  return null;
}
