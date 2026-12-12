import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { prisma } from "@crackastore/db";
import { auth } from "@/lib/auth";

interface ProfileBody {
  name?: string;
}

/**
 * PATCH /api/user/profile
 * Update the signed-in user's display name.
 */
export async function PATCH(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as ProfileBody;
  const name = typeof body.name === "string" ? body.name.trim() : undefined;

  if (name === undefined) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }

  if (name.length > 120) {
    return NextResponse.json(
      { error: "Name must be 120 characters or fewer." },
      { status: 400 }
    );
  }

  const user = await prisma().user.update({
    where: { id: session.user.id },
    data: { name: name || session.user.name },
    select: { name: true, email: true, emailVerified: true },
  });

  return NextResponse.json({
    profile: {
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified ?? false,
    },
  });
}
