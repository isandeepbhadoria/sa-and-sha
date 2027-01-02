import React, { useEffect, useState } from 'react';
import { Star, CheckCircle2, XCircle, ImageOff, RefreshCw } from 'lucide-react';
import { db, collection, query, where, getDocs, doc, updateDoc, setDoc } from '../../lib/firebase';

interface ProductReviewRow {
  id: string;
  productId: string;
  productName: string;
  productImage: string;
  orderNumber: string;
  customerName: string;
  rating: number;
  comment: string;
  photoDataUrl: string | null;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminReviewsTabProps {
  allProducts: any[];
  refreshProducts: () => Promise<void> | void;
  showToast?: (message: string, type?: 'success' | 'error') => void;
}

type FilterKey = 'pending' | 'approved' | 'rejected' | 'all';

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({ allProducts, refreshProducts, showToast }) => {
  const [reviews, setReviews] = useState<ProductReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('pending');
  const [workingId, setWorkingId] = useState<string | null>(null);

  const loadReviews = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, 'reviews'));
      const rows: ProductReviewRow[] = [];
      snap.forEach((d) => {
        const data = d.data() as any;
        rows.push({
          id: d.id,
          productId: data.productId || '',
          productName: data.productName || 'Unknown Product',
          productImage: data.productImage || '',
          orderNumber: data.orderNumber || data.orderId || '',
          customerName: data.customerName || 'Verified Buyer',
          rating: Number(data.rating) || 0,
          comment: data.comment || '',
          photoDataUrl: data.photoDataUrl || null,
          status: data.status || 'pending',
          createdAt: data.createdAt || ''
        });
      });
      rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setReviews(rows);
    } catch (err) {
      console.error('Failed to load reviews:', err);
      showToast?.('Failed to load reviews.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recomputes a product's rating/reviewCount from its approved reviews.
  // Static seed products (src/data.ts) often have no real Firestore doc of
  // their own yet — writing just {rating, reviewCount} there with setDoc
  // would create a partial doc that then wins the client-side merge over
  // the complete static entry, breaking every other field on it. Writing
  // the full object (from the already-loaded allProducts list) instead
  // "promotes" it safely, whether or not a doc already existed.
  const recomputeRatingForProduct = async (productId: string) => {
    const snap = await getDocs(
      query(collection(db, 'reviews'), where('productId', '==', productId), where('status', '==', 'approved'))
    );
    const ratings: number[] = [];
    snap.forEach((d) => {
      const v = Number(d.data().rating);
      if (Number.isFinite(v)) ratings.push(v);
    });
    const reviewCount = ratings.length;
    const rating = reviewCount > 0 ? Math.round((ratings.reduce((a, b) => a + b, 0) / reviewCount) * 10) / 10 : 0;

    const fullProduct = allProducts.find((p) => p.id === productId);
    if (fullProduct) {
      await setDoc(doc(db, 'products', productId), { ...fullProduct, rating, reviewCount }, { merge: true });
    } else {
      await updateDoc(doc(db, 'products', productId), { rating, reviewCount }).catch((err) => {
        console.warn(`Could not recompute rating for product ${productId} (not in catalog, no existing doc):`, err);
      });
    }
    await refreshProducts();
  };

  const handleModerate = async (review: ProductReviewRow, newStatus: 'approved' | 'rejected') => {
    setWorkingId(review.id);
    try {
      await updateDoc(doc(db, 'reviews', review.id), { status: newStatus, moderatedAt: new Date().toISOString() });
      await recomputeRatingForProduct(review.productId);
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, status: newStatus } : r)));
      showToast?.(newStatus === 'approved' ? 'Review approved and now live on the product page.' : 'Review rejected.');
    } catch (err: any) {
      console.error('Failed to moderate review:', err);
      showToast?.(`Failed to update review: ${err?.message || 'Unknown error'}`, 'error');
    } finally {
      setWorkingId(null);
    }
  };

  const counts = {
    pending: reviews.filter((r) => r.status === 'pending').length,
    approved: reviews.filter((r) => r.status === 'approved').length,
    rejected: reviews.filter((r) => r.status === 'rejected').length,
    all: reviews.length
  };

  const visibleReviews = filter === 'all' ? reviews : reviews.filter((r) => r.status === filter);

  const filterTabs: { key: FilterKey; label: string }[] = [
    { key: 'pending', label: `Pending (${counts.pending})` },
    { key: 'approved', label: `Approved (${counts.approved})` },
    { key: 'rejected', label: `Rejected (${counts.rejected})` },
    { key: 'all', label: `All (${counts.all})` }
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#2A211C]">Customer Reviews</h2>
          <p className="text-xs text-[#2A211C]/60 mt-0.5">
            Approve or reject reviews submitted from delivered orders. Approving recomputes the product's star rating.
          </p>
        </div>
        <button
          type="button"
          onClick={loadReviews}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#2A211C]/70 bg-stone-100 hover:bg-stone-200 rounded-lg border border-stone-200"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide border transition-colors ${
              filter === tab.key
                ? 'bg-[#B08D57] text-white border-[#B08D57]'
                : 'bg-white text-[#2A211C]/70 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-stone-500">Loading reviews...</div>
      ) : visibleReviews.length === 0 ? (
        <div className="py-16 text-center text-xs text-stone-500">No reviews in this filter.</div>
      ) : (
        <div className="space-y-3">
          {visibleReviews.map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-stone-200 p-4 flex gap-4">
              <div className="w-14 h-16 rounded-lg bg-stone-100 border border-stone-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                {r.productImage ? (
                  <img src={r.productImage} alt={r.productName} className="w-full h-full object-cover" />
                ) : (
                  <ImageOff className="w-5 h-5 text-stone-400" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="text-xs font-bold text-[#2A211C] truncate">{r.productName}</h4>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-full ${
                      r.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : r.status === 'rejected'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>

                <div className="flex items-center gap-1 text-amber-500">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`w-3.5 h-3.5 ${i < r.rating ? 'fill-current' : 'text-gray-300'}`} />
                  ))}
                </div>

                <p className="text-xs text-[#2A211C]/80 leading-relaxed">{r.comment}</p>

                {r.photoDataUrl && (
                  <img src={r.photoDataUrl} alt="Customer upload" className="w-16 h-20 object-cover rounded-lg border border-stone-200 mt-1" />
                )}

                <p className="text-[10px] text-stone-400">
                  {r.customerName} • Order #{r.orderNumber}
                  {r.createdAt && ` • ${new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                </p>
              </div>

              <div className="flex flex-col gap-2 flex-shrink-0 justify-center">
                <button
                  type="button"
                  disabled={workingId === r.id || r.status === 'approved'}
                  onClick={() => handleModerate(r, 'approved')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={workingId === r.id || r.status === 'rejected'}
                  onClick={() => handleModerate(r, 'rejected')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 disabled:opacity-40"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
