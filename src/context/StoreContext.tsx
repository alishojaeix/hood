import React, { createContext, useContext, useEffect, useState } from 'react';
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
  saveProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  toggleProductSelected: (id: string) => void;
  toggleAllProductsSelected: (selected: boolean) => void;
  applyBulkProductAction: (action: 'publish' | 'draft' | 'delete') => void;
  categories: Category[];
  saveCategory: (cat: Category) => void;
  deleteCategory: (id: string) => void;
  toggleCategoryActive: (id: string) => void;
  orders: Order[];
  createOrder: (order: Order) => void;
  updateOrder: (orderId: string, patch: Partial<Order>) => void;
  customers: Customer[];
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  discounts: DiscountCode[];
  saveDiscount: (discount: DiscountCode) => void;
  cms: CMSData;
  updateCms: (patch: Partial<CMSData>) => void;
  paymentSettings: PaymentSettings;
  updatePaymentSettings: (patch: Partial<PaymentSettings>) => void;
  storeSettings: StoreSettings;
  updateStoreSettings: (patch: Partial<StoreSettings>) => void;
  inquiries: Inquiry[];
  addInquiry: (inq: Omit<Inquiry, 'id' | 'createdAt'>) => void;
  pendingOrdersCount: number;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'info' | 'error') => void;
  settingsSectionAnchor: string | null;
  setSettingsSectionAnchor: (anchor: string | null) => void;
}

const STORAGE_KEY = 'alimodes_app_state_v2';

const DEFAULT_CART: CartItem[] = [
  { productId: 'prod-1', quantity: 1 },
  { productId: 'prod-2', quantity: 1 },
];

const StoreContext = createContext<StoreContextValue | null>(null);

interface PersistedState {
  products: Product[];
  categories: Category[];
  orders: Order[];
  customers: Customer[];
  discounts: DiscountCode[];
  cms: CMSData;
  paymentSettings: PaymentSettings;
  storeSettings: StoreSettings;
  inquiries: Inquiry[];
  cart: CartItem[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        products: parsed.products?.length ? parsed.products : INITIAL_PRODUCTS,
        categories: parsed.categories?.length ? parsed.categories : INITIAL_CATEGORIES,
        orders: parsed.orders?.length ? parsed.orders : INITIAL_ORDERS,
        customers: parsed.customers?.length ? parsed.customers : INITIAL_CUSTOMERS,
        discounts: parsed.discounts?.length ? parsed.discounts : INITIAL_DISCOUNTS,
        cms: parsed.cms ? { ...INITIAL_CMS, ...parsed.cms } : INITIAL_CMS,
        paymentSettings: parsed.paymentSettings
          ? { ...INITIAL_PAYMENT_SETTINGS, ...parsed.paymentSettings }
          : INITIAL_PAYMENT_SETTINGS,
        storeSettings: parsed.storeSettings
          ? { ...INITIAL_STORE_SETTINGS, ...parsed.storeSettings }
          : INITIAL_STORE_SETTINGS,
        inquiries: parsed.inquiries ?? [],
        cart: Array.isArray(parsed.cart) ? parsed.cart : DEFAULT_CART,
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    products: INITIAL_PRODUCTS,
    categories: INITIAL_CATEGORIES,
    orders: INITIAL_ORDERS,
    customers: INITIAL_CUSTOMERS,
    discounts: INITIAL_DISCOUNTS,
    cms: INITIAL_CMS,
    paymentSettings: INITIAL_PAYMENT_SETTINGS,
    storeSettings: INITIAL_STORE_SETTINGS,
    inquiries: [],
    cart: DEFAULT_CART,
  };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = React.useMemo(() => loadInitialState(), []);

  const [route, setRoute] = useState<RouteId>('site-home');
  const [editingProductId, setEditingProductId] = useState<string | null>(initial.products[0]?.id ?? null);
  const [checkoutProductId, setCheckoutProductId] = useState<string | null>(initial.products[0]?.id ?? null);
  const [settingsSectionAnchor, setSettingsSectionAnchor] = useState<string | null>(null);

