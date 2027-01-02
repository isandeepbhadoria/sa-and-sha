import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { 
  Lock, 
  Mail, 
  KeyRound, 
  Search,
  Filter,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronLeft,
  CheckCircle2, 
  Truck, 
  X, 
  RefreshCw, 
  AlertTriangle, 
  TrendingUp, 
  ShoppingBag, 
  Users, 
  DollarSign, 
  LogOut, 
  Calendar,
  Phone,
  MapPin,
  Clock,
  ArrowRight,
  Package,
  Plus,
  Trash2,
  Edit,
  Upload,
  Image as ImageIcon,
  ShieldCheck,
  QrCode,
  Smartphone,
  RotateCcw,
  Tag,
  Percent,
  Link2 as LinkIcon,
  Copy,
  Radio,
  Award,
  FileText,
  Sliders,
  IdCard,
  Layers,
  Ruler,
  FolderTree,
  ArrowUp,
  ArrowDown,
  Star
} from 'lucide-react';
import { HomepageMediaAdmin } from '../components/admin/HomepageMediaAdmin';
import { AdminShell } from '../components/admin/AdminShell';
import type { AdminNavSection } from '../components/admin/AdminShell';
import { useShop } from '../context/ShopContext';
import { Product, Promotion } from '../types';
import { AdminCustomersTab } from '../components/AdminCustomersTab';
import { AdminCommunicationTab } from '../components/AdminCommunicationTab';
import { AdminIdentityManagementTab } from '../components/AdminIdentityManagementTab';
import { AdminReturnsTab } from '../components/admin-returns/AdminReturnsTab';
import { TaxMasterAdminTab } from '../components/admin/TaxMasterAdminTab';
import { CategoryMasterAdminTab } from '../components/admin/CategoryMasterAdminTab';
import { SimpleMasterListTab } from '../components/admin/SimpleMasterListTab';
import { ImageCropModal } from '../components/ImageCropModal';
import { RewardsPolicySettings } from '../components/admin/RewardsPolicySettings';
import { BoxdWebhookSettings } from '../components/admin/BoxdWebhookSettings';
import { AdminCreditNotesTab } from '../components/admin/AdminCreditNotesTab';
import { AdminReviewsTab } from '../components/admin/AdminReviewsTab';
import { AdminAppointmentsTab } from '../components/admin/AdminAppointmentsTab';
import {
  CANONICAL_COLLECTIONS,
  CANONICAL_PRODUCT_TYPES,
  CANONICAL_PRODUCT_SUB_TYPES,
  SELECTABLE_TAX_CLASSES,
  getAvailableProductTypesForCollection,
  getAvailableSubTypesForProductType,
  isValidCollectionProductType,
  isValidProductSubTypeForType,
  validateProductTaxonomy
} from '../config/catalogTaxonomy';
import { useCategoryMaster } from '../config/categoryStore';
import { generateSkuCode } from '../utils/skuGenerator';
import {
  auth,
  db,
  storage,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  collection,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  doc,
  arrayUnion,
  writeBatch,
  ref,
  uploadBytes,
  getDownloadURL,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';
import { useSEO } from '../hooks/useSEO';

const ADMIN_EMAIL = 'sales@sa-and-sha.com';

// One pattern/print variant as returned by GET /api/admin/erp/patterns
// (proxying the ERP's own /integrations/inventory/patterns) — see the
// Barcode SKU picker in the product form below.
interface ErpPatternVariant {
  fabricColor: string | null;
  printName: string | null;
  noPrints: boolean;
  baseSku: string;
  sizes: Array<{ size: string; sku: string; available: number }>;
}
interface ErpPattern {
  styleNumber: string;
  productName: string;
  // Customer-facing name from the ERP — this is what gets saved as the
  // product's actual name on this site, never productName (the ERP's own
  // short internal name).
  displayName: string;
  // Source of truth for pricing, set in the ERP's Create Barcode SKU page.
  // Locks Price/Compare-at Price on this site once a pattern is picked, so
  // pricing can never drift from the ERP or the printed barcode label.
  mrp: number | null;
  sellingPrice: number | null;
  variants: ErpPatternVariant[];
}

const isPreviewEnvironment = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host.includes('ais-dev') || host.includes('ais-pre');
};

export const getOrderStatusBadgeClass = (status?: string): string => {
  const s = (status || 'placed').toLowerCase().trim();
  switch (s) {
    case 'paid':
      return 'bg-emerald-100/90 text-emerald-800 border border-emerald-200/60';
    case 'placed':
      return 'bg-blue-100/90 text-blue-800 border border-blue-200/60';
    case 'processing':
      return 'bg-amber-100/90 text-amber-800 border border-amber-200/60';
    case 'dispatched':
    case 'shipped':
      return 'bg-purple-100/90 text-purple-800 border border-purple-200/60';
    case 'delivered':
      return 'bg-teal-100/90 text-teal-800 border border-teal-200/60';
    case 'cancelled':
      return 'bg-rose-100/90 text-rose-800 border border-rose-200/60';
    case 'refund_initiated':
    case 'refund initiated':
      return 'bg-orange-100/90 text-orange-800 border border-orange-200/60';
    case 'refund_completed':
    case 'refund completed':
      return 'bg-indigo-100/90 text-indigo-800 border border-indigo-200/60';
    default:
      return 'bg-stone-100 text-stone-800 border border-stone-200/60';
  }
};

