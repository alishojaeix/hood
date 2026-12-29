/**
 * API Response Mappers
 *
 * Converts backend database entity shapes (camelCase after Phase 1 field mapping)
 * to the frontend API response shapes defined in src/types.ts and docs/API_CONTRACT.md.
 *
 * Transformations applied:
 * - Toman integers passed through unchanged (no divide by 100)
 * - Date → ISO 8601 string
 * - Field name alignment (categoryId → category, priceToman → price, etc.)
 * - Missing fields → safe defaults
 */

import { mediaStorage } from '../services/mediaStorage.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

function parseDateValue(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function toIsoString(value: unknown): string {
  const parsed = parseDateValue(value);
  return parsed ? parsed.toISOString() : '';
}

function toIsoDate(value: unknown): string {
  const iso = toIsoString(value);
  return iso ? iso.slice(0, 10) : '';
}

function publicMediaUrl(row: any): string {
  const mediaType = row.mediaType ?? row.media_type;
  if (mediaType === 'manual_pdf' || mediaType === 'template_zip') return '';
  const driver = row.storageDriver ?? row.storage_driver;
  const storagePath = row.storagePath ?? row.storage_path;
  if (!driver || !storagePath) return row.url ?? '';
  return mediaStorage.getPublicUrl(driver, storagePath);
}

export function mapProductToApi(product: any): any {
  const mediaRows = Array.isArray(product.media) ? product.media : [];
  const media = mediaRows.map((row: any) => ({
    id: row.id ?? '',
    productId: row.productId ?? row.product_id ?? product.id ?? '',
    mediaType: row.mediaType ?? row.media_type ?? '',
    originalFilename: row.originalFilename ?? row.original_filename ?? '',
    mimeType: row.mimeType ?? row.mime_type ?? '',
    sizeBytes: Number(row.sizeBytes ?? row.size_bytes ?? 0),
    displayOrder: row.displayOrder ?? row.display_order ?? 0,
    altText: row.altText ?? row.alt_text ?? '',
    url: publicMediaUrl(row),
    createdAt: toIsoString(row.createdAt ?? row.created_at),
  }));
  const demoVideo = media.find((item: any) => item.mediaType === 'demo_video')?.url ?? product.video ?? '';
  const livePreviewUrl = product.livePreviewUrl ?? product.live_preview_url ?? '';
  return {
    id: product.id ?? '',
    name: product.name ?? '',
    model: product.model ?? '',
    sku: product.sku ?? '',
    category: product.categoryId ?? product.category_id ?? product.category ?? '',
    shortDescription: product.shortDescription ?? '',
    fullDescription: product.fullDescription ?? '',
    mainImage: product.mainImageUrl ?? product.main_image_url ?? '',
    gallery: Array.isArray(product.gallery) ? product.gallery : [],
    price:
      (product.priceToman ?? product.price_toman) != null
        ? Number(product.priceToman ?? product.price_toman)
        : 0,
    discountPrice:
      (product.discountPriceToman ?? product.discount_price_toman) != null
        ? Number(product.discountPriceToman ?? product.discount_price_toman)
        : null,
    stock: product.stock ?? 0,
    status: product.status ?? 'draft',
    featured: product.featured ?? false,
    bestseller: product.bestseller ?? false,
    isNew: product.isNew ?? false,
    salesCount: product.salesCount ?? 0,
    telegramLink: product.telegramLink ?? '',
    seoTitle: product.seoTitle ?? '',
    slug: product.slug ?? '',
    metaDescription: product.metaDescription ?? '',
    mainImageAlt: product.mainImageAlt ?? '',
    video: demoVideo,
    livePreviewUrl,
    demoVideo,
    hasManualPdf: mediaRows.some((row: any) => (row.mediaType ?? row.media_type) === 'manual_pdf'),
    hasTemplateZip: mediaRows.some((row: any) => (row.mediaType ?? row.media_type) === 'template_zip'),
    media,
    selected: false,
    createdAt: toIsoString(product.createdAt ?? product.created_at),
    updatedAt: toIsoString(product.updatedAt ?? product.updated_at),
  };
};

export function mapOrderToApi(order: any): any {
  const createdAt = order.createdAt ?? order.created_at;
  const updatedAt = order.updatedAt ?? order.updated_at;
  const createdIso = toIsoString(createdAt);
  return {
    id: order.id ?? '',
    orderNumber: order.orderNumber ?? order.order_number ?? '',
    customerName: order.customerName ?? order.customer_name ?? '',
    customerPhone: order.customerPhone ?? order.customer_phone ?? '',
    customerAddress: order.customerAddress ?? order.customer_address ?? '',
    productName: order.productName ?? order.product_name ?? '',
    quantity: order.quantity ?? order.itemCount ?? order.item_count ?? 0,
    amount:
      (order.totalToman ?? order.total_toman) != null
        ? Number(order.totalToman ?? order.total_toman)
        : 0,
    date: createdIso ? createdIso.slice(0, 10) : '',
    time: createdIso ? createdIso.slice(11, 19) : '',
    paymentStatus: order.paymentStatus ?? order.payment_status ?? 'pending',
    orderStatus: order.orderStatus ?? order.order_status ?? 'reviewing',
    shippingStatus:
      order.shippingStatus ?? order.shipping_status ?? 'waiting_approval',
    trackingNumber: order.trackingNumber ?? order.tracking_number ?? '',
    destinationCard: order.destinationCard ?? order.destination_card ?? '',
    receiptFileName: order.receiptFileName ?? order.receipt_file_name ?? '',
    receiptPreviewUrl:
      order.receiptPreviewUrl ?? order.receipt_preview_url ?? '',
    paymentMethod: order.paymentMethod ?? order.payment_method ?? '',
    shippingMethod: order.shippingMethod ?? order.shipping_method ?? '',
    adminNote: order.adminNote ?? order.admin_note ?? '',
    userId: order.userId ?? order.user_id ?? undefined,
    createdAt: toIsoString(createdAt),
    updatedAt: toIsoString(updatedAt),
  };
}

export function mapCustomerToApi(customer: any): any {
  const totalSpentToman = customer.totalSpentToman ?? customer.total_spent_toman;
  const lastOrderDate = customer.lastOrderDate ?? customer.last_order_date;
  const joinedDate = customer.joinedDate ?? customer.joined_date;
  return {
    id: customer.id ?? '',
    initials: (customer.name ?? '')
      .split(' ')
      .map((part: string) => part.charAt(0).toUpperCase())
      .join(''),
    name: customer.name ?? '',
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    orderCount: customer.orderCount ?? customer.order_count ?? 0,
    totalSpent: totalSpentToman != null ? Number(totalSpentToman) : 0,
    lastOrderDate: toIsoDate(lastOrderDate),
    joinedDate: toIsoDate(joinedDate),
    tier: customer.tier ?? '',
    status: customer.status ?? 'active',
    addresses: [],
    recentOrderIds: [],
    adminNote: customer.adminNote ?? customer.admin_note ?? '',
  };
}

export function mapDiscountToApi(discount: any): any {
  const startDate = discount.startDate ?? discount.start_date;
  const endDate = discount.endDate ?? discount.end_date;
  return {
    id: discount.id ?? '',
    code: discount.code ?? '',
    type: discount.type ?? 'percentage',
    value:
      (discount.valueToman ?? discount.value_toman) != null
        ? Number(discount.valueToman ?? discount.value_toman)
        : 0,
    minPurchase:
      (discount.minPurchaseToman ?? discount.min_purchase_toman) != null
        ? Number(discount.minPurchaseToman ?? discount.min_purchase_toman)
        : 0,
    maxDiscount:
      (discount.maxDiscountToman ?? discount.max_discount_toman) != null
        ? Number(discount.maxDiscountToman ?? discount.max_discount_toman)
        : null,
    startDate: toIsoDate(startDate),
    endDate: toIsoDate(endDate),
    usedCount: discount.usedCount ?? discount.used_count ?? 0,
    usageLimit: discount.usageLimit ?? discount.usage_limit ?? 0,
    applicableProduct:
      discount.applicableProduct ?? discount.applicable_product ?? '',
    applicableCategory:
      discount.applicableCategory ?? discount.applicable_category ?? '',
    status: discount.status ?? 'active',
  };
}

export function mapCmsToApi(cmsContent: Record<string, string>): any {
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(cmsContent)) {
    result[key] = value;
  }
  return result;
}

