import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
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
  INITIAL_CMS,
  INITIAL_PAYMENT_SETTINGS,
  INITIAL_PROJECTS,
  INITIAL_STORE_SETTINGS,
} from '../data/seedData';
import { toFriendlyPersianMessage, extractApiError } from '../utils/apiErrors';
import { resolveTelegramHandle, resolveTelegramUrl } from '../utils/telegram';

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
  retryProducts: () => Promise<void>;
  /** Re-fetches the products list from the API (used after create/update). */
  refreshProducts: () => Promise<void>;
  saveProduct: (product: Product) => Promise<Product>;
  deleteProduct: (id: string) => Promise<void>;
  toggleProductSelected: (id: string) => void;
  toggleAllProductsSelected: (selected: boolean) => void;
  applyBulkProductAction: (action: 'publish' | 'draft' | 'delete') => Promise<void>;
  categories: Category[];
  categoriesStatus: ServerStateStatus;
  retryCategories: () => Promise<void>;
  saveCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  toggleCategoryActive: (id: string) => Promise<void>;
  orders: Order[];
  ordersStatus: ServerStateStatus;
  retryOrders: () => Promise<void>;
  createOrder: (order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Order | null>;
  updateOrder: (orderId: string, patch: Partial<Order>) => Promise<void>;
  customers: Customer[];
  customersStatus: ServerStateStatus;
  retryCustomers: () => Promise<void>;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<void>;
  discounts: DiscountCode[];
  discountsStatus: ServerStateStatus;
  retryDiscounts: () => Promise<void>;
  saveDiscount: (discount: DiscountCode) => Promise<void>;
  cms: CMSData;
  cmsStatus: ServerStateStatus;
  retryCms: () => Promise<void>;
  updateCms: (patch: Partial<CMSData>) => Promise<void>;
  paymentSettings: PaymentSettings;
  paymentSettingsStatus: ServerStateStatus;
  retryPaymentSettings: () => Promise<void>;
  updatePaymentSettings: (patch: Partial<PaymentSettings>) => Promise<void>;
  storeSettings: StoreSettings;
  storeSettingsStatus: ServerStateStatus;
  retryStoreSettings: () => Promise<void>;
  updateStoreSettings: (patch: Partial<StoreSettings>) => Promise<void>;
  inquiries: Inquiry[];
  inquiriesStatus: ServerStateStatus;
  retryInquiries: () => Promise<void>;
  addInquiry: (inq: Omit<Inquiry, 'id' | 'createdAt'>) => Promise<void>;
  pendingOrdersCount: number;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'info' | 'error') => void;
  settingsSectionAnchor: string | null;
  setSettingsSectionAnchor: (anchor: string | null) => void;
  refreshAll: () => Promise<void>;
  isStaff: boolean;
}

const STORAGE_KEY = 'alimodes_app_state_v2';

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
  return [];
}

const ROUTE_PATHS: Record<RouteId, string> = {
  'site-home': '/',
  'site-work': '/work',
  'site-about': '/about',
  'site-services': '/services',
  'site-contact': '/contact',
  'site-cart': '/cart',
  'site-checkout': '/checkout',
  'site-login': '/login',
  'site-account': '/account',
  'admin-dashboard': '/admin',
  'admin-products': '/admin/products',
  'admin-product-editor': '/admin/products/editor',
  'admin-categories': '/admin/categories',
  'admin-orders': '/admin/orders',
  'admin-customers': '/admin/customers',
  'admin-discounts': '/admin/discounts',
  'admin-cms': '/admin/cms',
  'admin-payment-settings': '/admin/payment-settings',
  'admin-settings': '/admin/settings',
};

const PATH_ROUTES: Record<string, RouteId> = Object.entries(ROUTE_PATHS).reduce(
  (acc, [routeId, path]) => {
    acc[path] = routeId as RouteId;
    return acc;
  },
  {} as Record<string, RouteId>
);

function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed || '/';
}

function routeFromPathname(pathname: string): RouteId | null {
  const normalized = normalizePathname(pathname);
  if (PATH_ROUTES[normalized]) return PATH_ROUTES[normalized];
  if (
    normalized === '/admin/products/new' ||
    /^\/admin\/products\/[^/]+\/edit$/.test(normalized)
  ) {
    return 'admin-product-editor';
  }
  return null;
}