export const AdminPage: React.FC = () => {
  useSEO({
    title: 'Admin Dashboard | Sa and Sha',
    description: 'Sa and Sha internal admin workspace panel to manage inventory, catalog, and orders securely.',
    noindex: true
  });

  const navigate = useNavigate();
  const location = useLocation();
  const routeParams = useParams<{ productId?: string }>();
  const { showToast } = useShop();

  // Category Master — subscribes so the product form's category pickers
  // (below, still reading CANONICAL_COLLECTIONS/CANONICAL_PRODUCT_TYPES from
  // catalogTaxonomy.ts) re-render with the latest admin-edited taxonomy.
  useCategoryMaster();

  // Auth state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    if (isPreviewEnvironment()) {
      return localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
    }
    return false;
  });
  const [authError, setAuthError] = useState('');
  const [adminToken, setAdminToken] = useState<string>('');
  
  // Password Reset state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<'idle' | 'sending' | 'success'>('idle');

  // Tab state
  const [activeTab, setActiveTab] = useState<'orders' | 'products' | 'returns' | 'enquiries' | 'promotions' | 'customers' | 'communications' | 'identity' | 'tax-master' | 'category-master' | 'material-type-master' | 'fit-profile-master' | 'rewards-policy' | 'boxd-webhook' | 'credit-notes' | 'homepage-media' | 'reviews' | 'appointments'>(
    (location.state as { tab?: string } | null)?.tab as any || 'orders'
  );

  // Promotions management state
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [isPromotionsLoading, setIsPromotionsLoading] = useState(false);
  const [promotionsSearch, setPromotionsSearch] = useState('');
  const [promotionsStatusFilter, setPromotionsStatusFilter] = useState('All');
  const [selectedPromo, setSelectedPromo] = useState<Promotion | null>(null);
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [promoForm, setPromoForm] = useState<Partial<Promotion>>({
    code: '',
    discount_type: 'percentage',
    discount_value: 10,
    minimum_order_amount: 0,
    maximum_discount_amount: null,
    starts_at: new Date().toISOString().split('T')[0],
    expires_at: '',
    is_active: true,
    usage_limit: null,
    usage_count: 0,
    per_customer_limit: null,
    applicable_product_ids: [],
    applicable_categories: []
  });
  const [isSavingPromo, setIsSavingPromo] = useState(false);
  const [promoModalError, setPromoModalError] = useState<string | null>(null);

  // Customer Enquiries management state
  const [enquiries, setEnquiries] = useState<any[]>([]);
  const [enquiriesSearch, setEnquiriesSearch] = useState('');
  const [enquiriesStatusFilter, setEnquiriesStatusFilter] = useState('All');
  const [enquiriesTypeFilter, setEnquiriesTypeFilter] = useState('All');
  const [selectedEnquiry, setSelectedEnquiry] = useState<any | null>(null);
  const [isUpdatingEnquiry, setIsUpdatingEnquiry] = useState(false);
  const [enquiryAdminNotes, setEnquiryAdminNotes] = useState('');

  // Returns & Exchanges management state
  const [returnRequests, setReturnRequests] = useState<any[]>([]);
  const [returnsSearch, setReturnsSearch] = useState('');
  const [returnsStatusFilter, setReturnsStatusFilter] = useState('All');
  const [returnsTypeFilter, setReturnsTypeFilter] = useState('All');
  const [selectedReturnReq, setSelectedReturnReq] = useState<any | null>(null);
  const [isUpdatingReturn, setIsUpdatingReturn] = useState(false);
  const [adminNotesInput, setAdminNotesInput] = useState('');

  // Dashboard state
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Authoritative Status & Dispatch Modal State
  const [statusUpdateModal, setStatusUpdateModal] = useState<{
    isOpen: boolean;
    order: any;
    targetStatus: string;
  } | null>(null);

  const [dispatchForm, setDispatchForm] = useState({
    courier_name: '',
    tracking_number: '',
    tracking_url: '',
    dispatch_date: new Date().toISOString().split('T')[0],
    estimated_delivery_date: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
    adminNotes: ''
  });
  const [boxdWeightGm, setBoxdWeightGm] = useState('500');
  const [boxdFetchingRates, setBoxdFetchingRates] = useState(false);
  const [boxdRates, setBoxdRates] = useState<Array<{
    courierId: number; courierName: string; totalCharges: number; estimatedDeliveryDate: string | null;
  }> | null>(null);
  const [boxdSelectedCourierId, setBoxdSelectedCourierId] = useState<number | null>(null);
  const [boxdShipping, setBoxdShipping] = useState(false);

  const [statusNotesInput, setStatusNotesInput] = useState('');
  const [refundProviderConfirmed, setRefundProviderConfirmed] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [refundNoteInput, setRefundNoteInput] = useState('');
  const [refundReferenceInput, setRefundReferenceInput] = useState('');
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);
  const [retryingEmailStatus, setRetryingEmailStatus] = useState<string | null>(null);

  // Real Razorpay Refund Modal State
  const [razorpayRefundModal, setRazorpayRefundModal] = useState<{
    isOpen: boolean;
    order: any;
    amountInput: string;
    reasonInput: string;
    confirmed: boolean;
    isSubmitting: boolean;
  } | null>(null);

  const handleOpenRazorpayRefundModal = (order: any) => {
    const grandTotal = Number(order.grand_total) || 0;
    const refunds = Array.isArray(order.refunds) ? order.refunds : [];
    const prevRefunds = refunds.filter((r: any) => r.status !== 'failed').reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0);
    const maxRefundable = Math.max(0, Math.round((grandTotal - prevRefunds) * 100) / 100);

    setRazorpayRefundModal({
      isOpen: true,
      order,
      amountInput: String(maxRefundable),
      reasonInput: '',
      confirmed: false,
      isSubmitting: false
    });
  };

  const handleExecuteRazorpayRefund = async () => {
    if (!razorpayRefundModal) return;
    const { order, amountInput, reasonInput, confirmed } = razorpayRefundModal;
    
    const amt = Number(amountInput);
    if (isNaN(amt) || amt <= 0) {
      showToast('A valid refund amount greater than ₹0 is required.', 'error');
      return;
    }

    if (!confirmed) {
      showToast('You must confirm that you understand this will initiate a real Razorpay refund.', 'error');
      return;
    }

    setRazorpayRefundModal((prev) => prev ? { ...prev, isSubmitting: true } : null);

    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const orderKey = order.id || order.order_id;
      const res = await fetch(`/api/admin/orders/${orderKey}/refund`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amount: amt,
          reason: reasonInput.trim(),
          confirm_razorpay: true
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Razorpay refund successfully initiated!');
        setRazorpayRefundModal(null);
        await loadOrders();
        if (selectedOrder && (selectedOrder.order_id === order.order_id || selectedOrder.id === order.id)) {
          setSelectedOrder(data.order || {
            ...selectedOrder,
            refund_total: data.refund_total,
            refundable_balance: data.refundable_balance,
            refund_status: data.refund_status,
            refunds: data.order?.refunds || [...(selectedOrder.refunds || []), data.refund]
          });
        }
      } else {
        showToast(data.error || 'Failed to process Razorpay refund.', 'error');
      }
    } catch (err: any) {
      console.error('Error executing Razorpay refund:', err);
      showToast('Network error processing Razorpay refund.', 'error');
    } finally {
      setRazorpayRefundModal((prev) => prev ? { ...prev, isSubmitting: false } : null);
    }
  };

  const handleReconcileRefund = async (order: any) => {
    if (!order) return;
    const orderKey = order.order_id || order.id;
    try {
      showToast('Reconciling refund status with Razorpay...', 'info');
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch(`/api/admin/orders/${orderKey}/reconcile-refund`, {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'Refund reconciled successfully!');
        await loadOrders();
        if (selectedOrder && (selectedOrder.order_id === order.order_id || selectedOrder.id === order.id)) {
          setSelectedOrder(data.order || selectedOrder);
        }
      } else {
        showToast(data.error || 'Failed to reconcile refund with Razorpay.', 'error');
      }
    } catch (err) {
      console.error('Error reconciling refund:', err);
      showToast('Network error during reconciliation.', 'error');
    }
  };

  const getFinancialRefundStatusBadge = (refundStatusRaw: string) => {
    const st = (refundStatusRaw || 'no_refund').toLowerCase();
    switch (st) {
      case 'refund_completed':
        return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
      case 'partially_refunded':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      case 'refund_pending':
        return 'bg-purple-50 text-purple-800 border border-purple-200';
      case 'refund_failed':
        return 'bg-red-50 text-red-800 border border-red-200';
      default:
        return 'bg-stone-100 text-stone-600 border border-stone-200';
    }
  };

  // Product management state
  const { allProducts, refreshProducts, isProductsLoaded } = useShop();
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('All');
  // 'list' = the flat searchable/sortable table; 'styles' = the Pattern
  // Browser (ERP styles grid), browsable directly instead of only from
  // inside Create Brand-New Product.
  const [productCatalogView, setProductCatalogView] = useState<'list' | 'styles'>('list');
  const [productSort, setProductSort] = useState<'newest' | 'oldest' | 'styleNumber' | 'name' | 'priceLow' | 'priceHigh'>('newest');
  const [syncingPrices, setSyncingPrices] = useState(false);
  const hasAutoSyncedPrices = useRef(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Form Fields
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formPreviousSlugs, setFormPreviousSlugs] = useState<string[]>([]);
  const [formCollection, setFormCollection] = useState<string>('');
  const [formProductType, setFormProductType] = useState<string>('');
  const [formProductSubType, setFormProductSubType] = useState<string>('');
  // The old separate "Storefront Category/Sub-Category (Legacy)" picker is
  // gone — Product Type IS the storefront category now, there's no second
  // choice to make. Falls back to the product's existing stored category
  // only so that editing an old product whose Product Type was never
  // backfilled doesn't blank out fields (Collar/Sleeve, trouser sizing)
  // that still key off it; every brand-new product always has Product
  // Type set (it's a required field), so this fallback never applies there.
  const effectiveLegacyCategory = formProductType || editingProduct?.category || '';
  const [formMaterialType, setFormMaterialType] = useState<string>('');
  const [formTaxClass, setFormTaxClass] = useState<string>('');
  const [formWeightGm, setFormWeightGm] = useState<string>('');
  // Sourced from the Material Type Master / Fit Profile Master admin
  // screens (see SimpleMasterListTab) instead of a hardcoded list, so
  // adding a new material/fit doesn't need a code change.
  const [availableMaterialTypes, setAvailableMaterialTypes] = useState<Array<{ id: string; name: string }>>([]);
  const [availableFitProfiles, setAvailableFitProfiles] = useState<Array<{ id: string; name: string }>>([]);
  const [formSku, setFormSku] = useState('');
  // The factory's shared Pattern/Style Number — required for this
  // product's sizes to become real, orderable ERP stock (see
  // syncProductWithErp below).
  const [formStyleNumber, setFormStyleNumber] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formCompareAtPrice, setFormCompareAtPrice] = useState('');
  const [formFabric, setFormFabric] = useState('');
  const [formFit, setFormFit] = useState<string>('Regular');
  // formColor now holds the Print/Pattern name (e.g. "Pink Checks") — the
  // "Color Name" label was ambiguous with the separate formFabricColor
  // below (e.g. "White"), which is a real, distinct dimension the factory
  // tracks. Both feed the SKU and the ERP's variant identifier together.
  const [formColor, setFormColor] = useState('');
  const [formColorHex, setFormColorHex] = useState('');
  const [formFabricColor, setFormFabricColor] = useState('');
  const [formNoPrints, setFormNoPrints] = useState(false);
  const [formSizes, setFormSizes] = useState<string[]>([]);
  // Free-size garments (one cut fits two standard sizes, e.g. "S/M") use a
  // separate combo-size list instead of the regular S/M/L/... checklist —
  // see the FREE_SIZE_OPTIONS constant and the Available Sizes section.
  const [formFreeSize, setFormFreeSize] = useState(false);
  const [formCollar, setFormCollar] = useState<string>('Spread');
  const [formSleeve, setFormSleeve] = useState<string>('Full Sleeve');
  const [formDressLength, setFormDressLength] = useState<string>('');
  const [formJacketLength, setFormJacketLength] = useState<string>('');
  const [formPattern, setFormPattern] = useState<'Solid' | 'Striped' | 'Printed' | 'Checked'>('Solid');
  // One ordered list for this variant's media — an already-uploaded image
  // (its Storage/CDN URL) or a pending local file not yet uploaded — so the
  // admin can move either kind to any position (including interleaved with
  // each other) with one set of Up/Down controls, instead of two separate,
  // independently-ordered lists that always saved uploaded-first regardless
  // of where a newly added photo should actually go. See moveMediaSlot /
  // removeMediaSlot and the save step that walks this list in order.
  type MediaSlot = { id: string; kind: 'uploaded'; url: string } | { id: string; kind: 'pending'; file: File };
  const [formMediaSlots, setFormMediaSlots] = useState<MediaSlot[]>([]);
  const [formDescription, setFormDescription] = useState('');
  const [formDetails, setFormDetails] = useState('');
  const [formCareInstructions, setFormCareInstructions] = useState('');
  const [formStatus, setFormStatus] = useState<'draft' | 'published'>('published');
  // Drives the product's bestseller/newArrival booleans as a single
  // mutually-exclusive choice (a product can't be both at once from this
  // control) - see the Homepage Badge toggle next to Catalog Visibility
  // Status below.
  const [formHomepageBadge, setFormHomepageBadge] = useState<'bestseller' | 'new-arrival' | 'clearance-sale' | 'none'>('new-arrival');
  const [formStock, setFormStock] = useState<Record<string, number>>({});

  // File drag-and-drop state
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Barcode SKU / Pattern picker (see the ERP's Inventory → Create Barcode
  // SKU) — the ERP is now the source of truth for Style Number/Fabric
  // Color/Print Name/Sizes/SKU on a brand-new product; this form no longer
  // generates its own. isPatternLocked flips true the moment a variant is
  // picked, disabling those fields and skipping this product's own
  // generateSkuCode/registerStyleArticle calls in favor of the SKUs the
  // ERP already minted. Editing an existing product that already has
  // erpSkuBySize keeps the same fields locked (see fieldsLocked below) —
  // any correction happens in the ERP, not here.
  const [isPatternLocked, setIsPatternLocked] = useState(false);
  const [pickedErpSkuBySize, setPickedErpSkuBySize] = useState<Record<string, string>>({});
  // The full picked pattern (not just the fields it filled in) — lets the
  // "Change" link below go back to this pattern's own variant list rather
  // than the top of the pattern browser.
  const [pickedPattern, setPickedPattern] = useState<ErpPattern | null>(null);
  // Pattern Browser — every pattern/variant the ERP knows for this brand
  // (see the GET /api/admin/erp/patterns call below), fetched once and
  // browsed/filtered client-side instead of searched by Style Number one
  // keystroke at a time. This is also how the admin finds out which of a
  // pattern's variants are already live on the site vs not (see
  // liveProductByVariantKey below) and makes a not-live one live, or an
  // already-live one not — new print variants only ever come from the
  // ERP's own Create Barcode SKU page; the website no longer creates them.
  // null = not fetched yet; [] = fetched, brand has no patterns at all.
  const [patternBrowserList, setPatternBrowserList] = useState<ErpPattern[] | null>(null);
  const [patternBrowserLoading, setPatternBrowserLoading] = useState(false);
  const [patternBrowserError, setPatternBrowserError] = useState('');
  const [patternBrowserFilter, setPatternBrowserFilter] = useState('');
  // Which pattern's variant list is currently open — null shows the grid
  // of every Style Number instead.
  const [selectedBrowsePattern, setSelectedBrowsePattern] = useState<ErpPattern | null>(null);
  // Live "Uploading X/Y images" feedback during a save with many photos —
  // null when no upload is in progress.
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  // Per-print ERP sync outcome after a save, shown so a silent sync
  // failure (stock tracking never registered for that variant) can't go
  // unnoticed — see the modal rendered near the bottom of this component.
  const [syncResults, setSyncResults] = useState<Array<{ docId: string; label: string; status: 'pending' | 'success' | 'error'; error?: string }>>([]);
  const [showSyncResults, setShowSyncResults] = useState(false);

  // Check login state on mount via Firebase Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const isPreview = isPreviewEnvironment();
      if (isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true') {
        setIsLoggedIn(true);
        return;
      }
      if (user && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        setIsLoggedIn(true);
        localStorage.setItem('kora_admin_logged_in', 'true');
      } else {
        setIsLoggedIn(false);
        localStorage.removeItem('kora_admin_logged_in');
        localStorage.removeItem('kora_admin_bypass_logged_in');
      }
    });
    return unsubscribe;
  }, []);

  // Auto-generates SKU Code for a brand-new product as Product Type/Pattern
  // Style Number/Fabric Color/Print Name are filled in — never for an
  // existing one being edited, since its SKU is already frozen into past
  // invoices/credit notes (see skuGenerator.ts), and never once a Barcode
  // SKU has been picked from the ERP (isPatternLocked) — that SKU is what
  // this product actually saves under, and this effect would otherwise
  // silently overwrite it whenever a taxonomy field changes. Keyed off
  // Product Type (Normalized Taxonomy), not the legacy "category" field.
  useEffect(() => {
    if (editingProduct || isPatternLocked) return;
    setFormSku(generateSkuCode(formProductType, formStyleNumber, formFabricColor, formColor, formNoPrints));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProduct, isPatternLocked, formProductType, formStyleNumber, formFabricColor, formColor, formNoPrints]);

  // Every SKU already in use by another product (excluding the one being
  // edited, if any) — used to warn/block before a newly generated SKU
  // (primary print or an additional print row) collides with one that
  // already exists.
  const usedSkuSet = useMemo(() => {
    const set = new Set<string>();
    allProducts.forEach(p => {
      if (editingProduct && p.id === editingProduct.id) return;
      if (p.sku) set.add(p.sku.trim().toUpperCase());
    });
    return set;
  }, [allProducts, editingProduct]);

  const isSkuDuplicate = (key: string): boolean => {
    if (!key) return false;
    return usedSkuSet.has(key);
  };

  // Every known ERP variant, keyed by Style Number + Fabric Color + Print
  // Name/Solid, mapped to the live Firestore product for it if one exists
  // — lets the Pattern Browser below show each variant as live/not-live
  // without a separate query per variant.
  const variantIdentityKey = (fabricColor: string, printName: string, noPrints: boolean) =>
    `${fabricColor.trim().toLowerCase()}||${noPrints ? '' : printName.trim().toLowerCase()}||${noPrints}`;
  const productVariantKey = (styleNumber: string, fabricColor: string, printName: string, noPrints: boolean) =>
    `${styleNumber.trim().toUpperCase()}||${variantIdentityKey(fabricColor, printName, noPrints)}`;
  const liveProductByVariantKey = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of allProducts) {
      if (!p.styleNumber) continue;
      map.set(productVariantKey(p.styleNumber, p.fabricColor || '', p.color || '', !!p.noPrints), p);
    }
    return map;
  }, [allProducts]);

  // Fetch orders, return requests, customer enquiries, and promotions when logged in
  useEffect(() => {
    if (isLoggedIn) {
      getAdminAuthToken().then(t => {
        if (t) setAdminToken(t);
      });
      loadOrders();
      loadReturnRequests();
      loadEnquiries();
      loadPromotions();
      loadMaterialTypesAndFitProfiles();
    }
  }, [isLoggedIn]);

  const loadMaterialTypesAndFitProfiles = async () => {
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { Authorization: `Bearer ${token || ''}` };
      const [materialRes, fitRes] = await Promise.all([
        fetch('/api/admin/material-types', { headers }),
        fetch('/api/admin/fit-profiles', { headers })
      ]);
      const materialData = await materialRes.json();
      const fitData = await fitRes.json();
      if (materialData.success) setAvailableMaterialTypes(materialData.items || []);
      if (fitData.success) setAvailableFitProfiles(fitData.items || []);
    } catch (err) {
      console.warn('Failed to load Material Type / Fit Profile masters:', err);
    }
  };

  const loadPromotions = async () => {
    setIsPromotionsLoading(true);
    try {
      let token = await getAdminAuthToken();
      let headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      let res = await fetch('/api/admin/promotions', { headers });
      if (res.status === 401) {
        token = await getAdminAuthToken(true);
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          res = await fetch('/api/admin/promotions', { headers });
        }
      }

      const data = await res.json();
      if (res.ok && data.success) {
        setPromotions(data.promotions || []);
      } else {
        console.warn('Failed to load promotions:', data.error);
        if (res.status === 401) {
          showToast('Your admin session has expired. Please log in again.', 'error');
        }
      }
    } catch (err) {
      console.warn('Error loading promotions:', err);
    } finally {
      setIsPromotionsLoading(false);
    }
  };

  const handleOpenPromoModal = (promo?: Promotion) => {
    if (promo) {
      setSelectedPromo(promo);
      setPromoForm({
        code: promo.code,
        discount_type: promo.discount_type,
        discount_value: promo.discount_value,
        minimum_order_amount: promo.minimum_order_amount,
        maximum_discount_amount: promo.maximum_discount_amount,
        starts_at: promo.starts_at ? new Date(promo.starts_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        expires_at: promo.expires_at ? new Date(promo.expires_at).toISOString().split('T')[0] : '',
        is_active: promo.is_active,
        usage_limit: promo.usage_limit,
        per_customer_limit: promo.per_customer_limit,
        applicable_product_ids: promo.applicable_product_ids || [],
        applicable_categories: promo.applicable_categories || []
      });
    } else {
      setSelectedPromo(null);
      setPromoForm({
        code: '',
        discount_type: 'percentage',
        discount_value: 10,
        minimum_order_amount: 0,
        maximum_discount_amount: null,
        starts_at: new Date().toISOString().split('T')[0],
        expires_at: '',
        is_active: true,
        usage_limit: null,
        usage_count: 0,
        per_customer_limit: null,
        applicable_product_ids: [],
        applicable_categories: []
      });
    }
    setPromoModalError(null);
    setIsPromoModalOpen(true);
  };

  const handleSavePromotion = async () => {
    setPromoModalError(null);
    if (!promoForm.code || !promoForm.code.trim()) {
      setPromoModalError('Promo code is required.');
      return;
    }

    if (promoForm.discount_value === undefined || Number(promoForm.discount_value) <= 0) {
      setPromoModalError('Discount value must be greater than zero.');
      return;
    }

    if (promoForm.discount_type === 'percentage' && Number(promoForm.discount_value) > 100) {
      setPromoModalError('Percentage discount value cannot exceed 100%.');
      return;
    }

    setIsSavingPromo(true);
    try {
      const payload = {
        code: promoForm.code.trim().toUpperCase(),
        discount_type: promoForm.discount_type || 'percentage',
        discount_value: Number(promoForm.discount_value),
        minimum_order_amount: Number(promoForm.minimum_order_amount) || 0,
        maximum_discount_amount: promoForm.maximum_discount_amount !== null && promoForm.maximum_discount_amount !== undefined && String(promoForm.maximum_discount_amount) !== '' ? Number(promoForm.maximum_discount_amount) : null,
        starts_at: promoForm.starts_at ? new Date(promoForm.starts_at).toISOString() : new Date().toISOString(),
        expires_at: promoForm.expires_at ? new Date(promoForm.expires_at).toISOString() : null,
        is_active: promoForm.is_active ?? true,
        usage_limit: promoForm.usage_limit !== null && promoForm.usage_limit !== undefined && String(promoForm.usage_limit) !== '' ? Number(promoForm.usage_limit) : null,
        per_customer_limit: promoForm.per_customer_limit !== null && promoForm.per_customer_limit !== undefined && String(promoForm.per_customer_limit) !== '' ? Number(promoForm.per_customer_limit) : null,
        applicable_product_ids: promoForm.applicable_product_ids || [],
        applicable_categories: promoForm.applicable_categories || []
      };

      let url = '/api/admin/promotions';
      let method = 'POST';

      if (selectedPromo?.id) {
        url = `/api/admin/promotions/${selectedPromo.id}`;
        method = 'PATCH';
      }

      let token = await getAdminAuthToken();
      if (!token) {
        setPromoModalError('Your admin session has expired. Please log in again.');
        setIsSavingPromo(false);
        return;
      }

      let headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      };

      let res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(payload)
      });

      if (res.status === 401) {
        token = await getAdminAuthToken(true);
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          res = await fetch(url, {
            method,
            headers,
            body: JSON.stringify(payload)
          });
        }
      }

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(selectedPromo ? `Promo code "${payload.code}" updated!` : `Promo code "${payload.code}" created!`);
        setIsPromoModalOpen(false);
        setSelectedPromo(null);
        await loadPromotions();
      } else {
        if (res.status === 401) {
          setPromoModalError('Your admin session has expired. Please log in again.');
        } else {
          setPromoModalError(data.error || 'Failed to save promotion.');
        }
      }
    } catch (err: any) {
      console.error('Error saving promotion:', err);
      setPromoModalError(err.message || 'Error saving promotion.');
    } finally {
      setIsSavingPromo(false);
    }
  };

  const handleDeletePromotion = async (id: string, code: string) => {
    if (!window.confirm(`Are you sure you want to delete promo code "${code}"?`)) return;

    try {
      let token = await getAdminAuthToken();
      if (!token) {
        showToast('Your admin session has expired. Please log in again.', 'error');
        return;
      }

      let headers: Record<string, string> = {
        'Authorization': `Bearer ${token}`
      };

      let res = await fetch(`/api/admin/promotions/${id}`, {
        method: 'DELETE',
        headers
      });

      if (res.status === 401) {
        token = await getAdminAuthToken(true);
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          res = await fetch(`/api/admin/promotions/${id}`, {
            method: 'DELETE',
            headers
          });
        }
      }

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Promo code "${code}" deleted.`);
        await loadPromotions();
      } else {
        if (res.status === 401) {
          showToast('Your admin session has expired. Please log in again.', 'error');
        } else {
          showToast(data.error || 'Failed to delete promo code.', 'error');
        }
      }
    } catch (err) {
      console.error('Error deleting promotion:', err);
      showToast('Error deleting promotion.', 'error');
    }
  };

  const handleTogglePromoStatus = async (promo: Promotion) => {
    try {
      let token = await getAdminAuthToken();
      if (!token) {
        showToast('Your admin session has expired. Please log in again.', 'error');
        return;
      }

      let headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      };

      let res = await fetch(`/api/admin/promotions/${promo.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ is_active: !promo.is_active })
      });

      if (res.status === 401) {
        token = await getAdminAuthToken(true);
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
          res = await fetch(`/api/admin/promotions/${promo.id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ is_active: !promo.is_active })
          });
        }
      }

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Promo code "${promo.code}" ${!promo.is_active ? 'activated' : 'deactivated'}.`);
        await loadPromotions();
      } else {
        if (res.status === 401) {
          showToast('Your admin session has expired. Please log in again.', 'error');
        } else {
          showToast(data.error || 'Failed to update promo status.', 'error');
        }
      }
    } catch (err) {
      console.error('Error toggling promo status:', err);
      showToast('Error updating promo status.', 'error');
    }
  };

  const loadEnquiries = async () => {
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/enquiries', { headers });
      const data = await res.json();
      if (data.success) {
        setEnquiries(data.enquiries || []);
      }
    } catch (err) {
      console.warn('Failed to load customer enquiries for admin:', err);
    }
  };

  const handleUpdateEnquiryStatus = async (enquiryId: string, newStatus: string) => {
    setIsUpdatingEnquiry(true);
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/admin/enquiries/${enquiryId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: newStatus,
          adminNotes: enquiryAdminNotes
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Enquiry ${enquiryId} updated successfully.`);
        loadEnquiries();
        setSelectedEnquiry(data.enquiry);
      } else {
        showToast(data.error || 'Failed to update enquiry.');
      }
    } catch (err) {
      showToast('Error updating enquiry status.');
    } finally {
      setIsUpdatingEnquiry(false);
    }
  };

  const loadReturnRequests = async () => {
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/returns', { headers });
      const data = await res.json();
      if (data.success) {
        setReturnRequests(data.requests || []);
      }
    } catch (err) {
      console.warn('Failed to load return requests for admin:', err);
    }
  };

  const handleUpdateReturnStatus = async (newStatus: string) => {
    if (!selectedReturnReq) return;
    setIsUpdatingReturn(true);

    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/returns', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          requestId: selectedReturnReq.request_id,
          status: newStatus,
          adminNotes: adminNotesInput
        })
      });

      const data = await res.json();
      if (data.success) {
        setSelectedReturnReq(data.request);
        loadReturnRequests();
        alert(`Request status updated to ${newStatus}`);
      } else {
        alert(data.error || 'Failed to update request.');
      }
    } catch (err) {
      alert('Network error while updating status.');
    } finally {
      setIsUpdatingReturn(false);
    }
  };

  const getAdminAuthToken = async (forceRefresh = false): Promise<string | null> => {
    if (auth.currentUser) {
      try {
        return await auth.currentUser.getIdToken(forceRefresh);
      } catch (err) {
        console.warn('Could not retrieve Firebase Auth ID token:', err);
      }
    }
    return null;
  };

  const loadOrders = async () => {
    setIsLoading(true);

    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch('/api/admin/orders', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          setOrders(data.orders);
          setIsLoading(false);
          return;
        }
      }
      console.error('Failed to fetch orders from Admin API:', res.statusText);
      showToast('Unable to load live orders. Please refresh and try again.', 'error');
      setOrders([]);
    } catch (apiErr) {
      console.error('API fetch orders failed:', apiErr);
      showToast('Unable to load live orders. Please refresh and try again.', 'error');
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setIsLoading(true);

    const targetEmail = email.trim().toLowerCase();

    // 1. Enforce strict email restriction
    if (targetEmail !== ADMIN_EMAIL.toLowerCase()) {
      setAuthError('Unauthorized admin email. Access denied. Only sales@sa-and-sha.com can access the admin portal.');
      showToast('Unauthorized admin email. Access denied.', 'error');
      setIsLoading(false);
      return;
    }

    // 2. Validate 6-digit TOTP format
    const cleanTotp = totpCode.trim();
    if (!cleanTotp || cleanTotp.length !== 6 || !/^\d{6}$/.test(cleanTotp)) {
      setAuthError('Please enter a valid 6-digit Google Authenticator code.');
      showToast('6-digit Authenticator code required.', 'error');
      setIsLoading(false);
      return;
    }

    // 3. Step A: Firebase Authentication
    let firebaseUser: any = null;
    const isPreview = isPreviewEnvironment();

    try {
      const userCred = await signInWithEmailAndPassword(auth, targetEmail, password);
      firebaseUser = userCred.user;
    } catch (err: any) {
      if (isPreview && err.code === 'auth/user-not-found') {
        try {
          const newCred = await createUserWithEmailAndPassword(auth, targetEmail, password);
          firebaseUser = newCred.user;
        } catch (createErr) {
          console.warn('Silent Firebase registration warning in preview:', createErr);
        }
      }
      if (!firebaseUser) {
        console.error('Firebase Auth failure:', err);
        setIsLoggedIn(false);
        localStorage.removeItem('kora_admin_logged_in');
        localStorage.removeItem('kora_admin_bypass_logged_in');
        setAuthError('Incorrect admin password or Firebase authentication failed.');
        showToast('Authentication failed. Access denied.', 'error');
        setIsLoading(false);
        return;
      }
    }

    if (!firebaseUser || firebaseUser.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await signOut(auth);
      setIsLoggedIn(false);
      localStorage.removeItem('kora_admin_logged_in');
      localStorage.removeItem('kora_admin_bypass_logged_in');
      setAuthError('Unauthorized admin email. Access denied.');
      showToast('Unauthorized admin account.', 'error');
      setIsLoading(false);
      return;
    }

    // 4. Step B: Server-Side TOTP Verification via POST /api/admin/verify-totp
    try {
      const totpRes = await fetch('/api/admin/verify-totp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleanTotp })
      });

      const totpData = await totpRes.json();

      if (!totpRes.ok || !totpData.success) {
        await signOut(auth);
        setIsLoggedIn(false);
        localStorage.removeItem('kora_admin_logged_in');
        localStorage.removeItem('kora_admin_bypass_logged_in');
        const errMsg = totpData.error || 'Invalid 6-digit Authenticator verification code. Access denied.';
        setAuthError(errMsg);
        showToast(errMsg, 'error');
        setIsLoading(false);
        return;
      }

      // Success: Both Firebase Auth and Server TOTP verification passed
      setIsLoggedIn(true);
      localStorage.setItem('kora_admin_logged_in', 'true');
      showToast('Welcome back, Admin! Firebase Password & Server TOTP authorized.');
    } catch (err: any) {
      console.error('Error contacting TOTP verification server:', err);
      await signOut(auth);
      setIsLoggedIn(false);
      localStorage.removeItem('kora_admin_logged_in');
      localStorage.removeItem('kora_admin_bypass_logged_in');
      setAuthError('TOTP verification service unavailable. Access denied.');
      showToast('Verification service unavailable.', 'error');
    }

    setIsLoading(false);
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('kora_admin_bypass_logged_in');
      localStorage.removeItem('kora_admin_logged_in');
      await signOut(auth);
      setIsLoggedIn(false);
      showToast('Logged out of Admin Portal.');
    } catch (err) {
      console.error('Error signing out:', err);
      setIsLoggedIn(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = forgotEmail.trim().toLowerCase();
    if (targetEmail !== ADMIN_EMAIL.toLowerCase()) {
      showToast('Email address not registered as Admin.', 'error');
      return;
    }

    setForgotStatus('sending');
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setForgotStatus('success');
      showToast('Password reset link sent successfully.');
    } catch (err: any) {
      console.error('Error sending reset email:', err);
      setForgotStatus('success');
      showToast('Password reset link sent successfully.');
    }
  };

  const handleOpenStatusModal = (order: any, newStatus: string) => {
    const cleanStatus = newStatus.toLowerCase();
    if (order.status?.toLowerCase() === cleanStatus) {
      showToast(`Order is already in '${cleanStatus}' status.`);
      return;
    }

    const isRazorpay = (order.payment_method || '').toString().toLowerCase() === 'razorpay' || !!order.payment_id;
    if (isRazorpay && (cleanStatus === 'refund_initiated' || cleanStatus === 'refund_completed')) {
      showToast('Razorpay prepaid orders must be refunded using "Initiate Razorpay Refund". Completion is automated via Webhook.', 'error');
      return;
    }

    if (cleanStatus === 'dispatched') {
      setDispatchForm({
        courier_name: order.courier_name || order.courier || '',
        tracking_number: order.tracking_number || '',
        tracking_url: order.tracking_url || '',
        dispatch_date: order.dispatch_date || new Date().toISOString().split('T')[0],
        estimated_delivery_date: order.estimated_delivery_date || order.estimated_delivery || new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
        adminNotes: ''
      });
    }

    if (cleanStatus === 'refund_initiated') {
      setRefundProviderConfirmed(false);
      setRefundAmountInput(order.grand_total ? String(order.grand_total) : '');
      setRefundNoteInput('');
    } else if (cleanStatus === 'refund_completed') {
      setRefundReferenceInput('');
      setRefundAmountInput(order.refund_amount ? String(order.refund_amount) : (order.grand_total ? String(order.grand_total) : ''));
    }

    setStatusNotesInput('');
    setStatusUpdateModal({
      isOpen: true,
      order,
      targetStatus: cleanStatus
    });
  };

  const handleExecuteStatusUpdate = async () => {
    if (!statusUpdateModal) return;
    const { order, targetStatus } = statusUpdateModal;
    setIsSubmittingStatus(true);

    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const body: any = {
        status: targetStatus,
        adminNotes: statusNotesInput.trim()
      };

      if (targetStatus === 'dispatched') {
        if (!dispatchForm.courier_name.trim()) {
          showToast('Courier name is required for dispatch.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        if (!dispatchForm.tracking_number.trim()) {
          showToast('Tracking number / AWB is required for dispatch.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        if (!dispatchForm.tracking_url.trim() || !dispatchForm.tracking_url.startsWith('https://')) {
          showToast('A valid HTTPS tracking URL is required.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        if (!dispatchForm.dispatch_date || !dispatchForm.estimated_delivery_date) {
          showToast('Valid dispatch and estimated delivery dates are required.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        if (new Date(dispatchForm.estimated_delivery_date) < new Date(dispatchForm.dispatch_date)) {
          showToast('Estimated delivery date cannot be before dispatch date.', 'error');
          setIsSubmittingStatus(false);
          return;
        }

        body.courier_name = dispatchForm.courier_name.trim();
        body.tracking_number = dispatchForm.tracking_number.trim();
        body.tracking_url = dispatchForm.tracking_url.trim();
        body.dispatch_date = dispatchForm.dispatch_date.trim();
        body.estimated_delivery_date = dispatchForm.estimated_delivery_date.trim();
        if (dispatchForm.adminNotes.trim()) {
          body.adminNotes = dispatchForm.adminNotes.trim();
        }
      }

      if (targetStatus === 'refund_initiated') {
        if (!refundProviderConfirmed) {
          showToast('You must confirm that you have initiated this refund through Razorpay/payment provider.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        const amt = Number(refundAmountInput);
        if (isNaN(amt) || amt <= 0) {
          showToast('A valid refund amount (> 0) is required.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        body.refund_provider_confirmed = true;
        body.refund_amount = amt;
        body.refund_note = refundNoteInput.trim();
      }

      if (targetStatus === 'refund_completed') {
        if (!refundReferenceInput.trim()) {
          showToast('Refund reference / transaction ID is required.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        const amt = Number(refundAmountInput);
        if (isNaN(amt) || amt <= 0) {
          showToast('A valid refund amount (> 0) is required.', 'error');
          setIsSubmittingStatus(false);
          return;
        }
        body.refund_reference = refundReferenceInput.trim();
        body.refund_amount = amt;
      }

      const orderKey = order.id || order.order_id;
      const res = await fetch(`/api/admin/orders/${orderKey}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const emailInfo = data.emailResult?.alreadySent
          ? '(Email was previously sent)'
          : data.emailResult?.success
          ? '(Transactional email sent via SMTP)'
          : data.emailResult?.error
          ? `(Email error: ${data.emailResult.error})`
          : '';
        showToast(`Order status updated to '${targetStatus}'. ${emailInfo}`);
        setStatusUpdateModal(null);
        await loadOrders();
        if (selectedOrder && (selectedOrder.order_id === order.order_id || selectedOrder.id === order.id)) {
          setSelectedOrder(data.order);
        }
      } else {
        showToast(data.error || 'Failed to update order status.', 'error');
      }
    } catch (err: any) {
      console.error('Error in status update API call:', err);
      showToast('Network error updating order status.', 'error');
    } finally {
      setIsSubmittingStatus(false);
    }
  };

  // Fetches live Boxd Logistics courier rate options for this order's
  // actual parcel weight — the admin picks one, then confirms with
  // handleShipWithBoxd below. Doesn't book anything yet.
  const handleFetchBoxdRates = async () => {
    if (!statusUpdateModal) return;
    const weightGm = Number(boxdWeightGm);
    if (!weightGm || weightGm <= 0) {
      showToast('Enter a valid shipment weight in grams.', 'error');
      return;
    }

    setBoxdFetchingRates(true);
    setBoxdRates(null);
    setBoxdSelectedCourierId(null);
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const orderKey = statusUpdateModal.order.id || statusUpdateModal.order.order_id;
      const res = await fetch(`/api/admin/orders/${orderKey}/boxd/rates?weightGm=${weightGm}`, { headers });
      const data = await res.json();
      if (res.ok && data.success) {
        setBoxdRates(data.rates || []);
        if (!data.rates || data.rates.length === 0) {
          showToast('No couriers available from Boxd for this pincode/weight.', 'error');
        }
      } else {
        showToast(data.error || 'Failed to fetch Boxd shipping rates.', 'error');
      }
    } catch (err: any) {
      console.error('Error fetching Boxd rates:', err);
      showToast('Network error fetching Boxd shipping rates.', 'error');
    } finally {
      setBoxdFetchingRates(false);
    }
  };

  // Books the shipment with whichever courier the admin picked from the
  // rate list and fills the manual courier fields from the result — same
  // pattern as the old Blue Dart AWB handler, admin can still review/edit
  // before confirming dispatch.
  const handleShipWithBoxd = async () => {
    if (!statusUpdateModal || !boxdSelectedCourierId) return;

    setBoxdShipping(true);
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const orderKey = statusUpdateModal.order.id || statusUpdateModal.order.order_id;
      const res = await fetch(`/api/admin/orders/${orderKey}/boxd/ship`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courierId: boxdSelectedCourierId })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setDispatchForm({
          ...dispatchForm,
          courier_name: data.courierName,
          tracking_number: data.awb,
          tracking_url: data.trackingUrl
        });
        showToast(`Boxd AWB ${data.awb} booked with ${data.courierName}.`);
      } else {
        showToast(data.error || 'Failed to book the Boxd shipment.', 'error');
      }
    } catch (err: any) {
      console.error('Error booking Boxd shipment:', err);
      showToast('Network error booking the Boxd shipment.', 'error');
    } finally {
      setBoxdShipping(false);
    }
  };

  // Pulls current MRP/Selling Price for every barcode-linked product from
  // the ERP and updates any listing whose stored price has drifted — see
  // syncPricesFromErp's own comment (erpSync.ts) for why picking a pattern
  // alone doesn't keep prices in sync after the product's already live.
  // silent=true (used for the once-per-session auto-run on opening the
  // Products tab) skips the toast on a no-op result, so it doesn't nag the
  // admin every time they land here with nothing to report.
  const handleSyncPricesFromErp = async (silent = false) => {
    setSyncingPrices(true);
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/admin/erp/sync-prices', { method: 'POST', headers });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.updated > 0) {
          showToast(`Synced pricing from the ERP — ${data.updated} product${data.updated === 1 ? '' : 's'} updated.`);
        } else if (!silent) {
          showToast('Pricing already matches the ERP — nothing to update.');
        }
      } else if (!silent) {
        showToast(data.error || 'Failed to sync prices from the ERP.', 'error');
      }
    } catch (err: any) {
      console.error('Error syncing prices from ERP:', err);
      if (!silent) showToast('Network error syncing prices from the ERP.', 'error');
    } finally {
      setSyncingPrices(false);
    }
  };

  // Runs once per admin session, the first time the Products tab is opened
  // — not on every switch back to it, so it doesn't re-fetch constantly.
  useEffect(() => {
    if (activeTab === 'products' && !hasAutoSyncedPrices.current) {
      hasAutoSyncedPrices.current = true;
      handleSyncPricesFromErp(true);
    }
  }, [activeTab]);

  // One-time-safe repair for products created before the Product Type
  // dropdown existed — see backfillLegacyProductType's own comment
  // (categoryHelpers.ts) for why a product can be fully live and even
  // reachable by direct link/search, yet never show up on its own category
  // page. Only ever fills in a missing productType; never overwrites one
  // that's already set, so this is safe to run as many times as needed.

  const handleRetryEmail = async (orderId: string, eventType: string) => {
    setRetryingEmailStatus(eventType);
    try {
      const token = await getAdminAuthToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/admin/orders/${orderId}/retry-email`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ eventType })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Transactional email re-sent successfully for '${eventType}' event.`);
        await loadOrders();
        if (selectedOrder) {
          setSelectedOrder((prev: any) => ({
            ...prev,
            emailStatus: data.emailStatus
          }));
        }
      } else {
        showToast(data.error || 'Failed to re-send email.', 'error');
      }
    } catch (err) {
      showToast('Error re-sending email.', 'error');
    } finally {
      setRetryingEmailStatus(null);
    }
  };



  // Helper slugify function
  const slugify = (text: string): string => {
    if (!text) return '';
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w\-]+/g, '')
      .replace(/\-\-+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '');
  };

  // Helper to collect all used slugs across static and dynamic products
  const getUsedSlugsSet = (excludeProductId?: string): Set<string> => {
    const used = new Set<string>();
    allProducts.forEach(p => {
      if (excludeProductId && p.id === excludeProductId) return;
      const primarySlug = (p.slug || slugify(p.name)).toLowerCase();
      if (primarySlug) used.add(primarySlug);
      if (Array.isArray(p.previousSlugs)) {
        p.previousSlugs.forEach(prev => {
          if (prev) used.add(prev.toLowerCase());
        });
      }
    });
    return used;
  };

  // ==================== PRODUCT MANAGEMENT OPERATIONS ====================
  const handleCollectionChange = (newCol: string) => {
    setFormCollection(newCol);
    // If currently selected productType is not valid for new collection, reset it
    if (newCol && formProductType && !isValidCollectionProductType(newCol, formProductType)) {
      setFormProductType('');
      setFormProductSubType('');
    }
  };

  const handleProductTypeChange = (newType: string) => {
    setFormProductType(newType);
    // If currently selected subType is not valid for new type, reset it
    if (newType && formProductSubType && !isValidProductSubTypeForType(newType, formProductSubType)) {
      setFormProductSubType('');
    }
  };

  const initProductForm = (product: Product | null = null) => {
    if (product) {
      setEditingProduct(product);
      setFormName(product.name);
      setFormSlug(product.slug || slugify(product.name));
      setFormPreviousSlugs(product.previousSlugs || []);
      setFormCollection(product.collection || '');
      setFormProductType(product.productType || '');
      setFormProductSubType(product.productSubType || '');
      setFormMaterialType(product.materialType || '');
      setFormTaxClass(product.tax_class || '');
      setFormWeightGm(product.weightGm ? String(product.weightGm) : '');
      setFormSku(product.sku || '');
      setFormStyleNumber(product.styleNumber || '');
      setFormPrice(product.price ? String(product.price) : '');
      setFormCompareAtPrice(product.compareAtPrice ? String(product.compareAtPrice) : '');
      setFormFabric(product.fabric || '');
      setFormFit(product.fit || 'Regular');
      setFormColor(product.color || '');
      setFormFabricColor(product.fabricColor || '');
      setFormNoPrints(product.noPrints || false);
      setFormColorHex(product.colorHex || '');
      setFormSizes(product.sizes || []);
      setFormFreeSize((product.sizes || []).some(s => s.includes('/')));
      setFormCollar(product.collar || 'Spread');
      setFormSleeve(product.sleeve || 'Full Sleeve');
      setFormDressLength(product.dressLength || '');
      setFormJacketLength(product.jacketLength || '');
      setFormPattern(product.pattern || 'Solid');
      setFormMediaSlots((product.images || []).map((url, i) => ({ id: `uploaded-${i}-${url}`, kind: 'uploaded', url })));
      setFormDescription(product.description || '');
      setFormDetails((product.details || []).join('\n'));
      setFormCareInstructions((product.careInstructions || []).join('\n'));
      setFormStatus(product.status || 'published');
      setFormHomepageBadge(
        product.bestseller ? 'bestseller' :
        product.newArrival ? 'new-arrival' :
        product.clearanceSale ? 'clearance-sale' : 'none'
      );
      setFormStock(product.stock || {});
      const existingErpSkus = product.erpSkuBySize || {};
      setPickedErpSkuBySize(existingErpSkus);
      setIsPatternLocked(Object.keys(existingErpSkus).length > 0);
    } else {
      setEditingProduct(null);
      setFormName('');
      setFormSlug('');
      setFormPreviousSlugs([]);
      setFormCollection('');
      setFormProductType('');
      setFormProductSubType('');
      setFormMaterialType('');
      setFormTaxClass('');
      setFormSku('');
      setFormStyleNumber('');
      setFormPrice('');
      setFormCompareAtPrice('');
      setFormFabric('');
      setFormFit('Regular');
      setFormColor('');
      setFormFabricColor('');
      setFormNoPrints(false);
      setFormColorHex('');
      setFormSizes([]);
      setFormFreeSize(false);
      setFormCollar('Spread');
      setFormSleeve('Full Sleeve');
      setFormDressLength('');
      setFormJacketLength('');
      setFormPattern('Solid');
      setFormMediaSlots([]);
      setFormDescription('');
      setFormDetails('');
      setFormCareInstructions('');
      setFormStatus('published');
      setFormHomepageBadge('new-arrival');
      setFormStock({});
      setPickedErpSkuBySize({});
      setIsPatternLocked(false);
      setPickedPattern(null);
      setPatternBrowserList(null);
      setPatternBrowserError('');
      setPatternBrowserFilter('');
      setSelectedBrowsePattern(null);
    }
    setShowProductForm(true);
  };

  // Leaves the product form page. Navigating the URL to /admin is not
  // enough on its own — AdminPage renders the same component instance for
  // /admin, /admin/products/new and /admin/products/:id/edit, so a bare
  // navigate() doesn't unmount anything; the form stayed on screen after
  // Cancel/X/save until a hard reload because showProductForm (a plain
  // local boolean) was never reset to false.
  const closeProductForm = () => {
    setShowProductForm(false);
    setEditingProduct(null);
    navigate('/admin', { state: { tab: 'products' } });
  };

  // Does the actual GET /api/admin/erp/patterns call and updates
  // patternBrowserList/patternBrowserError — callers are responsible for
  // setPatternBrowserLoading(true)/setPatternBrowserError('') beforehand,
  // and this always clears the loading flag when done. Shared by the
  // auto-load-on-open effect below and the manual "Sync Styles from ERP"
  // button, so a style added in the ERP after the browser was first
  // opened doesn't need a full page reload to show up here.
  const fetchPatternBrowserList = async (idToken: string): Promise<ErpPattern[] | null> => {
    try {
      const res = await fetch('/api/admin/erp/patterns', {
        headers: { Authorization: `Bearer ${idToken}` }
      });
      const data = await res.json();
      if (!data.success) {
        setPatternBrowserError(data.error || 'Could not load patterns from the ERP.');
        return null;
      }
      const patterns: ErpPattern[] = data.patterns || [];
      setPatternBrowserList(patterns);
      return patterns;
    } catch (err: any) {
      setPatternBrowserError('Could not reach the ERP.');
      return null;
    } finally {
      setPatternBrowserLoading(false);
    }
  };

  // Fetches every pattern/variant the ERP knows for this brand, once per
  // time the Pattern Browser is opened (see patternBrowserList above) —
  // browsing/filtering then happens client-side instead of a per-keystroke
  // search, and is also how the browser knows which variants exist at all
  // to check against liveProductByVariantKey.
  useEffect(() => {
    if (editingProduct || isPatternLocked || patternBrowserList !== null) return;
    let cancelled = false;
    setPatternBrowserLoading(true);
    setPatternBrowserError('');
    (async () => {
      try {
        // auth.currentUser can still be null for a moment right after a
        // page load/refresh — Firebase restores the signed-in session
        // asynchronously, and this effect (unlike the old per-keystroke
        // search it replaced) only ever runs once, so a synchronous read
        // here that loses that race leaves the browser blank forever.
        // Wait for a real onAuthStateChanged callback instead of trusting
        // a snapshot taken before Firebase has had the chance to restore it.
        const user = auth.currentUser || await new Promise<typeof auth.currentUser>((resolve) => {
          const timer = setTimeout(() => { unsubscribe(); resolve(auth.currentUser); }, 8000);
          const unsubscribe = onAuthStateChanged(auth, (u) => {
            if (u) { clearTimeout(timer); unsubscribe(); resolve(u); }
          });
        });
        const idToken = await user?.getIdToken();
        if (!idToken) {
          if (!cancelled) { setPatternBrowserLoading(false); setPatternBrowserError('Could not confirm your admin session — please refresh and try again.'); }
          return;
        }
        if (!cancelled) await fetchPatternBrowserList(idToken);
      } catch (err: any) {
        if (!cancelled) { setPatternBrowserError('Could not reach the ERP.'); setPatternBrowserLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [editingProduct, isPatternLocked, patternBrowserList]);

  // Manual re-fetch for the "Sync Styles from ERP" button — a style added
  // in the ERP after the Pattern Browser's first load otherwise only shows
  // up after a full page reload, since the effect above only fetches once.
  const handleSyncPatternsFromErp = async () => {
    setPatternBrowserLoading(true);
    setPatternBrowserError('');
    const idToken = await getAdminAuthToken();
    if (!idToken) {
      setPatternBrowserError('Could not confirm your admin session — please refresh and try again.');
      setPatternBrowserLoading(false);
      return;
    }
    const patterns = await fetchPatternBrowserList(idToken);
    if (patterns) {
      showToast(`Synced ${patterns.length} style${patterns.length === 1 ? '' : 's'} from the ERP.`);
    }
  };

  // Fills the form from a picked pattern+variant and locks the fields the
  // ERP now owns — see isPatternLocked's comment above. Called either from
  // the Pattern Browser's "Make Live" button (a variant with no live
  // product yet) or nothing at all for an existing one, which goes through
  // Edit instead.
  const applyPickedVariant = (pattern: ErpPattern, variant: ErpPatternVariant) => {
    setFormName(pattern.displayName);
    // Folds Fabric Colour + Print Name into the default slug (e.g. "Halter
    // Neck Mini Dress" + "Peach" + "Blue Floral" -> halter-neck-mini-dress-
    // peach-blue-floral) so every print of a style gets its own distinct,
    // descriptive URL automatically — without this, every print defaulted
    // to the same bare product-name slug and only the save-time collision
    // guard below told them apart, as a meaningless "-2", "-3", ... suffix.
    // Still just the default: the URL Slug field stays editable below.
    setFormSlug(slugify([pattern.displayName, variant.fabricColor, variant.noPrints ? 'Solid' : variant.printName].filter(Boolean).join(' ')));
    setFormStyleNumber(pattern.styleNumber);
    setFormFabricColor(variant.fabricColor || '');
    setFormColor(variant.noPrints ? '' : (variant.printName || ''));
    setFormNoPrints(variant.noPrints);
    setFormSizes(variant.sizes.map(s => s.size));
    setFormFreeSize(variant.sizes.some(s => s.size.includes('/')));
    setFormSku(variant.baseSku);
    setFormPrice(pattern.sellingPrice !== null ? String(pattern.sellingPrice) : '');
    setFormCompareAtPrice(pattern.mrp !== null ? String(pattern.mrp) : '');
    const stock: Record<string, number> = {};
    const skuBySize: Record<string, string> = {};
    for (const s of variant.sizes) { stock[s.size] = s.available; skuBySize[s.size] = s.sku; }
    setFormStock(stock);
    setPickedErpSkuBySize(skuBySize);
    setIsPatternLocked(true);
    setPickedPattern(pattern);

    // Catalog Classification and Statutory Tax Classification are properties
    // of the style number itself (every print/color of the same garment
    // shares them), not of this one variant — so once any sibling print under
    // this style number already has them set, carry them over instead of
    // making the admin re-pick the same Collection/Product Type/Sub-Type/
    // Material Type/Tax Class on every single print. Only the first variant
    // of a brand-new style number still starts blank.
    const sibling = allProducts.find(p => (p.styleNumber || '').trim().toUpperCase() === pattern.styleNumber.trim().toUpperCase());
    if (sibling) {
      setFormCollection(sibling.collection || '');
      setFormProductType(sibling.productType || '');
      setFormProductSubType(sibling.productSubType || '');
      setFormMaterialType(sibling.materialType || '');
      setFormTaxClass(sibling.tax_class || '');
      setFormWeightGm(sibling.weightGm ? String(sibling.weightGm) : '');
    }
  };

  // Drives the product form page from the URL (/admin/products/new,
  // /admin/products/:productId/edit) instead of a plain local boolean —
  // see the "ADD / EDIT PRODUCT FORM" block below, which is a real page,
  // not a modal, so it always has room to show its own errors/toasts.
  useEffect(() => {
    if (location.pathname === '/admin/products/new') {
      if (!showProductForm || editingProduct) initProductForm(null);
      return;
    }
    if (routeParams.productId) {
      if (!isProductsLoaded) return; // wait for the catalog to load before deciding
      const found = allProducts.find(p => p.id === routeParams.productId);
      if (found) {
        if (!showProductForm || editingProduct?.id !== found.id) initProductForm(found);
      } else {
        showToast('That product could not be found.');
        closeProductForm();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, routeParams.productId, allProducts, isProductsLoaded]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files: File[] = [];
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        if (file.type.startsWith('image/')) {
          files.push(file);
        }
      }
      enqueueFilesForCrop(files);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      enqueueFilesForCrop(Array.from(e.target.files));
    }
  };

  const removeMediaSlot = (id: string) => {
    setFormMediaSlots(prev => prev.filter(s => s.id !== id));
  };

  // Moves one media slot (uploaded image or pending file alike) one spot
  // up/down within the single combined ordering used both for this form's
  // preview and for the final `images` array on save.
  const moveMediaSlot = (id: string, direction: 'up' | 'down') => {
    setFormMediaSlots(prev => {
      const pos = prev.findIndex(s => s.id === id);
      const swapWith = direction === 'up' ? pos - 1 : pos + 1;
      if (pos === -1 || swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[pos], next[swapWith]] = [next[swapWith], next[pos]];
      return next;
    });
  };

  // Image crop queue — every selected/dropped file for the product's own
  // images is routed through ImageCropModal one at a time before landing
  // in state, instead of going straight from disk to Firebase Storage
  // unprocessed.
  const [cropQueue, setCropQueue] = useState<Array<{ id: string; file: File }>>([]);
  const activeCropItem = cropQueue[0] || null;

  const enqueueFilesForCrop = (files: File[]) => {
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    setCropQueue(prev => [
      ...prev,
      ...imageFiles.map((f, i) => ({ id: `crop-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`, file: f }))
    ]);
  };

  const addProcessedFile = (file: File) => {
    setFormMediaSlots(prev => {
      if (prev.length >= 7) {
        showToast('Maximum 7 images are allowed per product — later photos in this batch were skipped.');
        return prev;
      }
      return [...prev, { id: `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, kind: 'pending', file }];
    });
  };

  const handleCropConfirm = (croppedFile: File) => {
    if (!activeCropItem) return;
    addProcessedFile(croppedFile);
    setCropQueue(prev => prev.slice(1));
  };

  const handleCropUseOriginal = () => {
    if (!activeCropItem) return;
    addProcessedFile(activeCropItem.file);
    setCropQueue(prev => prev.slice(1));
  };

  const handleCropCancel = () => {
    setCropQueue(prev => prev.slice(1));
  };

  // Uploads files to Firebase Storage, falling back to a Base64 data URL
  // per-file if Storage access fails — shared by the primary print and
  // every additional print row. onProgress (if given) fires once per file,
  // success or fallback, so a save with many prints/photos can show live
  // "Uploading X/Y" feedback instead of one static message for however
  // long the whole batch takes.
  const uploadFilesWithFallback = async (files: File[], onProgress?: () => void): Promise<string[]> => {
    const urls: string[] = [];
    for (const file of files) {
      try {
        const fileRef = ref(storage, `products/${Date.now()}_${file.name}`);
        const snapshot = await uploadBytes(fileRef, file);
        const downloadUrl = await getDownloadURL(snapshot.ref);
        urls.push(downloadUrl);
      } catch (storageErr) {
        console.error('Firebase Storage upload failed, falling back to Base64 data URL:', file.name, storageErr);
        const base64Url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = (err) => reject(err);
          reader.readAsDataURL(file);
        });
        urls.push(base64Url);
      }
      onProgress?.();
    }
    return urls;
  };

  // Registers/ensures an ERP StyleArticle for each of this product's sizes
  // (see server.ts's /api/admin/products/:id/sync-erp), so there's
  // something real to reserve stock against at checkout. Best-effort and
  // never throws — the Firestore save above is what actually matters to
  // the admin; if this fails they still have a saved product, just one the
  // ERP hasn't picked up yet. Returns a structured result instead of
  // toasting directly — the caller collects these into syncResults so a
  // failure on one variant out of many can't go unnoticed in a single
  // blanket toast, and can be retried individually (see the sync-results
  // modal rendered near the bottom of this component).
  const syncProductWithErp = async (productId: string, styleNumber: string): Promise<{ ok: boolean; error?: string }> => {
    if (!styleNumber.trim() || !auth.currentUser) return { ok: true };
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/admin/products/${productId}/sync-erp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` }
      });
      const data = await res.json();
      if (!data.success) {
        console.warn('[ERP SYNC] Failed:', data.error);
        return { ok: false, error: data.error || 'The ERP rejected this sync.' };
      }
      if (data.errors?.length > 0) {
        console.warn('[ERP SYNC] Partial failure:', data.errors);
        const detail = data.errors.map((e: any) => `${e.size}: ${e.error}`).join('; ');
        return { ok: false, error: `Some sizes couldn't sync: ${detail}` };
      }
      return { ok: true };
    } catch (err: any) {
      console.warn('[ERP SYNC] Request failed:', err?.message || err);
      return { ok: false, error: err?.message || 'Could not reach the server.' };
    }
  };

  // Re-attempts a failed sync from the results panel below, in place —
  // the product doc this refers to already exists (it saved fine; only
  // its ERP stock-tracking link didn't), so this is just syncProductWithErp
  // again against the same doc id.
  const retrySyncResult = async (idx: number) => {
    const row = syncResults[idx];
    if (!row) return;
    setSyncResults(prev => prev.map((r, i) => (i === idx ? { ...r, status: 'pending' } : r)));
    const result = await syncProductWithErp(row.docId, formStyleNumber);
    setSyncResults(prev => prev.map((r, i) => (i === idx ? { ...r, status: result.ok ? 'success' : 'error', error: result.error } : r)));
  };

  // Stock itself is no longer edited here (see the read-only display in the
  // Available Sizes section) — this only tracks which sizes exist, which
  // drives what gets registered with the ERP on save.
  const handleSizeToggle = (size: string) => {
    setFormSizes(prev => (prev.includes(size) ? prev.filter(s => s !== size) : [...prev, size]));
  };

  const uploadAndSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!editingProduct && !isPatternLocked) {
      showToast('Make a variant live from the Pattern Browser first.');
      return;
    }

    // Every field marked * on this form must be explicitly filled in
    // before a brand-new product can be created — collected together (not
    // checked one at a time) so a single save attempt tells the admin
    // everything that's missing in one message, instead of a slow
    // fix-one-resubmit-hit-the-next-one loop. Only applies when creating:
    // editing an existing product (which may predate these rules) still
    // only enforces the original four below (Name/Price/Sizes/Images), so
    // fixing one missed field on an old product doesn't also force
    // backfilling everything else it's missing in the same visit. Fit
    // Profile/Collar Style/Sleeve Cut/Storefront Category/Storefront
    // Sub-Category are marked * too but never actually appear here:
    // they're plain <select>s with no blank option and a real default, so
    // they can't come back empty — nothing to validate. Color Palette
    // Accent Hex is deliberately NOT required — see its own field comment.
    const missingFields: string[] = [];
    if (!formName.trim()) missingFields.push('Product Name');
    if (!editingProduct) {
      if (!formSlug.trim()) missingFields.push('URL Slug');
      if (!formCollection) missingFields.push('Merchandising Collection');
      if (!formProductType) missingFields.push('Product Type');
      if (getAvailableSubTypesForProductType(formProductType).length > 0 && !formProductSubType) {
        missingFields.push('Product Sub-Type');
      }
      if (!formMaterialType) missingFields.push('Material Type');
      if (!formTaxClass) missingFields.push('Tax Class');
      if (!formDescription.trim()) missingFields.push('Short Description');
      if (!formDetails.trim()) missingFields.push('Full Description & Fabric Details');
      if (!formCareInstructions.trim()) missingFields.push('Care Instructions');
      if (!formCompareAtPrice || isNaN(Number(formCompareAtPrice))) missingFields.push('Discounted / Compare At Price');
      if (!formFabric.trim()) missingFields.push('Fabric Material Specifications');
      if (effectiveLegacyCategory === 'dresses' && !formDressLength) missingFields.push('Dress Length');
      if (effectiveLegacyCategory === 'jackets' && !formJacketLength) missingFields.push('Jacket Length');
    }
    if (!formPrice || isNaN(Number(formPrice))) missingFields.push('Price (INR)');
    if (formSizes.length === 0) missingFields.push('Available Sizes');

    if (formMediaSlots.length < 1) missingFields.push('Product Media Images');

    if (missingFields.length > 0) {
      showToast(`Please fill in these required fields before ${editingProduct ? 'saving' : 'creating'} the product: ${missingFields.join(', ')}.`);
      return;
    }

    // Every variant is now made live one at a time from the Pattern
    // Browser (see applyPickedVariant), so there's never more than the
    // primary print to save here — kept as a typed empty array so the
    // rest of this function (written for a batch) needs no special
    // casing for the single-entry case.
    const extraRows: Array<{ fabricColor: string; printName: string; noPrints: boolean; images: string[]; selectedFiles: File[] }> = [];
    for (const row of extraRows) {
      if (!row.noPrints && !row.printName.trim()) {
        showToast('Give each additional variant a Print Name, or tick "No print" for a solid.');
        return;
      }
      if (row.images.length + row.selectedFiles.length < 1) {
        showToast(`Add at least 1 image for the "${row.noPrints ? 'Solid' : row.printName.trim()}" variant.`);
        return;
      }
    }

    // Guard against saving a SKU that's already in use — either by another
    // existing product, or by another variant in this very batch.
    const skuCounts = new Map<string, number>();
    const primarySkuKey = (formSku || '').trim().toUpperCase();
    if (primarySkuKey) skuCounts.set(primarySkuKey, (skuCounts.get(primarySkuKey) || 0) + 1);
    const rowSkus = extraRows.map(row => {
      const sku = generateSkuCode(formProductType, formStyleNumber, row.fabricColor, row.printName.trim(), row.noPrints);
      const key = sku.trim().toUpperCase();
      if (key) skuCounts.set(key, (skuCounts.get(key) || 0) + 1);
      return { row, sku, key };
    });

    if (primarySkuKey && usedSkuSet.has(primarySkuKey)) {
      showToast(`SKU "${formSku}" already exists on another product. Adjust the Pattern/Style Number, Fabric Color, or Print Name to generate a different one.`);
      return;
    }
    if (primarySkuKey && (skuCounts.get(primarySkuKey) || 0) > 1) {
      showToast(`SKU "${formSku}" is shared by more than one variant in this batch — give them a different Fabric Color or Print Name.`);
      return;
    }
    for (const { row, sku, key } of rowSkus) {
      const label = row.noPrints ? 'Solid' : row.printName.trim();
      if (key && usedSkuSet.has(key)) {
        showToast(`SKU "${sku}" (${label}) already exists on another product. Use a different Fabric Color or Print Name.`);
        return;
      }
      if (key && (skuCounts.get(key) || 0) > 1) {
        showToast(`SKU "${sku}" (${label}) is duplicated within this batch — give it a different Fabric Color or Print Name.`);
        return;
      }
    }

    setIsSavingProduct(true);
    showToast(
      extraRows.length > 0
        ? `Uploading images and saving ${extraRows.length + 1} prints...`
        : 'Uploading images and saving product...'
    );

    const pendingFiles = formMediaSlots.filter((s): s is MediaSlot & { kind: 'pending' } => s.kind === 'pending').map(s => s.file);
    const totalFilesToUpload = pendingFiles.length + extraRows.reduce((sum, row) => sum + row.selectedFiles.length, 0);
    if (totalFilesToUpload > 0) setUploadProgress({ done: 0, total: totalFilesToUpload });
    const bumpUploadProgress = () => setUploadProgress(prev => (prev ? { ...prev, done: prev.done + 1 } : prev));

    try {
      // Upload just the pending slots (in their own relative order), then
      // splice the results back into the combined order the admin arranged
      // via moveMediaSlot — so a newly added photo moved to, say, the 2nd
      // spot actually saves as `images[1]`, not appended after every
      // already-uploaded one regardless of where it was dragged/moved to.
      const pendingUrls = await uploadFilesWithFallback(pendingFiles, bumpUploadProgress);
      let nextPendingIdx = 0;
      const uploadedUrls: string[] = formMediaSlots.map(s => s.kind === 'uploaded' ? s.url : pendingUrls[nextPendingIdx++]);

      const detailsArray = formDetails.split('\n').map(l => l.trim()).filter(Boolean);
      const careArray = formCareInstructions.split('\n').map(l => l.trim()).filter(Boolean);

      const finalImages = uploadedUrls.length > 0 ? uploadedUrls : [
        'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800'
      ];

      // Collection/Product Type/Material Type are all required above now,
      // so this always has something to check — still worth a dedicated
      // call (rather than folding into missingFields) since it validates
      // compatibility between the chosen values, not just presence.
      {
        const taxonomyCheck = validateProductTaxonomy({
          collection: formCollection || undefined,
          productType: formProductType || undefined,
          productSubType: formProductSubType || undefined,
          materialType: formMaterialType || undefined,
          tax_class: formTaxClass || undefined
        });

        if (!taxonomyCheck.valid) {
          showToast(`Taxonomy Error: ${taxonomyCheck.errors.join('; ')}`);
          setIsSavingProduct(false);
          return;
        }
      }

      // The primary variant filled into the form, plus any additional
      // variants added below. Each becomes its own Firestore product
      // document, sharing every field except Fabric Color, Print Name,
      // SKU, and images.
      const printEntries: Array<{ printName: string; fabricColor: string; sku: string; images: string[]; noPrints: boolean; erpSkuBySize?: Record<string, string> }> = [
        {
          printName: formColor || 'Natural',
          fabricColor: formFabricColor,
          sku: formSku,
          images: finalImages,
          noPrints: formNoPrints,
          erpSkuBySize: isPatternLocked ? pickedErpSkuBySize : undefined,
        },
      ];
      for (const row of extraRows) {
        const rowUrls = [...row.images, ...(await uploadFilesWithFallback(row.selectedFiles, bumpUploadProgress))];
        const rowPrintName = row.printName.trim() || (row.noPrints ? 'Natural' : '');
        printEntries.push({
          printName: rowPrintName,
          fabricColor: row.fabricColor,
          sku: generateSkuCode(formProductType, formStyleNumber, row.fabricColor, row.printName.trim(), row.noPrints),
          images: rowUrls.length > 0 ? rowUrls : finalImages,
          noPrints: row.noPrints,
        });
      }

      // Fail fast, before writing anything, if a print's photos are too
      // large to fit in one Firestore document (1MB hard limit). This is
      // almost always because uploadFilesWithFallback's Storage upload
      // silently failed and embedded the photo directly instead — give a
      // specific, actionable error instead of letting Firestore's own
      // cryptic size-limit error surface deep inside the save loop below.
      for (const entry of printEntries) {
        const approxBytes = entry.images.reduce((sum, img) => sum + img.length, 0);
        if (approxBytes > 900_000) {
          const label = printEntries.length > 1 ? `the "${entry.noPrints ? 'Solid' : entry.printName}" print` : 'this product';
          const hasEmbeddedImage = entry.images.some(img => img.startsWith('data:'));
          throw new Error(
            hasEmbeddedImage
              ? `Couldn't save ${label} — its photos failed to upload to cloud storage and got embedded directly instead, which is too large to save. This usually means Firebase Storage isn't configured correctly; nothing was saved. Try again once that's fixed, or use fewer/smaller images per print.`
              : `Couldn't save ${label} — its photos are too large. Please use fewer or smaller images.`
          );
        }
      }

      // All uploads for this batch are in — clear the "Uploading X/Y"
      // button text in favor of the plain saving spinner for the
      // Firestore-write phase below.
      setUploadProgress(null);

      const usedSlugs = getUsedSlugsSet(editingProduct?.id);
      let savedCount = 0;
      const createdDocIds: string[] = [];
      const syncOutcomes: Array<{ docId: string; label: string; status: 'success' | 'error'; error?: string }> = [];

      for (let i = 0; i < printEntries.length; i++) {
        const entry = printEntries[i];

        const rawBaseSlug = slugify(formSlug || formName);
        let computedSlug: string;

        if (editingProduct) {
          // For EXISTING products: check if the requested slug collides
          // with another product's current slug or redirect history
          if (usedSlugs.has(rawBaseSlug)) {
            showToast('This URL slug is already used by another product or redirect history. Please choose a different slug.');
            setIsSavingProduct(false);
            return;
          }
          computedSlug = rawBaseSlug;
        } else {
          // For NEW products, automatically find a unique slug if a
          // collision exists — additional prints fold their Print Name
          // into the base text so each print gets its own distinct slug.
          const baseText = i === 0 ? (formSlug || formName) : `${formName}-${entry.printName}`;
          const base = slugify(baseText) || 'product';
          computedSlug = base;
          if (usedSlugs.has(computedSlug)) {
            let counter = 2;
            while (usedSlugs.has(`${base}-${counter}`)) counter++;
            computedSlug = `${base}-${counter}`;
          }
        }
        usedSlugs.add(computedSlug);

        let updatedPreviousSlugs = [...formPreviousSlugs];

        if (editingProduct) {
          const oldSlug = editingProduct.slug || slugify(editingProduct.name);
          if (oldSlug && oldSlug !== computedSlug && !updatedPreviousSlugs.includes(oldSlug)) {
            updatedPreviousSlugs.push(oldSlug);
          }
        }

        // category/subCategory ("Storefront Routing") used to be their own
        // picker the admin filled in separately from Product Type/Sub-Type
        // above, despite drawing from the exact same taxonomy list. Now
        // derived straight from Product Type/Sub-Type so there's only one
        // choice to make. On an edit where Product Type was never
        // backfilled (predates the Catalog Classification section), falls
        // back to the product's own stored values instead of overwriting
        // them with a guess.
        const derivedCategory = formProductType || editingProduct?.category || 'dresses';
        // Product Types with no real Sub-Types (e.g. Dresses, Jackets) fall
        // back to duplicating derivedCategory here — Firestore's security
        // rules (isValidProduct) require subCategory to be a non-empty
        // string, so it can never be saved blank. The breadcrumb's own dead
        // "/shop/product/dresses/dresses" link this used to cause is fixed
        // on the display side instead — see ProductDetailPage's breadcrumb,
        // which only renders that link when subCategory is genuinely
        // distinct from category.
        const derivedSubCategory = formProductSubType
          || (formProductType ? derivedCategory : (editingProduct?.subCategory || derivedCategory));

        // A brand-new print joins the end of its style number's existing
        // print order by default (see productGrouping.ts) — the admin can
        // move it from the Pattern Browser's reorder controls afterward.
        // Editing an existing print leaves its own order exactly as it
        // was; omitted here (ignoreUndefinedProperties drops it) so the
        // merge:true write below never touches it.
        const siblingStyleKey = formStyleNumber.trim().toUpperCase();
        const newVariantSortOrder = siblingStyleKey
          ? allProducts.filter(p => (p.styleNumber || '').trim().toUpperCase() === siblingStyleKey).length
          : 0;

        const productData: Omit<Product, 'id'> = {
          name: formName,
          slug: computedSlug,
          previousSlugs: updatedPreviousSlugs,
          category: derivedCategory,
          subCategory: derivedSubCategory,
          collection: formCollection ? (formCollection as any) : undefined,
          productType: formProductType ? (formProductType as any) : undefined,
          productSubType: formProductSubType ? (formProductSubType as any) : undefined,
          materialType: formMaterialType ? (formMaterialType as any) : undefined,
          tax_class: formTaxClass ? formTaxClass.trim() : undefined,
          weightGm: formWeightGm ? Number(formWeightGm) : undefined,
          price: Number(formPrice),
          compareAtPrice: formCompareAtPrice ? Number(formCompareAtPrice) : 0,
          fabric: formFabric || 'Premium Fabric',
          fit: formFit,
          color: entry.printName,
          fabricColor: entry.fabricColor || undefined,
          noPrints: entry.noPrints,
          colorHex: formColorHex || '',
          sizes: formSizes,
          collar: (effectiveLegacyCategory === 'tops-shirts' ? formCollar : undefined) as any,
          sleeve: (effectiveLegacyCategory === 'tops-shirts' ? formSleeve : undefined) as any,
          dressLength: (effectiveLegacyCategory === 'dresses' ? (formDressLength || undefined) : undefined) as any,
          jacketLength: (effectiveLegacyCategory === 'jackets' ? (formJacketLength || undefined) : undefined) as any,
          pattern: formPattern,
          images: entry.images,
          // No real review system exists yet — seeding a fake 4.5/1 here
          // (the old default) meant every new product launched with an
          // identical, fabricated rating. Starting at 0/0 correctly falls
          // into ProductDetailPage's existing "Be the first to review"
          // state until real reviews exist.
          rating: editingProduct ? editingProduct.rating : 0,
          reviewCount: editingProduct ? editingProduct.reviewCount : 0,
          bestseller: formHomepageBadge === 'bestseller',
          newArrival: formHomepageBadge === 'new-arrival',
          clearanceSale: formHomepageBadge === 'clearance-sale',
          dateAdded: editingProduct ? editingProduct.dateAdded : new Date().toISOString().split('T')[0],
          description: formDescription,
          details: detailsArray.length > 0 ? detailsArray : ['Premium quality fabric', 'Tailored stitching'],
          careInstructions: careArray.length > 0 ? careArray : ['Machine wash cold', 'Dry in shade'],
          sku: entry.sku,
          styleNumber: formStyleNumber.trim() || undefined,
          status: formStatus,
          variantSortOrder: editingProduct ? editingProduct.variantSortOrder : newVariantSortOrder,
          // Set directly from the picked Barcode SKU (see the picker
          // above) when this entry came from one — the ERP already minted
          // these, so there's no round trip through syncProductWithErp for
          // it (see the save loop below). Legacy/manually-typed entries
          // still get this filled in afterward by that call, same as
          // before.
          ...(entry.erpSkuBySize ? { erpSkuBySize: entry.erpSkuBySize } : {})
          // stock is intentionally omitted — it's the ERP's webhook that
          // keeps this field current now (see registerProductWithErp /
          // /api/webhooks/erp-inventory), never a direct write from here.
        };

        const soleEntry = printEntries.length === 1;

        if (editingProduct) {
          const isPreview = isPreviewEnvironment();
          const bypassActive = isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
          const useLocalFallback = isPreview && (bypassActive || !auth.currentUser);

          if (useLocalFallback) {
            const localCustom = localStorage.getItem('kora_custom_products');
            const customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
            const updated = customProducts.map(p =>
              p.id === editingProduct.id ? { ...p, ...productData } : p
            );
            if (!customProducts.some(p => p.id === editingProduct.id)) {
              updated.push({ id: editingProduct.id, ...productData } as Product);
            }
            localStorage.setItem('kora_custom_products', JSON.stringify(updated));
            showToast(`Product "${formName}" updated locally in Sandbox!`);
          } else {
            try {
              await setDoc(doc(db, 'products', editingProduct.id), productData, { merge: true });
              showToast(`Product "${formName}" updated successfully!`);
              // Already has erpSkuBySize — this product's SKUs came from
              // the ERP (either picked at creation, or a legacy product
              // already synced), so there's nothing new to register.
              if (!entry.erpSkuBySize) {
                const result = await syncProductWithErp(editingProduct.id, formStyleNumber);
                syncOutcomes.push({
                  docId: editingProduct.id,
                  label: entry.noPrints ? 'Solid' : entry.printName,
                  status: result.ok ? 'success' : 'error',
                  error: result.error
                });
              }
            } catch (fbErr: any) {
              // Must NOT be reported as a success — see the matching
              // comment in the create branch below for why.
              console.error('Firestore update failed:', fbErr);
              throw new Error(`Failed to save changes (${fbErr?.message || 'Unknown error'}). Please try again.`);
            }
          }
        } else {
          const isPreview = isPreviewEnvironment();
          const bypassActive = isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
          const useLocalFallback = isPreview && (bypassActive || !auth.currentUser);

          if (useLocalFallback) {
            const localCustom = localStorage.getItem('kora_custom_products');
            const customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
            const newProduct: Product = {
              id: `custom-${Date.now()}-${i}`,
              ...productData
            } as Product;
            customProducts.push(newProduct);
            localStorage.setItem('kora_custom_products', JSON.stringify(customProducts));
            if (soleEntry) showToast(`Product "${formName}" added locally in Sandbox!`);
          } else {
            try {
              const newRef = await addDoc(collection(db, 'products'), productData);
              createdDocIds.push(newRef.id);
              if (soleEntry) showToast(`Product "${formName}" added successfully!`);
              // The picked Barcode SKU already carries erpSkuBySize (set
              // above) — only entries still using the legacy free-typed
              // flow need to register themselves with the ERP now.
              if (!entry.erpSkuBySize) {
                const result = await syncProductWithErp(newRef.id, formStyleNumber);
                syncOutcomes.push({
                  docId: newRef.id,
                  label: entry.noPrints ? 'Solid' : entry.printName,
                  status: result.ok ? 'success' : 'error',
                  error: result.error
                });
              }
            } catch (fbErr: any) {
              // A save that fails here must NOT be reported as a success —
              // it previously fell back to writing a phantom copy into
              // this browser's own localStorage and showed a "saved"
              // toast, which looked fine to the admin but left nothing in
              // the real database (a blank page for every other visitor).
              // Roll back any prints from this same batch that DID save,
              // so a partial multi-print batch never lingers half-saved.
              console.error('Firestore save failed for print', entry.printName, fbErr);
              for (const docId of createdDocIds) {
                try {
                  await deleteDoc(doc(db, 'products', docId));
                } catch (rollbackErr) {
                  console.error('Rollback delete failed for', docId, rollbackErr);
                }
              }
              const reason = fbErr?.message || 'Unknown error';
              const label = entry.noPrints ? 'Solid' : entry.printName;
              throw new Error(
                printEntries.length > 1
                  ? `Failed to save the "${label}" print (${reason}). None of this batch's ${printEntries.length} prints were saved — please try again.`
                  : `Failed to save this product (${reason}). Please try again.`
              );
            }
          }
        }

        savedCount++;
      }

      if (syncOutcomes.some(r => r.status === 'error')) {
        // At least one variant's ERP stock-tracking sync failed — surface
        // it plainly instead of a toast that's easy to miss, and hold off
        // on leaving the page so the Retry buttons below still have a
        // live product doc id and Style Number to work with.
        setSyncResults(syncOutcomes);
        setShowSyncResults(true);
        showToast(
          savedCount > 1
            ? `Saved ${savedCount} prints of "${formName}" — but check the ERP sync status below.`
            : `Saved "${formName}" — but check the ERP sync status below.`
        );
        return;
      }

      if (savedCount > 1) {
        showToast(`Saved ${savedCount} prints of "${formName}"!`);
      }

      // Leave the product-form page (rather than just hiding the form
      // locally) — otherwise the route-sync effect would see the URL is
      // still /admin/products/... and immediately reopen a blank form. Do
      // this BEFORE refreshing the product list: refreshProducts() updates
      // the shared allProducts state, which this still-mounted form's live
      // duplicate-SKU check reads from — awaiting it first let this form
      // re-render with the SKUs it just created now present in that list,
      // incorrectly flagging them as "already exists" against itself for
      // the instant before navigation took effect.
      closeProductForm();
      refreshProducts();
    } catch (err: any) {
      console.error('Error saving product to Firestore:', err);
      showToast('Error saving product: ' + err.message);
    } finally {
      setIsSavingProduct(false);
      setUploadProgress(null);
    }
  };

  const handleDeleteProduct = async (productId: string, productName: string) => {
    if (window.confirm(`Are you sure you want to delete product "${productName}"?`)) {
      const isPreview = isPreviewEnvironment();
      const bypassActive = isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
      const useLocalFallback = isPreview && (bypassActive || !auth.currentUser);

      if (useLocalFallback) {
        const localCustom = localStorage.getItem('kora_custom_products');
        let customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
        customProducts = customProducts.filter(p => p.id !== productId);
        localStorage.setItem('kora_custom_products', JSON.stringify(customProducts));

        const deletedIds = JSON.parse(localStorage.getItem('kora_deleted_products') || '[]');
        if (!deletedIds.includes(productId)) {
          deletedIds.push(productId);
          localStorage.setItem('kora_deleted_products', JSON.stringify(deletedIds));
        }

        showToast(`Product "${productName}" deleted locally in Sandbox.`);
        await refreshProducts();
      } else {
        try {
          await deleteDoc(doc(db, 'products', productId));
          // deleteDoc() above silently no-ops (never throws) for a product
          // id that was never actually written to Firestore — every seed
          // product in src/data.ts. Without this, "deleting" one of those
          // showed this exact success toast while removing nothing, and it
          // reappeared on the very next refresh. Recording the id here
          // centrally (not just in this browser's localStorage) is what
          // refreshProducts' own merge checks to keep it gone for good, for
          // every admin and visitor, on reload.
          await setDoc(doc(db, 'catalog_meta', 'decommissioned_static_products'), { ids: arrayUnion(productId) }, { merge: true });
          showToast(`Product "${productName}" deleted successfully.`);
          await refreshProducts();
        } catch (err: any) {
          console.warn('Firebase delete failed, trying local deletion:', err);
          const localCustom = localStorage.getItem('kora_custom_products');
          let customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
          customProducts = customProducts.filter(p => p.id !== productId);
          localStorage.setItem('kora_custom_products', JSON.stringify(customProducts));

          const deletedIds = JSON.parse(localStorage.getItem('kora_deleted_products') || '[]');
          if (!deletedIds.includes(productId)) {
            deletedIds.push(productId);
            localStorage.setItem('kora_deleted_products', JSON.stringify(deletedIds));
          }

          showToast(`Deleted "${productName}" locally (Firebase access restricted).`);
          await refreshProducts();
        }
      }
    }
  };

  // Known hardcoded template products that ship in src/data.ts as
  // scaffolding (the 7 "[Placeholder] ..." entries) — kept as a fallback
  // in case this browser's own kora_deleted_products (below) was ever
  // cleared. See the comment above their block in data.ts.
  const PLACEHOLDER_TEMPLATE_PRODUCT_IDS = [
    'ss-placeholder-top-001',
    'ss-placeholder-shirt-001',
    'ss-placeholder-shorts-001',
    'ss-placeholder-skirt-001',
    'ss-placeholder-coord-001',
    'ss-placeholder-jacket-001',
    'ss-placeholder-bag-001'
  ];
  // Deleting a product that was never actually written to Firestore (any
  // hardcoded src/data.ts entry — a placeholder, or a real seed product
  // like "Block Print Maxi Dress") makes deleteDoc() silently no-op, so
  // handleDeleteProduct above also writes its id to catalog_meta/
  // decommissioned_static_products so refreshProducts() excludes it
  // everywhere going forward. If that write never actually reached
  // Firestore (e.g. it only hit this browser's local-only fallback path —
  // which is exactly what happened for every such product deleted before
  // this repair tool existed), this browser's own kora_deleted_products
  // already hides the product from the catalog list below — so there's
  // nothing left to click "Delete" on here, even though every other
  // device/browser still shows it. This button exists for exactly that
  // stuck state: it reads every id this browser has ever locally marked
  // deleted (which is precisely the record of every such stuck product,
  // not just the 7 known placeholders) and force-writes all of them
  // centrally, regardless of what the catalog list currently shows — so
  // it's safe to click even if some (or all) are already decommissioned.
  const handleCleanupPlaceholderTemplates = async () => {
    let locallyDeletedIds: string[] = [];
    try {
      const raw = localStorage.getItem('kora_deleted_products');
      locallyDeletedIds = raw ? JSON.parse(raw) : [];
    } catch {
      locallyDeletedIds = [];
    }
    const idsToSync = Array.from(new Set([...PLACEHOLDER_TEMPLATE_PRODUCT_IDS, ...locallyDeletedIds]));
    if (!window.confirm(`Permanently remove ${idsToSync.length} product(s) this browser has ever deleted locally (including the "[Placeholder]" templates) for every visitor on every device? This is safe to run even if some are already removed.`)) {
      return;
    }
    try {
      await setDoc(
        doc(db, 'catalog_meta', 'decommissioned_static_products'),
        { ids: arrayUnion(...idsToSync) },
        { merge: true }
      );
      showToast('Removed for everyone.');
      await refreshProducts();
    } catch (err: any) {
      console.error('Failed to centrally decommission template products:', err);
      showToast(`Failed to remove: ${err?.message || 'Unknown error'}`);
    }
  };

  // One-time cleanup for the old product-creation default that seeded every
  // new product with a fabricated rating: 4.5, reviewCount: 1 (see the
  // create-product payload below, now fixed to start at 0/0). Only touches
  // products still holding that exact fabricated value, so a product with
  // a genuine rating/review count from a real future review system is
  // never touched.
  const handleResetFakeRatings = async () => {
    const affected = allProducts.filter(p => p.rating === 4.5 && p.reviewCount === 1);
    if (affected.length === 0) {
      showToast('No products have the fabricated 4.5★ / 1-review default — nothing to reset.');
      return;
    }
    if (!window.confirm(`Reset the fabricated "4.5 stars, 1 review" default back to "no reviews yet" on ${affected.length} product(s)? This cannot be undone.`)) {
      return;
    }
    try {
      const batch = writeBatch(db);
      affected.forEach(p => {
        batch.update(doc(db, 'products', p.id), { rating: 0, reviewCount: 0 });
      });
      await batch.commit();
      showToast(`Reset ${affected.length} product(s) to "no reviews yet".`);
      await refreshProducts();
    } catch (err: any) {
      console.error('Failed to reset fabricated product ratings:', err);
      showToast(`Failed to reset ratings: ${err?.message || 'Unknown error'}`);
    }
  };

  // Unlist (status -> 'archived') hides a live product from the storefront
  // without deleting its Firestore doc or touching the ERP — see every
  // storefront query's own status check (ShopContext, HomePage,
  // CollectionPage, ProductDetailPage, CartDrawer, catalogTaxonomy's
  // isProductLive). Relist (status -> 'published') reverses it. Used from
  // both the Products table and the Pattern Browser's variant list.
  const handleSetProductLiveStatus = async (product: Product, newStatus: 'published' | 'archived') => {
    const action = newStatus === 'archived' ? 'Unlist' : 'Relist';
    const confirmMsg = newStatus === 'archived'
      ? `Unlist "${product.name}" (${product.noPrints ? 'Solid' : (product.color || 'Untitled print')})? It will be hidden from the storefront but kept in the catalog — this does not delete it or change anything in the ERP.`
      : `Relist "${product.name}" (${product.noPrints ? 'Solid' : (product.color || 'Untitled print')})? It will become visible on the storefront again.`;
    if (!window.confirm(confirmMsg)) return;

    const isPreview = isPreviewEnvironment();
    const bypassActive = isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
    const useLocalFallback = isPreview && (bypassActive || !auth.currentUser);

    try {
      if (useLocalFallback) {
        const localCustom = localStorage.getItem('kora_custom_products');
        let customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
        if (customProducts.some(p => p.id === product.id)) {
          customProducts = customProducts.map(p => (p.id === product.id ? { ...p, status: newStatus } : p));
        } else {
          customProducts.push({ ...product, status: newStatus });
        }
        localStorage.setItem('kora_custom_products', JSON.stringify(customProducts));
      } else {
        await setDoc(doc(db, 'products', product.id), { status: newStatus }, { merge: true });
      }
      showToast(`"${product.name}" ${newStatus === 'archived' ? 'unlisted' : 'relisted'}.`);
      await refreshProducts();
    } catch (err: any) {
      console.error(`Failed to ${action.toLowerCase()} product:`, err);
      showToast(`Could not ${action.toLowerCase()} "${product.name}": ${err?.message || 'Unknown error'}`);
    }
  };

  // Moves one live print one spot up/down among its style number's other
  // live prints — see Product['variantSortOrder'] and productGrouping.ts,
  // which every print-order consumer (shop grid representative, product
  // detail page's Print selector) sorts by. Swaps the two affected docs'
  // own order values rather than renumbering the whole group, so it never
  // disturbs any other print's position. Used from the Pattern Browser's
  // variant list.
  const handleReorderPrintVariant = async (liveVariants: Product[], productId: string, direction: 'up' | 'down') => {
    const pos = liveVariants.findIndex(p => p.id === productId);
    if (pos === -1) return;
    const swapWith = direction === 'up' ? pos - 1 : pos + 1;
    if (swapWith < 0 || swapWith >= liveVariants.length) return;

    const a = liveVariants[pos];
    const b = liveVariants[swapWith];
    const aOrder = a.variantSortOrder ?? pos;
    const bOrder = b.variantSortOrder ?? swapWith;

    const isPreview = isPreviewEnvironment();
    const bypassActive = isPreview && localStorage.getItem('kora_admin_bypass_logged_in') === 'true';
    const useLocalFallback = isPreview && (bypassActive || !auth.currentUser);

    try {
      if (useLocalFallback) {
        const localCustom = localStorage.getItem('kora_custom_products');
        let customProducts: Product[] = localCustom ? JSON.parse(localCustom) : [];
        const applyOrder = (list: Product[], id: string, order: number) =>
          list.some(p => p.id === id)
            ? list.map(p => (p.id === id ? { ...p, variantSortOrder: order } : p))
            : list;
        customProducts = applyOrder(applyOrder(customProducts, a.id, bOrder), b.id, aOrder);
        localStorage.setItem('kora_custom_products', JSON.stringify(customProducts));
      } else {
        await Promise.all([
          setDoc(doc(db, 'products', a.id), { variantSortOrder: bOrder }, { merge: true }),
          setDoc(doc(db, 'products', b.id), { variantSortOrder: aOrder }, { merge: true })
        ]);
      }
      await refreshProducts();
    } catch (err: any) {
      console.error('Failed to reorder print variant:', err);
      showToast(`Could not reorder: ${err?.message || 'Unknown error'}`);
    }
  };

  // Metrics Calculations
  const totalRevenue = orders.reduce((sum, o) => {
    if (o.status !== 'cancelled') {
      return sum + Number(o.grand_total || 0);
    }
    return sum;
  }, 0);

  const totalOrdersCount = orders.length;
  const activeOrdersCount = orders.filter(o => o.status === 'placed' || o.status === 'processing').length;
  const averageOrderValue = totalOrdersCount > 0 ? totalRevenue / totalOrdersCount : 0;

  // Filter and search
  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      o.order_id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      o.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (o.city && o.city.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (o.pincode && o.pincode.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'All' || o.status?.toLowerCase() === statusFilter.toLowerCase();

    return matchesSearch && matchesStatus;
  });

  // Style Number sorts numerically on its leading digits (so "#105" comes
  // before "#1321", not after it as a plain string compare would).
  const styleNumberSortValue = (styleNumber?: string): number => {
    const digits = (styleNumber || '').replace(/[^0-9]/g, '');
    return digits ? parseInt(digits, 10) : Number.MAX_SAFE_INTEGER;
  };

  const filteredProducts = allProducts.filter(p => {
    const matchesSearch =
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(productSearch.toLowerCase())) ||
      (p.color && p.color.toLowerCase().includes(productSearch.toLowerCase()));

    const matchesCategory =
      productCategoryFilter === 'All' ||
      p.category.toLowerCase() === productCategoryFilter.toLowerCase();

    return matchesSearch && matchesCategory;
  }).sort((a, b) => {
    switch (productSort) {
      case 'oldest':
        return (a.dateAdded || '').localeCompare(b.dateAdded || '');
      case 'styleNumber':
        return styleNumberSortValue(a.styleNumber) - styleNumberSortValue(b.styleNumber);
      case 'name':
        return a.name.localeCompare(b.name);
      case 'priceLow':
        return (a.price || 0) - (b.price || 0);
      case 'priceHigh':
        return (b.price || 0) - (a.price || 0);
      case 'newest':
      default:
        return (b.dateAdded || '').localeCompare(a.dateAdded || '');
    }
  });

  // Grouped sidebar nav for AdminShell — same grouping/order as
  // koralinen.com's admin panel so the two sites' admin experiences match;
  // only labels/counts are specific to this site's own tabs/data.
  const adminNavSections: AdminNavSection[] = [
    {
      title: 'Sales',
      items: [
        { key: 'orders', label: 'Orders Registry', icon: ShoppingBag, count: orders.length },
        { key: 'returns', label: 'Returns & Exchanges', icon: RotateCcw, count: returnRequests.length },
        { key: 'credit-notes', label: 'GST Credit Notes', icon: FileText }
      ]
    },
    {
      title: 'Catalog',
      items: [
        { key: 'products', label: 'Product Catalog', icon: Package, count: allProducts.length },
        { key: 'promotions', label: 'Promo Codes', icon: Tag, count: promotions.length },
        { key: 'homepage-media', label: 'Homepage Media CMS', icon: Sliders }
      ]
    },
    {
      title: 'Customers',
      items: [
        { key: 'customers', label: 'Customers', icon: Users },
        { key: 'identity', label: 'Identity Management', icon: IdCard },
        { key: 'communications', label: 'Communication Centre', icon: Radio },
        { key: 'enquiries', label: 'Customer Enquiries', icon: Mail, count: enquiries.length },
        { key: 'reviews', label: 'Customer Reviews', icon: Star },
        { key: 'appointments', label: 'Appointment Requests', icon: Calendar }
      ]
    },
    {
      title: 'Master',
      items: [
        { key: 'tax-master', label: 'GST Tax Master', icon: ShieldCheck },
        { key: 'category-master', label: 'Category Master', icon: FolderTree },
        { key: 'material-type-master', label: 'Material Type Master', icon: Layers },
        { key: 'fit-profile-master', label: 'Fit Profile Master', icon: Ruler }
      ]
    },
    {
      title: 'Settings',
      items: [
        { key: 'rewards-policy', label: 'Sa and Sha Rewards Settings', icon: Award },
        { key: 'boxd-webhook', label: 'Boxd Logistics Webhook', icon: Truck }
      ]
    }
  ];

  const adminPageLabels: Record<string, string> = {
    orders: 'Orders Registry',
    products: 'Product Catalog',
    promotions: 'Promo Codes',
    customers: 'Customers',
    returns: 'Returns & Exchanges',
    enquiries: 'Customer Enquiries',
    communications: 'Communication Centre',
    identity: 'Identity Management',
    'tax-master': 'GST Tax Master',
    'category-master': 'Category Master',
    'material-type-master': 'Material Type Master',
    'fit-profile-master': 'Fit Profile Master',
    'rewards-policy': 'Sa and Sha Rewards Settings',
    'boxd-webhook': 'Boxd Logistics Webhook',
    'credit-notes': 'GST Credit Notes',
    'homepage-media': 'Homepage Media CMS',
    reviews: 'Customer Reviews',
    appointments: 'Appointment Requests'
  };

  // Shared between the Browse-by-Style catalog view and the empty state of
  // Create-Brand-New-Product's own page — same patterns, same variant rows,
  // same Make Live / Edit / Unlist / Relist actions either way.
  const renderPatternBrowserBody = () => (
    <>
                    {patternBrowserLoading && (
                      <p className="text-xs text-stone-400">Loading patterns from the ERP…</p>
                    )}
                    {patternBrowserError && (
                      <p className="text-xs text-red-500">{patternBrowserError}</p>
                    )}
                    {!patternBrowserLoading && !patternBrowserError && patternBrowserList && (
                      selectedBrowsePattern ? (
                        <div className="space-y-4">
                          <button
                            type="button"
                            onClick={() => setSelectedBrowsePattern(null)}
                            className="text-[10px] font-bold uppercase tracking-wider text-stone-400 hover:text-[#B08D57] flex items-center gap-1"
                          >
                            <ChevronLeft className="w-3 h-3" /> All Patterns
                          </button>
                          <div>
                            <h4 className="font-serif text-base font-bold text-[#2A211C]">
                              {selectedBrowsePattern.styleNumber} — {selectedBrowsePattern.displayName || selectedBrowsePattern.productName}
                            </h4>
                            {selectedBrowsePattern.productName && selectedBrowsePattern.productName !== selectedBrowsePattern.displayName && (
                              <p className="text-[10px] text-stone-400 mt-0.5">
                                ERP Pattern Name: <span className="font-mono text-stone-500">{selectedBrowsePattern.productName}</span>
                              </p>
                            )}
                            <p className="text-[10px] text-stone-400 mt-0.5">
                              Every Fabric Color / Print variant the ERP knows for this pattern. Make a not-live one
                              live, or unlist/relist/edit one that already is — new variants only ever come from the
                              ERP's own Create Barcode SKU page.
                            </p>
                          </div>
                          {(() => {
                            // One pass over the ERP's variants, each paired
                            // with its live Firestore product (if any).
                            const withMatch = selectedBrowsePattern.variants.map((variant, vIdx) => ({
                              variant,
                              vIdx,
                              match: liveProductByVariantKey.get(
                                productVariantKey(selectedBrowsePattern.styleNumber, variant.fabricColor || '', variant.noPrints ? '' : (variant.printName || ''), variant.noPrints)
                              )
                            }));
                            const isRowLive = (m: Product | undefined): m is Product => !!m && m.status !== 'archived' && m.status !== 'draft';

                            // Every live print of this style, in the admin's
                            // chosen display order — the same sort
                            // productGrouping.ts applies on the storefront
                            // (shop grid representative, Print selector), so
                            // the Up/Down buttons below move a print exactly
                            // where the customer will see it.
                            const liveSiblingsSorted = withMatch
                              .filter((x) => isRowLive(x.match))
                              .sort((a, b) => ((a.match as Product).variantSortOrder ?? a.vIdx) - ((b.match as Product).variantSortOrder ?? b.vIdx) || a.vIdx - b.vIdx)
                              .map(x => x.match as Product);

                            // Live rows first (in that reorderable
                            // sequence), then not-yet-live/draft/archived
                            // ones after, in their original ERP order.
                            const orderedRows = [
                              ...liveSiblingsSorted.map(p => withMatch.find(x => x.match?.id === p.id)!),
                              ...withMatch.filter((x) => !isRowLive(x.match))
                            ];

                            return (
                          <div className="space-y-2">
                            {orderedRows.map(({ variant, vIdx, match }) => {
                              const label = `${variant.fabricColor ? `${variant.fabricColor} — ` : ''}${variant.noPrints ? 'Solid' : (variant.printName || 'Untitled print')}`;
                              const isLive = isRowLive(match);
                              const isArchived = !!match && match.status === 'archived';
                              const isDraft = !!match && match.status === 'draft';
                              const liveIdx = isLive ? liveSiblingsSorted.findIndex(p => p.id === match.id) : -1;
                              return (
                                <div key={vIdx} className="flex items-center justify-between gap-3 border border-stone-200 rounded-lg px-3 py-2.5 bg-white">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-stone-800 truncate">{label}</p>
                                    <p className="text-[10px] text-stone-400">
                                      {variant.sizes.map(s => s.size).join(', ')} · <span className="font-mono">{variant.baseSku}</span>
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {isLive && liveSiblingsSorted.length > 1 && (
                                      <div className="flex items-center gap-0.5 mr-1">
                                        <button
                                          type="button"
                                          onClick={() => handleReorderPrintVariant(liveSiblingsSorted, match!.id, 'up')}
                                          disabled={liveIdx <= 0}
                                          title="Move this print earlier"
                                          className="p-1 rounded hover:bg-stone-100 text-stone-500 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleReorderPrintVariant(liveSiblingsSorted, match!.id, 'down')}
                                          disabled={liveIdx === -1 || liveIdx >= liveSiblingsSorted.length - 1}
                                          title="Move this print later"
                                          className="p-1 rounded hover:bg-stone-100 text-stone-500 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                    <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                      isLive ? 'bg-green-100 text-green-800' : isDraft ? 'bg-amber-100 text-amber-700' : 'bg-stone-100 text-stone-500'
                                    }`}>
                                      {isLive ? `Live #${liveIdx + 1}` : isDraft ? 'Draft' : isArchived ? 'Unlisted' : 'Not Live'}
                                    </span>
                                    {!match && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          applyPickedVariant(selectedBrowsePattern, variant);
                                          setShowProductForm(true);
                                          navigate('/admin/products/new');
                                        }}
                                        className="px-2.5 py-1 rounded bg-[#2A211C] text-white text-[10px] font-bold uppercase tracking-wide hover:bg-[#B08D57] transition-colors"
                                      >
                                        Make Live
                                      </button>
                                    )}
                                    {match && (
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/admin/products/${match.id}/edit`)}
                                        className="px-2.5 py-1 rounded bg-stone-100 text-stone-700 text-[10px] font-bold uppercase tracking-wide hover:bg-stone-200 transition-colors"
                                      >
                                        Edit
                                      </button>
                                    )}
                                    {isLive && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetProductLiveStatus(match!, 'archived')}
                                        className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 text-[10px] font-bold uppercase tracking-wide hover:bg-amber-100 transition-colors"
                                      >
                                        Unlist
                                      </button>
                                    )}
                                    {isArchived && (
                                      <button
                                        type="button"
                                        onClick={() => handleSetProductLiveStatus(match!, 'published')}
                                        className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wide hover:bg-emerald-100 transition-colors"
                                      >
                                        Relist
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <div className="relative md:w-1/2">
                              <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
                              <input
                                type="text"
                                value={patternBrowserFilter}
                                onChange={(e) => setPatternBrowserFilter(e.target.value)}
                                placeholder="Filter by Pattern/Style Number or name…"
                                className="w-full pl-9 pr-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white font-medium text-stone-800"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={handleSyncPatternsFromErp}
                              disabled={patternBrowserLoading}
                              title="Pull any newly created styles/patterns from the ERP"
                              className="bg-white border border-[#B08D57]/40 hover:bg-[#B08D57]/5 text-[#B08D57] py-2 px-4 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shrink-0 w-fit"
                            >
                              <RefreshCw className={`w-4 h-4 ${patternBrowserLoading ? 'animate-spin' : ''}`} />
                              <span>{patternBrowserLoading ? 'Syncing…' : 'Sync Styles from ERP'}</span>
                            </button>
                          </div>
                          {patternBrowserList.length === 0 ? (
                            <p className="text-xs text-stone-400">
                              No patterns found in the ERP for this brand yet — create one from the ERP's Inventory →
                              Create Barcode SKU page first.
                            </p>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                              {patternBrowserList
                                .filter(p => {
                                  const term = patternBrowserFilter.trim().toLowerCase();
                                  if (!term) return true;
                                  return p.styleNumber.toLowerCase().includes(term)
                                    || p.productName.toLowerCase().includes(term)
                                    || p.displayName.toLowerCase().includes(term);
                                })
                                .map(pattern => {
                                  const liveCount = pattern.variants.filter(v => {
                                    const m = liveProductByVariantKey.get(
                                      productVariantKey(pattern.styleNumber, v.fabricColor || '', v.noPrints ? '' : (v.printName || ''), v.noPrints)
                                    );
                                    return !!m && m.status !== 'archived' && m.status !== 'draft';
                                  }).length;
                                  return (
                                    <button
                                      key={pattern.styleNumber}
                                      type="button"
                                      onClick={() => setSelectedBrowsePattern(pattern)}
                                      className="text-left border border-stone-200 rounded-lg p-3 bg-white hover:border-[#B08D57] hover:shadow-sm transition-all space-y-1"
                                    >
                                      <p className="text-[10px] font-mono font-bold text-stone-400">{pattern.styleNumber}</p>
                                      <p className="text-xs font-bold text-stone-800 truncate">{pattern.displayName || pattern.productName}</p>
                                      <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                        liveCount === 0 ? 'bg-stone-100 text-stone-500' : liveCount === pattern.variants.length ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-700'
                                      }`}>
                                        {liveCount}/{pattern.variants.length} live
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                      )
                    )}
    </>
  );

  return (
    <div className={!isLoggedIn ? 'max-w-7xl mx-auto px-4 sm:px-6 py-6' : ''} id="admin-root-container">
      {!isLoggedIn ? (
        /* LOGIN PANEL */
        <div className="min-h-[60vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-8 bg-white p-8 md:p-10 rounded-xl shadow-xl border border-[#E5D2BC]/20 relative overflow-hidden">
            
            {/* Top design accent */}
            <div className="absolute top-0 inset-x-0 h-1.5 bg-[#B08D57]" />

            <div className="text-center space-y-2">
              <div className="inline-flex p-3 rounded-full bg-[#2A211C] text-[#FBF6EE] mb-2">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-[#2A211C]">
                Sa and Sha Admin
              </h2>
              <p className="text-stone-500 text-xs font-sans">
                Secure executive access panel for order processing
              </p>
            </div>

            <form className="mt-8 space-y-6" onSubmit={handleLogin}>
              {authError && (
                <div className="p-3.5 bg-red-50 text-red-700 text-xs rounded-lg border border-red-100 flex gap-2 font-sans">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="rounded-md space-y-4 font-sans text-xs">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold tracking-wider uppercase text-stone-500 block">
                    Administrative Email
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Enter administrative email"
                      className="w-full pl-9 pr-3 py-2.5 rounded border border-[#E5D2BC]/30 focus:outline-none focus:ring-1 focus:ring-[#B08D57] focus:border-[#B08D57] bg-stone-50 text-[#2A211C] font-medium"
                      id="admin-email-input"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold tracking-wider uppercase text-stone-500 block">
                      Access Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotStatus('idle');
                        setForgotEmail('');
                        setShowForgotModal(true);
                      }}
                      className="text-[10px] font-bold text-[#B08D57] hover:underline uppercase tracking-wider cursor-pointer"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full pl-9 pr-10 py-2.5 rounded border border-[#E5D2BC]/30 focus:outline-none focus:ring-1 focus:ring-[#B08D57] focus:border-[#B08D57] bg-stone-50 text-[#2A211C] font-medium"
                      id="admin-password-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(prev => !prev)}
                      tabIndex={-1}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-3 text-stone-400 hover:text-[#B08D57] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Google Authenticator (MFA) Code Input */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold tracking-wider uppercase text-stone-500 block">
                    Google Authenticator 6-Digit Code (MFA)
                  </label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      pattern="\d{6}"
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit verification code"
                      className="w-full pl-9 pr-3 py-2.5 rounded border border-[#E5D2BC]/30 focus:outline-none focus:ring-1 focus:ring-[#B08D57] focus:border-[#B08D57] bg-stone-50 text-[#2A211C] font-medium tracking-[0.1em] text-center text-sm"
                      id="admin-totp-input"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-[#2A211C] hover:bg-[#322c24] text-[#FBF6EE] font-sans font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-lg transition-colors cursor-pointer shadow-md flex items-center justify-center gap-2"
                id="admin-login-submit"
              >
                <span>Authorize Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Autofill Sandbox Email Button - ONLY rendered in preview/dev environment */}
            {isPreviewEnvironment() && (
              <>
                <div className="relative flex py-2 items-center">
                  <div className="flex-grow border-t border-stone-100"></div>
                  <span className="flex-shrink mx-4 text-stone-400 text-[10px] uppercase font-bold tracking-wider font-sans">Or</span>
                  <div className="flex-grow border-t border-stone-100"></div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEmail(ADMIN_EMAIL);
                    showToast('Autofilled admin email. Enter password and your 6-digit Authenticator code.');
                  }}
                  className="w-full bg-stone-50 hover:bg-stone-100 text-[#2A211C] font-sans font-bold text-xs uppercase tracking-widest py-3 px-4 rounded-lg transition-colors cursor-pointer border border-[#E5D2BC]/30 flex items-center justify-center gap-2 shadow-sm"
                  id="admin-login-bypass"
                >
                  <span>Autofill Sandbox Email</span>
                  <span className="text-[9px] bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded border border-amber-200/50 font-mono font-bold tracking-normal shrink-0">Preview</span>
                </button>
              </>
            )}

            {/* Quick Helper Credentials Tip for Demo Verification */}
            <div className="pt-4 border-t border-stone-100 text-center">
              <span className="text-[10px] text-stone-400 font-sans tracking-wide">
                Secure 2FA validation configured and strictly active by design.
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* ADMIN DASHBOARD */
        <AdminShell
          brandName="Sa and Sha"
          accentColor="#B08D57"
          navSections={adminNavSections}
          activeTab={activeTab}
          onTabChange={(key) => setActiveTab(key as typeof activeTab)}
          pageLabel={adminPageLabels[activeTab] || 'Admin'}
          onRefresh={loadOrders}
          isRefreshing={isLoading}
          onLogout={handleLogout}
        >
          {/* A direct visit/refresh on an edit URL needs the catalog
              loaded before it can look up which product to show. */}
          {routeParams.productId && !showProductForm && !isProductsLoaded && (
            <div className="flex items-center justify-center py-24 text-stone-400 text-xs font-sans font-bold uppercase tracking-wider">
              Loading product...
            </div>
          )}

          {/* Tab content is hidden (not unmounted) while the product form
              page is open, so its own tab dashboard state survives a
              Cancel/Save back-navigation without a reload. */}
          <div hidden={showProductForm || (!!routeParams.productId && !isProductsLoaded)}>
          {activeTab === 'identity' && (
            <AdminIdentityManagementTab adminToken={adminToken} showToast={showToast} />
          )}

          {activeTab === 'tax-master' && (
            <TaxMasterAdminTab adminToken={adminToken} showToast={showToast} />
          )}

          {activeTab === 'category-master' && (
            <CategoryMasterAdminTab adminToken={adminToken} showToast={showToast} />
          )}

          {activeTab === 'material-type-master' && (
            <SimpleMasterListTab
              title="Material Type Master"
              description="Fabric/material options offered on the product form's Material Type dropdown."
              endpoint="/api/admin/material-types"
              addLabel="New material type"
              namePlaceholder="e.g. Rayon"
              adminToken={adminToken}
              showToast={showToast}
            />
          )}

          {activeTab === 'fit-profile-master' && (
            <SimpleMasterListTab
              title="Fit Profile Master"
              description="Fit options offered on the product form's Fit Profile dropdown, and as a Fits filter on the storefront."
              endpoint="/api/admin/fit-profiles"
              addLabel="New fit profile"
              namePlaceholder="e.g. Oversized"
              adminToken={adminToken}
              showToast={showToast}
            />
          )}

          {activeTab === 'rewards-policy' && (
            <RewardsPolicySettings adminToken={adminToken} />
          )}

          {activeTab === 'boxd-webhook' && (
            <BoxdWebhookSettings adminToken={adminToken} />
          )}

          {activeTab === 'credit-notes' && (
            <AdminCreditNotesTab adminToken={adminToken} showToast={showToast} />
          )}

          {activeTab === 'homepage-media' && (
            <HomepageMediaAdmin getAdminAuthToken={getAdminAuthToken} />
          )}

          {activeTab === 'reviews' && (
            <AdminReviewsTab allProducts={allProducts} refreshProducts={refreshProducts} showToast={showToast} />
          )}

          {activeTab === 'appointments' && (
            <AdminAppointmentsTab showToast={showToast} />
          )}

          {activeTab === 'orders' && (
            <div className="space-y-6 animate-fade-in">
              {/* METRIC CARDS GRID */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" id="admin-metrics-row">
                <div className="bg-white p-5 rounded-xl border border-[#E5D2BC]/20 shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between text-[#2A211C]/50">
                    <span className="text-[10px] font-bold tracking-wider uppercase font-sans">Total Revenue</span>
                    <DollarSign className="w-4 h-4 text-[#B08D57]" />
                  </div>
                  <div className="font-serif text-lg md:text-2xl font-bold text-[#2A211C]">
                    ₹{totalRevenue.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-stone-400 font-sans tracking-wide">
                    Excludes cancelled orders
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[#E5D2BC]/20 shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between text-[#2A211C]/50">
                    <span className="text-[10px] font-bold tracking-wider uppercase font-sans">Total Orders</span>
                    <ShoppingBag className="w-4 h-4 text-stone-600" />
                  </div>
                  <div className="font-serif text-lg md:text-2xl font-bold text-[#2A211C]">
                    {totalOrdersCount}
                  </div>
                  <div className="text-[10px] text-stone-400 font-sans tracking-wide">
                    All historical checkouts
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[#E5D2BC]/20 shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between text-[#2A211C]/50">
                    <span className="text-[10px] font-bold tracking-wider uppercase font-sans">Active Processing</span>
                    <Clock className="w-4 h-4 text-[#B08D57]" />
                  </div>
                  <div className="font-serif text-lg md:text-2xl font-bold text-[#2A211C]">
                    {activeOrdersCount}
                  </div>
                  <div className="text-[10px] text-stone-400 font-sans tracking-wide">
                    Placed or Processing status
                  </div>
                </div>

                <div className="bg-white p-5 rounded-xl border border-[#E5D2BC]/20 shadow-sm space-y-1.5">
                  <div className="flex items-center justify-between text-[#2A211C]/50">
                    <span className="text-[10px] font-bold tracking-wider uppercase font-sans">Average Value</span>
                    <TrendingUp className="w-4 h-4 text-[#C98A82]" />
                  </div>
                  <div className="font-serif text-lg md:text-2xl font-bold text-[#2A211C]">
                    ₹{Math.round(averageOrderValue).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-stone-400 font-sans tracking-wide">
                    Value per cart order
                  </div>
                </div>
              </div>

              {/* FILTER AND SEARCH BAR */}
              <div className="bg-white p-4 rounded-xl border border-[#E5D2BC]/20 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative md:w-1/3 font-sans text-xs">
                  <Search className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search ID, Customer, City, PIN..."
                    className="w-full pl-9 pr-3 py-2.5 rounded border border-stone-200 focus:outline-none focus:ring-1 focus:ring-[#B08D57] focus:border-[#B08D57] bg-stone-50 text-stone-800"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold tracking-wider uppercase text-stone-400 mr-2 font-sans">Status:</span>
                  {['All', 'Paid', 'Placed', 'Processing', 'Dispatched', 'Delivered', 'Cancelled', 'Refund Initiated', 'Refund Completed'].map((status) => (
                    <button
                      key={status}
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-full text-[10px] font-sans font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                        statusFilter === status 
                          ? 'bg-[#2A211C] text-[#FBF6EE]' 
                          : 'bg-stone-100 hover:bg-stone-200 text-[#2A211C]/70'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {/* ORDERS REGISTRY LIST TABLE */}
              <div className="bg-white rounded-xl border border-[#E5D2BC]/20 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-sans text-xs md:text-sm">
                    <thead>
                      <tr className="bg-[#2A211C] text-[#FBF6EE] text-[10px] font-bold tracking-widest uppercase border-b border-stone-800">
                        <th className="p-4">Order ID</th>
                        <th className="p-4">Date</th>
                        <th className="p-4">Customer</th>
                        <th className="p-4">Location</th>
                        <th className="p-4 text-right">Grand Total</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-[#2A211C]">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-12 text-center text-stone-400 space-y-2">
                            <ShoppingBag className="w-8 h-8 mx-auto text-stone-300" />
                            <p className="font-medium text-xs">No orders match your filters or query</p>
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((order) => {
                          const dateObj = new Date(order.created_at);
                          const formattedDate = dateObj.toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                          });
                          const formattedTime = dateObj.toLocaleTimeString('en-IN', {
                            hour: '2-digit',
                            minute: '2-digit'
                          });

                          return (
                            <tr key={order.order_id} className="hover:bg-stone-50 transition-colors">
                              <td className="p-4 font-mono font-bold text-stone-900">
                                {order.order_id}
                              </td>
                              <td className="p-4 text-stone-500 whitespace-nowrap">
                                <div className="font-medium text-stone-700">{formattedDate}</div>
                                <div className="text-[10px] text-stone-400 mt-0.5">{formattedTime}</div>
                              </td>
                              <td className="p-4">
                                <div className="font-bold text-stone-800">{order.customer_name}</div>
                                <div className="text-[10px] text-stone-400 font-medium mt-0.5">{order.customer_phone}</div>
                              </td>
                              <td className="p-4 text-stone-600 font-medium">
                                <div>{order.city}</div>
                                <div className="text-[10px] text-stone-400 mt-0.5">{order.state} ({order.pincode})</div>
                              </td>
                              <td className="p-4 text-right font-serif font-bold text-stone-900">
                                ₹{Number(order.grand_total).toLocaleString('en-IN')}
                              </td>
                              <td className="p-4 whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded text-[9px] font-bold uppercase tracking-wider ${getOrderStatusBadgeClass(order.status)}`}>
                                  {(order.status || 'placed').replace('_', ' ')}
                                </span>
                              </td>
                              <td className="p-4 text-center whitespace-nowrap">
                                <button
                                  onClick={() => setSelectedOrder(order)}
                                  className="px-3 py-1.5 bg-[#2A211C] hover:bg-[#322c24] text-white text-[10px] font-bold uppercase tracking-wider rounded transition-colors cursor-pointer"
                                >
                                  Details
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PRODUCT CATALOG & MANAGER VIEW */}
          {activeTab === 'products' && (
            <div className="space-y-6 animate-fade-in">
              {/* VIEW TOGGLE — Product List (flat, searchable/sortable table)
                  vs. Browse by Style (the ERP Pattern Browser — how a new
                  print/color actually goes live, and the fastest way to see
                  how many styles exist and which of their prints are live). */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProductCatalogView('list')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    productCatalogView === 'list' ? 'bg-[#2A211C] text-white' : 'bg-white border border-stone-200 text-stone-500 hover:border-[#B08D57]/50'
                  }`}
                >
                  Product List
                </button>
                <button
                  type="button"
                  onClick={() => setProductCatalogView('styles')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    productCatalogView === 'styles' ? 'bg-[#2A211C] text-white' : 'bg-white border border-stone-200 text-stone-500 hover:border-[#B08D57]/50'
                  }`}
                >
                  Browse by Style
                </button>
              </div>

              {productCatalogView === 'styles' ? (
                <div className="bg-white rounded-xl border border-[#E5D2BC]/20 shadow-sm p-6">
                  {renderPatternBrowserBody()}
                </div>
              ) : (
              <>
              <div className="bg-white p-4 rounded-xl border border-[#E5D2BC]/20 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Search Input */}
                <div className="relative md:w-1/3 font-sans text-xs">
                  <Search className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search product catalog by Name, SKU, color..."
                    className="w-full pl-9 pr-3 py-2.5 rounded border border-stone-200 focus:outline-none focus:ring-1 focus:ring-[#B08D57] focus:border-[#B08D57] bg-stone-50 text-stone-800"
                  />
                </div>

                {/* Category/Sort filters & actions */}
                <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 w-full md:w-auto">
                  <button
                    type="button"
                    onClick={handleCleanupPlaceholderTemplates}
                    title="One-time repair: permanently removes, for every visitor, every product this browser has ever deleted locally (including the stuck &quot;[Placeholder]&quot; templates) — even if this browser already hides them so they're not shown below to re-delete."
                    className="text-[10px] font-bold uppercase tracking-wider text-red-500 hover:text-red-700 underline decoration-dotted"
                  >
                    Sync Locally-Deleted Products
                  </button>
                  <button
                    type="button"
                    onClick={handleResetFakeRatings}
                    title='One-time repair: resets every product still showing the old fabricated "4.5 stars, 1 review" default back to "no reviews yet". Safe to run repeatedly — only touches products holding that exact value.'
                    className="text-[10px] font-bold uppercase tracking-wider text-red-500 hover:text-red-700 underline decoration-dotted"
                  >
                    Reset Fake Ratings
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold tracking-wider uppercase text-stone-400 font-sans">Category:</span>
                    <select
                      value={productCategoryFilter}
                      onChange={(e) => setProductCategoryFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg bg-stone-100 text-xs text-[#2A211C] font-bold uppercase border-none focus:ring-1 focus:ring-[#B08D57]"
                    >
                      <option value="All">All Categories</option>
                      <option value="dresses">Dresses</option>
                      <option value="tops-shirts">Top & Shirts</option>
                      <option value="shorts-skirts">Shorts & Skirts</option>
                      <option value="co-ord-sets">Co-Ord Sets</option>
                      <option value="jackets">Jackets</option>
                      <option value="bags-pouches">Bags & Pouches</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold tracking-wider uppercase text-stone-400 font-sans">Sort by:</span>
                    <select
                      value={productSort}
                      onChange={(e) => setProductSort(e.target.value as typeof productSort)}
                      className="px-3 py-2 rounded-lg bg-stone-100 text-xs text-[#2A211C] font-bold uppercase border-none focus:ring-1 focus:ring-[#B08D57]"
                    >
                      <option value="newest">Posted Date (Newest)</option>
                      <option value="oldest">Posted Date (Oldest)</option>
                      <option value="styleNumber">Style Number</option>
                      <option value="name">Name (A-Z)</option>
                      <option value="priceLow">Price (Low to High)</option>
                      <option value="priceHigh">Price (High to Low)</option>
                    </select>
                  </div>

                  <button
                    onClick={() => handleSyncPricesFromErp(false)}
                    disabled={syncingPrices}
                    title="Pull current MRP/Selling Price for every barcode-linked product from the ERP"
                    className="bg-white border border-[#B08D57]/40 hover:bg-[#B08D57]/5 text-[#B08D57] py-2 px-4 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingPrices ? 'animate-spin' : ''}`} />
                    <span>{syncingPrices ? 'Syncing…' : 'Sync Prices from ERP'}</span>
                  </button>
                </div>
              </div>

              {/* PRODUCTS LIST TABLE */}
              <div className="bg-white rounded-xl border border-[#E5D2BC]/20 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-sans text-xs md:text-sm">
                    <thead>
                      <tr className="bg-[#2A211C] text-[#FBF6EE] text-[10px] font-bold tracking-widest uppercase border-b border-stone-800">
                        <th className="p-4 w-16">Preview</th>
                        <th className="p-4">Product details</th>
                        <th className="p-4">SKU Code</th>
                        <th className="p-4">Style No.</th>
                        <th className="p-4">Category</th>
                        <th className="p-4">Price (INR)</th>
                        <th className="p-4">Sizes & Stock</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-[#2A211C]">
                      {filteredProducts.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-12 text-center text-stone-400 space-y-2">
                            <Package className="w-8 h-8 mx-auto text-stone-300" />
                            <p className="font-medium text-xs">No products found in Firestore catalog</p>
                            <button
                              onClick={() => navigate('/admin/products/new')}
                              className="text-[#B08D57] hover:underline font-bold text-xs"
                            >
                              Create your first product now
                            </button>
                          </td>
                        </tr>
                      ) : (
                        filteredProducts.map((product) => (
                          <tr key={product.id} className="hover:bg-stone-50 transition-colors">
                            <td className="p-4">
                              <img
                                src={product.images && product.images[0] ? product.images[0] : 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=100'}
                                alt=""
                                className="w-10 h-12 object-cover rounded bg-stone-100 border border-stone-200 shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            </td>
                            <td className="p-4">
                              <div className="font-bold text-stone-900">{product.name}</div>
                              <div className="text-[10px] text-stone-400 mt-0.5 whitespace-nowrap">
                                Color: <strong className="text-stone-700">{product.color || 'Natural'}</strong> • Fit: <strong className="text-stone-700">{product.fit || 'Regular'}</strong>
                              </div>
                            </td>
                            <td className="p-4 font-mono text-stone-600 font-medium">
                              {product.sku || 'N/A'}
                            </td>
                            <td className="p-4 font-mono text-stone-600 font-medium">
                              {product.styleNumber || '—'}
                            </td>
                            <td className="p-4">
                              <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                                {product.category}
                              </span>
                            </td>
                            <td className="p-4 font-serif font-bold text-stone-900">
                              <div>₹{product.price.toLocaleString('en-IN')}</div>
                              {product.compareAtPrice ? (
                                <div className="text-[10px] text-stone-400 line-through font-sans">₹{product.compareAtPrice.toLocaleString('en-IN')}</div>
                              ) : null}
                            </td>
                            <td className="p-4">
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {product.sizes && product.sizes.length > 0 ? (
                                  product.sizes.map(size => {
                                    const qty = product.stock?.[size] ?? 0;
                                    return (
                                      <span
                                        key={size}
                                        className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase font-mono border ${
                                          qty === 0 
                                            ? 'bg-red-50 text-red-700 border-red-100' 
                                            : qty <= 5 
                                              ? 'bg-amber-50 text-amber-800 border-amber-100' 
                                              : 'bg-stone-50 text-stone-700 border-stone-200'
                                        }`}
                                        title={`Stock quantity: ${qty}`}
                                      >
                                        {size}: {qty}
                                      </span>
                                    );
                                  })
                                ) : (
                                  <span className="text-red-500 font-semibold text-[10px]">No sizes selected</span>
                                )}
                              </div>
                            </td>
                            <td className="p-4 whitespace-nowrap">
                              <span className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wider ${
                                product.status === 'archived'
                                  ? 'bg-stone-100 text-stone-500'
                                  : product.status === 'draft'
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-green-100 text-green-800'
                              }`}>
                                {product.status === 'archived' ? 'Unlisted' : (product.status || 'published')}
                              </span>
                            </td>
                            <td className="p-4 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => navigate(`/admin/products/${product.id}/edit`)}
                                  className="p-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded transition-colors cursor-pointer"
                                  title="Edit Product"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                {product.status === 'archived' ? (
                                  <button
                                    onClick={() => handleSetProductLiveStatus(product, 'published')}
                                    className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded transition-colors cursor-pointer"
                                    title="Relist — make this live on the storefront again"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleSetProductLiveStatus(product, 'archived')}
                                    className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded transition-colors cursor-pointer"
                                    title="Unlist — hide from the storefront without deleting it or touching the ERP"
                                  >
                                    <EyeOff className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeleteProduct(product.id, product.name)}
                                  className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded transition-colors cursor-pointer"
                                  title="Delete Product permanently"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              </>
              )}
            </div>
          )}
          </div>

          {/* ADD / EDIT PRODUCT FORM — its own full page (not a modal), so
              validation errors and toasts are never hidden behind it, and
              it has a real URL (/admin/products/new or .../:id/edit). */}
          {showProductForm && (
            <div className="bg-white rounded-xl shadow-sm border border-[#E5D2BC]/20 w-full flex flex-col font-sans">
                {/* Form Header — scrolls with the page; AdminShell already
                    owns the sticky top bar, so this can't also stick to
                    top:0 without the two fighting for the same spot. */}
                <div className="p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50 rounded-t-xl">
                  <div>
                    <button
                      type="button"
                      onClick={closeProductForm}
                      className="text-[10px] font-bold uppercase tracking-wider text-stone-400 hover:text-[#B08D57] flex items-center gap-1 mb-1"
                    >
                      <ChevronLeft className="w-3 h-3" /> Back to Product Catalog
                    </button>
                    <h3 className="font-serif text-lg font-bold text-[#2A211C]">
                      {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Create Brand-New Product'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Discard unsaved changes?')) {
                        closeProductForm();
                      }
                    }}
                    className="p-1.5 rounded-full hover:bg-stone-200 text-stone-500 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Form Main Body Content, OR the Pattern Browser when
                    creating a new product and no variant is picked yet —
                    new print variants only ever come from the ERP's own
                    Create Barcode SKU page now, so there's nothing to
                    build here beyond browsing/picking one. */}
                {(!editingProduct && !isPatternLocked) ? (
                  <div className="p-6 space-y-4">
                    {renderPatternBrowserBody()}
                  </div>
                ) : (
                <form onSubmit={uploadAndSaveProduct} className="p-6 space-y-6 flex-1 text-xs text-stone-700">
                  {!editingProduct && (
                    <div className="border border-[#B08D57]/30 bg-[#B08D57]/5 rounded-xl p-4 space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                        Barcode SKU / Pattern <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[11px] font-mono font-semibold text-[#2A211C]">
                          {pickedPattern ? `${pickedPattern.styleNumber} — ${pickedPattern.productName}` : formStyleNumber}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPatternLocked(false);
                            setPickedErpSkuBySize({});
                            setSelectedBrowsePattern(pickedPattern);
                            setPickedPattern(null);
                            setFormStyleNumber('');
                            setFormFabricColor('');
                            setFormColor('');
                            setFormNoPrints(false);
                            setFormSizes([]);
                            setFormStock({});
                            setFormSku('');
                            setFormPrice('');
                            setFormCompareAtPrice('');
                          }}
                          className="text-[10px] font-bold uppercase tracking-wider text-[#B08D57] hover:underline shrink-0"
                        >
                          Change
                        </button>
                      </div>
                      <p className="text-[10px] text-stone-400">
                        Product Name, Style Number, Fabric Color, Print Name, and Sizes are pulled from the ERP's
                        Barcode SKU and locked. Editing those after this point happens in the ERP, not here.
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* LEFT COLUMN: CORE INFO */}
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Product Name *</label>
                        <input
                          type="text"
                          required
                          disabled={isPatternLocked}
                          value={formName}
                          onChange={(e) => {
                            const newName = e.target.value;
                            setFormName(newName);
                            if (!editingProduct && (!formSlug || formSlug === slugify(formName))) {
                              setFormSlug(slugify(newName));
                            }
                          }}
                          placeholder="e.g. Belgian Heritage Mandarin Collar Shirt"
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800 disabled:bg-stone-100 disabled:text-stone-500"
                        />
                        {isPatternLocked && <p className="text-[10px] text-stone-400">Locked — from the picked Barcode SKU.</p>}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">URL Slug (SEO Permalink){!editingProduct && ' *'}</label>
                        <input
                          type="text"
                          value={formSlug}
                          onChange={(e) => setFormSlug(slugify(e.target.value))}
                          placeholder={slugify(formName) || "e.g. floral-wrap-midi-dress"}
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800"
                        />
                        <p className="text-[10px] text-stone-400">Canonical URL: /product/{formSlug || slugify(formName) || "..."}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">SKU Code</label>
                          <div className={`w-full px-3 py-2 border rounded bg-stone-100 font-mono font-medium ${
                            isSkuDuplicate((formSku || '').trim().toUpperCase()) ? 'border-red-400 text-red-600' : 'border-stone-200 text-stone-600'
                          }`}>
                            {formSku || '—'}
                          </div>
                          {isSkuDuplicate((formSku || '').trim().toUpperCase()) ? (
                            <p className="text-[10px] text-red-500 font-semibold">This SKU already exists — adjust Style Number, Fabric Color, or Print Name.</p>
                          ) : (
                            <p className="text-[10px] text-stone-400">Auto-generated from Category + Color — never typed, never changes once created.</p>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Pattern / Style Number</label>
                          <input
                            type="text"
                            disabled={isPatternLocked}
                            value={formStyleNumber}
                            onChange={(e) => setFormStyleNumber(e.target.value)}
                            placeholder="e.g. 0090"
                            className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800 disabled:bg-stone-100 disabled:text-stone-500"
                          />
                          <p className="text-[10px] text-stone-400">The factory's own numbering — required for this product's sizes to become real, orderable stock. Only its first 4 characters appear in the SKU Code.</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Fit Profile *</label>
                          <select
                            value={formFit}
                            onChange={(e) => setFormFit(e.target.value)}
                            className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800"
                          >
                            {availableFitProfiles.length === 0 && <option value={formFit}>{formFit}</option>}
                            {availableFitProfiles.map(fp => (
                              <option key={fp.id} value={fp.name}>{fp.name} Fit</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* CATALOG MERCHANDISING TAXONOMY */}
                      <div className="border border-stone-200 bg-stone-50/70 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-stone-200/80 pb-2">
                          <div className="flex items-center gap-1.5">
                            <Tag className="w-3.5 h-3.5 text-[#B08D57]" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-800">Catalog Classification</span>
                          </div>
                          <span className="text-[9px] font-bold bg-[#B08D57]/10 text-[#B08D57] px-2 py-0.5 rounded-full">Normalized Taxonomy</span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Merchandising Collection{!editingProduct && ' *'}</label>
                            <select
                              value={formCollection}
                              onChange={(e) => handleCollectionChange(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-800 text-xs"
                            >
                              <option value="">-- None / Unassigned --</option>
                              {CANONICAL_COLLECTIONS.map(col => (
                                <option key={col.id} value={col.id}>{col.label}</option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Product Type{!editingProduct && ' *'}</label>
                            <select
                              value={formProductType}
                              onChange={(e) => handleProductTypeChange(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-800 text-xs"
                            >
                              <option value="">-- None / Unassigned --</option>
                              {getAvailableProductTypesForCollection(formCollection).map(pt => (
                                <option key={pt.id} value={pt.id}>{pt.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {getAvailableSubTypesForProductType(formProductType).length > 0 && (
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Product Sub-Type{!editingProduct && ' *'}</label>
                            <select
                              value={formProductSubType}
                              onChange={(e) => setFormProductSubType(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-800 text-xs"
                            >
                              <option value="">-- Standard / No Sub-Type --</option>
                              {getAvailableSubTypesForProductType(formProductType).map(st => (
                                <option key={st.id} value={st.id}>{st.label}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Material Type{!editingProduct && ' *'}</label>
                          <select
                            value={formMaterialType}
                            onChange={(e) => setFormMaterialType(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-800 text-xs"
                          >
                            <option value="">-- None / Unassigned --</option>
                            {availableMaterialTypes.map(mt => (
                              // value is the slugged id (e.g. "cotton") — matches
                              // exactly what pre-existing products already have
                              // stored, back from when this was a hardcoded list.
                              <option key={mt.id} value={mt.id}>{mt.name}</option>
                            ))}
                          </select>
                        </div>

                        <p className="text-[10px] text-stone-500 italic">
                          Enables multi-dimensional discovery (Shop by Collection & Shop by Product) from a single product record.
                        </p>
                      </div>

                      {/* STATUTORY TAX CLASSIFICATION */}
                      <div className="border border-amber-200/80 bg-amber-50/50 rounded-xl p-4 space-y-3">
                        <div className="flex items-center justify-between border-b border-amber-200/70 pb-2">
                          <div className="flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-800" />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">Statutory Tax Classification</span>
                          </div>
                          <span className="text-[9px] font-bold bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full">Tax Master Link</span>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-600 block">Tax Class (tax_class){!editingProduct && ' *'}</label>
                          <select
                            value={formTaxClass}
                            onChange={(e) => setFormTaxClass(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-amber-200 rounded focus:outline-none focus:border-amber-600 bg-white text-stone-800 text-xs font-mono"
                          >
                            <option value="">-- Unassigned / Category Fallback --</option>
                            {SELECTABLE_TAX_CLASSES.map(tc => (
                              <option key={tc.id} value={tc.id}>{tc.label}</option>
                            ))}
                          </select>
                          <p className="text-[10px] text-stone-500">
                            Tax Class links this product to Product Tax Master. HSN and GST rates are managed separately in GST Tax Master.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Shipping Weight — grams (per unit)</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={formWeightGm}
                          onChange={(e) => setFormWeightGm(e.target.value)}
                          placeholder="e.g. 350"
                          className="w-full sm:w-48 px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-900 text-xs font-medium"
                        />
                        <p className="text-[10px] text-stone-500">
                          Used to size the parcel when a Boxd Logistics shipment auto-creates on order confirmation. Leave blank to use a flat per-item estimate.
                        </p>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Short Description{!editingProduct && ' *'}</label>
                        <textarea
                          rows={3}
                          value={formDescription}
                          onChange={(e) => setFormDescription(e.target.value)}
                          placeholder="Brief single-paragraph customer hooks describing the item..."
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Full Description & Fabric details (One per line){!editingProduct && ' *'}</label>
                        <textarea
                          rows={4}
                          value={formDetails}
                          onChange={(e) => setFormDetails(e.target.value)}
                          placeholder="e.g. Soft, breathable fabric&#10;Flattering relaxed fit&#10;Pre-washed for lasting comfort"
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800 font-mono text-[11px]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Care Instructions (One per line){!editingProduct && ' *'}</label>
                        <textarea
                          rows={3}
                          value={formCareInstructions}
                          onChange={(e) => setFormCareInstructions(e.target.value)}
                          placeholder="e.g. Cold gentle machine wash&#10;Dry flat in soft ambient shade&#10;Warm iron on reverse while damp"
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800 font-mono text-[11px]"
                        />
                      </div>
                    </div>

                    {/* RIGHT COLUMN: PRICING, MEDIA & STOCK */}
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Price (INR) *</label>
                          <input
                            type="number"
                            required
                            min="0"
                            value={formPrice}
                            onChange={(e) => setFormPrice(e.target.value)}
                            placeholder="e.g. 3200"
                            disabled={isPatternLocked}
                            className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-[#2A211C] disabled:opacity-60"
                          />
                          {isPatternLocked && <p className="text-[10px] text-stone-400">Locked — set in the ERP's Create Barcode SKU page.</p>}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Discounted / Compare At Price (INR){!editingProduct && ' *'}</label>
                          <input
                            type="number"
                            min="0"
                            value={formCompareAtPrice}
                            onChange={(e) => setFormCompareAtPrice(e.target.value)}
                            placeholder="e.g. 4500"
                            disabled={isPatternLocked}
                            className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-[#2A211C] disabled:opacity-60"
                          />
                          {isPatternLocked && <p className="text-[10px] text-stone-400">Locked — set in the ERP's Create Barcode SKU page.</p>}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Fabric Material specifications{!editingProduct && ' *'}</label>
                        <input
                          type="text"
                          value={formFabric}
                          onChange={(e) => setFormFabric(e.target.value)}
                          placeholder="e.g. 100% Cotton, lightweight weave"
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-stone-800"
                        />
                      </div>

                      {/* FABRIC COLOR & PRINT — this one variant's own
                          SKU/images. Every other variant of this same
                          Style Number lives as its own separate Firestore
                          product, made live one at a time from the
                          Pattern Browser instead of added here (see
                          productGrouping.ts for how they group onto one
                          storefront page). */}
                      <div className="space-y-3 border border-stone-100 p-4 rounded-xl">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Fabric Color & Print *</label>
                          <p className="text-[10px] text-stone-400 mt-0.5">
                            This variant's own Fabric Color / Print combination. To add another print of this same
                            Style Number, make it live separately from the Pattern Browser.
                          </p>
                        </div>

                        <div className="border border-stone-200 rounded-lg p-3 bg-white space-y-3">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Fabric Color</label>
                              <input
                                type="text"
                                disabled={isPatternLocked}
                                value={formFabricColor}
                                onChange={(e) => setFormFabricColor(e.target.value)}
                                placeholder="e.g. White, Black"
                                className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-[#2A211C] disabled:bg-stone-100 disabled:text-stone-400"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Print Name</label>
                              <input
                                type="text"
                                value={formColor}
                                onChange={(e) => setFormColor(e.target.value)}
                                disabled={formNoPrints || isPatternLocked}
                                placeholder="e.g. Pink Checks, Blush Floral"
                                className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-medium text-[#2A211C] disabled:bg-stone-100 disabled:text-stone-400"
                              />
                            </div>
                          </div>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formNoPrints}
                              disabled={isPatternLocked}
                              onChange={(e) => setFormNoPrints(e.target.checked)}
                              className="rounded border-stone-300 text-[#B08D57] focus:ring-[#B08D57] w-3.5 h-3.5 cursor-pointer"
                            />
                            <span className="text-[10px] text-stone-500">No print — this is a solid fabric</span>
                          </label>
                          {isPatternLocked && <p className="text-[10px] text-stone-400">Locked — from the picked Barcode SKU.</p>}

                          <div className={`px-3 py-2 border rounded bg-stone-100 font-mono font-medium text-[11px] ${
                            isSkuDuplicate((formSku || '').trim().toUpperCase()) ? 'border-red-400 text-red-600' : 'border-stone-200 text-stone-600'
                          }`}>
                            {formSku || '—'}
                          </div>
                          {isSkuDuplicate((formSku || '').trim().toUpperCase()) ? (
                            <p className="text-[10px] text-red-500 font-semibold">This SKU already exists — adjust Style Number, Fabric Color, or Print Name.</p>
                          ) : (
                            <p className="text-[10px] text-stone-400">
                              SKU auto-generated from Category + Style Number + Fabric Color (4 letters) + Print (6
                              letters, by word count: 1 word → first 6; 2 words → first 3 of each; 3+ words → first 2
                              of each).
                            </p>
                          )}

                          {/* Media for this variant */}
                          <div className="space-y-2">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Product Media Images (Minimum 1, Maximum 7) *</label>
                            <div
                              onClick={() => fileInputRef.current?.click()}
                              onDragOver={handleDragOver}
                              onDragLeave={handleDragLeave}
                              onDrop={handleDrop}
                              className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-2 ${
                                isDragging
                                  ? 'border-[#B08D57] bg-[#B08D57]/5'
                                  : 'border-stone-200 hover:border-[#B08D57] hover:bg-stone-50'
                              }`}
                            >
                              <Upload className="w-7 h-7 text-stone-400 animate-pulse" />
                              <span className="text-[11px] font-bold text-stone-700">Drag & drop product photos here or click to browse</span>
                              <span className="text-[9px] text-stone-400 uppercase tracking-wide">JPG, PNG, WEBP formats</span>
                              <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileSelect}
                                multiple
                                accept="image/*"
                                className="hidden"
                              />
                            </div>

                            {formMediaSlots.length > 1 && (
                              <p className="text-[10px] text-stone-400">
                                Use the arrows to choose which photo shows first on the storefront — the 1st photo is the product's main/cover image.
                              </p>
                            )}
                            <div className="flex flex-wrap gap-2 pt-2">
                              {formMediaSlots.map((slot, idx) => {
                                const previewUrl = slot.kind === 'uploaded' ? slot.url : URL.createObjectURL(slot.file);
                                return (
                                  <div key={slot.id} className="relative w-16 h-20 bg-stone-100 border border-stone-200 rounded overflow-hidden group">
                                    <img
                                      src={previewUrl}
                                      alt=""
                                      className="w-full h-full object-cover"
                                      referrerPolicy="no-referrer"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => removeMediaSlot(slot.id)}
                                      className="absolute top-0.5 right-0.5 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                    {formMediaSlots.length > 1 && (
                                      <div className="absolute top-0.5 left-0.5 flex flex-col gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                          type="button"
                                          onClick={() => moveMediaSlot(slot.id, 'up')}
                                          disabled={idx === 0}
                                          className="p-0.5 bg-white/90 rounded-full text-stone-700 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowUp className="w-2.5 h-2.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => moveMediaSlot(slot.id, 'down')}
                                          disabled={idx === formMediaSlots.length - 1}
                                          className="p-0.5 bg-white/90 rounded-full text-stone-700 hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowDown className="w-2.5 h-2.5" />
                                        </button>
                                      </div>
                                    )}
                                    <div className={`absolute bottom-0 inset-x-0 text-[8px] text-white text-center font-bold py-0.5 ${
                                      slot.kind === 'uploaded' ? 'bg-black/60' : 'bg-[#C98A82]'
                                    }`}>
                                      {idx === 0 ? '1st Photo' : slot.kind === 'uploaded' ? 'Active' : 'Pending'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Color Palette Accent Hex</label>
                          <div className="flex gap-2">
                            <input
                              type="color"
                              value={formColorHex || '#FFFFFF'}
                              onChange={(e) => setFormColorHex(e.target.value)}
                              className="w-10 h-9 p-0.5 border border-stone-200 rounded cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={formColorHex}
                              onChange={(e) => setFormColorHex(e.target.value)}
                              placeholder="Leave blank for prints — e.g. #FBF6EE"
                              className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-mono text-[11px] text-stone-800"
                            />
                            {formColorHex && (
                              <button
                                type="button"
                                onClick={() => setFormColorHex('')}
                                className="shrink-0 px-2 text-[10px] font-bold uppercase text-stone-400 hover:text-stone-600"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <p className="text-[10px] text-stone-400">
                            Optional — only draws a flat color swatch dot on the product page, doesn't affect SKU or stock.
                            Best for solids; for a print, leave this blank and let the Print selector's own photo thumbnails
                            do the job instead.
                          </p>
                        </div>
                      </div>

                      {effectiveLegacyCategory === 'tops-shirts' && (
                        <div className="grid grid-cols-2 gap-4 border border-[#E5D2BC]/10 p-3 rounded-lg bg-stone-50">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Collar Style *</label>
                            <input
                              type="text"
                              value={formCollar}
                              onChange={(e) => setFormCollar(e.target.value)}
                              placeholder="Spread, Mandarin, Button-Down"
                              className="w-full px-2 py-1.5 border border-stone-200 rounded focus:outline-none bg-white text-stone-800"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Sleeve Cut *</label>
                            <input
                              type="text"
                              value={formSleeve}
                              onChange={(e) => setFormSleeve(e.target.value)}
                              placeholder="Full Sleeve, Half Sleeve"
                              className="w-full px-2 py-1.5 border border-stone-200 rounded focus:outline-none bg-white text-stone-800"
                            />
                          </div>
                        </div>
                      )}

                      {effectiveLegacyCategory === 'dresses' && (
                        <div className="border border-[#E5D2BC]/10 p-3 rounded-lg bg-stone-50">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Dress Length{!editingProduct && ' *'}</label>
                            <select
                              value={formDressLength}
                              onChange={(e) => setFormDressLength(e.target.value)}
                              className="w-full px-2 py-1.5 border border-stone-200 rounded focus:outline-none bg-white text-stone-800"
                            >
                              <option value="">-- Select Dress Length --</option>
                              <option value="Mini">Mini</option>
                              <option value="Cocktail">Cocktail</option>
                              <option value="Knee">Knee</option>
                              <option value="Tea">Tea</option>
                              <option value="Midi">Midi</option>
                              <option value="Midaxi">Midaxi</option>
                              <option value="Maxi">Maxi</option>
                              <option value="Floor">Floor</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {effectiveLegacyCategory === 'jackets' && (
                        <div className="border border-[#E5D2BC]/10 p-3 rounded-lg bg-stone-50">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Jacket Length{!editingProduct && ' *'}</label>
                            <select
                              value={formJacketLength}
                              onChange={(e) => setFormJacketLength(e.target.value)}
                              className="w-full px-2 py-1.5 border border-stone-200 rounded focus:outline-none bg-white text-stone-800"
                            >
                              <option value="">-- Select Jacket Length --</option>
                              <option value="Cropped">Cropped</option>
                              <option value="Waist">Waist</option>
                              <option value="Hip">Hip</option>
                              <option value="Mid-Thigh">Mid-Thigh</option>
                              <option value="Above Knee">Above Knee</option>
                              <option value="Knee">Knee</option>
                              <option value="Midi">Midi</option>
                              <option value="Maxi">Maxi</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {/* AVAILABLE SIZES SELECTION */}
                      <div className="space-y-2 border border-stone-100 p-4 rounded-xl">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Available Sizes *</label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formFreeSize}
                              disabled={isPatternLocked}
                              onChange={(e) => {
                                setFormFreeSize(e.target.checked);
                                setFormSizes([]);
                                setFormStock({});
                              }}
                              className="rounded border-stone-300 text-[#B08D57] focus:ring-[#B08D57] w-3.5 h-3.5 cursor-pointer"
                            />
                            <span className="text-[10px] text-stone-500">Free Size (combo sizing, e.g. S/M)</span>
                          </label>
                        </div>
                        <p className="text-[10px] text-stone-400">
                          {formFreeSize
                            ? 'This garment is labeled with a combo size on the tag (one cut fits two standard sizes). Check the combo(s) it comes in.'
                            : 'Check every size this product comes in.'} Stock quantity is read-only here — it's kept in
                          sync from the ERP after you save (see Pattern/Style Number above); add or adjust real stock
                          from the ERP, not from this form.
                        </p>

                        <div className="grid grid-cols-3 gap-3">
                          {(formFreeSize
                            ? ['S/M', 'L/XL', 'XXL/3XL']
                            : effectiveLegacyCategory === 'trousers'
                            ? ['30', '32', '34', '36', '38']
                            : ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']
                          ).map((size) => {
                            const isChecked = formSizes.includes(size);
                            return (
                              <div key={size} className="space-y-1.5 border border-stone-100 p-2 rounded bg-stone-50/50">
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    disabled={isPatternLocked}
                                    onChange={() => handleSizeToggle(size)}
                                    className="rounded border-stone-300 text-[#B08D57] focus:ring-[#B08D57] w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                                  />
                                  <span className="font-bold text-stone-800 text-xs font-mono">{size}</span>
                                </label>

                                {isChecked && (
                                  <div className="w-full px-1.5 py-1 text-[11px] font-mono border border-stone-100 rounded bg-stone-100 text-stone-500">
                                    Stock: {formStock[size] !== undefined ? formStock[size] : '—'}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* SKU PREVIEW BY SIZE — live, site-side reference
                          only (Size appended to the SKU Code above). Not
                          the same as the ERP's own barcode below — that's
                          the one POS actually scans, and only exists once
                          you've saved and synced. */}
                      {formSizes.length > 0 && formSku && (
                        <div className="space-y-2 border border-stone-100 p-4 rounded-xl bg-stone-50/50">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">SKU Preview by Size</label>
                          <p className="text-[10px] text-stone-400">
                            Size is appended to the SKU Code above. This is a reference code for this site — the
                            ERP's own barcode (once you save) is what Factory Outlet POS actually scans.
                          </p>
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-stone-500 uppercase">
                              {formFabricColor ? `${formFabricColor} — ` : ''}{formNoPrints ? 'Solid' : (formColor || 'Natural')}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {formSizes.map(size => (
                                <span key={size} className="px-2 py-1 rounded bg-white border border-stone-200 font-mono text-[10px] text-stone-700">
                                  {formSku}-{size}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* COMPLETE SKU / ERP BARCODE PER SIZE — read-only,
                          the real per-size barcode the ERP mints (encodes
                          Style Number + Fabric Color + Print Name + Size),
                          separate from the product-level SKU Code above. */}
                      {editingProduct && editingProduct.erpSkuBySize && Object.keys(editingProduct.erpSkuBySize).length > 0 && (
                        <div className="space-y-2 border border-stone-100 p-4 rounded-xl bg-stone-50/50">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Complete SKU (ERP Barcode, per size)</label>
                          <p className="text-[10px] text-stone-400">
                            The real barcode the ERP assigned this product, one per size — this is what Factory Outlet POS scans.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {Object.entries(editingProduct.erpSkuBySize).map(([size, sku]) => (
                              <div key={size} className="flex items-center gap-2 px-2 py-1.5 border border-stone-100 rounded bg-white">
                                <span className="font-bold text-stone-600 text-[10px] font-mono w-8">{size}</span>
                                <span className="font-mono text-[11px] text-stone-700 truncate">{sku}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* STATUS TOGGLE */}
                      <div className="p-4 rounded-xl border border-stone-100 bg-stone-50 flex items-center justify-between">
                        <div className="space-y-0.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Catalog Visibility Status</label>
                          <p className="text-[10px] text-stone-400">Published items are visible to buyers. Draft items are hidden.</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setFormStatus('draft')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formStatus === 'draft'
                                ? 'bg-stone-800 text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormStatus('published')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formStatus === 'published'
                                ? 'bg-[#C98A82] text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            Published
                          </button>
                        </div>
                      </div>

                      {/* HOMEPAGE BADGE TOGGLE — drives bestseller/newArrival/
                          clearanceSale as one mutually-exclusive choice. A
                          product can be switched between any of these (or to
                          "None") at any time by just re-picking a button here.
                          "None" means no flag is set, so the product won't
                          surface under Bestsellers, Fresh Arrivals, or End of
                          Season Sale. */}
                      <div className="p-4 rounded-xl border border-stone-100 bg-stone-50 space-y-3">
                        <div className="space-y-0.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Homepage Badge</label>
                          <p className="text-[10px] text-stone-400">Controls whether this shows under Bestsellers, Fresh Arrivals, or End of Season Sale on the homepage/shop.</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setFormHomepageBadge('bestseller')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formHomepageBadge === 'bestseller'
                                ? 'bg-[#B08D57] text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            Bestseller
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormHomepageBadge('new-arrival')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formHomepageBadge === 'new-arrival'
                                ? 'bg-[#C98A82] text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            New Arrival
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormHomepageBadge('clearance-sale')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formHomepageBadge === 'clearance-sale'
                                ? 'bg-[#9C3B3B] text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            End of Season Sale
                          </button>
                          <button
                            type="button"
                            onClick={() => setFormHomepageBadge('none')}
                            className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                              formHomepageBadge === 'none'
                                ? 'bg-stone-800 text-white shadow'
                                : 'bg-white text-stone-500 border border-stone-200'
                            }`}
                          >
                            None
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Form Action Footer */}
                  <div className="pt-6 border-t border-stone-100 flex items-center justify-end gap-3 sticky bottom-0 bg-white pb-2">
                    <button
                      type="button"
                      disabled={isSavingProduct}
                      onClick={() => {
                        if (window.confirm('Discard unsaved changes?')) {
                          closeProductForm();
                        }
                      }}
                      className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded font-bold uppercase tracking-wider text-[10px] transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingProduct}
                      className="px-6 py-2.5 bg-[#B08D57] hover:bg-[#a04e2e] text-white rounded font-bold uppercase tracking-wider text-[10px] transition-colors flex items-center gap-2 disabled:opacity-50"
                    >
                      {isSavingProduct ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>{uploadProgress ? `Uploading ${uploadProgress.done}/${uploadProgress.total} images...` : 'Saving to Catalog...'}</span>
                        </>
                      ) : (
                        <span>Save & Apply Product</span>
                      )}
                    </button>
                  </div>
                </form>
                )}
            </div>
          )}

          {activeCropItem && (
            <ImageCropModal
              key={activeCropItem.id}
              file={activeCropItem.file}
              title={`Crop Photo${cropQueue.length > 1 ? ` (${cropQueue.length} left)` : ''}`}
              accentColor="#B08D57"
              onConfirm={handleCropConfirm}
              onUseOriginal={handleCropUseOriginal}
              onCancel={handleCropCancel}
            />
          )}

          {/* ERP SYNC STATUS — shown after a save where at least one
              variant's stock-tracking link to the ERP failed to register.
              The product itself already saved; this is just visibility +
              retry for the part that didn't, instead of a toast that's
              easy to miss on a multi-variant batch. */}
          {showSyncResults && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
                <h3 className="font-serif text-base font-bold text-[#2A211C]">ERP Sync Status</h3>
                <p className="text-xs text-stone-500">
                  The product itself saved fine. The variant(s) below couldn't register their stock-tracking SKU in
                  the ERP — retry below, or leave it for later (the storefront isn't affected, but these variants
                  won't track real stock until synced).
                </p>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {syncResults.map((r, idx) => (
                    <div key={r.docId} className="flex items-center justify-between gap-2 border border-stone-200 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-800 truncate">{r.label}</p>
                        {r.status === 'error' && r.error && <p className="text-[10px] text-red-500 truncate" title={r.error}>{r.error}</p>}
                      </div>
                      {r.status === 'success' ? (
                        <span className="text-[10px] font-bold text-emerald-600 shrink-0">✓ Synced</span>
                      ) : r.status === 'pending' ? (
                        <span className="text-[10px] font-bold text-stone-400 shrink-0">Retrying…</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => retrySyncResult(idx)}
                          className="text-[10px] font-bold text-[#B08D57] hover:underline shrink-0"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSyncResults(false);
                      setSyncResults([]);
                      closeProductForm();
                      refreshProducts();
                    }}
                    className="px-4 py-2 bg-[#2A211C] text-white rounded text-[10px] font-bold uppercase tracking-wide hover:bg-[#B08D57] transition-colors"
                  >
                    Done — Back to Catalog
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* RETURNS & EXCHANGES MANAGEMENT TAB */}
          {activeTab === 'returns' && (
            <AdminReturnsTab />
          )}
          {false && (
            <div>
              <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                  {/* Search input */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Search Request ID, Order ID, Email..."
                      value={returnsSearch}
                      onChange={(e) => setReturnsSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                    />
                  </div>

                  {/* Status filter dropdown */}
                  <div className="flex items-center gap-1.5 text-xs text-stone-600">
                    <Filter className="w-3.5 h-3.5 text-stone-400" />
                    <select
                      value={returnsStatusFilter}
                      onChange={(e) => setReturnsStatusFilter(e.target.value)}
                      className="py-2 px-3 rounded-lg border border-stone-200 bg-stone-50 font-bold text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                    >
                      <option value="All">All Statuses</option>
                      <option value="REQUESTED">Requested</option>
                      <option value="APPROVED">Approved</option>
                      <option value="PICKUP_SCHEDULED">Pickup Scheduled</option>
                      <option value="PICKED_UP">Picked Up</option>
                      <option value="RECEIVED">Received</option>
                      <option value="QUALITY_CHECK">Quality Check</option>
                      <option value="REFUND_PROCESSED">Refund Processed</option>
                      <option value="EXCHANGE_SHIPPED">Exchange Shipped</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                  </div>

                  {/* Type filter dropdown */}
                  <select
                    value={returnsTypeFilter}
                    onChange={(e) => setReturnsTypeFilter(e.target.value)}
                    className="py-2 px-3 rounded-lg border border-stone-200 bg-stone-50 font-bold text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                  >
                    <option value="All">All Types</option>
                    <option value="RETURN">Return Only</option>
                    <option value="EXCHANGE">Exchange Only</option>
                    <option value="MIXED">Mixed (Return & Exchange)</option>
                  </select>
                </div>

                <button
                  onClick={loadReturnRequests}
                  className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>

              {/* TABLE OF REQUESTS */}
              <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-stone-50 text-stone-500 uppercase tracking-wider text-[10px] border-b border-stone-200">
                    <tr>
                      <th className="p-3.5">Request ID / Date</th>
                      <th className="p-3.5">Order ID</th>
                      <th className="p-3.5">Customer</th>
                      <th className="p-3.5">Type & Items</th>
                      <th className="p-3.5 text-right">Fee / Refund</th>
                      <th className="p-3.5 text-center">Status</th>
                      <th className="p-3.5 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {returnRequests
                      .filter(req => {
                        const term = returnsSearch.toLowerCase().trim();
                        const matchesSearch = !term || 
                          (req.request_id && req.request_id.toLowerCase().includes(term)) ||
                          (req.order_id && req.order_id.toLowerCase().includes(term)) ||
                          (req.customer_email && req.customer_email.toLowerCase().includes(term)) ||
                          (req.customer_phone && req.customer_phone.includes(term));
                        
                        const matchesStatus = returnsStatusFilter === 'All' || req.status === returnsStatusFilter;
                        const matchesType = returnsTypeFilter === 'All' || req.request_type === returnsTypeFilter;

                        return matchesSearch && matchesStatus && matchesType;
                      })
                      .map(req => (
                        <tr key={req.request_id} className="hover:bg-stone-50 transition-colors">
                          <td className="p-3.5 whitespace-nowrap">
                            <span className="font-mono font-bold text-[#B08D57] block">{req.request_id}</span>
                            <span className="text-[10px] text-stone-400">
                              {new Date(req.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                          </td>
                          <td className="p-3.5 font-mono font-bold text-stone-800">
                            {req.order_id}
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-stone-900">{req.customer_name || 'Customer'}</div>
                            <div className="text-[10px] text-stone-400">{req.customer_email}</div>
                          </td>
                          <td className="p-3.5">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider mb-1 ${
                              req.request_type === 'EXCHANGE' ? 'bg-blue-50 text-blue-800 border border-blue-200' :
                              req.request_type === 'RETURN' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                              'bg-purple-50 text-purple-800 border border-purple-200'
                            }`}>
                              {req.request_type}
                            </span>
                            <div className="text-[11px] text-stone-600">
                              {req.items?.length || 0} item(s) requested
                            </div>
                          </td>
                          <td className="p-3.5 text-right font-mono">
                            {req.return_shipping_fee > 0 && (
                              <div className="text-[10px] text-rose-600 font-medium">Fee: -₹{req.return_shipping_fee}</div>
                            )}
                            <div className="font-bold text-stone-900">
                              Refund: ₹{Number(req.estimated_refund_total || 0).toLocaleString('en-IN')}
                            </div>
                          </td>
                          <td className="p-3.5 text-center whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded text-[9px] font-bold uppercase tracking-wider ${
                              req.status === 'COMPLETED' || req.status === 'REFUND_PROCESSED' || req.status === 'EXCHANGE_SHIPPED' ? 'bg-emerald-100 text-emerald-800' :
                              req.status === 'APPROVED' || req.status === 'PICKUP_SCHEDULED' ? 'bg-blue-100 text-blue-800' :
                              req.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' :
                              'bg-amber-100 text-amber-800'
                            }`}>
                              {req.status}
                            </span>
                          </td>
                          <td className="p-3.5 text-center whitespace-nowrap">
                            <button
                              onClick={() => {
                                setSelectedReturnReq(req);
                                setAdminNotesInput(req.admin_notes || '');
                              }}
                              className="px-3 py-1.5 bg-[#2A211C] hover:bg-[#332c24] text-white rounded text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))}
                    {returnRequests.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-stone-400 font-sans text-xs">
                          No return or exchange requests logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ORDER DETAIL DRAWER / MODAL OVERLAY */}
          {selectedOrder && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E5D2BC]/30 flex flex-col font-sans">
                {/* Header */}
                <div className="p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                  <div>
                    <span className="text-[9px] font-bold tracking-widest uppercase text-[#B08D57] block">Order Detail Invoice</span>
                    <div className="flex items-center gap-3 mt-0.5">
                      <h3 className="font-serif text-lg font-bold text-[#2A211C]">Registry ID: {selectedOrder.order_id}</h3>
                      <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${getOrderStatusBadgeClass(selectedOrder.status)}`}>
                        {(selectedOrder.status || 'placed').replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedOrder(null)}
                    className="p-1.5 rounded-full hover:bg-stone-200 text-stone-500 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Body Content */}
                <div className="p-6 space-y-6 overflow-y-auto text-xs text-stone-700">
                  {/* Status update box */}
                  <div className="p-4 rounded-lg bg-stone-50 border border-stone-200 space-y-3 font-sans">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-wider uppercase text-stone-500 block">Authoritative Order Lifecycle State</span>
                      <span className="text-[10px] font-mono text-stone-400">Server-Enforced State Machine</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const isRazorpayOrder = (selectedOrder.payment_method || '').toString().toLowerCase() === 'razorpay' || !!selectedOrder.payment_id;
                        return [
                          { key: 'processing', label: 'Processing' },
                          { key: 'dispatched', label: 'Dispatched / Shipped' },
                          { key: 'delivered', label: 'Delivered' },
                          { key: 'cancelled', label: 'Cancelled' },
                          { key: 'refund_initiated', label: 'Refund Initiated', autoOnly: true },
                          { key: 'refund_completed', label: 'Refund Completed', autoOnly: true }
                        ].map((st) => {
                          const isDisabled = isRazorpayOrder && st.autoOnly;
                          return (
                            <button
                              key={st.key}
                              disabled={isDisabled}
                              title={isDisabled ? 'Razorpay prepaid order refunds are initiated via the Razorpay panel below and completed automatically via Webhook.' : ''}
                              onClick={() => !isDisabled && handleOpenStatusModal(selectedOrder, st.key)}
                              className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-wider transition-all ${
                                isDisabled
                                  ? 'bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed opacity-60'
                                  : selectedOrder.status?.toLowerCase() === st.key || (st.key === 'dispatched' && selectedOrder.status?.toLowerCase() === 'shipped')
                                  ? 'bg-[#B08D57] text-white shadow'
                                  : 'bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 cursor-pointer'
                              }`}
                            >
                              {st.label} {isDisabled && '(Auto Webhook)'}
                            </button>
                          );
                        });
                      })()}
                    </div>

                    {/* Secure Public Tracking Link Section */}
                    <div className="mt-3 p-3 bg-[#FDFBF7] rounded border border-[#E8DFD3] space-y-2 text-stone-700 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-stone-900 flex items-center gap-1.5">
                          <LinkIcon className="w-3.5 h-3.5 text-[#8C6D53]" />
                          <span>Sa and Sha Tracking Link</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const link = selectedOrder.tracking_token
                              ? `${window.location.origin}/track-order/${selectedOrder.tracking_token}`
                              : `${window.location.origin}/track-order?orderId=${selectedOrder.order_id}`;
                            navigator.clipboard.writeText(link);
                            showToast('Tracking link copied to clipboard!');
                          }}
                          className="px-2 py-1 bg-[#2A211C] text-[#FDFBF7] rounded hover:bg-[#38322B] text-[10px] font-medium flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy Tracking Link</span>
                        </button>
                      </div>
                      <p className="font-mono text-[10px] text-stone-500 truncate">
                        {selectedOrder.tracking_token
                          ? `${window.location.origin}/track-order/trk_***${selectedOrder.tracking_token.slice(-6)}`
                          : `${window.location.origin}/track-order?orderId=${selectedOrder.order_id}`}
                      </p>
                    </div>

                    {/* Display Courier & Tracking Info if Dispatched */}
                    {selectedOrder.tracking_number && (
                      <div className="mt-3 p-3 bg-white rounded border border-stone-200 space-y-1 text-stone-700 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-stone-900 flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-[#B08D57]" />
                            <span>Courier: {selectedOrder.courier_name || selectedOrder.courier || 'Express Shipping'}</span>
                          </span>
                          <span className="font-mono font-bold text-stone-900">AWB: {selectedOrder.tracking_number}</span>
                        </div>
                        {selectedOrder.tracking_url && (
                          <div className="pt-1">
                            <a
                              href={selectedOrder.tracking_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#B08D57] font-mono hover:underline flex items-center gap-1 text-[10px]"
                            >
                              <span>Track Live Package</span>
                              <ArrowRight className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                        {selectedOrder.estimated_delivery_date && (
                          <div className="text-[10px] text-stone-500 pt-0.5">
                            Est. Delivery: <strong>{selectedOrder.estimated_delivery_date}</strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Razorpay Financial & Real Refund Management Panel */}
                  <div className="p-4 rounded-lg bg-stone-50 border border-stone-200 space-y-3 font-sans text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-wider uppercase text-stone-500">
                        Razorpay Financial & Refund State
                      </span>
                      <span className={`px-2.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${getFinancialRefundStatusBadge(selectedOrder.refund_status)}`}>
                        {(selectedOrder.refund_status || 'no_refund').replace('_', ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-stone-700 bg-white p-3 rounded border border-stone-200">
                      <div>
                        <span className="text-[10px] text-stone-400 block uppercase font-bold">Method</span>
                        <span className="font-bold text-stone-900 uppercase text-[11px]">
                          {selectedOrder.payment_method || 'Razorpay'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone-400 block uppercase font-bold">Paid Total</span>
                        <span className="font-bold font-mono text-stone-900">
                          ₹{Number(selectedOrder.grand_total || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone-400 block uppercase font-bold">Refunded</span>
                        <span className="font-bold font-mono text-emerald-800">
                          ₹{(
                            selectedOrder.refund_total !== undefined
                              ? selectedOrder.refund_total
                              : (selectedOrder.refunds || []).filter((r: any) => r.status !== 'failed').reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)
                          ).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone-400 block uppercase font-bold">Refundable Balance</span>
                        <span className="font-bold font-mono text-[#B08D57]">
                          ₹{(
                            selectedOrder.refundable_balance !== undefined
                              ? selectedOrder.refundable_balance
                              : Math.max(0, (Number(selectedOrder.grand_total) || 0) - ((selectedOrder.refunds || []).filter((r: any) => r.status !== 'failed').reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)))
                          ).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Status Banner for Razorpay Prepaid Orders */}
                    {(selectedOrder.payment_method?.toLowerCase() === 'razorpay' || selectedOrder.payment_id) && (
                      <div className="pt-1">
                        {selectedOrder.refund_status === 'UNKNOWN' || selectedOrder.reconciliation_required ? (
                          <div className="p-3 bg-amber-50 border border-amber-300 text-amber-950 rounded text-xs flex items-center justify-between gap-2 font-medium shadow-sm">
                            <div className="flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                              <span><strong>REFUND STATUS UNCONFIRMED:</strong> Your refund status is being confirmed with Razorpay.</span>
                            </div>
                            <button
                              onClick={() => handleReconcileRefund(selectedOrder)}
                              className="px-3 py-1.5 bg-amber-800 hover:bg-amber-900 text-white font-bold text-[10px] uppercase tracking-wider rounded transition-colors shrink-0 cursor-pointer"
                            >
                              Check Provider Status
                            </button>
                          </div>
                        ) : selectedOrder.refund_status === 'refund_completed' || selectedOrder.status === 'refund_completed' || selectedOrder.refund_status === 'PROCESSED' ? (
                          <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded text-xs flex items-center gap-2 font-medium">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>Refund Completed (Verified Razorpay Webhook / Provider Confirmation)</span>
                          </div>
                        ) : selectedOrder.refund_status === 'refund_pending' || selectedOrder.refund_status === 'INITIATED' || (Array.isArray(selectedOrder.refunds) && selectedOrder.refunds.some((r: any) => r.status === 'pending' || r.status === 'submitting')) ? (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded text-xs flex items-center gap-2 font-medium">
                            <Clock className="w-4 h-4 text-amber-700 shrink-0 animate-pulse" />
                            <span>Waiting for Razorpay confirmation</span>
                          </div>
                        ) : selectedOrder.refund_status === 'refund_failed' || selectedOrder.refund_status === 'FAILED' ? (
                          <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-900 rounded text-xs flex items-center gap-2 font-medium">
                            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                            <span>Refund Failed</span>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {/* Notice if order is cancelled and prepaid */}
                    {selectedOrder.status?.toLowerCase() === 'cancelled' &&
                     (selectedOrder.payment_method?.toLowerCase() === 'razorpay' || selectedOrder.payment_id) &&
                     ((selectedOrder.refundable_balance !== undefined ? selectedOrder.refundable_balance : (Number(selectedOrder.grand_total || 0) - ((selectedOrder.refunds || []).filter((r: any) => r.status !== 'failed').reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)))) > 0) && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-900 text-xs flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-medium">
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>Order cancelled. Prepaid payment requires refund.</span>
                        </div>
                        <button
                          onClick={() => handleOpenRazorpayRefundModal(selectedOrder)}
                          className="px-3 py-1.5 bg-[#B08D57] hover:bg-[#a04e2e] text-white font-bold text-[10px] uppercase tracking-wider rounded transition-colors shrink-0 cursor-pointer"
                        >
                          Initiate Refund
                        </button>
                      </div>
                    )}

                    {/* Initiate Razorpay Refund Action */}
                    {(selectedOrder.payment_method?.toLowerCase() === 'razorpay' || selectedOrder.payment_id) &&
                     ((selectedOrder.refundable_balance !== undefined ? selectedOrder.refundable_balance : (Number(selectedOrder.grand_total || 0) - ((selectedOrder.refunds || []).filter((r: any) => r.status !== 'failed').reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0)))) > 0) && (
                      <div className="pt-1 flex justify-end">
                        <button
                          onClick={() => handleOpenRazorpayRefundModal(selectedOrder)}
                          className="px-4 py-2 bg-[#B08D57] hover:bg-[#a04e2e] text-white font-bold text-xs uppercase tracking-wider rounded shadow transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Initiate Razorpay Refund</span>
                        </button>
                      </div>
                    )}

                    {/* Refund History Table */}
                    {Array.isArray(selectedOrder.refunds) && selectedOrder.refunds.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        <span className="text-[10px] font-bold text-stone-500 uppercase tracking-wider block">Refund History Log</span>
                        <div className="overflow-x-auto border border-stone-200 rounded bg-white">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-stone-100 text-stone-600 font-bold uppercase text-[9px]">
                              <tr>
                                <th className="p-2">Refund ID</th>
                                <th className="p-2">Amount</th>
                                <th className="p-2">Status</th>
                                <th className="p-2">Reason</th>
                                <th className="p-2">Date</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-stone-100 font-mono text-[10px]">
                              {selectedOrder.refunds.map((refItem: any, rIdx: number) => (
                                <tr key={rIdx}>
                                  <td className="p-2 font-bold text-stone-900">{refItem.razorpay_refund_id || refItem.internal_refund_id}</td>
                                  <td className="p-2 font-bold text-stone-900">₹{Number(refItem.amount).toLocaleString('en-IN')}</td>
                                  <td className="p-2">
                                    <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${
                                      refItem.status === 'processed' ? 'bg-emerald-100 text-emerald-800' :
                                      refItem.status === 'failed' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                      {refItem.status}
                                    </span>
                                  </td>
                                  <td className="p-2 font-sans text-stone-600">{refItem.reason || '-'}</td>
                                  <td className="p-2 text-stone-400">
                                    {refItem.created_at ? new Date(refItem.created_at).toLocaleDateString('en-IN') : '-'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Transactional Email Status & Manual Retry Panel */}
                  <div className="p-4 rounded-lg bg-stone-50 border border-stone-200 space-y-3 font-sans text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold tracking-wider uppercase text-stone-500">
                        Transactional Email & Idempotency Audit
                      </span>
                      <span className="text-[10px] font-mono text-stone-400">
                        SMTP Provider Tracking
                      </span>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {[
                        { event: 'processing', label: 'Processing', sent: selectedOrder.emailStatus?.processingSent, sentAt: selectedOrder.emailStatus?.processingSentAt },
                        { event: 'dispatched', label: 'Dispatched', sent: selectedOrder.emailStatus?.dispatchedSent, sentAt: selectedOrder.emailStatus?.dispatchedSentAt },
                        { event: 'delivered', label: 'Delivered', sent: selectedOrder.emailStatus?.deliveredSent, sentAt: selectedOrder.emailStatus?.deliveredSentAt },
                        { event: 'cancellation', label: 'Cancellation', sent: selectedOrder.emailStatus?.cancellationSent, sentAt: selectedOrder.emailStatus?.cancellationSentAt },
                        { event: 'refund_initiated', label: 'Refund Initiated', sent: selectedOrder.emailStatus?.refundInitiatedSent, sentAt: selectedOrder.emailStatus?.refundInitiatedSentAt },
                        { event: 'refund_completed', label: 'Refund Completed', sent: selectedOrder.emailStatus?.refundCompletedSent, sentAt: selectedOrder.emailStatus?.refundCompletedSentAt },
                      ].map((em) => (
                        <div key={em.event} className="p-2 bg-white rounded border border-stone-200 flex flex-col justify-between">
                          <div>
                            <div className="text-[10px] font-bold text-stone-700">{em.label}</div>
                            <div className="text-[9px] mt-0.5">
                              {em.sent ? (
                                <span className="text-emerald-700 font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Sent
                                </span>
                              ) : (
                                <span className="text-stone-400">Not Sent</span>
                              )}
                            </div>
                            {em.sentAt && (
                              <div className="text-[9px] text-stone-400 font-mono mt-0.5">
                                {new Date(em.sentAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleRetryEmail(selectedOrder.id || selectedOrder.order_id, em.event)}
                            disabled={retryingEmailStatus === em.event || em.sent === true}
                            className="mt-1.5 w-full py-1 bg-stone-100 hover:bg-stone-200 text-stone-800 text-[9px] font-bold uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-2.5 h-2.5 ${retryingEmailStatus === em.event ? 'animate-spin' : ''}`} />
                            <span>{em.sent === true ? 'Sent' : retryingEmailStatus === em.event ? 'Sending...' : 'Retry'}</span>
                          </button>
                        </div>
                      ))}
                    </div>

                    {selectedOrder.emailStatus?.lastError && (
                      <div className="p-2 bg-red-50 border border-red-200 text-red-700 text-[10px] rounded flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Last Email Dispatch Note: {selectedOrder.emailStatus.lastError}</span>
                      </div>
                    )}
                  </div>

                  {/* Customer Information Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2 border-r border-stone-100 pr-2">
                      <h4 className="font-bold text-[#2A211C] text-[10px] uppercase tracking-wider text-stone-400">Buyer Profile</h4>
                      <div className="space-y-1.5 text-stone-600 font-medium">
                        <p className="font-bold text-stone-900">{selectedOrder.customer_name}</p>
                        <p className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-stone-400" />
                          <span>{selectedOrder.customer_phone || 'No phone registered'}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-stone-400" />
                          <span>Registered Customer</span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-bold text-[#2A211C] text-[10px] uppercase tracking-wider text-stone-400">Delivery Address</h4>
                      <div className="space-y-1.5 text-stone-600 font-medium">
                        <p className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                          <span>{selectedOrder.address}, {selectedOrder.city}, {selectedOrder.state} - {selectedOrder.pincode}</span>
                        </p>
                        <p className="text-[10px] uppercase tracking-widest font-bold text-[#C98A82] mt-1.5">
                          Method: {selectedOrder.shipping_method} • Mode: {selectedOrder.payment_method}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Items Invoice list */}
                  <div className="space-y-3">
                    <h4 className="font-bold text-[#2A211C] text-[10px] uppercase tracking-wider text-stone-400 border-b border-stone-100 pb-1.5">Items Ordered</h4>
                    <div className="space-y-3">
                      {selectedOrder.items && Array.isArray(selectedOrder.items) ? (
                        selectedOrder.items.map((item: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between gap-3 border-b border-stone-50 pb-2">
                            <div className="flex items-center gap-3">
                              {item.image && (
                                <img 
                                  src={item.image} 
                                  alt={item.name} 
                                  className="w-10 h-12 object-cover rounded bg-stone-100 border border-stone-200"
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <div>
                                <span className="font-bold text-stone-900 block">{item.name}</span>
                                <span className="text-[10px] text-stone-400 block font-medium">
                                  Size: <strong className="text-stone-700">{item.size}</strong> • Color: <strong className="text-stone-700">{item.color || 'Standard'}</strong>
                                </span>
                              </div>
                            </div>
                            <div className="text-right whitespace-nowrap">
                              <span className="font-bold text-stone-900">₹{Number(item.price).toLocaleString('en-IN')}</span>
                              <span className="text-stone-400 text-[10px] block font-medium">Qty: {item.quantity}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-stone-400">No items available</p>
                      )}
                    </div>
                  </div>

                  {/* Billing calculation card */}
                  <div className="border-t border-stone-100 pt-4 space-y-1.5 font-medium text-stone-600">
                    <div className="flex justify-between">
                      <span>Cart Subtotal</span>
                      <span className="text-stone-900">₹{Number(selectedOrder.subtotal).toLocaleString('en-IN')}</span>
                    </div>
                    {Number(selectedOrder.discount) > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>Coupon Discount</span>
                        <span>-₹{Number(selectedOrder.discount).toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Shipping Fee ({selectedOrder.shipping_method})</span>
                      <span className="text-stone-900">₹{Number(selectedOrder.shipping_cost).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-base font-serif font-bold text-[#2A211C] border-t border-stone-100 pt-3.5">
                      <span>Grand Total Amount</span>
                      <span>₹{Number(selectedOrder.grand_total).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-stone-100 bg-stone-50 text-right">
                  <button
                    onClick={() => setSelectedOrder(null)}
                    className="px-5 py-2.5 bg-stone-800 hover:bg-stone-900 text-white rounded text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
                  >
                    Close Invoice View
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* RETURN REQUEST DETAIL DRAWER / MODAL OVERLAY */}
          {selectedReturnReq && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[#E5D2BC]/30 flex flex-col font-sans">
                {/* Header */}
                <div className="p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50">
                  <div>
                    <span className="text-[9px] font-bold tracking-widest uppercase text-[#B08D57] block">Return / Exchange Request</span>
                    <h3 className="font-serif text-lg font-bold text-[#2A211C]">ID: {selectedReturnReq.request_id}</h3>
                  </div>
                  <button
                    onClick={() => setSelectedReturnReq(null)}
                    className="p-1.5 rounded-full hover:bg-stone-200 text-stone-500 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-6 text-xs text-stone-800">
                  {/* METADATA SUMMARY */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-stone-50 rounded-xl border border-stone-200">
                    <div>
                      <span className="text-[10px] uppercase text-stone-400 font-bold block">Order ID</span>
                      <span className="font-mono font-bold text-[#2A211C]">{selectedReturnReq.order_id}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-stone-400 font-bold block">Request Type</span>
                      <span className="font-bold text-[#B08D57] uppercase">{selectedReturnReq.request_type}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-stone-400 font-bold block">Date Submitted</span>
                      <span>{new Date(selectedReturnReq.created_at).toLocaleDateString('en-IN')}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase text-stone-400 font-bold block">Current Status</span>
                      <span className="font-bold uppercase text-emerald-700">{selectedReturnReq.status}</span>
                    </div>
                  </div>

                  {/* CUSTOMER & REVERSE PICKUP ADDRESS */}
                  <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                    <span className="font-bold text-[#2A211C] uppercase text-[10px] tracking-wider block">Customer & Reverse Pickup Location</span>
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <div className="font-bold text-stone-900">{selectedReturnReq.customer_name}</div>
                        <div className="text-stone-500">{selectedReturnReq.customer_email} | {selectedReturnReq.customer_phone}</div>
                      </div>
                    </div>
                    {selectedReturnReq.shipping_address && (
                      <div className="text-stone-600 pt-1 border-t border-stone-200/60 mt-1">
                        {selectedReturnReq.shipping_address.address}, {selectedReturnReq.shipping_address.city}, {selectedReturnReq.shipping_address.state} - {selectedReturnReq.shipping_address.pincode}
                      </div>
                    )}
                  </div>

                  {/* REQUESTED ITEMS LIST */}
                  <div>
                    <h4 className="font-bold uppercase tracking-wider text-[10px] text-stone-500 mb-2">Requested Items</h4>
                    <div className="space-y-2">
                      {selectedReturnReq.items?.map((it: any, idx: number) => (
                        <div key={idx} className="p-3 bg-[#FAF8F5] rounded-xl border border-stone-200 space-y-1">
                          <div className="flex justify-between font-bold text-stone-900">
                            <span>{it.name}</span>
                            <span className="uppercase text-[#B08D57]">{it.action}</span>
                          </div>
                          <div className="text-stone-600">
                            Purchased Size: <strong className="font-mono">{it.original_size}</strong>
                            {it.action === 'exchange' && (
                              <> → Requested Size: <strong className="font-mono text-emerald-800">{it.requested_size}</strong></>
                            )}
                          </div>
                          <div className="text-stone-500 text-[11px]">Reason: {it.reason} {it.reason_notes && `("${it.reason_notes}")`}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* FINANCIAL OVERVIEW */}
                  <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5 text-right font-mono">
                    <div className="flex justify-between text-stone-600">
                      <span>Return Shipping Charge:</span>
                      <span className="text-rose-600 font-bold">-₹{selectedReturnReq.return_shipping_fee || 0}</span>
                    </div>
                    <div className="flex justify-between font-bold text-stone-900 text-sm border-t border-stone-200 pt-1.5">
                      <span>Estimated Total Refund:</span>
                      <span>₹{Number(selectedReturnReq.estimated_refund_total || 0).toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {/* STATUS MANAGEMENT ACTIONS */}
                  <div className="p-4 bg-stone-100/70 rounded-xl border border-stone-200 space-y-3">
                    <label className="font-bold uppercase tracking-wider text-[10px] text-stone-700 block">
                      Update Request Lifecycle Status
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        'REQUESTED',
                        'APPROVED',
                        'PICKUP_SCHEDULED',
                        'PICKED_UP',
                        'RECEIVED',
                        'QUALITY_CHECK',
                        'REFUND_PROCESSED',
                        'EXCHANGE_SHIPPED',
                        'COMPLETED',
                        'REJECTED'
                      ].map(st => (
                        <button
                          key={st}
                          disabled={isUpdatingReturn}
                          onClick={() => handleUpdateReturnStatus(st)}
                          className={`px-3 py-1.5 rounded text-[10px] font-bold uppercase transition-all cursor-pointer ${
                            selectedReturnReq.status === st
                              ? 'bg-[#B08D57] text-white shadow'
                              : 'bg-white text-stone-700 border border-stone-200 hover:border-[#B08D57]'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2">
                      <label className="text-[10px] font-bold uppercase text-stone-500 block mb-1">Internal Admin Notes</label>
                      <textarea
                        rows={2}
                        value={adminNotesInput}
                        onChange={(e) => setAdminNotesInput(e.target.value)}
                        placeholder="Add tracking numbers, courier notes, or customer communication logs..."
                        className="w-full p-2.5 rounded border border-stone-200 bg-white text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                      />
                    </div>
                  </div>

                </div>

                {/* Footer */}
                <div className="p-4 border-t border-stone-100 bg-stone-50 text-right">
                  <button
                    onClick={() => setSelectedReturnReq(null)}
                    className="px-5 py-2.5 bg-stone-800 hover:bg-stone-900 text-white rounded text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
                  >
                    Close Request View
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* CUSTOMER ENQUIRIES MANAGEMENT TAB */}
          {activeTab === 'enquiries' && (
            <div className="space-y-6 pt-6">
              {/* FILTER BAR */}
              <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
                  {/* Search input */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Search Ticket ID, Customer Name, Email, Phone, Order ID..."
                      value={enquiriesSearch}
                      onChange={(e) => setEnquiriesSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                    />
                  </div>

                  {/* Status filter dropdown */}
                  <div className="flex items-center gap-1.5 text-xs text-stone-600">
                    <Filter className="w-3.5 h-3.5 text-stone-400" />
                    <select
                      value={enquiriesStatusFilter}
                      onChange={(e) => setEnquiriesStatusFilter(e.target.value)}
                      className="py-2 px-3 rounded-lg border border-stone-200 bg-stone-50 font-bold text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                    >
                      <option value="All">All Statuses</option>
                      <option value="NEW">New Ticket</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="AWAITING_CUSTOMER">Awaiting Customer</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>

                  {/* Category filter dropdown */}
                  <div className="flex items-center gap-1.5 text-xs text-stone-600">
                    <select
                      value={enquiriesTypeFilter}
                      onChange={(e) => setEnquiriesTypeFilter(e.target.value)}
                      className="py-2 px-3 rounded-lg border border-stone-200 bg-stone-50 font-bold text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                    >
                      <option value="All">All Categories</option>
                      <option value="Order Related">Order Related</option>
                      <option value="Product / Sizing Advice">Product / Sizing Advice</option>
                      <option value="Return or Exchange">Return or Exchange</option>
                      <option value="Custom Tailoring">Custom Tailoring</option>
                      <option value="Wholesale / B2B">Wholesale / B2B</option>
                      <option value="General Enquiry">General Enquiry</option>
                    </select>
                  </div>
                </div>

                <div className="text-xs text-stone-500 font-bold">
                  Total Enquiries: {enquiries.length}
                </div>
              </div>

              {/* ENQUIRIES TABLE */}
              <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-stone-50 border-b border-stone-200 text-[10px] font-bold text-stone-500 uppercase tracking-wider">
                        <th className="p-4">Ticket ID</th>
                        <th className="p-4">Customer Details</th>
                        <th className="p-4">Category</th>
                        <th className="p-4">Order ID</th>
                        <th className="p-4">Message Preview</th>
                        <th className="p-4">Submitted At</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-xs text-stone-700">
                      {enquiries
                        .filter(e => {
                          const query = enquiriesSearch.toLowerCase();
                          const matchesSearch = 
                            !query ||
                            (e.enquiry_id && e.enquiry_id.toLowerCase().includes(query)) ||
                            (e.customer_name && e.customer_name.toLowerCase().includes(query)) ||
                            (e.customer_email && e.customer_email.toLowerCase().includes(query)) ||
                            (e.customer_phone && e.customer_phone.toLowerCase().includes(query)) ||
                            (e.order_id && e.order_id.toLowerCase().includes(query)) ||
                            (e.message && e.message.toLowerCase().includes(query));

                          const matchesStatus = enquiriesStatusFilter === 'All' || e.status === enquiriesStatusFilter;
                          const matchesType = enquiriesTypeFilter === 'All' || e.enquiry_type === enquiriesTypeFilter;

                          return matchesSearch && matchesStatus && matchesType;
                        })
                        .map((enq) => {
                          let badgeBg = 'bg-blue-100 text-blue-800 border-blue-200';
                          if (enq.status === 'IN_PROGRESS') badgeBg = 'bg-amber-100 text-amber-800 border-amber-200';
                          if (enq.status === 'AWAITING_CUSTOMER') badgeBg = 'bg-purple-100 text-purple-800 border-purple-200';
                          if (enq.status === 'RESOLVED') badgeBg = 'bg-emerald-100 text-emerald-800 border-emerald-200';
                          if (enq.status === 'CLOSED') badgeBg = 'bg-stone-100 text-stone-600 border-stone-200';

                          return (
                            <tr key={enq.enquiry_id || enq.id} className="hover:bg-stone-50/80 transition-colors">
                              <td className="p-4 font-mono font-bold text-stone-900 whitespace-nowrap">
                                #{enq.enquiry_id || enq.id}
                              </td>
                              <td className="p-4">
                                <div className="font-bold text-stone-900">{enq.customer_name}</div>
                                <div className="text-[11px] text-stone-500 font-mono">{enq.customer_email}</div>
                                <div className="text-[11px] text-stone-500 font-mono">{enq.customer_phone}</div>
                              </td>
                              <td className="p-4 font-medium text-stone-800">
                                {enq.enquiry_type || 'General'}
                              </td>
                              <td className="p-4 font-mono font-bold text-[#B08D57]">
                                {enq.order_id ? `#${enq.order_id}` : '—'}
                              </td>
                              <td className="p-4 max-w-xs truncate text-stone-600">
                                {enq.message}
                              </td>
                              <td className="p-4 whitespace-nowrap text-stone-500 text-[11px]">
                                {enq.created_at ? new Date(enq.created_at).toLocaleDateString('en-IN', {
                                  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                                }) : 'N/A'}
                              </td>
                              <td className="p-4 whitespace-nowrap">
                                <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border ${badgeBg}`}>
                                  {enq.status || 'NEW'}
                                </span>
                              </td>
                              <td className="p-4 text-right whitespace-nowrap">
                                <button
                                  onClick={() => {
                                    setSelectedEnquiry(enq);
                                    setEnquiryAdminNotes(enq.admin_notes || '');
                                  }}
                                  className="px-3 py-1.5 bg-[#2A211C] hover:bg-[#322c24] text-white rounded text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                  Manage Ticket
                                </button>
                              </td>
                            </tr>
                          );
                        })}

                      {enquiries.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-stone-500 font-sans">
                            <Mail className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                            <p className="font-bold text-stone-700">No customer support enquiries recorded yet.</p>
                            <p className="text-xs text-stone-400 mt-1">
                              When shoppers fill out the Contact Support form at /contact-support, their messages will record here automatically.
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ENQUIRY DETAILS & RESPONSE MODAL */}
              {selectedEnquiry && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-[#E5D2BC]/30 overflow-hidden flex flex-col max-h-[90vh]">
                    {/* Header */}
                    <div className="p-5 bg-stone-900 text-stone-100 flex items-center justify-between border-b border-stone-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold tracking-widest uppercase text-[#E5D2BC]">Customer Support Ticket</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-800 text-amber-400 border border-stone-700 font-mono">
                            #{selectedEnquiry.enquiry_id || selectedEnquiry.id}
                          </span>
                        </div>
                        <h3 className="font-serif text-lg font-bold text-white mt-1">
                          {selectedEnquiry.customer_name} ({selectedEnquiry.enquiry_type || 'General Enquiry'})
                        </h3>
                      </div>
                      <button
                        onClick={() => setSelectedEnquiry(null)}
                        className="p-1 rounded-full hover:bg-stone-800 text-stone-400 hover:text-white transition-colors cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Content */}
                    <div className="p-6 overflow-y-auto space-y-6 text-xs text-stone-700">
                      {/* Customer Info Card */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-lg bg-stone-50 border border-stone-200">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-stone-400 block">Customer Name</span>
                          <p className="font-bold text-stone-900 text-sm mt-0.5">{selectedEnquiry.customer_name}</p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-stone-400 block">Email Address</span>
                          <a href={`mailto:${selectedEnquiry.customer_email}`} className="font-mono text-stone-900 hover:text-[#B08D57] underline mt-0.5 block">
                            {selectedEnquiry.customer_email}
                          </a>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-stone-400 block">Mobile Number</span>
                          <a href={`tel:${selectedEnquiry.customer_phone}`} className="font-mono text-stone-900 hover:text-[#B08D57] underline mt-0.5 block">
                            {selectedEnquiry.customer_phone}
                          </a>
                        </div>
                        {selectedEnquiry.order_id && (
                          <div className="col-span-full pt-2 border-t border-stone-200/60 flex items-center gap-2">
                            <span className="text-[10px] font-bold uppercase text-stone-500">Related Order Reference:</span>
                            <span className="font-mono font-bold text-[#B08D57] bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              #{selectedEnquiry.order_id}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Message Body */}
                      <div>
                        <span className="text-[10px] font-bold uppercase text-stone-500 block mb-1.5">Customer Message</span>
                        <div className="p-4 rounded-lg bg-stone-50 border border-stone-200 text-stone-800 leading-relaxed font-sans text-xs whitespace-pre-wrap">
                          {selectedEnquiry.message}
                        </div>
                      </div>

                      {/* Update Status & Admin Notes */}
                      <div className="space-y-4 pt-4 border-t border-stone-200">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="text-[10px] font-bold uppercase text-stone-500 block mb-1">Ticket Status</label>
                            <select
                              value={selectedEnquiry.status || 'NEW'}
                              onChange={(e) => {
                                const newStatus = e.target.value;
                                handleUpdateEnquiryStatus(selectedEnquiry.enquiry_id || selectedEnquiry.id, newStatus);
                              }}
                              disabled={isUpdatingEnquiry}
                              className="w-full p-2.5 rounded border border-stone-300 font-bold text-xs text-stone-900 bg-white focus:outline-none focus:border-[#B08D57]"
                            >
                              <option value="NEW">NEW - Unassigned</option>
                              <option value="IN_PROGRESS">IN_PROGRESS - Concierge Reviewing</option>
                              <option value="AWAITING_CUSTOMER">AWAITING_CUSTOMER - Reply Sent</option>
                              <option value="RESOLVED">RESOLVED - Solved</option>
                              <option value="CLOSED">CLOSED - Closed</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase text-stone-500 block mb-1">Direct Email Action</label>
                            <a
                              href={`mailto:${selectedEnquiry.customer_email}?subject=${encodeURIComponent(`[Sa and Sha] Re: Ticket #${selectedEnquiry.enquiry_id || selectedEnquiry.id} - ${selectedEnquiry.enquiry_type || 'Support Enquiry'}`)}`}
                              className="w-full py-2.5 px-4 bg-[#B08D57] hover:bg-[#a04e2e] text-white font-bold rounded text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Mail className="w-4 h-4" />
                              <span>Reply via Email Client</span>
                            </a>
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold uppercase text-stone-500 block mb-1">Internal Admin Notes & Log</label>
                          <textarea
                            rows={3}
                            value={enquiryAdminNotes}
                            onChange={(e) => setEnquiryAdminNotes(e.target.value)}
                            placeholder="Add concierge notes, resolution details, or phone call summaries..."
                            className="w-full p-2.5 rounded border border-stone-300 bg-white text-xs text-stone-800 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            onClick={() => handleUpdateEnquiryStatus(selectedEnquiry.enquiry_id || selectedEnquiry.id, selectedEnquiry.status || 'NEW')}
                            disabled={isUpdatingEnquiry}
                            className="px-5 py-2 bg-[#2A211C] hover:bg-[#322c24] text-white rounded text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            {isUpdatingEnquiry ? 'Saving...' : 'Save Notes & Status'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="p-4 border-t border-stone-100 bg-stone-50 text-right">
                      <button
                        onClick={() => setSelectedEnquiry(null)}
                        className="px-5 py-2.5 bg-stone-800 hover:bg-stone-900 text-white rounded text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer"
                      >
                        Close Ticket View
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PROMOTIONS MANAGEMENT VIEW */}
          {activeTab === 'promotions' && (
            <div className="space-y-6 animate-fade-in" id="admin-promotions-view">
              {/* Header & Controls */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5D2BC]/20 shadow-sm">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#2A211C]">Promo Code Directory</h2>
                  <p className="text-xs text-stone-500 font-sans">
                    Create, manage, and monitor server-authoritative discount promo codes.
                  </p>
                </div>
                <button
                  onClick={() => handleOpenPromoModal()}
                  className="px-4 py-2.5 bg-[#B08D57] hover:bg-[#a04e2e] text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2 shadow-sm"
                  id="admin-create-promo-btn"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Promo Code</span>
                </button>
              </div>

              {/* Search & Filters */}
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    value={promotionsSearch}
                    onChange={(e) => setPromotionsSearch(e.target.value)}
                    placeholder="Search promo code..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 focus:outline-none focus:border-[#B08D57]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-stone-400 shrink-0" />
                  <select
                    value={promotionsStatusFilter}
                    onChange={(e) => setPromotionsStatusFilter(e.target.value)}
                    className="px-3 py-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-[#B08D57]"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Active">Active Only</option>
                    <option value="Inactive">Inactive Only</option>
                    <option value="Expired">Expired Only</option>
                  </select>
                </div>
              </div>

              {/* Promotions Table */}
              <div className="bg-white rounded-xl border border-[#E5D2BC]/20 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-sans text-xs">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 text-[10px] font-bold uppercase tracking-wider">
                      <tr>
                        <th className="p-4">Promo Code</th>
                        <th className="p-4">Discount</th>
                        <th className="p-4">Min. Order</th>
                        <th className="p-4">Usage Count</th>
                        <th className="p-4">Validity Period</th>
                        <th className="p-4">Status</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-stone-700">
                      {promotions
                        .filter(p => {
                          if (promotionsSearch.trim()) {
                            const q = promotionsSearch.trim().toLowerCase();
                            if (!p.code.toLowerCase().includes(q)) return false;
                          }
                          const now = new Date();
                          const isExpired = p.expires_at ? new Date(p.expires_at) < now : false;
                          if (promotionsStatusFilter === 'Active') {
                            return p.is_active && !isExpired;
                          } else if (promotionsStatusFilter === 'Inactive') {
                            return !p.is_active;
                          } else if (promotionsStatusFilter === 'Expired') {
                            return isExpired;
                          }
                          return true;
                        })
                        .map((promo) => {
                          const now = new Date();
                          const isExpired = promo.expires_at ? new Date(promo.expires_at) < now : false;

                          let statusBadge = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                          let statusText = 'Active';

                          if (!promo.is_active) {
                            statusBadge = 'bg-stone-100 text-stone-600 border-stone-200';
                            statusText = 'Inactive';
                          } else if (isExpired) {
                            statusBadge = 'bg-rose-50 text-rose-800 border-rose-200';
                            statusText = 'Expired';
                          }

                          return (
                            <tr key={promo.id} className="hover:bg-stone-50/80 transition-colors">
                              <td className="p-4 whitespace-nowrap">
                                <div className="font-mono font-bold text-sm text-[#2A211C] flex items-center gap-2">
                                  <Tag className="w-3.5 h-3.5 text-[#B08D57]" />
                                  <span>{promo.code}</span>
                                </div>
                              </td>
                              <td className="p-4 whitespace-nowrap font-semibold text-stone-900">
                                {promo.discount_type === 'percentage' ? (
                                  <span>{promo.discount_value}% OFF {promo.maximum_discount_amount ? <span className="text-[10px] text-stone-500 font-normal">(Max ₹{promo.maximum_discount_amount.toLocaleString('en-IN')})</span> : ''}</span>
                                ) : (
                                  <span>₹{promo.discount_value.toLocaleString('en-IN')} OFF</span>
                                )}
                              </td>
                              <td className="p-4 whitespace-nowrap font-medium text-stone-800">
                                {promo.minimum_order_amount > 0 ? `₹${promo.minimum_order_amount.toLocaleString('en-IN')}` : 'No Minimum'}
                              </td>
                              <td className="p-4 whitespace-nowrap font-mono text-stone-800">
                                <span className="font-bold">{promo.usage_count || 0}</span>
                                <span className="text-stone-400"> / {promo.usage_limit ? promo.usage_limit : '∞'}</span>
                                {promo.per_customer_limit ? (
                                  <span className="block text-[10px] text-stone-500 font-sans">Max {promo.per_customer_limit}/customer</span>
                                ) : null}
                              </td>
                              <td className="p-4 whitespace-nowrap text-stone-600 text-[11px]">
                                {promo.expires_at ? (
                                  <span>Expires {new Date(promo.expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                ) : (
                                  <span className="text-emerald-700 font-medium">No Expiration</span>
                                )}
                              </td>
                              <td className="p-4 whitespace-nowrap">
                                <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border ${statusBadge}`}>
                                  {statusText}
                                </span>
                              </td>
                              <td className="p-4 text-right whitespace-nowrap space-x-2">
                                <button
                                  onClick={() => handleTogglePromoStatus(promo)}
                                  className="px-2.5 py-1 rounded border border-stone-200 text-stone-700 hover:bg-stone-100 text-[11px] font-bold uppercase transition-colors cursor-pointer"
                                >
                                  {promo.is_active ? 'Deactivate' : 'Activate'}
                                </button>
                                <button
                                  onClick={() => handleOpenPromoModal(promo)}
                                  className="p-1.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer inline-flex items-center"
                                  title="Edit Promo"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeletePromotion(promo.id, promo.code)}
                                  className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer inline-flex items-center"
                                  title="Delete Promo"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}

                      {promotions.length === 0 && (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-stone-500 font-sans">
                            <Tag className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                            <p className="font-bold text-stone-700">No promo codes found in Firestore.</p>
                            <p className="text-xs text-stone-400 mt-1">
                              Click "Create Promo Code" to add server-validated checkout discounts.
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* PROMO CODE EDIT/CREATE MODAL */}
              {isPromoModalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full border border-[#E5D2BC]/30 overflow-hidden flex flex-col max-h-[90vh]">
                    {/* Modal Header */}
                    <div className="p-5 bg-stone-900 text-stone-100 flex items-center justify-between border-b border-stone-800">
                      <div className="flex items-center gap-2">
                        <Tag className="w-5 h-5 text-[#E5D2BC]" />
                        <h3 className="font-serif text-lg font-bold text-white">
                          {selectedPromo ? `Edit Promo Code "${selectedPromo.code}"` : 'Create New Promo Code'}
                        </h3>
                      </div>
                      <button
                        onClick={() => setIsPromoModalOpen(false)}
                        className="p-1 rounded-full hover:bg-stone-800 text-stone-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Modal Body */}
                    <div className="p-6 overflow-y-auto space-y-4 text-xs text-stone-800 font-sans">
                      {promoModalError && (
                        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-semibold">
                          {promoModalError}
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-stone-600 block">Promo Code Name *</label>
                        <input
                          type="text"
                          required
                          value={promoForm.code || ''}
                          onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
                          placeholder="e.g. SUMMER25"
                          className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono font-bold text-sm text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Discount Type *</label>
                          <select
                            value={promoForm.discount_type || 'percentage'}
                            onChange={(e) => setPromoForm({ ...promoForm, discount_type: e.target.value as any })}
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-semibold text-xs text-stone-900 bg-white focus:outline-none focus:border-[#B08D57]"
                          >
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed_amount">Fixed Amount (₹)</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">
                            Discount Value ({promoForm.discount_type === 'percentage' ? '%' : '₹'}) *
                          </label>
                          <input
                            type="number"
                            min="1"
                            step="any"
                            required
                            value={promoForm.discount_value ?? ''}
                            onChange={(e) => setPromoForm({ ...promoForm, discount_value: parseFloat(e.target.value) || 0 })}
                            placeholder={promoForm.discount_type === 'percentage' ? 'e.g. 15' : 'e.g. 500'}
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono font-bold text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Minimum Order Amount (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={promoForm.minimum_order_amount ?? ''}
                            onChange={(e) => setPromoForm({ ...promoForm, minimum_order_amount: parseFloat(e.target.value) || 0 })}
                            placeholder="0 for no minimum"
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Max Discount Cap (₹)</label>
                          <input
                            type="number"
                            min="0"
                            value={promoForm.maximum_discount_amount ?? ''}
                            onChange={(e) => setPromoForm({ ...promoForm, maximum_discount_amount: e.target.value ? parseFloat(e.target.value) : null })}
                            placeholder="Optional cap for % discounts"
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Global Usage Limit</label>
                          <input
                            type="number"
                            min="1"
                            value={promoForm.usage_limit ?? ''}
                            onChange={(e) => setPromoForm({ ...promoForm, usage_limit: e.target.value ? parseInt(e.target.value) : null })}
                            placeholder="Unlimited if blank"
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Per Customer Limit</label>
                          <input
                            type="number"
                            min="1"
                            value={promoForm.per_customer_limit ?? ''}
                            onChange={(e) => setPromoForm({ ...promoForm, per_customer_limit: e.target.value ? parseInt(e.target.value) : null })}
                            placeholder="Unlimited if blank"
                            className="w-full px-3 py-2.5 border border-stone-300 rounded font-mono text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Start Date</label>
                          <input
                            type="date"
                            value={promoForm.starts_at || ''}
                            onChange={(e) => setPromoForm({ ...promoForm, starts_at: e.target.value })}
                            className="w-full px-3 py-2 border border-stone-300 rounded text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-bold uppercase text-stone-600 block">Expiration Date</label>
                          <input
                            type="date"
                            value={promoForm.expires_at || ''}
                            onChange={(e) => setPromoForm({ ...promoForm, expires_at: e.target.value })}
                            className="w-full px-3 py-2 border border-stone-300 rounded text-xs text-stone-900 bg-stone-50 focus:outline-none focus:border-[#B08D57]"
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={promoForm.is_active ?? true}
                            onChange={(e) => setPromoForm({ ...promoForm, is_active: e.target.checked })}
                            className="w-4 h-4 text-[#B08D57] rounded border-stone-300 focus:ring-[#B08D57]"
                          />
                          <span className="text-xs font-semibold text-stone-800">
                            Promo code is active for customer checkout
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Modal Footer */}
                    <div className="p-4 border-t border-stone-200 bg-stone-50 flex items-center justify-end gap-3">
                      <button
                        onClick={() => setIsPromoModalOpen(false)}
                        className="px-4 py-2 border border-stone-300 text-stone-700 hover:bg-stone-100 rounded text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSavePromotion}
                        disabled={isSavingPromo}
                        className="px-5 py-2 bg-[#B08D57] hover:bg-[#a04e2e] text-white rounded text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-2"
                      >
                        {isSavingPromo ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <span>{selectedPromo ? 'Update Promo Code' : 'Save Promo Code'}</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CUSTOMERS DATABASE VIEW */}
          {activeTab === 'customers' && (
            <AdminCustomersTab adminToken={adminToken} />
          )}

          {/* COMMUNICATION CENTRE VIEW */}
          {activeTab === 'communications' && (
            <AdminCommunicationTab adminToken={adminToken} />
          )}

          {/* FORGOT PASSWORD MODAL */}
          {showForgotModal && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl max-w-sm w-full p-6 border border-[#E5D2BC]/30 relative">
                <button
                  onClick={() => setShowForgotModal(false)}
                  className="absolute right-4 top-4 p-1 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="text-center space-y-3">
                  <div className="p-3 bg-stone-100 inline-block rounded-full text-[#B08D57] mb-1">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-stone-900">Forgot Password Recovery</h3>
                  <p className="font-sans text-xs text-stone-500 leading-normal">
                    Enter the authorized admin email address below to dispatch a secure, self-signed reset passcode link.
                  </p>
                </div>

                {forgotStatus === 'success' ? (
                  <div className="mt-6 p-4 bg-[#C98A82]/10 border border-[#C98A82]/20 text-[#2A211C] rounded-lg text-xs font-sans space-y-2 text-center">
                    <p className="font-bold text-[#C98A82] uppercase text-[10px]">Secure Email Sent!</p>
                    <p className="leading-relaxed">
                      A personalized recovery verification link has been dispatched to <strong className="underline text-stone-900 font-bold">{forgotEmail}</strong>.
                    </p>
                    <button
                      onClick={() => setShowForgotModal(false)}
                      className="mt-2 w-full py-1.5 bg-[#C98A82] hover:bg-[#C98A82]/90 text-white font-bold rounded uppercase text-[10px] tracking-wider"
                    >
                      Return to login
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="mt-6 space-y-4 font-sans text-xs">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold tracking-wider text-stone-500 uppercase">
                        Admin Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="Enter administrative email"
                        className="w-full px-3 py-2.5 rounded border border-stone-200 focus:outline-none focus:border-[#B08D57] bg-stone-50"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={forgotStatus === 'sending'}
                      className="w-full bg-[#2A211C] hover:bg-[#322c24] text-[#FBF6EE] font-bold uppercase tracking-widest py-3 rounded transition-colors cursor-pointer"
                    >
                      {forgotStatus === 'sending' ? 'Sending Recovery Mail...' : 'Send Recovery Link'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* STATUS CHANGE & DISPATCH FORM MODAL */}
          {statusUpdateModal?.isOpen && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#E5D2BC]/30 relative font-sans space-y-5 max-h-[90vh] overflow-y-auto">
                <button
                  onClick={() => setStatusUpdateModal(null)}
                  className="absolute right-4 top-4 p-1 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#B08D57] block">
                    Authoritative Order Transition
                  </span>
                  <h3 className="font-serif text-lg font-bold text-stone-900">
                    Update Order #{statusUpdateModal.order.order_id} → <span className="uppercase text-[#B08D57]">{statusUpdateModal.targetStatus.replace('_', ' ')}</span>
                  </h3>
                  <p className="text-xs text-stone-500 flex items-center gap-1.5 mt-1">
                    <span>Current Status:</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getOrderStatusBadgeClass(statusUpdateModal.order.status)}`}>
                      {(statusUpdateModal.order.status || 'placed').replace('_', ' ')}
                    </span>
                  </p>
                </div>

                {statusUpdateModal.targetStatus === 'dispatched' ? (
                  /* DISPATCH FORM */
                  <div className="space-y-3.5 text-xs">
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] flex items-start gap-2">
                      <Truck className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                      <span>
                        Dispatching an order records courier tracking parameters and automatically dispatches a shipping notification email to <strong>{statusUpdateModal.order.customer_email}</strong>.
                      </span>
                    </div>

                    <div className="p-3 bg-[#B08D57]/5 border border-[#B08D57]/30 rounded-lg space-y-2">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Ready to Ship via Boxd Logistics (optional)</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={boxdWeightGm}
                          onChange={(e) => setBoxdWeightGm(e.target.value)}
                          placeholder="Weight (grams)"
                          className="w-32 px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-white text-stone-900 font-medium"
                        />
                        <button
                          type="button"
                          onClick={handleFetchBoxdRates}
                          disabled={boxdFetchingRates}
                          className="flex-1 px-3 py-2 bg-stone-700 hover:bg-stone-800 text-white rounded font-bold text-[11px] uppercase tracking-wide transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {boxdFetchingRates ? 'Fetching Rates…' : 'Get Courier Rates'}
                        </button>
                      </div>

                      {boxdRates && boxdRates.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {boxdRates.map((rate) => (
                            <label
                              key={rate.courierId}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-[11px] cursor-pointer ${boxdSelectedCourierId === rate.courierId ? 'border-[#B08D57] bg-[#B08D57]/10' : 'border-stone-200 bg-white'}`}
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="boxdCourier"
                                  checked={boxdSelectedCourierId === rate.courierId}
                                  onChange={() => setBoxdSelectedCourierId(rate.courierId)}
                                />
                                <span className="font-bold text-stone-800">{rate.courierName}</span>
                                {rate.estimatedDeliveryDate && (
                                  <span className="text-stone-500">· ETA {new Date(rate.estimatedDeliveryDate).toLocaleDateString()}</span>
                                )}
                              </span>
                              <span className="font-mono font-bold text-stone-700">₹{rate.totalCharges.toFixed(2)}</span>
                            </label>
                          ))}
                          <button
                            type="button"
                            onClick={handleShipWithBoxd}
                            disabled={!boxdSelectedCourierId || boxdShipping}
                            className="w-full px-3 py-2 bg-[#B08D57] hover:bg-[#A04D2E] text-white rounded font-bold text-[11px] uppercase tracking-wide transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {boxdShipping ? 'Booking…' : 'Ship with Selected Courier'}
                          </button>
                        </div>
                      )}

                      <p className="text-[10px] text-stone-500">
                        Books a real shipment and fills the fields below. Leave courier fields blank above to type a different courier's details manually instead.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Courier Name *</label>
                      <input
                        type="text"
                        required
                        value={dispatchForm.courier_name}
                        onChange={(e) => setDispatchForm({ ...dispatchForm, courier_name: e.target.value })}
                        placeholder="e.g. Delhivery, DTDC, India Post"
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900 font-medium"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-stone-600 block">Tracking Number / AWB *</label>
                        <input
                          type="text"
                          required
                          value={dispatchForm.tracking_number}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, tracking_number: e.target.value })}
                          placeholder="e.g. 1234567890"
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900 font-mono font-medium"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-stone-600 block">Dispatch Date *</label>
                        <input
                          type="date"
                          required
                          value={dispatchForm.dispatch_date}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, dispatch_date: e.target.value })}
                          className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900 font-medium"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Live Tracking URL *</label>
                      <input
                        type="url"
                        required
                        value={dispatchForm.tracking_url}
                        onChange={(e) => setDispatchForm({ ...dispatchForm, tracking_url: e.target.value })}
                        placeholder="https://courier.com/track?awb=..."
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900 font-mono text-[11px]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Estimated Delivery Date *</label>
                      <input
                        type="date"
                        required
                        value={dispatchForm.estimated_delivery_date}
                        onChange={(e) => setDispatchForm({ ...dispatchForm, estimated_delivery_date: e.target.value })}
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900 font-medium"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Dispatch Admin Notes (Optional)</label>
                      <textarea
                        rows={2}
                        value={dispatchForm.adminNotes}
                        onChange={(e) => setDispatchForm({ ...dispatchForm, adminNotes: e.target.value })}
                        placeholder="Optional internal dispatch notes..."
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900"
                      />
                    </div>
                  </div>
                ) : statusUpdateModal.targetStatus === 'refund_initiated' ? (
                  /* REFUND INITIATED FORM */
                  <div className="space-y-3.5 text-xs">
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5 text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" /> Important Refund Notice
                      </p>
                      <p className="text-amber-800 leading-relaxed">
                        Changing this status does not issue a refund. Process the refund in Razorpay/payment provider first.
                      </p>
                    </div>

                    <label className="flex items-start gap-2.5 p-3 bg-stone-50 border border-stone-200 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={refundProviderConfirmed}
                        onChange={(e) => setRefundProviderConfirmed(e.target.checked)}
                        className="mt-0.5 w-4 h-4 text-[#B08D57] rounded border-stone-300 focus:ring-[#B08D57] cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-stone-800 leading-snug">
                        I have initiated this refund through Razorpay/payment provider.
                      </span>
                    </label>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Amount (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        placeholder="e.g. 2999"
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-mono text-stone-900 font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Note / Reason (Optional)</label>
                      <textarea
                        rows={2}
                        value={refundNoteInput}
                        onChange={(e) => setRefundNoteInput(e.target.value)}
                        placeholder="Internal notes or customer explanation for refund initiation..."
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900"
                      />
                    </div>
                  </div>
                ) : statusUpdateModal.targetStatus === 'refund_completed' ? (
                  /* REFUND COMPLETED FORM */
                  <div className="space-y-3.5 text-xs">
                    <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-900 text-xs space-y-1">
                      <p className="font-bold text-blue-900">Authoritative Refund Proof Required</p>
                      <p className="text-blue-800 leading-relaxed">
                        To mark this order as refund completed, you must provide the verified payment provider refund reference / transaction ID.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Reference / Transaction ID *</label>
                      <input
                        type="text"
                        required
                        value={refundReferenceInput}
                        onChange={(e) => setRefundReferenceInput(e.target.value)}
                        placeholder="e.g. rfnd_P18273645920 or Razorpay Refund ID"
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-mono text-stone-900 font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Amount (₹) *</label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={refundAmountInput}
                        onChange={(e) => setRefundAmountInput(e.target.value)}
                        placeholder="e.g. 2999"
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-mono text-stone-900 font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  /* STANDARD CONFIRMATION FORM */
                  <div className="space-y-3.5 text-xs">
                    <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-lg text-stone-700 space-y-1">
                      <p className="font-bold text-stone-900">Automatic Customer Notification</p>
                      <p className="text-stone-500 leading-relaxed">
                        Updating status to <strong className="uppercase text-[#B08D57]">{statusUpdateModal.targetStatus.replace('_', ' ')}</strong> will execute backend validation and trigger a transactional email to <strong>{statusUpdateModal.order.customer_email}</strong> via SMTP.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase text-stone-600 block">Internal Admin Notes / Audit Reason (Optional)</label>
                      <textarea
                        rows={2}
                        value={statusNotesInput}
                        onChange={(e) => setStatusNotesInput(e.target.value)}
                        placeholder="Reason for status change or internal notes..."
                        className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setStatusUpdateModal(null)}
                    className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs uppercase tracking-wider rounded transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteStatusUpdate}
                    disabled={isSubmittingStatus}
                    className="px-5 py-2 bg-[#2A211C] hover:bg-[#322c24] text-white font-bold text-xs uppercase tracking-wider rounded transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmittingStatus && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmittingStatus ? 'Updating Status...' : 'Confirm Status Update'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* REAL RAZORPAY REFUND MODAL */}
          {razorpayRefundModal?.isOpen && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-[#E5D2BC]/30 relative font-sans space-y-5">
                <button
                  onClick={() => setRazorpayRefundModal(null)}
                  className="absolute right-4 top-4 p-1 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#B08D57] block">
                    Razorpay Automated Refund Engine
                  </span>
                  <h3 className="font-serif text-lg font-bold text-stone-900">
                    Initiate Refund — #{razorpayRefundModal.order.order_id}
                  </h3>
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs space-y-2">
                  <div className="flex justify-between text-stone-700">
                    <span>Payment Method:</span>
                    <strong className="font-mono text-stone-900 uppercase">{razorpayRefundModal.order.payment_method || 'Prepaid Razorpay'}</strong>
                  </div>
                  <div className="flex justify-between text-stone-700">
                    <span>Payment ID:</span>
                    <strong className="font-mono text-stone-900">{razorpayRefundModal.order.payment_id || razorpayRefundModal.order.razorpay_payment_id || 'N/A'}</strong>
                  </div>
                  <div className="flex justify-between text-stone-700">
                    <span>Original Captured Amount:</span>
                    <strong className="font-mono text-stone-900">₹{Number(razorpayRefundModal.order.grand_total || 0).toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="flex justify-between text-stone-700">
                    <span>Previously Refunded:</span>
                    <strong className="font-mono text-stone-900">
                      ₹{(
                        (razorpayRefundModal.order.refunds || [])
                          .filter((r: any) => r.status !== 'failed')
                          .reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0)
                      ).toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div className="flex justify-between text-amber-900 border-t border-amber-200/60 pt-1.5 font-bold">
                    <span>Maximum Refundable Balance:</span>
                    <span className="font-mono text-base text-[#B08D57]">
                      ₹{Math.max(
                        0,
                        (Number(razorpayRefundModal.order.grand_total) || 0) -
                        ((razorpayRefundModal.order.refunds || [])
                          .filter((r: any) => r.status !== 'failed')
                          .reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0))
                      ).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Amount (₹) *</label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={razorpayRefundModal.amountInput}
                      onChange={(e) => setRazorpayRefundModal({ ...razorpayRefundModal, amountInput: e.target.value })}
                      placeholder="e.g. 2999"
                      className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 font-mono text-stone-900 font-bold"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase text-stone-600 block">Refund Reason / Admin Note *</label>
                    <textarea
                      rows={2}
                      value={razorpayRefundModal.reasonInput}
                      onChange={(e) => setRazorpayRefundModal({ ...razorpayRefundModal, reasonInput: e.target.value })}
                      placeholder="e.g. Customer cancellation, quality dispute, item out of stock..."
                      className="w-full px-3 py-2 border border-stone-200 rounded focus:outline-none focus:border-[#B08D57] bg-stone-50 text-stone-900"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 p-3 bg-red-50/60 border border-red-200/80 rounded-lg cursor-pointer">
                    <input
                      type="checkbox"
                      checked={razorpayRefundModal.confirmed}
                      onChange={(e) => setRazorpayRefundModal({ ...razorpayRefundModal, confirmed: e.target.checked })}
                      className="mt-0.5 w-4 h-4 text-[#B08D57] rounded border-stone-300 focus:ring-[#B08D57] cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-red-900 leading-snug">
                      I understand this will initiate a real refund through Razorpay.
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setRazorpayRefundModal(null)}
                    className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs uppercase tracking-wider rounded transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteRazorpayRefund}
                    disabled={
                      razorpayRefundModal.isSubmitting ||
                      !razorpayRefundModal.confirmed ||
                      !razorpayRefundModal.amountInput ||
                      Number(razorpayRefundModal.amountInput) <= 0 ||
                      Number(razorpayRefundModal.amountInput) >
                        Math.max(
                          0,
                          (Number(razorpayRefundModal.order.grand_total) || 0) -
                          ((razorpayRefundModal.order.refunds || [])
                            .filter((r: any) => r.status !== 'failed')
                            .reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0))
                        ) + 0.01
                    }
                    className="px-5 py-2 bg-[#B08D57] hover:bg-[#a04e2e] text-white font-bold text-xs uppercase tracking-wider rounded transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  >
                    {razorpayRefundModal.isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{razorpayRefundModal.isSubmitting ? 'Executing Refund...' : 'Execute Razorpay Refund'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

        </AdminShell>
      )}
    </div>
  );
};
