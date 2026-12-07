import { api } from "./api-client";
import type { Order, OrderDetail, Test } from "../types/api";

export async function getTests(signal?: AbortSignal): Promise<Test[]> {
  const [orders, details] = await Promise.all([
    api<Order[]>("/portal/me/tests", { signal }),
    api<OrderDetail[]>("/portal/me/test-details", { signal }),
  ]);
  const byId = new Map(details.map((d) => [d.order_id, d]));
  return orders.map((o) => ({ ...o, details: byId.get(o.order_id) ?? null }));
}
