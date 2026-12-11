import { NextResponse } from "next/server";
import { jsonError, requireTenant } from "@/lib/api";
import {
  connectForQr,
  getStoreInstance,
  refreshConnection,
} from "@/lib/whatsapp/instance-service";

export async function POST() {
  const auth = await requireTenant();
  if (!auth.ok) return auth.response;

  try {
    const existing = await getStoreInstance(auth.data.tenant.id);
    if (!existing) {
      return NextResponse.json(
        { error: "WhatsApp instance not found. Create one first." },
        { status: 404 },
      );
    }

    const instance = await connectForQr(auth.data.tenant.id);
    let refreshed = instance;
    try {
      refreshed = await refreshConnection(auth.data.tenant.id);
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
