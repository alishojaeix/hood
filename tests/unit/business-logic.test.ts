import { describe, it, expect } from 'vitest';

// Order state machine transitions (mirrors server logic)
const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  reviewing: ['completed', 'suspended', 'cancelled'],
  completed: [],
  suspended: ['reviewing', 'cancelled'],
  cancelled: [],
};

const VALID_PAYMENT_TRANSITIONS: Record<string, string[]> = {
  pending: ['pending_receipt', 'paid'],
  pending_receipt: ['paid'],
  paid: [],
};

function isValidOrderTransition(from: string, to: string): boolean {
  const allowed = VALID_ORDER_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

function isValidPaymentTransition(from: string, to: string): boolean {
  const allowed = VALID_PAYMENT_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

describe('Order State Machine', () => {
  describe('Order status transitions', () => {
    it('should allow reviewing → completed', () => {
      expect(isValidOrderTransition('reviewing', 'completed')).toBe(true);
    });

    it('should allow reviewing → suspended', () => {
      expect(isValidOrderTransition('reviewing', 'suspended')).toBe(true);
    });

    it('should allow reviewing → cancelled', () => {
      expect(isValidOrderTransition('reviewing', 'cancelled')).toBe(true);
    });

    it('should allow suspended → reviewing', () => {
      expect(isValidOrderTransition('suspended', 'reviewing')).toBe(true);
    });

    it('should allow suspended → cancelled', () => {
      expect(isValidOrderTransition('suspended', 'cancelled')).toBe(true);
    });

    it('should NOT allow completed → anything', () => {
      expect(isValidOrderTransition('completed', 'reviewing')).toBe(false);
      expect(isValidOrderTransition('completed', 'suspended')).toBe(false);
      expect(isValidOrderTransition('completed', 'cancelled')).toBe(false);
    });

    it('should NOT allow cancelled → anything', () => {
      expect(isValidOrderTransition('cancelled', 'reviewing')).toBe(false);
      expect(isValidOrderTransition('cancelled', 'completed')).toBe(false);
      expect(isValidOrderTransition('cancelled', 'suspended')).toBe(false);
    });

    it('should NOT allow unknown status', () => {
      expect(isValidOrderTransition('unknown', 'completed')).toBe(false);
      expect(isValidOrderTransition('reviewing', 'unknown')).toBe(false);
    });
  });

  describe('Payment status transitions', () => {
    it('should allow pending → pending_receipt', () => {
      expect(isValidPaymentTransition('pending', 'pending_receipt')).toBe(true);
    });

    it('should allow pending → paid', () => {
      expect(isValidPaymentTransition('pending', 'paid')).toBe(true);
    });

    it('should allow pending_receipt → paid', () => {
      expect(isValidPaymentTransition('pending_receipt', 'paid')).toBe(true);
    });

    it('should NOT allow paid → anything', () => {
      expect(isValidPaymentTransition('paid', 'pending')).toBe(false);
      expect(isValidPaymentTransition('paid', 'pending_receipt')).toBe(false);
    });

    it('should NOT allow unknown status', () => {
      expect(isValidPaymentTransition('unknown', 'paid')).toBe(false);
      expect(isValidPaymentTransition('pending', 'unknown')).toBe(false);
    });
  });
});

describe('Price Calculation', () => {
  function calculateOrderTotal(
    items: { unitPriceCents: number; quantity: number }[],
    discountCents: number
  ): { subtotalCents: number; discountCents: number; totalCents: number } {
    const subtotalCents = items.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0
    );
    const appliedDiscount = Math.min(discountCents, subtotalCents);
    const totalCents = Math.max(0, subtotalCents - appliedDiscount);
    return { subtotalCents, discountCents: appliedDiscount, totalCents };
  }

  it('should calculate subtotal correctly', () => {
    const result = calculateOrderTotal(
      [{ unitPriceCents: 10000, quantity: 2 }, { unitPriceCents: 5000, quantity: 1 }],
      0
    );
    expect(result.subtotalCents).toBe(25000);
    expect(result.totalCents).toBe(25000);
  });

  it('should apply discount correctly', () => {
    const result = calculateOrderTotal(
      [{ unitPriceCents: 10000, quantity: 1 }],
      2000
    );
    expect(result.subtotalCents).toBe(10000);
    expect(result.discountCents).toBe(2000);
    expect(result.totalCents).toBe(8000);
  });

  it('should not allow discount to exceed subtotal', () => {
    const result = calculateOrderTotal(
      [{ unitPriceCents: 10000, quantity: 1 }],
      50000
    );
    expect(result.discountCents).toBe(10000);
    expect(result.totalCents).toBe(0);
  });

  it('should handle empty cart', () => {
    const result = calculateOrderTotal([], 0);
    expect(result.subtotalCents).toBe(0);
    expect(result.totalCents).toBe(0);
  });
});

describe('Discount Validation', () => {
  function isDiscountValid(
    discount: { status: string; startDate: string; endDate: string; usedCount: number; usageLimit: number },
    now: string,
    minPurchaseCents: number,
    cartTotalCents: number
  ): { valid: boolean; reason?: string } {
    if (discount.status !== 'active') {
      return { valid: false, reason: 'Discount is not active' };
    }

    const start = new Date(discount.startDate);
    const end = new Date(discount.endDate);
    const current = new Date(now);

    if (current < start) {
      return { valid: false, reason: 'Discount not yet started' };
    }

    if (current > end) {
      return { valid: false, reason: 'Discount has expired' };
    }

    if (discount.usageLimit > 0 && discount.usedCount >= discount.usageLimit) {
      return { valid: false, reason: 'Discount usage limit reached' };
    }

    if (cartTotalCents < minPurchaseCents) {
      return { valid: false, reason: 'Minimum purchase not met' };
    }

    return { valid: true };
  }

  it('should validate active discount', () => {
    const result = isDiscountValid(
      { status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', usedCount: 0, usageLimit: 100 },
      '2026-06-15',
      0,
      100000
    );
    expect(result.valid).toBe(true);
  });

  it('should reject expired discount', () => {
    const result = isDiscountValid(
      { status: 'active', startDate: '2026-01-01', endDate: '2026-01-01', usedCount: 0, usageLimit: 100 },
      '2026-12-17',
      0,
      100000
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('Discount has expired');
  });

  it('should reject inactive discount', () => {
    const result = isDiscountValid(
      { status: 'inactive', startDate: '2026-01-01', endDate: '2026-12-31', usedCount: 0, usageLimit: 100 },
      '2026-06-15',
      0,
      100000
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('Discount is not active');
  });

  it('should reject usage limit reached', () => {
    const result = isDiscountValid(
      { status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', usedCount: 100, usageLimit: 100 },
      '2026-06-15',
      0,
      100000
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('Discount usage limit reached');
  });

  it('should reject minimum purchase not met', () => {
    const result = isDiscountValid(
      { status: 'active', startDate: '2026-01-01', endDate: '2026-12-31', usedCount: 0, usageLimit: 100 },
      '2026-06-15',
      50000,
      10000
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('Minimum purchase not met');
  });
});

describe('File Validation', () => {
  const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

  function validateFile(
    mimeType: string,
    filename: string,
    sizeBytes: number
  ): { valid: boolean; reason?: string } {
    const ext = filename.toLowerCase().endsWith('.png') || filename.toLowerCase().endsWith('.jpg') ||
      filename.toLowerCase().endsWith('.jpeg') || filename.toLowerCase().endsWith('.webp')
      ? filename.substring(filename.lastIndexOf('.')).toLowerCase()
      : '';

    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return { valid: false, reason: 'Invalid file type' };
    }

    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return { valid: false, reason: 'Invalid file extension' };
    }

    if (sizeBytes > MAX_FILE_SIZE) {
      return { valid: false, reason: 'File too large' };
    }

    return { valid: true };
  }

  it('should accept valid PNG', () => {
    const result = validateFile('image/png', 'receipt.png', 1024);
    expect(result.valid).toBe(true);
  });

  it('should accept valid JPEG', () => {
    const result = validateFile('image/jpeg', 'photo.jpg', 1024 * 1024);
    expect(result.valid).toBe(true);
  });

  it('should reject invalid MIME type', () => {
    const result = validateFile('application/pdf', 'document.pdf', 1024);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('Invalid file type');
  });

  it('should reject oversized file', () => {
    const result = validateFile('image/png', 'large.png', MAX_FILE_SIZE + 1);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe('File too large');
  });

  it('should accept file at exact size limit', () => {
    const result = validateFile('image/png', 'exact.png', MAX_FILE_SIZE);
    expect(result.valid).toBe(true);
  });
});
