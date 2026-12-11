import { WhatsAppConnectionStatus } from "@crackastore/db";

export function mapEvolutionStateToStatus(
  state: string,
): (typeof WhatsAppConnectionStatus)[keyof typeof WhatsAppConnectionStatus] {
  switch (state.toLowerCase()) {
    case "open":
      return WhatsAppConnectionStatus.open;
    case "connecting":
      return WhatsAppConnectionStatus.connecting;
    case "close":
    case "closed":
      return WhatsAppConnectionStatus.close;
    default:
      return WhatsAppConnectionStatus.connecting;
  }
}

export function instanceNameForStore(slug: string): string {
  const safe = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `store-${safe || "default"}`;
}
