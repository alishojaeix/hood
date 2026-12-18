# FILE STORAGE — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. OVERVIEW

The ALIMODES application supports secure file uploads for:

1. **Product images** — publicly accessible via `/uploads/` static serving
2. **Payment receipts** — privately stored, accessed only through authorized API endpoints

All uploads are validated for file type, size, and extension. Files are stored with randomized UUID-based filenames to prevent path traversal and enumeration attacks.

---

## 2. UPLOAD ENDPOINTS

### POST `/api/uploads/product-image`
Upload a product image. Admin-only (super_admin, administrator, editor).

**Authentication:** Required (HttpOnly session cookie)

**Request:** `multipart/form-data` with field `image`

**Validation:**
- Allowed MIME types: `image/png`, `image/jpeg`, `image/jpg`, `image/webp`
- Max file size: 5 MB (configurable via `UPLOAD_MAX_SIZE_MB`)
- Filename: randomized UUID + original extension

**Response:** `201`
```json
{
  "data": {
    "filename": "uuid.png",
    "originalName": "product.png",
    "mimeType": "image/png",
    "size": 12345,
    "url": "/uploads/uuid.png",
    "path": "./server/uploads/uuid.png"
  }
}
```

### POST `/api/uploads/receipt`
Upload a payment receipt. Authenticated users (super_admin, administrator, editor, support).

**Authentication:** Required

**Request:** `multipart/form-data` with fields `receipt` (file) and `orderId`

**Validation:**
- Allowed MIME types: `image/png`, `image/jpeg`, `image/jpg`
- Max file size: 5 MB
- Order must exist in database

**Response:** `201`
```json
{
  "data": {
    "id": "uuid",
    "order_id": "uuid",
    "file_name": "receipt.png",
    "file_path": "./server/uploads/uuid.png",
    "mime_type": "image/png",
    "size_bytes": 12345,
    "uploaded_at": "ISO timestamp"
  }
}
```

### GET `/api/uploads/receipts/:id`
Get receipt metadata. Authorized access only.

### DELETE `/api/uploads/receipts/:id`
Delete a receipt. Admin-only (super_admin, administrator).

---

## 3. SECURITY MEASURES

| Measure | Implementation |
|---------|---------------|
| File type validation | MIME type + extension check (allowlist) |
| File size limit | 5 MB max (`UPLOAD_MAX_SIZE_MB`) |
| Randomized filenames | UUID v4 + original extension |
| No user-controlled paths | Filename generated server-side |
| No executable uploads | Only image MIME types allowed |
| No SVG uploads | SVG not in allowed MIME types |
| Authentication required | All upload endpoints require valid session |
| Authorization | Role-based access on upload endpoints |
| File cleanup on error | Uploaded file deleted if DB operation fails |
| Receipt privacy | Receipts not served statically; accessed via API |

---

## 4. STORAGE CONFIGURATION

| Environment Variable | Default | Description |
|---------------------|---------|-------------|
| `UPLOAD_DIR` | `./server/uploads` | Directory for uploaded files |
| `UPLOAD_MAX_SIZE_MB` | `5` | Maximum file size in MB |

**Never store receipts in publicly accessible folders.** Receipts are stored on disk and accessed only through the authorized API endpoint.

**Product images** are served publicly via `express.static` at `/uploads/`.

---

## 5. FILE STRUCTURE

```
server/
├── uploads/              # Uploaded files (product images + receipts)
│   ├── uuid1.png         # Product image
│   ├── uuid2.png         # Payment receipt
│   └── ...
├── middleware/
│   └── upload.ts         # Multer configuration + validation
└── routes/
    └── uploads.ts        # Upload route handlers
```

---

## 6. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No object storage credentials | Local disk storage used for development; production should use S3-compatible object storage |
| No signed URL implementation | Receipts accessed via authenticated API endpoint; production should use signed URLs with expiry |
| No virus scanning | Not implemented; production should add virus scanning for uploads |

---

## 7. PRODUCTION RECOMMENDATIONS

1. Use S3-compatible object storage (MinIO, AWS S3, etc.) instead of local disk
2. Store receipts in a private bucket with signed URL access
3. Store product images in a public bucket with CDN delivery
4. Add virus scanning for all uploads
5. Add image optimization/compression on upload
6. Implement signed URLs with short expiry for receipt downloads
