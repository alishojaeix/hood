import { describe, it, expect } from 'vitest';
import {
  mapProductToApi,
  mapOrderToApi,
  mapCustomerToApi,
  mapDiscountToApi,
  mapCmsToApi,
  mapPaymentSettingsToApi,
  mapStoreSettingsToApi,
  mapInquiryToApi,
  mapCategoryToApi,
} from '../../server/utils/apiMappers';

describe('apiMappers - Product', () => {
  it('maps product with all fields', () => {
    const input = {
      id: 'prod-1',
      name: 'Test Product',
      model: 'TP-001',
      sku: 'SKU-001',
      categoryId: 'cat-1',
      shortDescription: 'Short desc',
      fullDescription: 'Full desc',
      mainImageUrl: 'https://example.com/img.jpg',
      priceCents: 15000,
      discountPriceCents: 12000,
      stock: 10,
      status: 'published',
      featured: true,
      bestseller: false,
      isNew: true,
      salesCount: 5,
      telegramLink: 'https://t.me/test',
      seoTitle: 'SEO Title',
      slug: 'test-product',
      metaDescription: 'Meta desc',
      mainImageAlt: 'Product image',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    };
    const result = mapProductToApi(input);
    expect(result.id).toBe('prod-1');
    expect(result.name).toBe('Test Product');
    expect(result.category).toBe('cat-1');
    expect(result.price).toBe(150); // 15000 / 100
    expect(result.discountPrice).toBe(120); // 12000 / 100
    expect(result.stock).toBe(10);
    expect(result.status).toBe('published');
    expect(result.featured).toBe(true);
    expect(result.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('handles null priceCents', () => {
    const result = mapProductToApi({ priceCents: null });
    expect(result.price).toBe(0);
  });

  it('handles null discountPriceCents', () => {
    const result = mapProductToApi({ discountPriceCents: null });
    expect(result.discountPrice).toBe(null);
  });

  it('handles missing fields with defaults', () => {
    const result = mapProductToApi({});
    expect(result.id).toBe('');
    expect(result.name).toBe('');
    expect(result.price).toBe(0);
    expect(result.stock).toBe(0);
    expect(result.status).toBe('draft');
    expect(result.featured).toBe(false);
  });

  it('maps PostgreSQL Date instances without throwing', () => {
    const createdAt = new Date('2026-01-01T10:00:00Z');
    const updatedAt = new Date('2026-01-02T11:30:00Z');
    const result = mapProductToApi({ id: 'prod-1', createdAt, updatedAt });
    expect(result.createdAt).toBe('2026-01-01T10:00:00.000Z');
    expect(result.updatedAt).toBe('2026-01-02T11:30:00.000Z');
  });

  it('maps invalid dates to empty strings instead of throwing', () => {
    const result = mapProductToApi({
      createdAt: new Date('invalid'),
      updatedAt: 'not-a-date',
    });
    expect(result.createdAt).toBe('');
    expect(result.updatedAt).toBe('');
  });
});

describe('apiMappers - Order', () => {
  it('maps order with all fields', () => {
    const input = {
      id: 'ord-1',
      orderNumber: '#ALM-1085',
      customerName: 'John Doe',
      customerPhone: '+1234567890',
      customerAddress: '123 Main St',
      totalCents: 25000,
      paymentStatus: 'paid',
      orderStatus: 'completed',
      shippingStatus: 'delivered',
      createdAt: '2026-01-01T10:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    };
    const result = mapOrderToApi(input);
    expect(result.id).toBe('ord-1');
    expect(result.orderNumber).toBe('#ALM-1085');
    expect(result.amount).toBe(250); // 25000 / 100
    expect(result.paymentStatus).toBe('paid');
    expect(result.orderStatus).toBe('completed');
    expect(result.shippingStatus).toBe('delivered');
    expect(result.date).toBe('2026-01-01');
  });

  it('handles missing fields with defaults', () => {
    const result = mapOrderToApi({});
    expect(result.id).toBe('');
    expect(result.amount).toBe(0);
    expect(result.paymentStatus).toBe('pending');
    expect(result.orderStatus).toBe('reviewing');
    expect(result.shippingStatus).toBe('waiting_approval');
  });
});

describe('apiMappers - Customer', () => {
  it('maps customer with all fields', () => {
    const input = {
      id: 'cust-1',
      name: 'John Smith',
      phone: '+1234567890',
      email: 'john@example.com',
      orderCount: 3,
      totalSpentCents: 75000,
      lastOrderDate: '2026-01-01T00:00:00Z',
      joinedDate: '2026-01-01T00:00:00Z',
      tier: 'gold',
      status: 'active',
      adminNote: 'VIP customer',
    };
    const result = mapCustomerToApi(input);
    expect(result.id).toBe('cust-1');
    expect(result.name).toBe('John Smith');
    expect(result.initials).toBe('JS');
    expect(result.email).toBe('john@example.com');
    expect(result.orderCount).toBe(3);
    expect(result.totalSpent).toBe(750); // 75000 / 100
    expect(result.tier).toBe('gold');
    expect(result.status).toBe('active');
  });

  it('derives initials from name', () => {
    const result = mapCustomerToApi({ name: 'Alice Bob Charlie' });
    expect(result.initials).toBe('ABC');
  });

  it('handles missing fields', () => {
    const result = mapCustomerToApi({});
    expect(result.id).toBe('');
    expect(result.name).toBe('');
    expect(result.initials).toBe('');
    expect(result.totalSpent).toBe(0);
    expect(result.status).toBe('active');
  });

  it('maps Date instances and invalid dates safely', () => {
    const valid = mapCustomerToApi({
      name: 'Jane Doe',
      lastOrderDate: new Date('2026-03-04T15:00:00Z'),
      joinedDate: new Date('2026-01-02T00:00:00Z'),
    });
    expect(valid.lastOrderDate).toBe('2026-03-04');
    expect(valid.joinedDate).toBe('2026-01-02');

    const invalid = mapCustomerToApi({
      lastOrderDate: new Date('invalid'),
      joinedDate: 'not-a-date',
    });
    expect(invalid.lastOrderDate).toBe('');
    expect(invalid.joinedDate).toBe('');
  });
});

describe('apiMappers - Discount', () => {
  it('maps discount with all fields', () => {
    const input = {
      id: 'disc-1',
      code: 'SAVE20',
      type: 'percentage',
      valueCents: 2000,
      minPurchaseCents: 10000,
      maxDiscountCents: 5000,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
      usedCount: 5,
      usageLimit: 100,
      applicableProduct: '',
      applicableCategory: '',
      status: 'active',
    };
    const result = mapDiscountToApi(input);
    expect(result.code).toBe('SAVE20');
    expect(result.type).toBe('percentage');
    expect(result.value).toBe(20); // 2000 / 100
    expect(result.minPurchase).toBe(100); // 10000 / 100
    expect(result.maxDiscount).toBe(50); // 5000 / 100
    expect(result.usedCount).toBe(5);
    expect(result.usageLimit).toBe(100);
    expect(result.status).toBe('active');
  });

  it('handles null maxDiscountCents', () => {
    const result = mapDiscountToApi({ maxDiscountCents: null });
    expect(result.maxDiscount).toBe(null);
  });

  it('maps Date instances and invalid dates safely', () => {
    const valid = mapDiscountToApi({
      startDate: new Date('2026-01-01T00:00:00Z'),
      endDate: new Date('2026-12-31T23:59:59Z'),
    });
    expect(valid.startDate).toBe('2026-01-01');
    expect(valid.endDate).toBe('2026-12-31');

    const invalid = mapDiscountToApi({
      startDate: 'not-a-date',
      endDate: new Date('invalid'),
    });
    expect(invalid.startDate).toBe('');
    expect(invalid.endDate).toBe('');
  });
});

describe('apiMappers - Category', () => {
  it('maps category with all fields', () => {
    const input = {
      id: 'cat-1',
      name: 'Electronics',
      slug: 'electronics',
      image_url: 'https://example.com/cat.jpg',
      display_order: 1,
      active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    };
    const result = mapCategoryToApi(input);
    expect(result.id).toBe('cat-1');
    expect(result.name).toBe('Electronics');
    expect(result.slug).toBe('electronics');
    expect(result.image).toBe('https://example.com/cat.jpg');
    expect(result.order).toBe(1);
    expect(result.active).toBe(true);
  });
});

describe('apiMappers - PaymentSettings', () => {
  it('maps payment settings with all fields', () => {
    const input = {
      enabled: true,
      cardNumber: '****1234',
      accountHolder: 'John Doe',
      bankName: 'Bank Name',
      timeoutMinutes: 30,
      telegramSupport: '@support',
      instructions: 'Transfer to account',
    };
    const result = mapPaymentSettingsToApi(input);
    expect(result.enabled).toBe(true);
    expect(result.cardNumber).toBe('****1234');
    expect(result.accountHolder).toBe('John Doe');
    expect(result.bankName).toBe('Bank Name');
    expect(result.timeoutMinutes).toBe(30);
    expect(result.telegramSupport).toBe('@support');
    expect(result.instructions).toBe('Transfer to account');
  });
});

describe('apiMappers - StoreSettings', () => {
  it('maps store settings with all fields', () => {
    const input = {
      storeName: 'ALIMODES',
      contactInfo: 'contact@example.com',
      currency: 'IRT',
      gatewayEnabled: 'true',
      telegramLink: 'https://t.me/alimodes',
      seoHomeTitle: 'ALIMODES Store',
      canonicalUrl: 'https://alimodes.example.com',
      metaDescription: 'Store description',
      ogTitleImage: 'https://example.com/og.jpg',
      productSeoTemplate: '{product} - ALIMODES',
      categorySeoTemplate: '{category} - ALIMODES',
      slugPattern: '{category}/{slug}',
      altTextTemplate: '{product} image',
      searchVisibility: 'true',
      shippingMethod: 'Standard',
      shippingCost: '5.00',
      freeShippingThreshold: '50.00',
      deliveryTiming: '3-5 days',
      perPageCount: '12',
      defaultSort: 'newest',
      showStockStatus: 'true',
    };
    const result = mapStoreSettingsToApi(input);
    expect(result.storeName).toBe('ALIMODES');
    expect(result.currency).toBe('IRT');
    expect(result.gatewayEnabled).toBe(true);
    expect(result.shippingCost).toBe(5);
    expect(result.freeShippingThreshold).toBe(50);
    expect(result.perPageCount).toBe(12);
    expect(result.searchVisibility).toBe(true);
    expect(result.showStockStatus).toBe(true);
  });

  it('handles missing fields with defaults', () => {
    const result = mapStoreSettingsToApi({});
    expect(result.storeName).toBe('ALIMODES');
    expect(result.currency).toBe('IRT');
    expect(result.gatewayEnabled).toBe(false);
    expect(result.shippingCost).toBe(0);
    expect(result.perPageCount).toBe(12);
  });
});

describe('apiMappers - Inquiry', () => {
  it('maps inquiry with all fields', () => {
    const input = {
      id: 'inq-1',
      name: 'Jane Doe',
      email: 'jane@example.com',
      projectType: 'Website',
      brief: 'I need a website',
      createdAt: '2026-01-01T00:00:00Z',
    };
    const result = mapInquiryToApi(input);
    expect(result.id).toBe('inq-1');
    expect(result.name).toBe('Jane Doe');
    expect(result.email).toBe('jane@example.com');
    expect(result.projectType).toBe('Website');
    expect(result.brief).toBe('I need a website');
    expect(result.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('apiMappers - CMS', () => {
  it('maps CMS content as key-value pairs', () => {
    const input = {
      'hero.title': 'Welcome',
      'hero.subtitle': 'Store subtitle',
      'about.text': 'About us',
    };
    const result = mapCmsToApi(input);
    expect(result).toEqual({
      'hero.title': 'Welcome',
      'hero.subtitle': 'Store subtitle',
      'about.text': 'About us',
    });
  });

  it('handles empty CMS content', () => {
    const result = mapCmsToApi({});
    expect(result).toEqual({});
  });
});

describe('apiMappers - Product live preview and media flags', () => {
  it('exposes live preview URL and public media metadata without private storage paths', () => {
    const input = {
      id: 'prod-1',
      name: 'Halden Peaks Residences',
      live_preview_url: 'https://hood-gilt.vercel.app/preview/halden-peaks',
      mainImageUrl: 'https://example.com/main.jpg',
      priceCents: 4500000,
      stock: 5,
      status: 'published',
      media: [
        {
          id: 'm-1',
          product_id: 'prod-1',
          media_type: 'gallery_image',
          storage_driver: 'supabase',
          storage_path: 'products/prod-1/gallery_image/abc.jpg',
          original_filename: 'gallery-1.jpg',
          mime_type: 'image/jpeg',
          size_bytes: 12345,
          display_order: 0,
          alt_text: 'Gallery 1',
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'm-2',
          product_id: 'prod-1',
          media_type: 'demo_video',
          storage_driver: 'local',
          storage_path: 'products/prod-1/demo_video/def.mp4',
          original_filename: 'demo.mp4',
          mime_type: 'video/mp4',
          size_bytes: 1000000,
          display_order: 0,
          alt_text: null,
          created_at: '2026-01-01T00:00:00Z',
        },
        {
          id: 'm-3',
          product_id: 'prod-1',
          media_type: 'template_zip',
          storage_driver: 'supabase',
          storage_path: 'products/prod-1/template_zip/ghi.zip',
          original_filename: 'template.zip',
          mime_type: 'application/zip',
          size_bytes: 5000000,
          display_order: 0,
          alt_text: null,
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    };

    const result = mapProductToApi(input);

    expect(result.livePreviewUrl).toBe('https://hood-gilt.vercel.app/preview/halden-peaks');
    expect(result.demoVideo).toBe('/api/media/products/prod-1/demo_video/def.mp4');
    expect(result.video).toBe(result.demoVideo);
    expect(result.hasTemplateZip).toBe(true);
    expect(result.hasManualPdf).toBe(false);
    expect(Array.isArray(result.media)).toBe(true);
    expect(result.media).toHaveLength(3);
    expect(result.media[0].url).toBe(
      '/storage/v1/object/hood-public-media/products/prod-1/gallery_image/abc.jpg'
    );
    expect(result.media[1].url).toBe('/api/media/products/prod-1/demo_video/def.mp4');
    expect(result.media[2].url).toBe('');
    expect(result.media.every((m: any) => !m.storageDriver && !m.storagePath)).toBe(true);
  });

  it('handles missing media with defaults', () => {
    const result = mapProductToApi({ id: 'prod-1', name: 'No Media' });
    expect(result.livePreviewUrl).toBe('');
    expect(result.demoVideo).toBe('');
    expect(result.video).toBe('');
    expect(result.hasManualPdf).toBe(false);
    expect(result.hasTemplateZip).toBe(false);
    expect(result.media).toEqual([]);
  });
});
