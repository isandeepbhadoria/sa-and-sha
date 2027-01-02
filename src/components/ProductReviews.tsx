import React, { useEffect, useState } from 'react';
import { Star, UserCircle2 } from 'lucide-react';
import { db, collection, query, where, limit, getDocs } from '../lib/firebase';

interface ProductReview {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  photoDataUrl?: string | null;
  createdAt: string;
}

interface ProductReviewsProps {
  productId: string;
}

// Reads directly from Firestore's `reviews` collection — public read is
// scoped to status == 'approved' by firestore.rules, so this never needs a
// server round-trip. Reviews are written only via POST /api/customer/reviews
// (pending) and moderated in AdminPage.tsx (approved/rejected).
export const ProductReviews: React.FC<ProductReviewsProps> = ({ productId }) => {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const q = query(
          collection(db, 'reviews'),
          where('productId', '==', productId),
          where('status', '==', 'approved'),
          limit(50)
        );
        const snap = await getDocs(q);
        const list: ProductReview[] = [];
        snap.forEach((d) => {
          const data = d.data() as any;
          list.push({
            id: d.id,
            customerName: data.customerName || 'Verified Buyer',
            rating: Number(data.rating) || 0,
            comment: data.comment || '',
            photoDataUrl: data.photoDataUrl || null,
            createdAt: data.createdAt || ''
          });
        });
        // Newest first, sorted client-side rather than via orderBy — avoids
        // needing a composite index alongside the two equality filters above.
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        if (!cancelled) setReviews(list);
      } catch (err) {
        console.error('Failed to load product reviews:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId]);

  if (loading || reviews.length === 0) return null;

  return (
    <section className="border-t border-[#E5D2BC]/20 pt-10 mt-12 space-y-6">
      <div>
        <span className="text-xs font-sans font-bold tracking-[0.25em] text-[#B08D57] uppercase block">Patron Voices</span>
        <h2 className="font-serif text-xl md:text-2xl font-bold text-[#2A211C] mt-0.5">Customer Reviews ({reviews.length})</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {reviews.map((r) => (
          <div key={r.id} className="p-5 rounded-lg border border-[#E5D2BC]/30 bg-[#F4E6D7]/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center text-amber-500">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-3.5 h-3.5 ${i < r.rating ? 'fill-current' : 'text-gray-300'}`} />
                ))}
              </div>
              {r.createdAt && (
                <span className="text-[10px] text-[#2A211C]/40 font-sans">
                  {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              )}
            </div>
            <p className="text-xs font-sans text-[#2A211C]/80 leading-relaxed">{r.comment}</p>
            {r.photoDataUrl && (
              <img
                src={r.photoDataUrl}
                alt={`Photo from ${r.customerName}'s review`}
                className="w-20 h-24 object-cover rounded-lg border border-[#E5D2BC]/30"
              />
            )}
            <div className="flex items-center gap-1.5 pt-1">
              <UserCircle2 className="w-3.5 h-3.5 text-[#2A211C]/40" />
              <span className="text-[11px] font-sans font-bold text-[#2A211C]/70">{r.customerName}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
