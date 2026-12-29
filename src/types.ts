export type RouteId =
  | 'site-home'
  | 'site-work'
  | 'site-about'
  | 'site-services'
  | 'site-contact'
  | 'site-cart'
  | 'site-checkout'
  | 'site-login'
  | 'site-account'
  | 'admin-dashboard'
  | 'admin-products'
  | 'admin-product-editor'
  | 'admin-categories'
  | 'admin-orders'
  | 'admin-customers'
  | 'admin-discounts'
  | 'admin-cms'
  | 'admin-payment-settings'
  | 'admin-settings';

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface PortfolioProject {
  id: string;
  title: string;
  tags: string[];
  year: string;
  description: string;
  image: string;
  fallbackLabel: string;
  linkedProductId?: string;
  liveUrl?: string;
  video?: string;
}

export interface Product {
  id: string;
  name: string;
  model: string;
  sku: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  mainImage: string;
  gallery: string[];
  price: number;
  discountPrice: number | null;
  stock: number;
  status: 'published' | 'draft' | 'out_of_stock';
  featured: boolean;
  bestseller: boolean;
  isNew: boolean;
  salesCount: number;
  telegramLink: string;
  seoTitle: string;
  slug: string;
  metaDescription: string;
  mainImageAlt: string;
  video?: string;
  livePreviewUrl?: string;
  demoVideo?: string;
  hasManualPdf?: boolean;
  hasTemplateZip?: boolean;
  media?: ProductMedia[];
  purchaseDate?: string;
  downloadUrl?: string;
  selected?: boolean;
}

/** Media types supported per product (mirrors server/config/media.ts). */
export type ProductMediaType =
  | 'main_image'
  | 'gallery_image'
  | 'demo_video'
  | 'manual_pdf'
  | 'template_zip';

/** A stored product media record as returned by /api/products/:id/media. */
export interface ProductMedia {
  id: string;
  productId: string;
  mediaType: ProductMediaType;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  displayOrder: number;
  altText: string;
  /** Renderable URL for images/video; empty for private files (PDF/ZIP). */
  url: string;
  /** Authenticated download endpoint (works for every media type). */
  downloadUrl: string;
  createdAt: string;
}

export interface Category {
  id: string;
  order: number;
  name: string;
  slug: string;
  image: string;
  productCount: number;
  active: boolean;
}

export type OrderPaymentStatus = 'pending_receipt' | 'paid' | 'pending';
export type OrderStatus = 'reviewing' | 'completed' | 'suspended' | 'cancelled';
export type OrderShippingStatus = 'waiting_approval' | 'delivered' | 'queued' | 'not_sent';

export interface Order {
  id: string;
  orderNumber?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  productName: string;
  quantity: number;
  amount: number;
  date: string;
  time: string;
  paymentStatus: OrderPaymentStatus;
  orderStatus: OrderStatus;
  shippingStatus: OrderShippingStatus;
  trackingNumber?: string;
  destinationCard?: string;
  receiptFileName?: string;
  receiptPreviewUrl?: string;
  paymentMethod: string;
  shippingMethod: string;
  adminNote: string;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  initials: string;
  name: string;
  phone: string;
  email: string;
  orderCount: number;
  totalSpent: number;
  lastOrderDate: string;
  joinedDate: string;
  tier: string;
  status: 'active' | 'needs_approval' | 'blocked';
  addresses: string[];
  recentOrderIds: { id: string; amount: number }[];
  adminNote: string;
}

export interface DiscountCode {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minPurchase: number;
  maxDiscount: number;
  startDate: string;
  endDate: string;
  usedCount: number;
  usageLimit: number;
  applicableProduct: string;
  applicableCategory: string;
  status: 'active' | 'expired' | 'inactive';
}

export interface CMSData {
  heroKicker: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroCtaLink: string;
  heroPersTitle: string;
  heroPersDesc: string;
  heroPersCta: string;
  heroImage: string;
  campaign1Title: string;
  campaign1Subtitle: string;
  campaign1Product: string;
  campaign1Cta: string;
  campaign2Title: string;
  campaign2Subtitle: string;
  campaign2Image: string;
  featuredTitle: string;
  aboutHeadline: string;
  aboutBio: string;
  contactEmail: string;
  contactSubtitle: string;
  faqItems: { q: string; a: string }[];
  footerCopyright: string;
  footerTagline: string;
}

export interface PaymentSettings {
  enabled: boolean;
  cardNumber: string;
  accountHolder: string;
  bankName: string;
  timeoutMinutes: number;
  telegramSupport: string;
  instructions: string;
}

export interface StoreSettings {
  storeName: string;
  contactInfo: string;
  currency: 'IRT' | 'IRR';
  gatewayEnabled: boolean;
  telegramLink: string;
  seoHomeTitle: string;
  canonicalUrl: string;
  metaDescription: string;
  ogTitleImage: string;
  productSeoTemplate: string;
  categorySeoTemplate: string;
  slugPattern: string;
  altTextTemplate: string;
  searchVisibility: boolean;
  shippingMethod: string;
  shippingCost: number;
  freeShippingThreshold: number;
  deliveryTiming: string;
  perPageCount: number;
  defaultSort: string;
  showStockStatus: boolean;
}

export interface Inquiry {
  id: string;
  name: string;
  email: string;
  projectType: string;
  brief: string;
  createdAt: string;
}
