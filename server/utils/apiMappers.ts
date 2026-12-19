/**
 * API Response Mappers
 *
 * Converts backend database entity shapes (camelCase after Phase 1 field mapping)
 * to the frontend API response shapes defined in src/types.ts and docs/API_CONTRACT.md.
 *
 * Transformations applied:
 * - cents → regular numbers (divide by 100)
 * - Date → ISO 8601 string
 * - Field name alignment (categoryId → category, priceCents → price, etc.)
 * - Missing fields → safe defaults
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

export function mapProductToApi(product: any): any {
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
      (product.priceCents ?? product.price_cents) != null
        ? (product.priceCents ?? product.price_cents) / 100
        : 0,
    discountPrice:
      (product.discountPriceCents ?? product.discount_price_cents) != null
        ? (product.discountPriceCents ?? product.discount_price_cents) / 100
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
    selected: false,
    createdAt: product.createdAt ? new Date(product.createdAt).toISOString() : '',
    updatedAt: product.updatedAt ? new Date(product.updatedAt).toISOString() : '',
  };
}

export function mapOrderToApi(order: any): any {
  const createdAt = order.createdAt ?? order.created_at;
  const updatedAt = order.updatedAt ?? order.updated_at;
  return {
    id: order.id ?? '',
    orderNumber: order.orderNumber ?? order.order_number ?? '',
    customerName: order.customerName ?? order.customer_name ?? '',
    customerPhone: order.customerPhone ?? order.customer_phone ?? '',
    customerAddress: order.customerAddress ?? order.customer_address ?? '',
    productName: order.productName ?? order.product_name ?? '',
    quantity: order.quantity ?? order.itemCount ?? order.item_count ?? 0,
    amount:
      (order.totalCents ?? order.total_cents) != null
        ? (order.totalCents ?? order.total_cents) / 100
        : 0,
    date: createdAt ? new Date(createdAt).toISOString().split('T')[0] : '',
    time: createdAt ? new Date(createdAt).toISOString().split('T')[1]?.split('.')[0] ?? '' : '',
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
    createdAt: createdAt ? new Date(createdAt).toISOString() : '',
    updatedAt: updatedAt ? new Date(updatedAt).toISOString() : '',
  };
}

export function mapCustomerToApi(customer: any): any {
  const totalSpentCents = customer.totalSpentCents ?? customer.total_spent_cents;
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
    totalSpent: totalSpentCents != null ? totalSpentCents / 100 : 0,
    lastOrderDate: lastOrderDate
      ? new Date(lastOrderDate).toISOString().split('T')[0]
      : '',
    joinedDate: joinedDate
      ? new Date(joinedDate).toISOString().split('T')[0]
      : '',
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
      (discount.valueCents ?? discount.value_cents) != null
        ? (discount.valueCents ?? discount.value_cents) / 100
        : 0,
    minPurchase:
      (discount.minPurchaseCents ?? discount.min_purchase_cents) != null
        ? (discount.minPurchaseCents ?? discount.min_purchase_cents) / 100
        : 0,
    maxDiscount:
      (discount.maxDiscountCents ?? discount.max_discount_cents) != null
        ? (discount.maxDiscountCents ?? discount.max_discount_cents) / 100
        : null,
    startDate: startDate ? new Date(startDate).toISOString().split('T')[0] : '',
    endDate: endDate ? new Date(endDate).toISOString().split('T')[0] : '',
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
    createdAt: createdAt ? new Date(createdAt).toISOString() : '',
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
    createdAt: createdAt ? new Date(createdAt).toISOString() : '',
    updatedAt: updatedAt ? new Date(updatedAt).toISOString() : '',
  };
}
