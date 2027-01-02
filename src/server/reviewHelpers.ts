/**
 * Customer Product Review submission.
 *
 * Customers have no Firebase Auth identity (see getVerifiedCustomerProfile's
 * session-token scheme in server.ts), so this writes via the Admin SDK,
 * bypassing Firestore rules entirely — exactly like customerOrderHelpers.ts
 * and customerReturnHelpers.ts. Moderation (approve/reject) and the rating
 * recompute it triggers are handled entirely client-side in AdminPage.tsx,
 * since the admin IS Firebase-Auth'd and the `reviews`/`products` Firestore
 * rules already allow isAdmin() writes directly.
 */

export interface SubmitReviewParams {
  profileId: string;
  profile: any;
  orderId: string;
  productId: string;
  rating: number;
  comment: string;
  photoDataUrl: string | null;
}

export interface SubmitReviewResult {
  success: boolean;
  statusCode?: number;
  error?: string;
  reviewId?: string;
  message?: string;
}

export async function submitProductReview(adminDb: any, params: SubmitReviewParams): Promise<SubmitReviewResult> {
  const { profileId, profile, orderId, productId, rating, comment, photoDataUrl } = params;

  // 1. Load the order, trying doc id first then the human-readable order_id.
  let orderSnap = await adminDb.collection("orders").doc(orderId).get();
  let orderDoc: any = orderSnap.exists ? { id: orderSnap.id, ...orderSnap.data() } : null;
  if (!orderDoc) {
    const byOrderId = await adminDb.collection("orders").where("order_id", "==", orderId).limit(1).get();
    if (!byOrderId.empty) {
      orderDoc = { id: byOrderId.docs[0].id, ...byOrderId.docs[0].data() };
    }
  }
  if (!orderDoc) {
    return { success: false, statusCode: 404, error: "Order not found." };
  }

  // 2. Ownership — same strict check getCustomerOrderDetail uses, to avoid
  // one customer reviewing against another's order.
  if ((orderDoc.customer_profile_id || "") !== profileId) {
    return { success: false, statusCode: 403, error: "This order does not belong to your account." };
  }

  // 3. Must be delivered.
  const statusRaw = (orderDoc.order_status || orderDoc.status || "").toString().toLowerCase();
  if (!["delivered", "completed"].includes(statusRaw)) {
    return { success: false, statusCode: 400, error: "You can only review products from delivered orders." };
  }

  // 4. The product must actually have been in this order.
  const items: any[] = Array.isArray(orderDoc.items) ? orderDoc.items : [];
  const orderedItem = items.find((it: any) => (it.product_id || it.id) === productId);
  if (!orderedItem) {
    return { success: false, statusCode: 400, error: "This product wasn't part of that order." };
  }

  // 5. One review per (order, product) pair.
  const existing = await adminDb.collection("reviews")
    .where("orderId", "==", orderDoc.id)
    .where("productId", "==", productId)
    .limit(1)
    .get();
  if (!existing.empty) {
    return { success: false, statusCode: 409, error: "You've already reviewed this product from this order." };
  }

  const customerName = (profile && (profile.full_name || profile.name)) || "Verified Buyer";

  const reviewDoc = {
    productId,
    productName: orderedItem.name || "",
    productImage: orderedItem.image || "",
    orderId: orderDoc.id,
    orderNumber: orderDoc.order_id || orderDoc.id,
    customerProfileId: profileId,
    customerName,
    rating,
    comment,
    photoDataUrl: photoDataUrl || null,
    status: "pending",
    createdAt: new Date().toISOString(),
    moderatedAt: null
  };

  const ref = await adminDb.collection("reviews").add(reviewDoc);

  return {
    success: true,
    reviewId: ref.id,
    message: "Thanks! Your review has been submitted and will appear on the product page once approved."
  };
}
