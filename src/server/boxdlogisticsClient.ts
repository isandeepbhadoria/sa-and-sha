/**
 * Thin client for Boxd Logistics' seller REST API —
 * https://api.boxdlogistics.com — replacing the previous Blue Dart
 * integration (bluedartClient.ts, kept in the repo but no longer wired
 * into any active call site) now that this account has a Boxd tie-up.
 *
 * Built from Boxd's own public Postman collection
 * (https://documenter.getpostman.com/view/9442611/2sBXcBn2qf) — endpoint
 * paths and request/response shapes below come straight from that
 * collection's examples, not guessed. Auth header: the collection's own
 * sample requests show `Authorization: Token <value>`, and this is what
 * live testing confirmed works — a real call sent with `Bearer <token>`
 * came back with Boxd's `{"detail":"Authentication credentials were not
 * provided."}`, the exact symptom of a Django REST Framework
 * TokenAuthentication backend rejecting an Authorization header whose
 * keyword isn't the one it's configured for (it doesn't even attempt to
 * parse it, so it looks like no credentials were sent at all) — this
 * contradicted the dashboard's own UI copy ("Use this token as a Bearer
 * in the Authorization header"), which is apparently just generic/stale
 * text, not accurate for this account's actual auth backend.
 *
 * Boxd is a multi-courier aggregator: ShipOrder takes a courier_id (from
 * RateCalculator or the B2B CourierPartners list) rather than booking a
 * single fixed carrier the way Blue Dart did.
 *
 * Required env vars (server-side only, never sent to the browser):
 *   BOXD_API_TOKEN       Seller API token from the Boxd dashboard's
 *                         Settings → API Access → API Token screen.
 *   BOXD_WAREHOUSE_ID     Numeric warehouse/pickup-location id from Boxd's
 *                         dashboard. Both sa-and-sha and koralinen ship
 *                         from the same registered warehouse, so this is
 *                         one shared id, not per-brand.
 *   BOXD_WAREHOUSE_PINCODE  The above warehouse's own pincode — needed as
 *                         the "pickup_pincode" for rate-calculator calls
 *                         (Boxd's API doesn't expose a "rates for this
 *                         warehouse" shortcut, it wants both pincodes).
 */

const BASE_URL = 'https://api.boxdlogistics.com';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) throw new Error(`${name} is not configured on this server.`);
  return value.trim();
}

function apiToken(): string {
  return requiredEnv('BOXD_API_TOKEN');
}

export function boxdWarehouseId(): number {
  return Number(requiredEnv('BOXD_WAREHOUSE_ID'));
}

export function boxdWarehousePincode(): string {
  return requiredEnv('BOXD_WAREHOUSE_PINCODE');
}

export class BoxdApiError extends Error {
  constructor(message: string, public readonly status?: number, public readonly raw?: unknown) {
    super(message);
    this.name = 'BoxdApiError';
  }
}

async function boxdRequest<T = any>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Token ${apiToken()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const bodyText = await res.text();
  let parsed: any;
  try {
    parsed = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    throw new BoxdApiError(`Boxd ${path} returned non-JSON (${res.status}): ${bodyText.slice(0, 500)}`, res.status);
  }

  if (!res.ok) {
    const message =
      parsed?.detail ||
      (Array.isArray(parsed?.non_field_errors) ? parsed.non_field_errors.join('; ') : null) ||
      (parsed && typeof parsed === 'object' ? JSON.stringify(parsed).slice(0, 300) : `Boxd ${path} failed (${res.status})`);
    throw new BoxdApiError(message, res.status, parsed);
  }

  return parsed as T;
}

// --- Create Order (seller/v1/order/create/) ---

export interface BoxdOrderProduct {
  sku: string;
  name: string;
  quantity: number;
  unit_price: number;
  discount_amount?: number;
  hsn_code?: string | null;
  tax_rate?: string | null;
  weight_in_gm?: string;
}

export interface BoxdCreateOrderParams {
  orderNumber: string;
  orderDate: string; // ISO timestamp
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  shippingName: string;
  shippingAddressLine1: string;
  shippingAddressLine2?: string | null;
  shippingPincode: string;
  shippingCity: string;
  shippingState: string;
  shippingCountry?: string;
  isCod: boolean;
  codCollectableAmount?: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  packageWeightInGm: number;
  packageLengthInCm?: number;
  packageBreadthInCm?: number;
  packageHeightInCm?: number;
  products: BoxdOrderProduct[];
}

export interface BoxdOrder {
  id: number;
  seller_id: number;
  order_number: string;
  awb_number: string | null;
  warehouse_id: number;
  [key: string]: any;
}

