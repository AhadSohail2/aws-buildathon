import { NextResponse } from "next/server";
import { jsonError, requireUserStore } from "@/lib/api";
import {
  connectForQr,
  getStoreInstance,
} from "@/lib/whatsapp/instance-service";

export async function GET() {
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
    return NextResponse.json({
      status: instance.status,
      qrCodeBase64: instance.qrCodeBase64,
      instanceName: instance.instanceName,
    });
  } catch (error) {
    return jsonError(error);
  }
}
