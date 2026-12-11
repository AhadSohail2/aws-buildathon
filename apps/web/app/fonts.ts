import { DM_Sans, Fraunces, JetBrains_Mono } from "next/font/google";

/** Display, numbers, card titles. */
export const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  axes: ["opsz"],
  display: "swap",
});

/** Interface. */
export const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

/** IDs, tracking numbers, money in tables. */
export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const fontVariables = [fraunces.variable, dmSans.variable, jetbrainsMono.variable].join(" ");