/**
 * Extracts the product id being edited from the URL path.
 * `/admin/products/<id>/edit` -> "<id>", `/admin/products/new` -> null.
 */
function editingProductIdFromPathname(pathname: string): string | null {
  const normalized = normalizePathname(pathname);
  const match = normalized.match(/^\/admin\/products\/([^/]+)\/edit$/);
  if (!match) return null;
  if (match[1] === 'new') return null;
  return decodeURIComponent(match[1]);
}

/** Builds the URL path for the product editor. */
function productEditorPath(id: string | null): string {
  if (!id) return '/admin/products/new';
  return `/admin/products/${encodeURIComponent(id)}/edit`;
}

function initialRoute(): RouteId {
  if (typeof window === 'undefined') return 'site-home';
  return routeFromPathname(window.location.pathname) ?? 'site-home';
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading: authLoading } = useAuth();
  const isStaff = user?.role === 'super_admin';

  const [route, setRoute] = useState<RouteId>(initialRoute);
  const [editingProductId, setEditingProductIdState] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : editingProductIdFromPathname(window.location.pathname)
  );
  // Mirrors editingProductId synchronously so navigate() sees an id set in the
  // same event handler (setEditingProductId(id) then navigate('admin-product-editor')).
  const editingProductIdRef = useRef<string | null>(editingProductId);
  const [checkoutProductId, setCheckoutProductId] = useState<string | null>(null);
  const [settingsSectionAnchor, setSettingsSectionAnchor] = useState<string | null>(null);

  const [projects] = useState<PortfolioProject[]>(INITIAL_PROJECTS);

  // Server state — admin datasets start EMPTY (not seeded) so no fake data is shown.
  const [products, setProducts] = useState<Product[]>([]);
  const [productsStatus, setProductsStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesStatus, setCategoriesStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersStatus, setOrdersStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersStatus, setCustomersStatus] = useState<ServerStateStatus>({ loading: true, error: null });
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [discountsStatus, setDiscountsStatus] = useState<ServerStateStatus>({ loading: true, error: null });

  // Public-safe defaults for CMS / payment / store settings so the storefront
  // can render meaningful defaults, but admin sees real loaded state.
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

  // --- URL routing sync ---

  useEffect(() => {
    const syncFromLocation = () => {
      const matched = routeFromPathname(window.location.pathname);
      if (matched) {
        setRoute(matched);
      } else {
        window.history.replaceState(null, '', '/');
        setRoute('site-home');
      }
      setEditingProductIdState(editingProductIdFromPathname(window.location.pathname));
    };
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  // --- Data fetching ---

  const fetchProducts = useCallback(async () => {
    setProductsStatus({ loading: true, error: null });
    try {
      const params: Record<string, string | number | boolean> = isStaff
        ? { page: 1, limit: 100 }
        : { status: 'published', page: 1, limit: 100 };
      const result = await productApi.getAll(params);
      setProducts(
        (result.data ?? []).map((p) => ({ ...p, telegramLink: resolveTelegramUrl(p.telegramLink) }))
      );
      setProductsStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setProductsStatus({ loading: false, error: message || 'خطا در بارگذاری محصولات' });
    }
  }, [isStaff]);

  const fetchCategories = useCallback(async () => {
    setCategoriesStatus({ loading: true, error: null });
    try {
      const result = await categoryApi.getAll();
      setCategories(result.data);
      setCategoriesStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setCategoriesStatus({ loading: false, error: message || 'خطا در بارگذاری دسته‌بندی‌ها' });
    }
  }, []);

  const fetchOrders = useCallback(async () => {
    setOrdersStatus({ loading: true, error: null });
    try {
      const result = await orderApi.getAll({ page: 1, limit: 100 });
      setOrders(result.data);
      setOrdersStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setOrdersStatus({ loading: false, error: message || 'خطا در بارگذاری سفارش‌ها' });
    }
  }, []);

  const fetchCustomers = useCallback(async () => {
    setCustomersStatus({ loading: true, error: null });
    try {
      const result = await customerApi.getAll({ page: 1, limit: 100 });
      setCustomers(result.data);
      setCustomersStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setCustomersStatus({ loading: false, error: message || 'خطا در بارگذاری مشتریان' });
    }
  }, []);

  const fetchDiscounts = useCallback(async () => {
    setDiscountsStatus({ loading: true, error: null });
    try {
      const result = isStaff ? await discountApi.getAll() : await discountApi.getActive();
      setDiscounts(result.data);
      setDiscountsStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setDiscountsStatus({ loading: false, error: message || 'خطا در بارگذاری کدهای تخفیف' });
    }
  }, [isStaff]);

  const fetchCms = useCallback(async () => {
    setCmsStatus({ loading: true, error: null });
    try {
      const result = await cmsApi.getAll();
      const next: Partial<CMSData> = {};
      for (const [key, rawValue] of Object.entries(result.data ?? {}) as [string, unknown][]) {
        if (!(key in INITIAL_CMS)) continue;
        if (key === 'faqItems') {
          if (typeof rawValue === 'string') {
            try {
              const parsed = JSON.parse(rawValue);
              if (Array.isArray(parsed)) {
                next.faqItems = parsed.filter(
                  (item: any) => item && typeof item.q === 'string' && typeof item.a === 'string'
                );
              }
            } catch {
              // Ignore malformed FAQ JSON and keep initial values.
            }
          } else if (Array.isArray(rawValue)) {
            next.faqItems = rawValue as CMSData['faqItems'];
          }
        } else if (typeof rawValue === 'string') {
          (next as Record<string, unknown>)[key] = rawValue;
        }
      }
      setCms({ ...INITIAL_CMS, ...next });
      setCmsStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setCmsStatus({ loading: false, error: message || 'خطا در بارگذاری محتوای سایت' });
    }
  }, []);

  const fetchPaymentSettings = useCallback(async () => {
    setPaymentSettingsStatus({ loading: true, error: null });
    try {
      const result = await paymentSettingsApi.get();
      const merged = { ...INITIAL_PAYMENT_SETTINGS, ...(result.data ?? {}) };
      setPaymentSettings({
        ...merged,
        telegramSupport: resolveTelegramHandle(merged.telegramSupport),
      });
      setPaymentSettingsStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setPaymentSettingsStatus({ loading: false, error: message || 'خطا در بارگذاری تنظیمات پرداخت' });
    }
  }, []);

  const fetchStoreSettings = useCallback(async () => {
    setStoreSettingsStatus({ loading: true, error: null });
    try {
      const result = await storeSettingsApi.getAll();
      const merged = { ...INITIAL_STORE_SETTINGS, ...(result.data ?? {}) };
      setStoreSettings({ ...merged, telegramLink: resolveTelegramUrl(merged.telegramLink) });
      setStoreSettingsStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setStoreSettingsStatus({ loading: false, error: message || 'خطا در بارگذاری تنظیمات فروشگاه' });
    }
  }, []);

  const fetchInquiries = useCallback(async () => {
    setInquiriesStatus({ loading: true, error: null });
    try {
      const result = await inquiryApi.getAll();
      setInquiries(result.data);
      setInquiriesStatus({ loading: false, error: null });
    } catch (err: unknown) {
      const { message } = extractApiError(err);
      setInquiriesStatus({ loading: false, error: message || 'خطا در بارگذاری پیام‌های تماس' });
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
    if (authLoading) return;
    void refreshAll();
  }, [authLoading, refreshAll]);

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

  /**
   * Sets the product being edited and keeps the URL in sync so a page refresh
   * or deep link restores the same editor state.
   */
  const setEditingProductId = useCallback((id: string | null) => {
    editingProductIdRef.current = id;
    setEditingProductIdState(id);
    if (typeof window !== 'undefined') {
      const nextPath = productEditorPath(id);
      if (normalizePathname(window.location.pathname) !== normalizePathname(nextPath)) {
        window.history.pushState({ route: 'admin-product-editor' }, '', nextPath);
      }
    }
  }, []);

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    if (typeof window !== 'undefined') {
      const path =
        next === 'admin-product-editor'
          ? productEditorPath(editingProductIdRef.current)
          : ROUTE_PATHS[next] ?? '/';
      if (normalizePathname(window.location.pathname) !== path) {
        window.history.pushState({ route: next }, '', path);
      }
    }
  }, []);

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
      navigate('site-cart');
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

  const saveProduct = async (product: Product): Promise<Product> => {
    try {
      // An empty id always means "create". A non-empty id only means "update"
      // when the product actually exists in the loaded list (or the server
      // confirms it) — never infer from a stray id alone.
      const hasRealId = Boolean(product.id && product.id.trim());
      const exists = hasRealId && products.some((p) => p.id === product.id);
      const result = exists
        ? await productApi.update(product.id, product)
        : await productApi.create(product);
      const saved = result.data;
      setProducts((prev) => {
        const hasSaved = prev.some((p) => p.id === product.id || p.id === saved.id);
        if (!hasSaved) return [saved, ...prev];
        return prev.map((p) => (p.id === product.id || p.id === saved.id ? saved : p));
      });
      notify('محصول با موفقیت ذخیره شد.', 'success');
      return saved;
    } catch (err: unknown) {
      // Do NOT mark the products dataset as failed on a single mutation error.
      const friendly = toFriendlyPersianMessage(err);
      notify(friendly, 'error');
      throw err;
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      await productApi.delete(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      notify('محصول حذف شد.', 'success');
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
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
    if (selected.length === 0) return;
    const nextStatus: Product['status'] = action === 'publish' ? 'published' : 'draft';
    const succeeded: string[] = [];
    const failures: { name: string }[] = [];

    for (const p of selected) {
      try {
        if (action === 'delete') {
          await productApi.delete(p.id);
        } else {
          await productApi.update(p.id, { ...p, status: nextStatus } as Partial<Product>);
        }
        succeeded.push(p.id);
      } catch {
        failures.push({ name: p.name });
      }
    }

    if (succeeded.length > 0) {
      setProducts((prev) =>
        action === 'delete'
          ? prev.filter((p) => !succeeded.includes(p.id))
          : prev.map((p) =>
              succeeded.includes(p.id)
                ? { ...p, status: nextStatus, selected: false }
                : p
            )
      );
    }

    if (failures.length > 0) {
      const label = action === 'delete' ? 'حذف' : 'تغییر وضعیت';
      throw new Error(
        `${failures.length} محصول در ${label} ناموفق بود: ${failures
          .map((f) => f.name)
          .join('، ')}`
      );
    }
  };

  // --- Categories ---

  const saveCategory = async (cat: Category) => {
    try {
      const exists = categories.some((c) => c.id === cat.id);
      const result = exists
        ? await categoryApi.update(cat.id, cat)
        : await categoryApi.create(cat);
      setCategories((prev) => {
        const hasExisting = prev.some((c) => c.id === cat.id);
        const next = hasExisting
          ? prev.map((c) => (c.id === cat.id ? result.data : c))
          : [...prev, result.data];
        return [...next].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      });
    } catch (err: unknown) {
      // Do NOT mark categories dataset as failed on mutation error.
      notify(toFriendlyPersianMessage(err), 'error');
      throw err;
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      await categoryApi.delete(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
      throw err;
    }
  };

  const toggleCategoryActive = async (id: string) => {
    const current = categories.find((c) => c.id === id);
    if (!current) return;
    const nextActive = !current.active;
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, active: nextActive } : c))
    );
    try {
      const result = await categoryApi.update(id, { active: nextActive });
      setCategories((prev) => prev.map((c) => (c.id === id ? result.data : c)));
    } catch (err: unknown) {
      setCategories((prev) =>
        prev.map((c) => (c.id === id ? { ...c, active: !nextActive } : c))
      );
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- Orders ---

  const createOrder = async (
    order: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Order | null> => {
    try {
      const result = await orderApi.create(order);
      const newOrder = result.data;
      setOrders((prev) => [newOrder, ...prev]);
      return newOrder;
    } catch (err: unknown) {
      // Do NOT mark orders dataset as failed on create error.
      notify(toFriendlyPersianMessage(err), 'error');
      return null;
    }
  };

  const updateOrder = async (orderId: string, patch: Partial<Order>) => {
    try {
      const result = await orderApi.updateStatus(orderId, patch);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? result.data : o)));
    } catch (err: unknown) {
      // Do NOT mark orders dataset as failed on mutation error.
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- Customers ---

  const updateCustomer = async (id: string, patch: Partial<Customer>) => {
    try {
      const result = await customerApi.update(id, patch);
      setCustomers((prev) => prev.map((c) => (c.id === id ? result.data : c)));
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- Discounts ---

  const saveDiscount = async (discount: DiscountCode) => {
    try {
      const existing = discounts.find(
        (d) => d.code.toUpperCase() === discount.code.toUpperCase()
      );
      if (existing) {
        const result = await discountApi.update(existing.id, discount);
        setDiscounts((prev) =>
          prev.map((d) =>
            d.id === existing.id || d.code.toUpperCase() === discount.code.toUpperCase()
              ? result.data
              : d
          )
        );
      } else {
        const result = await discountApi.create(discount);
        setDiscounts((prev) => [result.data, ...prev]);
      }
    } catch (err: unknown) {
      // Do NOT mark discounts dataset as failed on mutation error.
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- CMS ---

  const updateCms = async (patch: Partial<CMSData>) => {
    try {
      const updates: { section: string; key: string; value: string }[] = [];
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue;
        updates.push({
          section: 'cms',
          key,
          value: typeof value === 'string' ? value : JSON.stringify(value),
        });
      }
      if (updates.length === 0) return;
      await cmsApi.bulkUpdate({ updates });
      setCms((prev) => ({ ...prev, ...patch }));
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- Payment Settings ---

  const updatePaymentSettings = async (patch: Partial<PaymentSettings>) => {
    try {
      const result = await paymentSettingsApi.update(patch);
      const next = { ...paymentSettings, ...result.data };
      setPaymentSettings({
        ...next,
        telegramSupport: resolveTelegramHandle(next.telegramSupport),
      });
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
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
      setStoreSettings((prev) => ({
        ...prev,
        ...patch,
        ...(patch.telegramLink !== undefined
          ? { telegramLink: resolveTelegramUrl(patch.telegramLink) }
          : {}),
      }));
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  // --- Inquiries ---

  const addInquiry = async (inq: Omit<Inquiry, 'id' | 'createdAt'>) => {
    try {
      const result = await inquiryApi.create(inq);
      setInquiries((prev) => [result.data, ...prev]);
      notify('پیام شما با موفقیت ارسال شد.', 'success');
    } catch (err: unknown) {
      notify(toFriendlyPersianMessage(err), 'error');
    }
  };

  const pendingOrdersCount =
    orders.filter((o) => o.orderStatus === 'reviewing' || o.orderStatus === 'suspended').length;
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
        retryProducts: fetchProducts,
        refreshProducts: fetchProducts,
        saveProduct,
        deleteProduct,
        toggleProductSelected,
        toggleAllProductsSelected,
        applyBulkProductAction,
        categories,
        categoriesStatus,
        retryCategories: fetchCategories,
        saveCategory,
        deleteCategory,
        toggleCategoryActive,
        orders,
        ordersStatus,
        retryOrders: fetchOrders,
        createOrder,
        updateOrder,
        customers,
        customersStatus,
        retryCustomers: fetchCustomers,
        updateCustomer,
        discounts,
        discountsStatus,
        retryDiscounts: fetchDiscounts,
        saveDiscount,
        cms,
        cmsStatus,
        retryCms: fetchCms,
        updateCms,
        paymentSettings,
        paymentSettingsStatus,
        retryPaymentSettings: fetchPaymentSettings,
        updatePaymentSettings,
        storeSettings,
        storeSettingsStatus,
        retryStoreSettings: fetchStoreSettings,
        updateStoreSettings,
        inquiries,
        inquiriesStatus,
        retryInquiries: fetchInquiries,
        addInquiry,
        pendingOrdersCount,
        toasts,
        notify,
        settingsSectionAnchor,
        setSettingsSectionAnchor,
        refreshAll,
        isStaff,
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
