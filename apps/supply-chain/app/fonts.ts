import { DM_Sans, Fraunces, JetBrains_Mono } from "next/font/google";

/** Same type as the platform admin (@crackastore/ui tokens read these variables). */
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz"], display: "swap" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

export const fontVariables = [fraunces.variable, dmSans.variable, jetbrainsMono.variable].join(" ");
