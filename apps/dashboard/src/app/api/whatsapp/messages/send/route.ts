import { NextResponse } from "next/server";
import { jsonError, requireUserStore } from "@/lib/api";
import { sendTextMessage } from "@/lib/whatsapp/message-service";

export async function POST(request: Request) {
  const auth = await requireUserStore();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { to?: string; text?: string };
    if (!body.to?.trim() || !body.text?.trim()) {
      return NextResponse.json(
        { error: "to and text are required" },
        { status: 400 },
      );
    }

    const result = await sendTextMessage({
      storeId: auth.data.store.id,
      to: body.to,
      text: body.text,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
