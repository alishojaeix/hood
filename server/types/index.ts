export type UserRole = 'super_admin' | 'customer';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  session_version: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ApiError {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

export interface AuditLogEntry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValues: unknown;
  newValues: unknown;
  ipAddress: string | null;
}

export interface ProductFilters {
  search?: string;
  category?: string;
  status?: 'published' | 'draft' | 'out_of_stock';
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
  bestseller?: boolean;
  inStock?: boolean;
}

export interface OrderFilters {
  search?: string;
  customerName?: string;
  orderStatus?: string;
  paymentStatus?: string;
  shippingStatus?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  tier?: string;
  status: 'active' | 'needs_approval' | 'blocked';
  orderCount: number;
  totalSpentToman: number;
  lastOrderDate?: Date;
  joinedDate: Date;
  adminNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Product {
  id: string;
  categoryId?: string;
  name: string;
  model: string;
  sku: string;
  shortDescription?: string;
  fullDescription?: string;
  priceToman: number;
  discountPriceToman?: number;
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
  createdAt: Date;
  updatedAt: Date;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId?: string;
  userId?: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  subtotalToman: number;
  discountToman: number;
  totalToman: number;
  currency: string;
  paymentStatus: 'pending' | 'pending_receipt' | 'paid';
  orderStatus: 'reviewing' | 'completed' | 'suspended' | 'cancelled';
  shippingStatus: 'waiting_approval' | 'delivered' | 'queued' | 'not_sent';
  paymentMethod?: string;
  shippingMethod?: string;
  trackingNumber?: string;
  destinationCard?: string;
  receiptFileName?: string;
  receiptFilePath?: string;
  receiptPreviewUrl?: string;
  adminNote?: string;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerPurchase {
  id: string;
  userId: string;
  productId: string;
  orderId: string;
  createdAt: Date;
}



