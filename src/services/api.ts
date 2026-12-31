import { toFriendlyPersianMessage, extractApiError } from '../utils/apiErrors';

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? '/api' : '/api')
).replace(/\/+$/, '');

export interface ApiError extends Error {
  status?: number;
  code?: string;
  fields?: { field: string; code: string; message: string }[];
}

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
          if (value != null) headers[key] = String(value);
        }
      } else if (typeof options.headers === 'object' && !(options.headers instanceof Headers)) {
        for (const [key, value] of Object.entries(options.headers)) {
          if (value != null) headers[key] = String(value);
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
      const err = new Error(message) as ApiError;
      err.status = response.status;
      err.code = errorBody?.error?.code;
      err.fields = errorBody?.error?.fields;
      throw err;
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

  private getCsrfToken(): string | null {
    if (typeof document === 'undefined') return null;
    return this.getCookie('csrfToken');
  }

  get<T>(path: string, options?: RequestInit) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: RequestInit & { csrfToken?: string }) {
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : this.getCsrfToken();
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
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : this.getCsrfToken();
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
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : this.getCsrfToken();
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

  delete<T>(path: string, options?: RequestInit & { csrfToken?: string }) {
    const csrfToken = options?.csrfToken != null ? String(options!.csrfToken) : this.getCsrfToken();
    return this.request<T>(path, {
      ...options,
      method: 'DELETE',
      headers: {
        ...(options?.headers as Record<string, string>),
        'X-CSRF-Token': csrfToken,
      },
    } as RequestInit);
  }
}

export const apiClient = new ApiClient();

// Auth
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { email: string; password: string; role?: string; }
export interface AdminLoginRequest { username: string; password: string; }
export interface AuthUser {
  id: string;
  email: string | null;
  role: string;
  username?: string | null;
}
export interface AuthResponse {
  data: { user: AuthUser };
  csrfToken?: string;
}
export interface MeResponse {
  data: { user: AuthUser };
}

export const authApi = {
  login: (data: LoginRequest) => apiClient.post<AuthResponse>('/auth/login', data),
  adminLogin: (data: AdminLoginRequest) => apiClient.post<AuthResponse>('/auth/admin-login', data),
  register: (data: RegisterRequest) => apiClient.post<AuthResponse>('/auth/register', data),
  logout: () => apiClient.post<{ data: { message: string } }>('/auth/logout'),
  me: () => apiClient.get<MeResponse>('/auth/me'),
};

// Products — uses types from ../types
import { Product, ProductMedia, ProductMediaType, Category, Order, Customer, DiscountCode, CMSData, PaymentSettings, StoreSettings, Inquiry } from '../types';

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
  getPurchased: () => apiClient.get<{ data: Product[] }>('/products/me/purchased'),
  create: (data: Partial<Product>) => apiClient.post<{ data: Product }>('/products', data),
  update: (id: string, data: Partial<Product>) => apiClient.put<{ data: Product }>(`/products/${id}`, data),
  delete: (id: string) => apiClient.delete<{ data: { message: string } }>(`/products/${id}`),
};

export interface ProductMediaListResponse {
  data: ProductMedia[];
}

export interface MediaUploadOptions {
  /** Upload progress callback (0-100), only available when XHR is used. */
  onProgress?: (percent: number) => void;
}

function uploadMediaFile(
  method: 'POST' | 'PUT',
  path: string,
  formData: FormData,
  options: MediaUploadOptions = {}
): Promise<{ data: ProductMedia }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, `${API_BASE}${path}`, true);
    xhr.withCredentials = true;

    const match = document.cookie.match(/(^| )csrfToken=([^;]+)/);
    if (match) xhr.setRequestHeader('X-CSRF-Token', match[2]);

    xhr.upload.onprogress = (e) => {
      if (options.onProgress && e.lengthComputable) {
        options.onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      let body: any = {};
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve(body as { data: ProductMedia });
        return;
      }
      const nested = body?.error;
      const message =
        (typeof nested === 'object' && nested?.message) ||
        (typeof nested === 'string' ? nested : '') ||
        body?.message ||
        `API error: ${xhr.status}`;
      const err = new Error(message) as ApiError;
      err.status = xhr.status;
      err.code = body?.error?.code;
      reject(err);
    };

    xhr.onerror = () => {
      const err = new Error('ارتباط با سرور برقرار نشد.') as ApiError;
      reject(err);
    };

    xhr.send(formData);
  });
}

/** SHA-256 hex digest of a File (computed client-side for integrity checks). */
async function sha256File(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', buf);
  const bytes = new Uint8Array(hash);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** PUT a file to a direct storage URL (Supabase signed upload), with progress. */
function putFileToUrl(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url, true);
    xhr.withCredentials = false;
    for (const [key, value] of Object.entries(headers ?? {})) {
      if (value != null) xhr.setRequestHeader(key, String(value));
    }
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
        return;
      }
      reject(new Error(`بارگذاری مستقیم ناموفق بود (${xhr.status})`));
    };
    xhr.onerror = () => {
      // Differentiate network-level failures from successful HTTP requests.
      const status = xhr.status;
      reject(new Error(`ارتباط با ذخیره‌سازی برقرار نشد (Status: ${status}).`));
    };
    xhr.send(file);
  });
}

