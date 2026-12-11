import { NextResponse } from "next/server";
import { jsonError, requireTenant } from "@/lib/api";
import {
  createOrGetInstance,
  getStoreInstance,
  refreshConnection,
  updateAdminPhone,
} from "@/lib/whatsapp/instance-service";

export async function GET() {
  const auth = await requireTenant();
  if (!auth.ok) return auth.response;

  try {
    let instance = await getStoreInstance(auth.data.tenant.id);
    if (instance) {
      try {
        instance = await refreshConnection(auth.data.tenant.id);
      } catch {
        // Keep DB status if Evolution is temporarily unreachable.
      }
    }

    return NextResponse.json({
      store: {
        id: auth.data.tenant.id,
        slug: auth.data.tenant.slug,
        name: auth.data.tenant.name,
      },
      instance,
    });
  } catch (error) {
    return jsonError(error, 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireTenant();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { adminPhone?: string };
    if (!body.adminPhone?.trim()) {
      return NextResponse.json(
        { error: "adminPhone is required" },
        { status: 400 },
      );
    }

    const instance = await createOrGetInstance({
      tenantId: auth.data.tenant.id,
      tenantSlug: auth.data.tenant.slug,
      adminPhone: body.adminPhone,
    });

    return NextResponse.json({ instance }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  const auth = await requireTenant();
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { adminPhone?: string };
    if (!body.adminPhone?.trim()) {
      return NextResponse.json(
        { error: "adminPhone is required" },
        { status: 400 },
      );
    }

    const instance = await updateAdminPhone(
      auth.data.tenant.id,
      body.adminPhone,
    );
    return NextResponse.json({ instance });
  } catch (error) {
    return jsonError(error);
  }
}
