import {
  Bodoni_Moda,
  Cinzel,
  Cormorant,
  DM_Sans,
  EB_Garamond,
  Fraunces,
  Inter,
  Josefin_Sans,
  Jost,
  Libre_Baskerville,
  Lora,
  Manrope,
  Montserrat,
  Nunito,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Raleway,
  Space_Grotesk,
  Syne,
  Work_Sans,
} from "next/font/google";

/**
 * Storefront typefaces (see STORE_FONTS in lib/storefront/design.ts). Each is
 * exposed as --font-s-<key>; a store's heading and body fonts point the
 * platform's --font-fraunces / --font-dm-sans at two of them. All are
 * variable fonts and none are preloaded: a browser only downloads the files
 * for the fonts a store actually uses. Import from storefront and editor
 * layouts only, never the admin shell. next/font needs literal options.
 */
const fraunces = Fraunces({ subsets: ["latin"], axes: ["opsz"], display: "swap", preload: false, variable: "--font-s-fraunces" });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-playfair" });
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-lora" });
const cormorant = Cormorant({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-cormorant" });
const ebGaramond = EB_Garamond({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-eb-garamond" });
const bodoni = Bodoni_Moda({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-bodoni" });
const baskerville = Libre_Baskerville({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-baskerville" });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-cinzel" });
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-dm-sans" });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-inter" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-space-grotesk" });
const nunito = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-nunito" });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-montserrat" });
const josefin = Josefin_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-josefin" });
const outfit = Outfit({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-outfit" });
const workSans = Work_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-work-sans" });
const manrope = Manrope({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-manrope" });
const raleway = Raleway({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-raleway" });
const jost = Jost({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-jost" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-jakarta" });
const syne = Syne({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-s-syne" });

export const storeFontVariables = [
  fraunces, playfair, lora, cormorant, ebGaramond, bodoni, baskerville, cinzel, dmSans, inter, spaceGrotesk, nunito,
  montserrat, josefin, outfit, workSans, manrope, raleway, jost, jakarta, syne,
]
  .map((f) => f.variable)
  .join(" ");
