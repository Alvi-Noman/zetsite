// The order shape sent to a connected integration (zetsales). Used by both the
// live orders/create event and the GET /integrations/orders list, so an order
// looks the same whichever way it arrives.
export function serializeIntegrationOrder(o: any) {
  return {
    id: o._id.toString(),
    // Single-product fields (first line), kept for older orders with no `items`.
    productId: o.productId ? o.productId.toString() : null,
    variantIndex: o.variantIndex ?? null,
    variantLabel: o.variantLabel ?? null,
    quantity: o.quantity,
    items: Array.isArray(o.items)
      ? o.items.map((i: any) => ({
          productId: i.productId?.toString?.() ?? null,
          title: i.title ?? '',
          image: i.image ?? null,
          sku: i.sku || null,
          variantIndex: i.variantIndex ?? null,
          variantLabel: i.variantLabel ?? null,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          lineTotal: i.lineTotal,
        }))
      : null,
    itemCount: typeof o.itemCount === 'number' ? o.itemCount : o.quantity,
    customer: o.customer,
    note: o.note ?? null,
    shippingLabel: o.shippingLabel,
    shippingCost: o.shippingCost,
    subtotal: o.subtotal,
    // Taken off by a discount code; total = subtotal - discountTotal + shippingCost.
    discountTotal: o.discountTotal ?? 0,
    discountCode: o.discount?.code ?? null,
    total: o.total,
    status: o.status,
    // Fraud analysis (utils/fraud.ts); null on orders placed before it existed.
    risk: o.risk ? { score: o.risk.score, level: o.risk.level, reasons: o.risk.reasons.map((r: any) => r.label) } : null,
    createdAt: o.createdAt,
  };
}
