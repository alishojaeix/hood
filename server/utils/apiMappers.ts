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
    category: product.categoryId ?? '',
    shortDescription: product.shortDescription ?? '',
    fullDescription: product.fullDescription ?? '',
    mainImage: product.mainImageUrl ?? '',
    gallery: [],
    price: product.priceCents != null ? product.priceCents / 100 : 0,
    discountPrice:
      product.discountPriceCents != null
        ? product.discountPriceCents / 100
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
  return {
    id: order.id ?? '',
    orderNumber: order.orderNumber ?? '',
    customerName: order.customerName ?? '',
    customerPhone: order.customerPhone ?? '',
    customerAddress: order.customerAddress ?? '',
    productName: '',
    quantity: 0,
    amount: order.totalCents != null ? order.totalCents / 100 : 0,
    date: order.createdAt ? new Date(order.createdAt).toISOString().split('T')[0] : '',
    time: order.createdAt ? new Date(order.createdAt).toISOString().split('T')[1]?.split('.')[0] ?? '' : '',
    paymentStatus: order.paymentStatus ?? 'pending',
    orderStatus: order.orderStatus ?? 'reviewing',
    shippingStatus: order.shippingStatus ?? 'waiting_approval',
    trackingNumber: order.trackingNumber ?? '',
    destinationCard: order.destinationCard ?? '',
    receiptFileName: order.receiptFileName ?? '',
    receiptPreviewUrl: order.receiptPreviewUrl ?? '',
    paymentMethod: order.paymentMethod ?? '',
    shippingMethod: order.shippingMethod ?? '',
    adminNote: order.adminNote ?? '',
    createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : '',
    updatedAt: order.updatedAt ? new Date(order.updatedAt).toISOString() : '',
  };
}

export function mapCustomerToApi(customer: any): any {
  return {
    id: customer.id ?? '',
    initials: (customer.name ?? '')
      .split(' ')
      .map((part: string) => part.charAt(0).toUpperCase())
      .join(''),
    name: customer.name ?? '',
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    orderCount: customer.orderCount ?? 0,
    totalSpent: customer.totalSpentCents != null ? customer.totalSpentCents / 100 : 0,
    lastOrderDate: customer.lastOrderDate
      ? new Date(customer.lastOrderDate).toISOString().split('T')[0]
      : '',
    joinedDate: customer.joinedDate
      ? new Date(customer.joinedDate).toISOString().split('T')[0]
      : '',
    tier: customer.tier ?? '',
    status: customer.status ?? 'active',
    addresses: [],
    recentOrderIds: [],
    adminNote: customer.adminNote ?? '',
  };
}

export function mapDiscountToApi(discount: any): any {
  return {
    id: discount.id ?? '',
    code: discount.code ?? '',
    type: discount.type ?? 'percentage',
    value: discount.valueCents != null ? discount.valueCents / 100 : 0,
    minPurchase:
      discount.minPurchaseCents != null ? discount.minPurchaseCents / 100 : 0,
    maxDiscount:
      discount.maxDiscountCents != null ? discount.maxDiscountCents / 100 : null,
    startDate: discount.startDate
      ? new Date(discount.startDate).toISOString().split('T')[0]
      : '',
    endDate: discount.endDate
      ? new Date(discount.endDate).toISOString().split('T')[0]
      : '',
    usedCount: discount.usedCount ?? 0,
    usageLimit: discount.usageLimit ?? 0,
    applicableProduct: discount.applicableProduct ?? '',
    applicableCategory: discount.applicableCategory ?? '',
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
    cardNumber: settings.cardNumber ?? '',
    accountHolder: settings.accountHolder ?? '',
    bankName: settings.bankName ?? '',
    timeoutMinutes: settings.timeoutMinutes ?? 30,
    telegramSupport: settings.telegramSupport ?? '',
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
  return {
    id: inquiry.id ?? '',
    name: inquiry.name ?? '',
    email: inquiry.email ?? '',
    projectType: inquiry.projectType ?? '',
    brief: inquiry.brief ?? '',
    createdAt: inquiry.createdAt ? new Date(inquiry.createdAt).toISOString() : '',
  };
}

export function mapCategoryToApi(category: any): any {
  return {
    id: category.id ?? '',
    name: category.name ?? '',
    slug: category.slug ?? '',
    image: category.image_url ?? '',
    order: category.display_order ?? 0,
    active: category.active ?? true,
    createdAt: category.createdAt ? new Date(category.createdAt).toISOString() : '',
    updatedAt: category.updatedAt ? new Date(category.updatedAt).toISOString() : '',
  };
}
