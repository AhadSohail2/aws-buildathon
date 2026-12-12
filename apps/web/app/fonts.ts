import { Hanken_Grotesk, JetBrains_Mono, Source_Serif_4 } from "next/font/google";

/** Display headings (Lovable Source Serif 4). */
export const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
  display: "swap",
});

/** Interface body (Lovable Hanken Grotesk). */
export const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken",
  display: "swap",
});

/** IDs, tracking numbers, money in tables. */
export const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const fontVariables = [sourceSerif.variable, hanken.variable, jetbrainsMono.variable].join(" ");
