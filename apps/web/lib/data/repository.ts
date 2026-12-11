import type { CourierId } from "@crackastore/ui";
import type { StorePage } from "../storefront/blocks";
import type { OrderView } from "../orders/status";
import type {
  ContentPage,
  CustomerDetail,
  CustomerFilter,
  CustomerSummary,
  CustomerView,
  InventoryEvent,
  OrderFilter,
  OrderLabelSummary,
  ProductFilter,
  ProductOrder,
  ProductView,
  SettlementDetail,
  SettlementFilter,
  SettlementView,
  StorePageSummary,
} from "./types";
import type {
  CityMapping,
  CodSummary,
  CourierAccountView,
  DashboardSummary,
  Dispute,
  DomainView,
  Handover,
  OnboardingState,
  Order,
  Product,
  ScanEvent,
  SettlementBatch,
  Tenant,
} from "./types";

/**
 * Everything the screens read goes through this interface. An instance is
 * bound to ONE tenant when it is created (from the resolved host or the
 * signed-in membership) — no method accepts a tenant id, so a request can
 * never ask for another store's rows.
 *
 * Phase 2 adds a Postgres implementation that sets the tenant on the DB
 * session for row-level security; the mock below is swapped out then.
 */
export interface Repository {
  readonly tenant: Tenant;
  /** Current time for "today"/"yesterday" labels. */
  now(): string;

  listProducts(): Promise<Product[]>;
  /** Admin product list: filtered, sorted, one page. */
  listProductsPage(filter: ProductFilter, page: { take: number; skip: number }): Promise<Product[]>;
  countProductViews(filter?: Omit<ProductFilter, "view" | "sort">): Promise<Record<ProductView, number>>;
  listCollections(): Promise<string[]>;
  getProduct(id: string): Promise<Product | null>;
  listInventoryEvents(productId: string, take?: number): Promise<InventoryEvent[]>;
  /** Most recent orders containing the product. */
  listProductOrders(productId: string, take?: number): Promise<ProductOrder[]>;
  getProductBySlug(slug: string): Promise<Product | null>;

  /** Newest first. With a filter, only matching orders. */
  listOrders(filter?: OrderFilter, page?: { take: number; skip: number }): Promise<Order[]>;
  /** How many orders each list tab would show for the filter's other fields. */
  countOrderViews(filter?: Omit<OrderFilter, "view">): Promise<Record<OrderView, number>>;
  listOrderLabels(): Promise<OrderLabelSummary[]>;
  getOrderByNumber(number: number): Promise<Order | null>;
  /** Public tracking uses an unguessable id, never the sequential number. */
  getOrderByPublicId(id: string): Promise<Order | null>;
  /** Packed orders not yet booked with a courier, with the auto-picked courier. */
  listReadyToShip(): Promise<Order[]>;

  getDashboard(): Promise<DashboardSummary>;
  getCodSummary(): Promise<CodSummary | null>;
  listSettlements(filter?: SettlementFilter, page?: { take: number; skip: number }): Promise<SettlementBatch[]>;
  countSettlementViews(filter?: Omit<SettlementFilter, "view">): Promise<Record<SettlementView, number>>;
  getSettlement(batch: string): Promise<SettlementDetail | null>;
  /** Open (unresolved) disputes. */
  listDisputes(): Promise<Dispute[]>;

  listCourierAccounts(): Promise<CourierAccountView[]>;
  listCityMappings(): Promise<CityMapping[]>;
  listCourierCities(): Promise<string[]>;
  /** Auto-pick rules: courier city → courier. */
  getCourierRules(): Promise<Record<string, CourierId>>;
  listDomains(): Promise<DomainView[]>;

  getHandover(): Promise<Handover | null>;
  listRecentScans(): Promise<ScanEvent[]>;

  getOnboarding(): Promise<OnboardingState>;
  getStorePage(slug: string): Promise<StorePage | null>;
  listStorePages(): Promise<StorePageSummary[]>;
  /** Customers grouped by phone, aggregated in SQL. */
  listCustomers(filter?: CustomerFilter, page?: { take: number; skip: number }): Promise<CustomerSummary[]>;
  countCustomerViews(filter?: Pick<CustomerFilter, "q">): Promise<Record<CustomerView, number>>;
  /** By phone in any format; null if they never ordered and have no profile. */
  getCustomer(phone: string): Promise<CustomerDetail | null>;
  getContentPage(id: string): Promise<ContentPage | null>;
}
