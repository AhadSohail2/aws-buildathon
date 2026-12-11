/** Run one courier sync now (ops / local testing). */
import "@crackastore/env/load";
import { prisma } from "@crackastore/db";
import { syncCouriers } from "./sync";

const r = await syncCouriers();
console.log(JSON.stringify(r, null, 2));
await prisma().$disconnect();
