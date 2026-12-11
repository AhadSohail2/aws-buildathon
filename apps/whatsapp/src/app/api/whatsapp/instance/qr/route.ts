import { NextResponse } from "next/server";
import { jsonError, requireTenant } from "@/lib/api";
import {
  connectForQr,
  getStoreInstance,
} from "@/lib/whatsapp/instance-service";

export async function GET() {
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
    return NextResponse.json({
      status: instance.status,
      qrCodeBase64: instance.qrCodeBase64,
      instanceName: instance.instanceName,
    });
  } catch (error) {
    return jsonError(error);
  }
}
