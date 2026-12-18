import React, { createContext, useContext, useCallback, useEffect, useState } from 'react';
import {
  CMSData,
  CartItem,
  Category,
  Customer,
  DiscountCode,
  Inquiry,
  Order,
  PaymentSettings,
  PortfolioProject,
  Product,
  RouteId,
  StoreSettings,
} from '../types';
import {
  authApi,
  categoryApi,
  customerApi,
  discountApi,
  orderApi,
  productApi,
  cmsApi,
  storeSettingsApi,
  paymentSettingsApi,
  inquiryApi,
} from '../services/api';
import {
  INITIAL_CATEGORIES,
  INITIAL_CMS,
  INITIAL_CUSTOMERS,
  INITIAL_DISCOUNTS,
  INITIAL_ORDERS,
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_PRODUCTS,
  INITIAL_PROJECTS,
  INITIAL_STORE_SETTINGS,
} from '../data/seedData';

interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

interface ServerStateStatus {
  loading: boolean;
  error: string | null;
}

interface StoreContextValue {
  route: RouteId;
  navigate: (next: RouteId) => void;
  editingProductId: string | null;
  setEditingProductId: (id: string | null) => void;
  checkoutProductId: string | null;
  openCheckoutForProduct: (productId: string) => void;
  cart: CartItem[];
  cartCount: number;
  addToCart: (productId: string, openCart?: boolean) => void;
  updateCartQty: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  projects: PortfolioProject[];
  products: Product[];
  productsStatus: ServerStateStatus;
  saveProduct: (product: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  toggleProductSelected: (id: string) => void;
  toggleAllProductsSelected: (selected: boolean) => void;
  applyBulkProductAction: (action: 'publish' | 'draft' | 'delete') => void;
  categories: Category[];
  categoriesStatus: ServerStateStatus;
  saveCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  toggleCategoryActive: (id: string) => void;
  orders: Order[];
  ordersStatus: ServerStateStatus;
  createOrder: (order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Order | null>;
  updateOrder: (orderId: string, patch: Partial<Order>) => Promise<void>;
  customers: Customer[];
  customersStatus: ServerStateStatus;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>;
  discounts: DiscountCode[];
  discountsStatus: ServerStateStatus;
  saveDiscount: (discount: DiscountCode) => Promise<void>;
  cms: CMSData;
  cmsStatus: ServerStateStatus;
  updateCms: (patch: Partial<CMSData>) => Promise<void>;
  paymentSettings: PaymentSettings;
  paymentSettingsStatus: ServerStateStatus;
  updatePaymentSettings: (patch: Partial<PaymentSettings>) => Promise<void>;
  storeSettings: StoreSettings;
  storeSettingsStatus: ServerStateStatus;
  updateStoreSettings: (patch: Partial<StoreSettings>) => Promise<void>;
  inquiries: Inquiry[];
  inquiriesStatus: ServerStateStatus;
  addInquiry: (inq: Omit<Inquiry, 'id' | 'createdAt'>) => Promise<void>;
  pendingOrdersCount: number;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'info' | 'error') => void;
  settingsSectionAnchor: string | null;
  setSettingsSectionAnchor: (anchor: string | null) => void;
  refreshAll: () => Promise<void>;
}

const STORAGE_KEY = 'alimodes_app_state_v2';

const DEFAULT_CART: CartItem[] = [
  { productId: 'prod-1', quantity: 1 },
  { productId: 'prod-2', quantity: 1 },
];

const StoreContext = createContext<StoreContextValue | null>(null);

interface PersistedState {
  cart: CartItem[];
}

function loadCartFromStorage(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.cart)) return parsed.cart;
    }
  } catch {
    // ignore corrupted local storage
  }
  return DEFAULT_CART;
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<RouteId>('site-home');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [checkoutProductId, setCheckoutProductId] = useState<string | null>(null);
  const [settingsSectionAnchor, setSettingsSectionAnchor] = useState<string | null>(null);

  const [projects] = useState<PortfolioProject[]>(INITIAL_PROJECTS);

  // Server state
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [productsStatus, setProductsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [categoriesStatus, setCategoriesStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [ordersStatus, setOrdersStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [customersStatus, setCustomersStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [discounts, setDiscounts] = useState<DiscountCode[]>(INITIAL_DISCOUNTS);
  const [discountsStatus, setDiscountsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [cms, setCms] = useState<CMSData>(INITIAL_CMS);
  const [cmsStatus, setCmsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(INITIAL_PAYMENT_SETTINGS);
  const [paymentSettingsStatus, setPaymentSettingsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(INITIAL_STORE_SETTINGS);
  const [storeSettingsStatus, setStoreSettingsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [inquiriesStatus, setInquiriesStatus] = useState<ServerStateStatus>({ loading: true, error: null });

  // Temporary UI state
  const [cart, setCart] = useState<CartItem[]>(loadCartFromStorage());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isAdminRoute = route.startsWith('admin-');

  useEffect(() => {
    const html = document.documentElement;
    html.lang = 'fa';
    html.dir = 'rtl';
    if (isAdminRoute || route === 'site-cart' || route === 'site-checkout') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [isAdminRoute, route]);

  // --- Data fetching ---

  const fetchProducts = useCallback(async () => {
    setProductsStatus({ loading: true, error: null });
    try {
      const result = await productApi.getAll({ status: 'published', page: 1, limit: 100 });
      setProducts(result.data);
      setProductsStatus({ loading: false, error: null });
    } catch (err: any) {
      setProductsStatus({ loading: false, error: err.message || 'Failed to load products' });
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    setCategoriesStatus({ loading: true, error: null });
    try {
      const result = await categoryApi.getAll();
      setCategories(result.data);
      setCategoriesStatus({ loading: false, error: null });
    } catch (err: any) {
      setCategoriesStatus({ loading: false, error: err.message || 'Failed to load categories' });
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    setOrdersStatus({ loading: true, error: null });
    try {
      const result = await orderApi.getAll({ page: 1, limit: 100 });
      setOrders(result.data);
      setOrdersStatus({ loading: false, error: null });
    } catch (err: any) {
      setOrdersStatus({ loading: false, error: err.message || 'Failed to load orders' });
    }
  }, []);

  const fetchCustomers = useCallback(async () => {
    setCustomersStatus({ loading: true, error: null });
    try {
      const result = await customerApi.getAll({ page: 1, limit: 100 });
      setCustomers(result.data);
      setCustomersStatus({ loading: false, error: null });
    } catch (err: any) {
      setCustomersStatus({ loading: false, error: err.message || 'Failed to load customers' });
    }
  }, []);

  const fetchDiscounts = useCallback(async () => {
    setDiscountsStatus({ loading: true, error: null });
    try {
      const result = await discountApi.getAll();
      setDiscounts(result.data);
      setDiscountsStatus({ loading: false, error: null });
    } catch (err: any) {
      setDiscountsStatus({ loading: false, error: err.message || 'Failed to load discounts' });
    }
  }, []);

  const fetchCms = useCallback(async () => {
    setCmsStatus({ loading: true, error: null });
    try {
      const result = await cmsApi.getAll();
      const flat = result.data as Record<string, string>;
      const next: Partial<CMSData> = {};
      for (const [key, value] of Object.entries(flat)) {
        (next as Record<string, unknown>)[key] = value;
      }
      setCms({ ...INITIAL_CMS, ...next } as CMSData);
      setCmsStatus({ loading: false, error: null });
    } catch (err: any) {
      setCmsStatus({ loading: false, error: err.message || 'Failed to load CMS content' });
    }
  }, []);

  const fetchPaymentSettings = useCallback(async () => {
    setPaymentSettingsStatus({ loading: true, error: null });
    try {
      const result = await paymentSettingsApi.get();
      setPaymentSettings(result.data ?? INITIAL_PAYMENT_SETTINGS);
      setPaymentSettingsStatus({ loading: false, error: null });
    } catch (err: any) {
      setPaymentSettingsStatus({ loading: false, error: err.message || 'Failed to load payment settings' });
    }
  }, []);

  const fetchStoreSettings = useCallback(async () => {
    setStoreSettingsStatus({ loading: true, error: null });
    try {
      const result = await storeSettingsApi.getAll();
      const flat = result.data as Record<string, string>;
      const next: Partial<StoreSettings> = {};
      for (const [key, value] of Object.entries(flat)) {
        (next as Record<string, unknown>)[key] = value;
      }
      setStoreSettings({ ...INITIAL_STORE_SETTINGS, ...next } as StoreSettings);
      setStoreSettingsStatus({ loading: false, error: null });
    } catch (err: any) {
      setStoreSettingsStatus({ loading: false, error: err.message || 'Failed to load store settings' });
    }
  }, []);

  const fetchInquiries = useCallback(async () => {
    setInquiriesStatus({ loading: true, error: null });
    try {
      const result = await inquiryApi.getAll();
      setInquiries(result.data);
      setInquiriesStatus({ loading: false, error: null });
    } catch (err: any) {
      setInquiriesStatus({ loading: false, error: err.message || 'Failed to load inquiries' });
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      fetchProducts(),
      fetchCategories(),
      fetchOrders(),
      fetchCustomers(),
      fetchDiscounts(),
      fetchCms(),
      fetchPaymentSettings(),
      fetchStoreSettings(),
      fetchInquiries(),
    ]);
  }, [
    fetchProducts, fetchCategories, fetchOrders, fetchCustomers,
    fetchDiscounts, fetchCms, fetchPaymentSettings, fetchStoreSettings, fetchInquiries,
  ]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // --- Cart persistence (local only) ---

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cart }));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  // --- Notifications ---

  const notify = (text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  // --- Navigation ---

  const navigate = (next: RouteId) => {
    setRoute(next);
  };

  // --- Cart ---

  const addToCart = (productId: string, openCart = false) => {
    const target = products.find((p) => p.id === productId);
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === productId);
      if (existing) {
        return prev.map((item) =>
          item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { productId, quantity: 1 }];
    });
    if (target) {
      notify(`${target.name} به سبد خرید اضافه شد.`, 'success');
    }
    if (openCart) {
      setCheckoutProductId(productId);
      setRoute('site-cart');
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
  };

  const openCheckoutForProduct = (productId: string) => {
    setCheckoutProductId(productId);
    addToCart(productId, true);
  };

  // --- Products ---

  const saveProduct = async (product: Product) => {
    try {
      const result = await productApi.update(product.id, product);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? result.data : p)));
      notify('محصول با موفقیت ذخیره شد.', 'success');
    } catch (err: any) {
      setProductsStatus({ loading: false, error: err.message || 'Failed to save product' });
      notify(err.message || 'خطا در ذخیره محصول', 'error');
      throw err;
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await productApi.delete(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      notify('محصول حذف شد.', 'success');
    } catch (err: any) {
      notify(err.message || 'خطا در حذف محصول', 'error');
      throw err;
    }
  };

  const toggleProductSelected = (id: string) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const toggleAllProductsSelected = (selected: boolean) => {
    setProducts((prev) => prev.map((p) => ({ ...p, selected })));
  };

  const applyBulkProductAction = async (action: 'publish' | 'draft' | 'delete') => {
    const selected = products.filter((p) => p.selected);
    if (action === 'delete') {
      for (const p of selected) {
        try {
          await deleteProduct(p.id);
        } catch {
          // continue
        }
      }
      return;
    }
    const nextStatus = action === 'publish' ? 'published' : 'draft';
    for (const p of selected) {
      try {
        await productApi.update(p.id, { ...p, status: nextStatus } as Partial<Product>);
      } catch {
        // continue with other items
      }
    }
    setProducts((prev) =>
      prev.map((p) => (p.selected ? { ...p, status: nextStatus, selected: false } : p))
    );
  };

  // --- Categories ---

  const saveCategory = async (cat: Category) => {
    try {
      const result = await categoryApi.create(cat);
      setCategories((prev) => {
        const exists = prev.some((c) => c.id === cat.id);
        if (exists) {
          return prev.map((c) => (c.id === cat.id ? result.data : c));
        }
        return [...prev, result.data].sort((a, b) => a.order - b.order);
      });
    } catch (err: any) {
      setCategoriesStatus({ loading: false, error: err.message || 'Failed to save category' });
      throw err;
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      await categoryApi.delete(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
    } catch (err: any) {
      setCategoriesStatus({ loading: false, error: err.message || 'Failed to delete category' });
      throw err;
    }
  };

  const toggleCategoryActive = (id: string) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
  };

  // --- Orders ---

  const createOrder = async (order: Omit<Order, 'id'>) => {
    try {
      const result = await orderApi.create(order as any);
      const newOrder = result.data;
      setOrders((prev) => [newOrder, ...prev]);
      return newOrder;
    } catch (err: any) {
      setOrdersStatus({ loading: false, error: err.message || 'Failed to create order' });
      notify(err.message || 'خطا در ایجاد سفارش', 'error');
      return null;
    }
  };

  const updateOrder = async (orderId: string, patch: Partial<Order>) => {
    try {
      const result = await orderApi.updateStatus(orderId, patch);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? result.data : o)));
    } catch (err: any) {
      setOrdersStatus({ loading: false, error: err.message || 'Failed to update order' });
      throw err;
    }
  };

  // --- Customers ---

  const updateCustomer = async (id: string, patch: Partial<Customer>) => {
    try {
      const result = await customerApi.update(id, patch);
      setCustomers((prev) => prev.map((c) => (c.id === id ? result.data : c)));
    } catch (err: any) {
      setCustomersStatus({ loading: false, error: err.message || 'Failed to update customer' });
      throw err;
    }
  };

  // --- Discounts ---

  const saveDiscount = async (discount: DiscountCode) => {
    try {
      const exists = discounts.some((d) => d.code.toUpperCase() === discount.code.toUpperCase());
      if (exists) {
        const result = await discountApi.update(discount.id, discount);
        setDiscounts((prev) =>
          prev.map((d) =>
            d.id === discount.id || d.code.toUpperCase() === discount.code.toUpperCase() ? result.data : d
          )
        );
      } else {
        const result = await discountApi.create(discount);
        setDiscounts((prev) => [result.data, ...prev]);
      }
    } catch (err: any) {
      setDiscountsStatus({ loading: false, error: err.message || 'Failed to save discount' });
      throw err;
    }
  };

  // --- CMS ---

  const updateCms = async (patch: Partial<CMSData>) => {
    try {
      const updates: { section: string; key: string; value: string }[] = [];
      for (const [key, value] of Object.entries(patch)) {
        updates.push({ section: 'cms', key, value: String(value) });
      }
      await cmsApi.bulkUpdate({ updates });
      setCms((prev) => ({ ...prev, ...patch }));
    } catch (err: any) {
      setCmsStatus({ loading: false, error: err.message || 'Failed to update CMS content' });
      throw err;
    }
  };

  // --- Payment Settings ---

  const updatePaymentSettings = async (patch: Partial<PaymentSettings>) => {
    try {
      const result = await paymentSettingsApi.update(patch);
      setPaymentSettings({ ...paymentSettings, ...result.data });
    } catch (err: any) {
      setPaymentSettingsStatus({ loading: false, error: err.message || 'Failed to update payment settings' });
      throw err;
    }
  };

  // --- Store Settings ---

  const updateStoreSettings = async (patch: Partial<StoreSettings>) => {
    try {
      const updates: { key: string; value: string }[] = [];
      for (const [key, value] of Object.entries(patch)) {
        updates.push({ key, value: String(value) });
      }
      await storeSettingsApi.bulkUpdate({ updates });
      setStoreSettings((prev) => ({ ...prev, ...patch }));
    } catch (err: any) {
      setStoreSettingsStatus({ loading: false, error: err.message || 'Failed to update store settings' });
      throw err;
    }
  };

  // --- Inquiries ---

  const addInquiry = async (inq: Omit<Inquiry, 'id' | 'createdAt'>) => {
    try {
      const result = await inquiryApi.create(inq);
      setInquiries((prev) => [result.data, ...prev]);
      notify('پیام شما با موفقیت ارسال شد.', 'success');
    } catch (err: any) {
      setInquiriesStatus({ loading: false, error: err.message || 'Failed to submit inquiry' });
      notify(err.message || 'خطا در ارسال پیام', 'error');
      throw err;
    }
  };

  const pendingOrdersCount =
    10 + orders.filter((o) => o.orderStatus === 'reviewing' || o.orderStatus === 'suspended').length;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        route,
        navigate,
        editingProductId,
        setEditingProductId,
        checkoutProductId,
        openCheckoutForProduct,
        cart,
        cartCount,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        projects,
        products,
        productsStatus,
        saveProduct,
        deleteProduct,
        toggleProductSelected,
        toggleAllProductsSelected,
        applyBulkProductAction,
        categories,
        categoriesStatus,
        saveCategory,
        deleteCategory,
        toggleCategoryActive,
        orders,
        ordersStatus,
        createOrder,
        updateOrder,
        customers,
        customersStatus,
        updateCustomer,
        discounts,
        discountsStatus,
        saveDiscount,
        cms,
        cmsStatus,
        updateCms,
        paymentSettings,
        paymentSettingsStatus,
        updatePaymentSettings,
        storeSettings,
        storeSettingsStatus,
        updateStoreSettings,
        inquiries,
        inquiriesStatus,
        addInquiry,
        pendingOrdersCount,
        toasts,
        notify,
        settingsSectionAnchor,
        setSettingsSectionAnchor,
        refreshAll,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
