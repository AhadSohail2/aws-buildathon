import { Noto_Nastaliq_Urdu } from "next/font/google";

/**
 * Urdu. Import this module ONLY from layouts that render the `ur` locale so the
 * (large) Nastaliq font is never downloaded for other locales. Apply
 * `notoNastaliq.variable` on <html lang="ur" dir="rtl">; tokens pick it up via
 * html:lang(ur).
 */
export const notoNastaliq = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-nastaliq",
  display: "swap",
});
