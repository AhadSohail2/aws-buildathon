import { NextResponse } from "next/server";
import { jsonError, requireUserStore } from "@/lib/api";
import {
  connectForQr,
  getStoreInstance,
  refreshConnection,
} from "@/lib/whatsapp/instance-service";

export async function POST() {
  const auth = await requireUserStore();
  if (!auth.ok) return auth.response;

  try {
    const existing = await getStoreInstance(auth.data.store.id);
    if (!existing) {
      return NextResponse.json(
        { error: "WhatsApp instance not found. Create one first." },
        { status: 404 },
      );
    }

    const instance = await connectForQr(auth.data.store.id);
    let refreshed = instance;
    try {
      refreshed = await refreshConnection(auth.data.store.id);
    } catch {
      // QR path still useful even if state fetch fails.
    }

    return NextResponse.json({
      instance: {
        ...refreshed,
        qrCodeBase64: instance.qrCodeBase64 ?? refreshed.qrCodeBase64,
        status: instance.qrCodeBase64 ? instance.status : refreshed.status,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