export function mapPaymentSettingsToApi(settings: any): any {
  return {
    enabled: settings.enabled ?? false,
    cardNumber: settings.cardNumber ?? settings.card_number ?? '',
    accountHolder: settings.accountHolder ?? settings.account_holder ?? '',
    bankName: settings.bankName ?? settings.bank_name ?? '',
    timeoutMinutes: settings.timeoutMinutes ?? settings.timeout_minutes ?? 30,
    telegramSupport: settings.telegramSupport ?? settings.telegram_support ?? '',
    instructions: settings.instructions ?? '',
  };
}

export function mapStoreSettingsToApi(settings: Record<string, string>): any {
  return {
    storeName: settings.storeName ?? 'ALIMODES',
    contactInfo: settings.contactInfo ?? '',
    currency: (settings.currency as 'IRT' | 'IRR') ?? 'IRT',
    gatewayEnabled: settings.gatewayEnabled === 'true',
    telegramLink: settings.telegramLink ?? '',
    seoHomeTitle: settings.seoHomeTitle ?? '',
    canonicalUrl: settings.canonicalUrl ?? '',
    metaDescription: settings.metaDescription ?? '',
    ogTitleImage: settings.ogTitleImage ?? '',
    productSeoTemplate: settings.productSeoTemplate ?? '',
    categorySeoTemplate: settings.categorySeoTemplate ?? '',
    slugPattern: settings.slugPattern ?? '',
    altTextTemplate: settings.altTextTemplate ?? '',
    searchVisibility: settings.searchVisibility === 'true',
    shippingMethod: settings.shippingMethod ?? '',
    shippingCost: settings.shippingCost != null ? parseFloat(settings.shippingCost) : 0,
    freeShippingThreshold:
      settings.freeShippingThreshold != null
        ? parseFloat(settings.freeShippingThreshold)
        : 0,
    deliveryTiming: settings.deliveryTiming ?? '',
    perPageCount: settings.perPageCount != null ? parseInt(settings.perPageCount, 10) : 12,
    defaultSort: settings.defaultSort ?? 'newest',
    showStockStatus: settings.showStockStatus === 'true',
  };
}

export function mapInquiryToApi(inquiry: any): any {
  const createdAt = inquiry.createdAt ?? inquiry.created_at;
  return {
    id: inquiry.id ?? '',
    name: inquiry.name ?? '',
    email: inquiry.email ?? '',
    projectType: inquiry.projectType ?? inquiry.project_type ?? '',
    brief: inquiry.brief ?? '',
    createdAt: toIsoString(createdAt),
  };
}

export function mapCategoryToApi(category: any): any {
  const createdAt = category.createdAt ?? category.created_at;
  const updatedAt = category.updatedAt ?? category.updated_at;
  return {
    id: category.id ?? '',
    name: category.name ?? '',
    slug: category.slug ?? '',
    image: category.image_url ?? category.imageUrl ?? category.image ?? '',
    order: category.display_order ?? category.displayOrder ?? category.order ?? 0,
    productCount: category.productCount ?? category.product_count ?? 0,
    active: category.active ?? true,
    createdAt: toIsoString(createdAt),
    updatedAt: toIsoString(updatedAt),
  };
}


