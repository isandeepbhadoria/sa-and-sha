// Real payment-method marks for the footer, replacing the old plain-text
// "VISA" / "MASTERCARD" / etc. pills. Razorpay (the actual payment
// processor) accepts all of these, so the footer should show recognizable
// logos rather than typed labels. Each is a self-contained inline SVG (no
// external image request, nothing that can fail to load) sized to sit on
// its own small white chip, since these marks are designed for a light
// background and don't read correctly sitting directly on a dark one.

function VisaMark() {
  return (
    <svg viewBox="0 0 48 16" className="h-3 w-auto" aria-label="Visa">
      <text
        x="24" y="13" textAnchor="middle"
        fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontStyle="italic"
        fontSize="14" letterSpacing="-0.5" fill="#1434CB"
      >
        VISA
      </text>
    </svg>
  );
}

function MastercardMark() {
  return (
    <svg viewBox="0 0 24 16" className="h-4 w-auto" aria-label="Mastercard">
      <circle cx="9" cy="8" r="7" fill="#EB001B" />
      <circle cx="15" cy="8" r="7" fill="#F79E1B" style={{ mixBlendMode: 'multiply' }} />
    </svg>
  );
}

function AmexMark() {
  return (
    <svg viewBox="0 0 32 20" className="h-4 w-auto" aria-label="American Express">
      <rect width="32" height="20" rx="2.5" fill="#016FD0" />
      <text
        x="16" y="13.5" textAnchor="middle"
        fontFamily="Arial, Helvetica, sans-serif" fontWeight="800"
        fontSize="7.5" letterSpacing="0.3" fill="#FFFFFF"
      >
        AMEX
      </text>
    </svg>
  );
}

function UpiMark() {
  return (
    <svg viewBox="0 0 34 16" className="h-4 w-auto" aria-label="UPI">
      <text
        x="0" y="13" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800"
        fontSize="13" fill="#1F1B16"
      >
        UPI
      </text>
      <path d="M27 4 L32 8 L27 12" stroke="#F58220" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const BADGE_CLASS = 'h-6 px-2.5 rounded bg-white flex items-center justify-center shadow-sm';

export function PaymentBadges() {
  return (
    <div className="flex items-center gap-2 flex-wrap justify-center">
      <div className={BADGE_CLASS}><VisaMark /></div>
      <div className={BADGE_CLASS}><MastercardMark /></div>
      <div className={BADGE_CLASS}><AmexMark /></div>
      <div className={BADGE_CLASS}><UpiMark /></div>
      <span className="px-2 py-1 rounded bg-[#FBF6EE]/10 border border-white/5 font-semibold text-[9px] tracking-widest uppercase">COD</span>
    </div>
  );
}

export default PaymentBadges;