interface DirectUploadInfo {
  storagePath: string;
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
  fields: Record<string, string>;
  expiresIn: number;
}

async function requestDirectUploadUrl(
  productId: string,
  mediaType: ProductMediaType,
  file: File
): Promise<DirectUploadInfo> {
  const res = await apiClient.post<{
    data: {
      storagePath: string;
      uploadUrl: string;
      method: string;
      headers: Record<string, string>;
      fields: Record<string, string>;
      expiresIn: number;
    };
  }>(`/products/${productId}/media/upload-url`, {
    mediaType,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
  });
  return res.data;
}

async function completeDirectUpload(
  productId: string,
  payload: {
    storagePath: string;
    checksum: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    mediaType: ProductMediaType;
    mediaId?: string;
  }
): Promise<{ data: ProductMedia }> {
  return apiClient.post<{ data: ProductMedia }>(`/products/${productId}/media/complete`, payload);
}

export const productMediaApi = {
  list: (productId: string) =>
    apiClient.get<ProductMediaListResponse>(`/products/${productId}/media`),
  upload: (productId: string, mediaType: ProductMediaType, file: File, options: MediaUploadOptions = {}) => {
    // Direct-to-storage (Supabase) avoids routing large bodies through the
    // serverless function request limit (e.g. a ~24 MB template ZIP). Local
    // driver keeps the server-mediated multipart path.
    return (async () => {
      const info = await productMediaApi.storageInfo(productId);
      if (info.data.driver === 'supabase') {
        const direct = await requestDirectUploadUrl(productId, mediaType, file);
        await putFileToUrl(direct.uploadUrl, file, direct.headers, options.onProgress);
        const checksum = await sha256File(file);
        return completeDirectUpload(productId, {
          storagePath: direct.storagePath,
          checksum,
          originalFilename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          mediaType,
        });
      }
      const formData = new FormData();
      formData.append('mediaType', mediaType);
      formData.append('file', file);
      return uploadMediaFile('POST', `/products/${productId}/media`, formData, options);
    })();
  },
  replace: (productId: string, mediaId: string, file: File, options: MediaUploadOptions = {}, mediaType?: ProductMediaType) => {
    return (async () => {
      const info = await productMediaApi.storageInfo(productId);
      if (info.data.driver === 'supabase') {
        if (!mediaType) throw new Error('Media type is required for direct replacement.');
        const direct = await requestDirectUploadUrl(productId, mediaType, file);
        await putFileToUrl(direct.uploadUrl, file, direct.headers, options.onProgress);
        const checksum = await sha256File(file);
        return completeDirectUpload(productId, {
          storagePath: direct.storagePath,
          checksum,
          originalFilename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          mediaType,
          mediaId,
        });
      }
      const formData = new FormData();
      formData.append('file', file);
      return uploadMediaFile('PUT', `/products/${productId}/media/${mediaId}`, formData, options);
    })();
  },
  remove: (productId: string, mediaId: string) =>
    apiClient.delete<{ data: { id: string } }>(`/products/${productId}/media/${mediaId}`),
  reorder: (productId: string, orderedIds: string[]) =>
    apiClient.patch<{ data: ProductMedia[] }>(`/products/${productId}/media/reorder`, { orderedIds }),
  storageInfo: (productId: string) =>
    apiClient.get<{
      data: {
        driver: 'local' | 'supabase';
        bucket: string | null;
        persistent: boolean;
        maxBytes: Record<ProductMediaType, number>;
      };
    }>(`/products/${productId}/media/storage-info`),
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
  getMine: (params?: Record<string, string | number | boolean>) => {
    const searchParams = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') {
          searchParams.append(key, String(value));
        }
      }
    }
    const queryString = searchParams.toString();
    return apiClient.get<OrderListResponse>(`/orders/me${queryString ? `?${queryString}` : ''}`);
  },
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
  me: () => apiClient.get<{ data: Customer }>('/customers/me'),
  update: (id: string, data: Partial<Customer>) => apiClient.patch<{ data: Customer }>(`/customers/${id}`, data),
  toggleBlock: (id: string, status: string) => apiClient.patch<{ data: Customer }>(`/customers/${id}/block`, { status }),
};

export interface DiscountCodeListResponse {
  data: DiscountCode[];
}

export const discountApi = {
  getAll: () => apiClient.get<{ data: DiscountCode[] }>('/discounts'),
  getActive: () => apiClient.get<{ data: DiscountCode[] }>('/discounts/active'),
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

// Re-export helper for consumer-friendly Persian error messages.
export { toFriendlyPersianMessage, extractApiError };
