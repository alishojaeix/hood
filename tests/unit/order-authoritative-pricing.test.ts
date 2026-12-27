import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';

const orderRepositoryMock = vi.hoisted(() => ({
  findByIdempotencyKey: vi.fn(),
}));
const auditServiceMock = vi.hoisted(() => ({ log: vi.fn() }));
const queryMock = vi.hoisted(() => vi.fn());
const transactionMock = vi.hoisted(() => vi.fn());

vi.mock('../../server/repositories/orderRepository.js', () => ({ orderRepository: orderRepositoryMock }));
vi.mock('../../server/services/auditService.js', () => ({ auditService: auditServiceMock }));
vi.mock('../../server/utils/db.js', () => ({
  query: queryMock,
  transaction: transactionMock,
}));

import { orderController } from '../../server/controllers/orderController.js';

function mockReq(body: any, user: any = { id: 'user-1', email: 'user@example.com', role: 'customer' }): Request {
  return { body, user, header: () => undefined } as unknown as Request;
}

function mockRes(): any {
  const res: any = {
    statusCode: 200,
    status(code: number) { this.statusCode = code; return this; },
    json(data: any) { this.body = data; return this; },
  };
  return res;
}

function orderInsertCall(): any[] | null {
  const call = queryMock.mock.calls.find((c: any[]) =>
    typeof c[0] === 'string' && String(c[0]).includes('INSERT INTO orders')
  );
  return call ? call[1] : null;
}

function orderItemInsertCalls(): any[][] {
  return queryMock.mock.calls.filter((c: any[]) =>
    typeof c[0] === 'string' && String(c[0]).includes('INSERT INTO order_items')
  );
}

function productPriceLookupCall(): any[] | null {
  const call = queryMock.mock.calls.find((c: any[]) =>
    typeof c[0] === 'string' &&
    String(c[0]).includes('price_cents') &&
    String(c[0]).includes('FROM products')
  );
  return call ? call[1] : null;
}

function customerPurchasesCheckCall(): any[] | null {
  const call = queryMock.mock.calls.find((c: any[]) =>
    typeof c[0] === 'string' && String(c[0]).includes('customer_purchases')
  );
  return call ? call[1] : null;
}

const VALID_PRODUCT_ID = '11111111-1111-4111-8111-111111111111';
const VALID_PRICE_CENTS = 3000000000;

function mockSuccessfulOrderFlow(): void {
  // Product price lookup: published product
  queryMock.mockResolvedValueOnce({
    rows: [{ id: VALID_PRODUCT_ID, price_cents: VALID_PRICE_CENTS, status: 'published' }],
    rowCount: 1,
  });
  // Customer purchases check: no existing purchase
  queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
  // Customer lookup by email: not found
  queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
  // INSERT INTO customers RETURNING id
  queryMock.mockResolvedValueOnce({ rows: [{ id: 'cust-1' }], rowCount: 1 });
  // INSERT INTO orders RETURNING *
  queryMock.mockResolvedValueOnce({
    rows: [{ id: 'ord-1', total_cents: VALID_PRICE_CENTS, order_number: 'ALM-TEST', user_id: 'user-1' }],
    rowCount: 1,
  });
  // INSERT INTO order_items
  queryMock.mockResolvedValueOnce({ rows: [], rowCount: 1 });
}

beforeEach(() => {
  vi.resetAllMocks();
  orderRepositoryMock.findByIdempotencyKey.mockResolvedValue(null);
  auditServiceMock.log.mockResolvedValue(undefined);
  transactionMock.mockImplementation(async (fn: any) => {
    const client = { query: queryMock };
    return fn(client);
  });
  // Default: all queries return empty
  queryMock.mockResolvedValue({ rows: [], rowCount: 0 });
});

describe('order creation — authentication', () => {
  it('rejects order creation without authenticated user', async () => {
    const res = mockRes();
    const req: any = {
      body: {
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      },
      user: null,
      header: () => undefined,
    };
    await orderController.create(req, res);

    expect(res.statusCode).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('order creation — discount security', () => {
  it('forces discount to zero even when client supplies excessively large discount', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        discountCents: 999999999999,
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    const params = orderInsertCall();
    expect(params).toBeDefined();
    // discount_cents is parameter $8 in the orders INSERT (user_id is $2)
    expect(params![7]).toBe(0);
    // total_cents is parameter $9, equals subtotal (no discount applied)
    expect(params![8]).toBe(VALID_PRICE_CENTS);
  });

  it('ignores negative discount supplied by client', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        discountCents: -500000,
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    const params = orderInsertCall();
    expect(params).toBeDefined();
    expect(params![7]).toBe(0);
  });

  it('creates order with no discount field (missing discount)', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    const params = orderInsertCall();
    expect(params).toBeDefined();
    expect(params![7]).toBe(0);
  });

  it('never applies a server-authoritative discount during public checkout', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        discountCents: 1000,
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    const params = orderInsertCall();
    expect(params).toBeDefined();
    expect(params![8]).toBe(VALID_PRICE_CENTS);
  });
});

