const API_BASE = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : '/api')
).replace(/\/+$/, '');

class ApiClient {
  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = typeof document !== 'undefined' ? this.getCookie('sessionToken') : null;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (options.headers) {
      if (Array.isArray(options.headers)) {
        for (const [key, value] of options.headers) {
          headers[key] = String(value);
        }
      } else if (typeof options.headers === 'object' && !(options.headers instanceof Headers)) {
        for (const [key, value] of Object.entries(options.headers)) {
          headers[key] = String(value);
        }
      }
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const nestedError = errorBody?.error;
      const message =
        (typeof nestedError === 'object' && nestedError?.message) ||
        (typeof nestedError === 'string' ? nestedError : '') ||
        errorBody?.message ||
        `API error: ${response.status}`;
      throw new Error(message);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }

  private getCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
    return match ? match[2] : null;
  }

  get<T>(path: string, options?: RequestInit) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: RequestInit & { csrfToken?: string }) {
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : typeof document !== 'undefined' ? this.getCookie('csrfToken') : null;
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        ...(options?.headers as Record<string, string>),
        'X-CSRF-Token': csrfToken,
      },
    } as RequestInit);
  }

  put<T>(path: string, body?: unknown, options?: RequestInit & { csrfToken?: string }) {
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : typeof document !== 'undefined' ? this.getCookie('csrfToken') : null;
    return this.request<T>(path, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        ...(options?.headers as Record<string, string>),
        'X-CSRF-Token': csrfToken,
      },
    } as RequestInit);
  }

  patch<T>(path: string, body?: unknown, options?: RequestInit & { csrfToken?: string }) {
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : typeof document !== 'undefined' ? this.getCookie('csrfToken') : null;
    return this.request<T>(path, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        ...(options?.headers as Record<string, string>),
        'X-CSRF-Token': csrfToken,
      },
    } as RequestInit);
  }

  delete<T>(path: string, options?: RequestInit) {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();

// Auth
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { email: string; password: string; role?: string; }
export interface AdminLoginRequest { username: string; password: string; }
export interface AuthResponse { user: { id: string; email: string; role: string }; csrfToken?: string; }

export const authApi = {
  login: (data: LoginRequest) => apiClient.post<{ data: AuthResponse }>('/auth/login', data),
  adminLogin: (data: AdminLoginRequest) => apiClient.post<{ data: AuthResponse }>('/auth/admin-login', data),
  register: (data: RegisterRequest) => apiClient.post<{ data: AuthResponse }>('/auth/register', data),
  logout: () => apiClient.post<{ data: { message: string } }>('/auth/logout'),
  me: () => apiClient.get<{ data: AuthResponse }>('/auth/me'),
};

// Products — uses types from ../types
import { Product, Category, Order, Customer, DiscountCode, CMSData, PaymentSettings, StoreSettings, Inquiry } from '../types';

export interface ProductListResponse {
  data: Product[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const productApi = {
  getAll: (params?: Record<string, string | number | boolean>) => {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value));
        }
      }
    }
    const queryString = searchParams.toString();
    return apiClient.get<ProductListResponse>(`/products${queryString ? `?${queryString}` : ''}`);
  },
  getById: (id: string) => apiClient.get<{ data: Product }>(`/products/${id}`),
  getBySlug: (slug: string) => apiClient.get<{ data: Product }>(`/products/slug/${slug}`),
  create: (data: Partial<Product>) => apiClient.post<{ data: Product }>('/products', data),
  update: (id: string, data: Partial<Product>) => apiClient.put<{ data: Product }>(`/products/${id}`, data),
  delete: (id: string) => apiClient.delete<{ data: { message: string } }>(`/products/${id}`),
};

export interface CategoryListResponse {
  data: Category[];
}

export const categoryApi = {
  getAll: () => apiClient.get<CategoryListResponse>('/categories'),
  getById: (id: string) => apiClient.get<{ data: Category }>(`/categories/${id}`),
  create: (data: Partial<Category>) => apiClient.post<{ data: Category }>('/categories', data),
  update: (id: string, data: Partial<Category>) => apiClient.put<{ data: Category }>(`/categories/${id}`, data),
  delete: (id: string) => apiClient.delete<{ data: { message: string } }>(`/categories/${id}`),
};

