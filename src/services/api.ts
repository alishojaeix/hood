const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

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
      throw new Error(errorBody.error?.message || `API error: ${response.status}`);
    }

    return response.json();
  }

  private getCookie(name: string): string | null {
    const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
    return match ? match[2] : null;
  }

  get<T>(path: string, options?: RequestInit) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: RequestInit) {
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  put<T>(path: string, body?: unknown, options?: RequestInit) {
    return this.request<T>(path, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  patch<T>(path: string, body?: unknown, options?: RequestInit) {
    return this.request<T>(path, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  delete<T>(path: string, options?: RequestInit) {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();

// Auth
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { email: string; password: string; role?: string; }
export interface AuthResponse { user: { id: string; email: string; role: string }; }

export const authApi = {
  login: (data: LoginRequest) => apiClient.post<AuthResponse>('/auth/login', data),
  register: (data: RegisterRequest) => apiClient.post<AuthResponse>('/auth/register', data),
  logout: () => apiClient.post<{ message: string }>('/auth/logout'),
  me: () => apiClient.get<AuthResponse>('/auth/me'),
};

// Products
export interface Product {
  id: string;
  categoryId?: string;
  name: string;
  model: string;
  sku: string;
  shortDescription?: string;
  fullDescription?: string;
  priceCents: number;
  discountPriceCents?: number;
  stock: number;
  status: 'published' | 'draft' | 'out_of_stock';
  featured: boolean;
  bestseller: boolean;
  isNew: boolean;
  salesCount: number;
  telegramLink?: string;
  seoTitle?: string;
  slug: string;
  metaDescription?: string;
  mainImageUrl?: string;
  mainImageAlt?: string;
  createdAt: string;
  updatedAt: string;
}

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
  getById: (id: string) => apiClient.get<Product>(`/products/${id}`),
  getBySlug: (slug: string) => apiClient.get<Product>(`/products/slug/${slug}`),
  create: (data: Partial<Product>) => apiClient.post<Product>('/products', data),
  update: (id: string, data: Partial<Product>) => apiClient.put<Product>(`/products/${id}`, data),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/products/${id}`),
};

// Categories
export interface Category {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string;
  displayOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const categoryApi = {
  getAll: () => apiClient.get<{ data: Category[] }>('/categories'),
  getById: (id: string) => apiClient.get<{ data: Category }>(`/categories/${id}`),
  create: (data: Partial<Category>) => apiClient.post<Category>('/categories', data),
  update: (id: string, data: Partial<Category>) => apiClient.put<Category>(`/categories/${id}`, data),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/categories/${id}`),
};

// Orders
export interface Order {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  paymentStatus: 'pending' | 'pending_receipt' | 'paid';
  orderStatus: 'reviewing' | 'completed' | 'suspended' | 'cancelled';
  shippingStatus: 'waiting_approval' | 'delivered' | 'queued' | 'not_sent';
  paymentMethod?: string;
  shippingMethod?: string;
  trackingNumber?: string;
  destinationCard?: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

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
  create: (data: Partial<Order>) => apiClient.post<Order>('/orders', data),
  updateStatus: (id: string, data: Partial<Order>) => apiClient.patch<Order>(`/orders/${id}/status`, data),
};

// Customers
export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  tier?: string;
  status: 'active' | 'needs_approval' | 'blocked';
  orderCount: number;
  totalSpentCents: number;
  lastOrderDate?: string;
  joinedDate: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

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
  update: (id: string, data: Partial<Customer>) => apiClient.put<Customer>(`/customers/${id}`, data),
  toggleBlock: (id: string, status: string) => apiClient.put<Customer>(`/customers/${id}/block`, { status }),
};
