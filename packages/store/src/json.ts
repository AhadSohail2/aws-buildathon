import type { Prisma } from "@crackastore/db";

/** Typed boundary for JSON columns. Values are validated where they're written. */
export const toJson = <T>(value: T): Prisma.InputJsonValue => value as unknown as Prisma.InputJsonValue;
export const fromJson = <T>(value: Prisma.JsonValue | unknown): T => value as T;