export interface OrderListResponse {
  data: Order[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const orderApi = {
  getAll: (params?: Record<string, string | number | boolean>) => {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value));
        }
      }
    }
    const queryString = searchParams.toString();
    return apiClient.get<OrderListResponse>(`/orders${queryString ? `?${queryString}` : ''}`);
  },
  getById: (id: string) => apiClient.get<{ data: Order }>(`/orders/${id}`),
  getByOrderNumber: (orderNumber: string) => apiClient.get<{ data: Order }>(`/orders/number/${orderNumber}`),
  create: (data: Partial<Order>) => apiClient.post<{ data: Order }>('/orders', data),
  updateStatus: (id: string, data: Partial<Order>) => apiClient.patch<{ data: Order }>(`/orders/${id}/status`, data),
};

export interface CustomerListResponse {
  data: Customer[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const customerApi = {
  getAll: (params?: Record<string, string | number | boolean>) => {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value));
        }
      }
    }
    const queryString = searchParams.toString();
    return apiClient.get<CustomerListResponse>(`/customers${queryString ? `?${queryString}` : ''}`);
  },
  getById: (id: string) => apiClient.get<{ data: Customer }>(`/customers/${id}`),
  update: (id: string, data: Partial<Customer>) => apiClient.patch<{ data: Customer }>(`/customers/${id}/data`, data),
  toggleBlock: (id: string, status: string) => apiClient.patch<{ data: Customer }>(`/customers/${id}/block`, { status }),
};

export interface DiscountCodeListResponse {
  data: DiscountCode[];
}

export const discountApi = {
  getAll: () => apiClient.get<{ data: DiscountCode[] }>('/discounts'),
  getById: (id: string) => apiClient.get<{ data: DiscountCode }>(`/discounts/${id}`),
  create: (data: Partial<DiscountCode>) => apiClient.post<{ data: DiscountCode }>('/discounts', data),
  update: (id: string, data: Partial<DiscountCode>) => apiClient.put<{ data: DiscountCode }>(`/discounts/${id}`, data),
  delete: (id: string) => apiClient.delete<{ data: { message: string } }>(`/discounts/${id}`),
};

export interface CmsContentResponse {
  data: Record<string, string>;
}

export const cmsApi = {
  getAll: () => apiClient.get<CmsContentResponse>('/cms'),
  getBySection: (section: string) => apiClient.get<CmsContentResponse>(`/cms/section/${section}`),
  update: (data: { section: string; key: string; value: string }) =>
    apiClient.put<{ data: { section: string; key: string; value: string } }>('/cms', data),
  bulkUpdate: (data: { updates: { section: string; key: string; value: string }[] }) =>
    apiClient.put<{ data: { message: string } }>('/cms/bulk', data),
};

export interface StoreSettingsResponse {
  data: Partial<StoreSettings>;
}

export const storeSettingsApi = {
  getAll: () => apiClient.get<{ data: Partial<StoreSettings> }>('/store-settings'),
  update: (data: { key: string; value: string }) =>
    apiClient.put<{ data: { key: string; value: string } }>('/store-settings', data),
  bulkUpdate: (data: { updates: { key: string; value: string }[] }) =>
    apiClient.put<{ data: { message: string } }>('/store-settings/bulk', data),
};

export interface PaymentSettingsResponse {
  data: PaymentSettings | null;
}

export const paymentSettingsApi = {
  get: () => apiClient.get<{ data: PaymentSettings | null }>('/payment-settings'),
  update: (data: Partial<PaymentSettings>) =>
    apiClient.put<{ data: PaymentSettings }>('/payment-settings', data),
};

// Inquiries
export interface CreateInquiryRequest {
  name: string;
  email: string;
  projectType: string;
  brief: string;
}

export const inquiryApi = {
  create: (data: CreateInquiryRequest) => apiClient.post<{ data: Inquiry }>('/inquiries', data),
  getAll: () => apiClient.get<{ data: Inquiry[] }>('/inquiries'),
};