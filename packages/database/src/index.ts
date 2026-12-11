export { prisma } from "./client";
export {
  PrismaClient,
  Prisma,
  OrderSource,
  OrderStatus,
  PaymentMethod,
} from "./generated/prisma";
export type {
  User,
  Store,
  Product,
  ProductVariant,
  Customer,
  Order,
  OrderItem,
  Supplier,
} from "./generated/prisma";