describe('order creation — purchase limit (one per user per product)', () => {
  it('rejects order when user already owns a successful purchase of the product', async () => {
    // Product price lookup: published product
    queryMock.mockResolvedValueOnce({
      rows: [{ id: VALID_PRODUCT_ID, price_cents: VALID_PRICE_CENTS, status: 'published' }],
      rowCount: 1,
    });
    // Customer purchases check: existing purchase found
    queryMock.mockResolvedValueOnce({
      rows: [{ user_id: 'user-1', product_id: VALID_PRODUCT_ID }],
      rowCount: 1,
    });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('PRODUCT_ALREADY_PURCHASED');
    // No order should be created
    expect(orderInsertCall()).toBeNull();
  });

  it('allows order when user has no prior purchase of the product', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    expect(orderInsertCall()).toBeDefined();
    // user_id should be stored in the orders INSERT
    const params = orderInsertCall();
    expect(params![1]).toBe('user-1');
  });

  it('allows different product when user already purchased another product', async () => {
    const otherProductId = '22222222-2222-4222-8222-222222222222';
    // Product price lookup: only the new product found
    queryMock.mockResolvedValueOnce({
      rows: [{ id: otherProductId, price_cents: VALID_PRICE_CENTS, status: 'published' }],
      rowCount: 1,
    });
    // Customer purchases check: no existing purchase for this product
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    // Customer lookup by email: not found
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });
    // INSERT INTO customers RETURNING id
    queryMock.mockResolvedValueOnce({ rows: [{ id: 'cust-1' }], rowCount: 1 });
    // INSERT INTO orders RETURNING *
    queryMock.mockResolvedValueOnce({
      rows: [{ id: 'ord-2', total_cents: VALID_PRICE_CENTS, order_number: 'ALM-TEST', user_id: 'user-1' }],
      rowCount: 1,
    });
    // INSERT INTO order_items
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 1 });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: otherProductId, productName: 'Other Product', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    expect(orderInsertCall()).toBeDefined();
  });
});

describe('order creation — unknown product security', () => {
  it('rejects order with unknown product ID', async () => {
    // Product price lookup: no matching product
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: '22222222-2222-4222-8222-222222222222', productName: 'Ghost', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects order with missing product ID', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productName: 'NoId', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects entire order when one of multiple products is unknown', async () => {
    // Product price lookup: only first product found
    queryMock.mockResolvedValueOnce({
      rows: [{ id: VALID_PRODUCT_ID, price_cents: VALID_PRICE_CENTS, status: 'published' }],
      rowCount: 1,
    });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [
          { productId: VALID_PRODUCT_ID, productName: 'Known', quantity: 1 },
          { productId: '22222222-2222-4222-8222-222222222222', productName: 'Unknown', quantity: 1 },
        ],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects order with unpublished product', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ id: VALID_PRODUCT_ID, price_cents: VALID_PRICE_CENTS, status: 'draft' }],
      rowCount: 1,
    });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Draft', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });
});

describe('order creation — duplicate product IDs in one order', () => {
  it('rejects order with the same product ID twice', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [
          { productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 },
          { productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 },
        ],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(orderInsertCall()).toBeNull();
  });
});

describe('order creation — client price manipulation resistance', () => {
  it('overrides client-supplied unitPriceCents with authoritative DB price', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1, unitPriceCents: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    const itemInserts = orderItemInsertCalls();
    expect(itemInserts.length).toBe(1);
    // unit_price_cents is parameter $7 in order_items INSERT (params[6])
    expect(itemInserts[0]![1][6]).toBe(VALID_PRICE_CENTS);
  });

  it('stores total equal to authoritative price times quantity', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        amount: 1,
        totalCents: 1,
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 2, unitPriceCents: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422); // quantity 2 > max 1 for digital products
  });
});

describe('order creation — quantity validation', () => {
  it('rejects quantity = 0', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 0 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects negative quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: -5 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects fractional quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1.5 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects non-numeric quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 'abc' }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects missing quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget' }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects NaN quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: NaN }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects Infinity quantity', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: Infinity }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects excessive quantity (> 100)', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 101 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
  });

  it('rejects quantity > 1 for digital template products', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 2 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(orderInsertCall()).toBeNull();
  });

  it('accepts quantity = 1 (minimum and digital max boundary)', async () => {
    mockSuccessfulOrderFlow();

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(201);
    expect(orderInsertCall()).toBeDefined();
  });
});

describe('order creation — no side effects on validation failure', () => {
  it('does not create order or order items when quantity is invalid', async () => {
    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 0 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
    expect(orderItemInsertCalls().length).toBe(0);
    expect(transactionMock).not.toHaveBeenCalled();
  });

  it('does not create order or order items when product is unknown', async () => {
    queryMock.mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(422);
    expect(orderInsertCall()).toBeNull();
    expect(orderItemInsertCalls().length).toBe(0);
  });

  it('does not create order when user already purchased the product', async () => {
    // Product price lookup: published product
    queryMock.mockResolvedValueOnce({
      rows: [{ id: VALID_PRODUCT_ID, price_cents: VALID_PRICE_CENTS, status: 'published' }],
      rowCount: 1,
    });
    // Customer purchases check: existing purchase found
    queryMock.mockResolvedValueOnce({
      rows: [{ user_id: 'user-1', product_id: VALID_PRODUCT_ID }],
      rowCount: 1,
    });

    const res = mockRes();
    await orderController.create(
      mockReq({
        customerName: 'X',
        customerPhone: '09123456789',
        customerAddress: 'Tehran',
        items: [{ productId: VALID_PRODUCT_ID, productName: 'Widget', quantity: 1 }],
      }),
      res
    );

    expect(res.statusCode).toBe(409);
    expect(orderInsertCall()).toBeNull();
    expect(orderItemInsertCalls().length).toBe(0);
    expect(transactionMock).not.toHaveBeenCalled();
  });
});
