// The shape zetsales receives a checkout in: live as a `checkouts/update` event, and in bulk from
// GET /integrations/checkouts when a store is connected or resynced. One serializer, so both match.
export function serializeIntegrationCheckout(draft: any, product: any) {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const variant = draft.variantIndex !== null && draft.variantIndex !== undefined ? variants[draft.variantIndex] : null;
  return {
    id: draft._id.toString(),
    title: product?.title ?? '',
    image: product?.media?.[0]?.url ?? null,
    sku: variant?.sku || product?.sku || null,
    variantLabel: draft.variantLabel ?? variant?.label ?? null,
    quantity: draft.quantity ?? 1,
    unitPrice: draft.quantity ? (draft.subtotal ?? 0) / draft.quantity : (draft.subtotal ?? 0),
    customer: { name: draft.name ?? '', phone: draft.phone ?? '', address: draft.address ?? '' },
    subtotal: draft.subtotal ?? 0,
    total: draft.total ?? 0,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt ?? draft.createdAt,
  };
}