  const [projects] = useState<PortfolioProject[]>(INITIAL_PROJECTS);
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [categories, setCategories] = useState<Category[]>(initial.categories);
  const [orders, setOrders] = useState<Order[]>(initial.orders);
  const [customers, setCustomers] = useState<Customer[]>(initial.customers);
  const [discounts, setDiscounts] = useState<DiscountCode[]>(initial.discounts);
  const [cms, setCms] = useState<CMSData>(initial.cms);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(initial.paymentSettings);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(initial.storeSettings);
  const [inquiries, setInquiries] = useState<Inquiry[]>(initial.inquiries);
  const [cart, setCart] = useState<CartItem[]>(initial.cart);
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

  useEffect(() => {
    try {
      const stateToSave: PersistedState = {
        products,
        categories,
        orders,
        customers,
        discounts,
        cms,
        paymentSettings,
        storeSettings,
        inquiries,
        cart,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // ignore storage quota errors
    }
  }, [products, categories, orders, customers, discounts, cms, paymentSettings, storeSettings, inquiries, cart]);

  const notify = (text: string, tone: 'success' | 'info' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const navigate = (next: RouteId) => {
    setRoute(next);
  };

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

  const saveProduct = (product: Product) => {
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      if (exists) {
        return prev.map((p) => (p.id === product.id ? product : p));
      }
      return [product, ...prev];
    });
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleProductSelected = (id: string) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, selected: !p.selected } : p)));
  };

  const toggleAllProductsSelected = (selected: boolean) => {
    setProducts((prev) => prev.map((p) => ({ ...p, selected })));
  };

  const applyBulkProductAction = (action: 'publish' | 'draft' | 'delete') => {
    setProducts((prev) => {
      if (action === 'delete') {
        return prev.filter((p) => !p.selected);
      }
      const nextStatus = action === 'publish' ? 'published' : 'draft';
      return prev.map((p) => (p.selected ? { ...p, status: nextStatus, selected: false } : p));
    });
  };

  const saveCategory = (cat: Category) => {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === cat.id);
      const next = exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
      return [...next].sort((a, b) => a.order - b.order);
    });
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleCategoryActive = (id: string) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
  };

  const createOrder = (order: Order) => {
    setOrders((prev) => [order, ...prev]);
  };

  const updateOrder = (orderId: string, patch: Partial<Order>) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));
  };

  const updateCustomer = (id: string, patch: Partial<Customer>) => {
    setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const saveDiscount = (discount: DiscountCode) => {
    setDiscounts((prev) => {
      const exists = prev.some((d) => d.id === discount.id || d.code.toUpperCase() === discount.code.toUpperCase());
      if (exists) {
        return prev.map((d) =>
          d.id === discount.id || d.code.toUpperCase() === discount.code.toUpperCase() ? discount : d
        );
      }
      return [discount, ...prev];
    });
  };

  const updateCms = (patch: Partial<CMSData>) => {
    setCms((prev) => ({ ...prev, ...patch }));
  };

  const updatePaymentSettings = (patch: Partial<PaymentSettings>) => {
    setPaymentSettings((prev) => ({ ...prev, ...patch }));
  };

  const updateStoreSettings = (patch: Partial<StoreSettings>) => {
    setStoreSettings((prev) => ({ ...prev, ...patch }));
  };

  const addInquiry = (inq: Omit<Inquiry, 'id' | 'createdAt'>) => {
    const next: Inquiry = {
      ...inq,
      id: `INQ-${Date.now()}`,
      createdAt: '۱۴۰۵/۰۹/۲۶',
    };
    setInquiries((prev) => [next, ...prev]);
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
        saveProduct,
        deleteProduct,
        toggleProductSelected,
        toggleAllProductsSelected,
        applyBulkProductAction,
        categories,
        saveCategory,
        deleteCategory,
        toggleCategoryActive,
        orders,
        createOrder,
        updateOrder,
        customers,
        updateCustomer,
        discounts,
        saveDiscount,
        cms,
        updateCms,
        paymentSettings,
        updatePaymentSettings,
        storeSettings,
        updateStoreSettings,
        inquiries,
        addInquiry,
        pendingOrdersCount,
        toasts,
        notify,
        settingsSectionAnchor,
        setSettingsSectionAnchor,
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