export async function boxdCreateOrder(params: BoxdCreateOrderParams): Promise<BoxdOrder> {
  const body = {
    order_number: params.orderNumber,
    order_invoice_number: null,
    customer_name: params.customerName,
    customer_email: params.customerEmail || null,
    customer_phone_number: params.customerPhone,
    customer_isd_code: '+91',
    warehouse_id: boxdWarehouseId(),
    shipping_name: params.shippingName,
    shipping_email: params.customerEmail || null,
    shipping_phone_number: params.customerPhone,
    shipping_isd_code: '+91',
    shipping_address_type: 'home',
    shipping_address_line1: params.shippingAddressLine1,
    shipping_address_line2: params.shippingAddressLine2 || null,
    shipping_pincode: params.shippingPincode,
    shipping_city: params.shippingCity,
    shipping_state: params.shippingState,
    shipping_country: params.shippingCountry || 'India',
    billing_name: params.shippingName,
    billing_email: params.customerEmail || null,
    billing_phone_number: params.customerPhone,
    billing_isd_code: '+91',
    billing_address_line1: params.shippingAddressLine1,
    billing_address_line2: params.shippingAddressLine2 || null,
    billing_pincode: params.shippingPincode,
    billing_city: params.shippingCity,
    billing_state: params.shippingState,
    billing_country: params.shippingCountry || 'India',
    package_length_in_cm: (params.packageLengthInCm ?? 30).toFixed(2),
    package_breadth_in_cm: (params.packageBreadthInCm ?? 25).toFixed(2),
    package_height_in_cm: (params.packageHeightInCm ?? 5).toFixed(2),
    package_weight_in_gm: params.packageWeightInGm.toFixed(2),
    is_tax_inclusive: true,
    discount_amount: params.discountAmount,
    subtotal_amount: params.subtotalAmount,
    total_amount: params.totalAmount.toFixed(2),
    payment_mode: params.isCod ? 'cod' : 'prepaid',
    is_cod: params.isCod,
    ...(params.isCod ? { cod_collectable_amount: (params.codCollectableAmount ?? params.totalAmount).toFixed(2) } : {}),
    is_mps: false,
    is_reverse: false,
    order_date: params.orderDate,
    products: params.products.map((p) => ({
      sku: p.sku,
      name: p.name,
      quantity: p.quantity,
      unit_price: p.unit_price,
      discount_amount: p.discount_amount ?? 0,
      is_tax_inclusive: true,
      hsn_code: p.hsn_code || null,
      tax_rate: p.tax_rate || null,
      weight_in_gm: p.weight_in_gm ?? (params.packageWeightInGm / Math.max(params.products.length, 1)).toFixed(2)
    }))
  };

  return boxdRequest<BoxdOrder>('POST', '/seller/v1/order/create/', body);
}

// --- Rate Calculator (seller/v1/rate-calculator/) ---

export interface BoxdRateOption {
  courierId: number;
  courierName: string;
  courierKeyword: string;
  freightCharges: number;
  codCharges: number;
  totalCharges: number;
  estimatedDeliveryDate: string | null;
  zone: string | null;
}

export async function boxdGetRates(params: {
  paymentMode: 'cod' | 'prepaid';
  pickupPincode: string;
  shippingPincode: string;
  packageLengthInCm: number;
  packageBreadthInCm: number;
  packageHeightInCm: number;
  packageWeightInGm: number;
  // Required by Boxd whenever paymentMode is 'cod' (confirmed via a live
  // 400: "cod_collectable_amount is required for COD and must be greater
  // than 0" — the Postman collection's only rate-calculator example uses
  // prepaid, so this requirement isn't documented anywhere).
  codCollectableAmount?: number;
}): Promise<BoxdRateOption[]> {
  const qs = new URLSearchParams({
    payment_mode: params.paymentMode,
    pickup_pincode: params.pickupPincode,
    shipping_pincode: params.shippingPincode,
    package_length_in_cm: String(params.packageLengthInCm),
    package_breadth_in_cm: String(params.packageBreadthInCm),
    package_height_in_cm: String(params.packageHeightInCm),
    package_weight_in_gm: String(params.packageWeightInGm)
  });
  if (params.paymentMode === 'cod') {
    qs.set('cod_collectable_amount', String(params.codCollectableAmount && params.codCollectableAmount > 0 ? params.codCollectableAmount : 1));
  }

  const result = await boxdRequest<any[]>('GET', `/seller/v1/rate-calculator/?${qs.toString()}`);
  return (result || []).map((r) => ({
    courierId: r.courier_id,
    courierName: r.courier_name,
    courierKeyword: r.courier_keyword,
    freightCharges: Number(r.freight_charges) || 0,
    codCharges: Number(r.cod_charges) || 0,
    totalCharges: Number(r.total_charges) || 0,
    estimatedDeliveryDate: r.estimated_delivery_date || null,
    zone: r.zone || null
  }));
}

