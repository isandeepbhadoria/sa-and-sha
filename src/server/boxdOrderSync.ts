/**
 * Auto-creates the Boxd Logistics order record the moment an order is
 * confirmed (payment captured, or COD order placed) — fire-and-forget,
 * exactly like the GST invoice auto-gen call beside it in server.ts. This
 * only creates Boxd's order resource (gets it into their dashboard and
 * reserves an internal id); it does NOT book a courier or generate an
 * AWB — that's a separate, admin-triggered step (see the "Ready to Ship"
 * flow in AdminPage.tsx / the /api/admin/orders/:id/boxd/ship route),
 * since picking a courier needs a real parcel weight nobody has entered
 * yet at this point.
 *
 * sa-and-sha and koralinen share one Boxd seller account, so order
 * numbers are prefixed per brand (SAS- / KL-) to keep them distinguishable
 * on Boxd's own dashboard and avoid any cross-brand collision.
 *
 * Package weight is the one thing Boxd's CreateOrder needs up front that
 * this data model didn't track before now — see the weightGm field added
 * to Product. Where a line item's product has no weightGm set (legacy
 * products, or newly-added ones nobody's filled in yet), DEFAULT_ITEM_
 * WEIGHT_GM is used instead. Package dimensions use a flat default
 * (standard poly-mailer size) regardless — dims matter far less than
 * weight for most Indian courier rate slabs, and the admin gets a fresh,
 * real rate quote with the actual parcel size at ship time anyway via the
 * Rate Calculator, independent of whatever was declared here.
 */

import { boxdCreateOrder, BoxdOrderProduct, BoxdApiError } from './boxdlogisticsClient';

const DEFAULT_ITEM_WEIGHT_GM = 300;
const DEFAULT_PACKAGE_LENGTH_CM = 30;
const DEFAULT_PACKAGE_BREADTH_CM = 25;
const DEFAULT_PACKAGE_HEIGHT_CM = 5;

export type BoxdBrandPrefix = 'SAS' | 'KL';

interface SyncOrderToBoxdParams {
  adminDb: FirebaseFirestore.Firestore;
  docRefId: string;
  order: any; // the just-written order document (OrderData shape)
  brandPrefix: BoxdBrandPrefix;
}

export async function syncOrderToBoxd(params: SyncOrderToBoxdParams): Promise<void> {
  const { adminDb, docRefId, order, brandPrefix } = params;
  const orderRef = adminDb.collection('orders').doc(docRefId);

  try {
    const items: any[] = Array.isArray(order.items) ? order.items : [];
    if (items.length === 0) {
      throw new Error('Order has no line items to ship.');
    }

    // Look up each item's real product doc for its SKU/weight — the
    // order's own stored items only carry product_id/name/price/qty, not
    // shipping-relevant fields.
    const productDocs = await Promise.all(
      items.map((item) => adminDb.collection('products').doc(item.product_id).get().catch(() => null))
    );

    let totalWeightGm = 0;
    const products: BoxdOrderProduct[] = items.map((item, idx) => {
      const productData = productDocs[idx]?.exists ? productDocs[idx]!.data() : null;
      const unitWeightGm = (productData?.weightGm && Number(productData.weightGm) > 0)
        ? Number(productData.weightGm)
        : DEFAULT_ITEM_WEIGHT_GM;
      const quantity = Math.max(1, Number(item.quantity) || 1);
      totalWeightGm += unitWeightGm * quantity;

      const sku =
        (productData?.erpSkuBySize && productData.erpSkuBySize[item.size]) ||
        productData?.sku ||
        item.product_id;

      return {
        sku,
        name: `${item.name}${item.size ? ` (${item.size})` : ''}`,
        quantity,
        unit_price: Number(item.price) || 0,
        weight_in_gm: unitWeightGm.toFixed(2)
      };
    });

    const isCod = (order.payment_method || '').toString().toLowerCase() === 'cod';

    const boxdOrder = await boxdCreateOrder({
      orderNumber: `${brandPrefix}-${order.order_id}`,
      orderDate: order.created_at || new Date().toISOString(),
      customerName: order.customer_name,
      customerEmail: order.customer_email || null,
      customerPhone: order.customer_phone,
      shippingName: order.customer_name,
      shippingAddressLine1: order.address,
      shippingAddressLine2: [order.address_line_2, order.city, order.state].filter(Boolean).join(', '),
      shippingPincode: order.pincode,
      shippingCity: order.city,
      shippingState: order.state,
      shippingCountry: order.country || 'India',
      isCod,
      codCollectableAmount: isCod ? Number(order.grand_total) || 0 : undefined,
      subtotalAmount: Number(order.subtotal) || 0,
      discountAmount: Number(order.discount) || 0,
      totalAmount: Number(order.grand_total) || 0,
      packageWeightInGm: totalWeightGm,
      packageLengthInCm: DEFAULT_PACKAGE_LENGTH_CM,
      packageBreadthInCm: DEFAULT_PACKAGE_BREADTH_CM,
      packageHeightInCm: DEFAULT_PACKAGE_HEIGHT_CM,
      products
    });

    await orderRef.update({
      boxd_order_id: boxdOrder.id,
      boxd_order_number: `${brandPrefix}-${order.order_id}`,
      boxd_sync_status: 'created',
      boxd_sync_at: new Date().toISOString(),
      boxd_sync_error: null
    });

    console.log(`[BOXD SYNC] Order #${order.order_id} -> Boxd order id ${boxdOrder.id}`);
  } catch (err: any) {
    const message = err instanceof BoxdApiError ? err.message : (err?.message || 'Unknown error creating Boxd order.');
    console.error(`[BOXD SYNC ERROR] Order #${order.order_id}:`, message, err instanceof BoxdApiError ? err.raw : undefined);
    await orderRef.update({
      boxd_sync_status: 'failed',
      boxd_sync_at: new Date().toISOString(),
      boxd_sync_error: message.toString().substring(0, 300)
    }).catch(() => {});
  }
}