// --- Ship Order (seller/v1/order/ship/) ---

export interface BoxdShipResult {
  orderId: number;
  orderNumber: string;
  shipmentId: number;
  awbNumber: string;
  courierName: string;
  courierKeyword: string;
  freightCharges: number;
  codCharges: number;
  totalCharges: number;
}

export async function boxdShipOrder(orderId: number, courierId: number): Promise<BoxdShipResult> {
  const result = await boxdRequest<any>('POST', '/seller/v1/order/ship/', {
    order_id: orderId,
    courier_id: courierId
  });

  if (!result?.awb_number) {
    throw new BoxdApiError('Boxd did not return an AWB number.', undefined, result);
  }

  return {
    orderId: result.order_id,
    orderNumber: result.order_number,
    shipmentId: result.shipment_id,
    awbNumber: result.awb_number,
    courierName: result.courier_name,
    courierKeyword: result.courier_keyword,
    freightCharges: Number(result.freight_charges) || 0,
    codCharges: Number(result.cod_charges) || 0,
    totalCharges: Number(result.total_charges) || 0
  };
}

// --- Tracking (seller/v1/order/tracking/) ---

export interface BoxdTrackingEvent {
  status: string;
  description: string | null;
  location: string | null;
  datetime: string;
}

export interface BoxdTrackingResult {
  orderId: number;
  orderNumber: string;
  awbNumber: string;
  courierName: string | null;
  status: string;
  estimatedDeliveryDate: string | null;
  shippedDate: string | null;
  deliveredDate: string | null;
  isRto: boolean;
  history: BoxdTrackingEvent[];
}

export async function boxdTrackByAwb(awbNumber: string): Promise<BoxdTrackingResult> {
  const clean = awbNumber.trim();
  if (!clean) throw new BoxdApiError('AWB number is required.');

  const result = await boxdRequest<any[]>(
    'GET',
    `/seller/v1/order/tracking/?awb_number=${encodeURIComponent(clean)}`
  );
  const shipment = Array.isArray(result) ? result[0] : result;
  if (!shipment) throw new BoxdApiError(`No tracking data found for AWB ${clean}.`);

  return {
    orderId: shipment.order_id,
    orderNumber: shipment.order_number,
    awbNumber: shipment.awb_number,
    courierName: shipment.courier_name || null,
    status: shipment.status || 'unknown',
    estimatedDeliveryDate: shipment.estimated_delivery_date || null,
    shippedDate: shipment.shipped_date || null,
    deliveredDate: shipment.delivered_date || null,
    isRto: Boolean(shipment.is_rto),
    history: (shipment.tracking_history || []).map((h: any) => ({
      status: h.status,
      description: h.description || null,
      location: h.location || null,
      datetime: h.datetime
    }))
  };
}

// --- Cancel (pre-ship: seller/v1/order/cancel/ · post-ship: seller/v1/order/cancel-shipment/) ---

export async function boxdCancelUnshippedOrder(orderId: number): Promise<void> {
  await boxdRequest('POST', '/seller/v1/order/cancel/', { order_ids: [orderId] });
}

export async function boxdCancelShipment(orderId: number, awbNumber: string): Promise<void> {
  await boxdRequest('POST', '/seller/v1/order/cancel-shipment/', { order_id: orderId, awb_number: awbNumber });
}

// --- Download Label (seller/v1/order/label/) ---

export async function boxdDownloadLabelUrl(orderIds: number[]): Promise<string> {
  const result = await boxdRequest<any>('POST', '/seller/v1/order/label/', { order_ids: orderIds });
  if (!result?.download_url) throw new BoxdApiError('Boxd did not return a label download URL.', undefined, result);
  return result.download_url;
}

// --- Create Webhook (seller/v1/webhook/create/) ---
//
// Registers our /api/webhooks/boxd endpoint for near-real-time
// tracking_update pushes. Boxd caps this at 5 webhooks/account and auto-
// disables one after 3 days of no events — there's no documented
// list/delete endpoint in the Postman collection, so this is meant to be
// triggered once per domain (see the admin Settings panel), not repeated.

export async function boxdCreateWebhook(params: {
  webhookUrl: string;
  webhookToken: string;
}): Promise<any> {
  return boxdRequest('POST', '/seller/v1/webhook/create/', {
    webhook_url: params.webhookUrl,
    webhook_event: 'tracking_update',
    webhook_auth_type: 'custom',
    webhook_auth_token_type: 'Bearer',
    webhook_token: params.webhookToken,
    is_active: true
  });
}
