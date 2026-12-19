# HOOD FILE STORAGE — Current State & Production Gap

**Project:** HOOD  
**Date:** 2026-12-18 (updated for production-readiness audit)

---

## 1. Current Implementation (Actual Code)

File uploads are implemented with `multer.diskStorage` on the Express backend.

| Area | Actual behavior |
|------|-----------------|
| Upload middleware | `server/middleware/upload.ts` uses `multer.diskStorage` and writes files to `config.uploadDir` |
| Upload directory | `server/config/index.ts`: `UPLOAD_DIR` env or `./server/uploads` locally; defaults to `/tmp/hood-uploads` on Vercel/serverless |
| Static serving | `server/index.ts` serves `GET /uploads/*` from `config.uploadDir` via `express.static` |
| Product image upload | `POST /api/uploads/product-image` (auth required: `super_admin`, `administrator`, `editor`) |
| Receipt upload | `POST /api/uploads/receipt` (auth required: `super_admin`, `administrator`, `editor`, `support`) + `orderId` form field |
| Receipt metadata | Stored in `payment_receipts` table; order receipt fields also updated |
| Receipt fetch/delete | `GET /api/uploads/receipts/:id` (admin/staff), `DELETE /api/uploads/receipts/:id` (super_admin/administrator) |
| Frontend wiring | No frontend API client/UI upload flow found for these endpoints in current audit |

### Important production limitation
On Vercel serverless, local disk is **ephemeral** and not shared across instances. Files written to `/tmp/hood-uploads` may disappear and are not durable/publicly reliable. Therefore the current implementation is **not production-ready for durable uploads**.

---

## 2. What Is / Is Not Ready

| Item | Status |
|------|--------|
| Local/dev upload API works with disk storage | PASS (code-level) |
| Vercel-compatible durable storage | **FAIL / NOT IMPLEMENTED** |
| Public/customer receipt upload flow | **NOT IMPLEMENTED** (endpoint requires admin/staff auth) |
| Supabase Storage integration | **PENDING** (manual implementation) |

---

## 3. Production Migration Path (Manual Implementation Required)

### Recommended: Supabase Storage (HOOD project only)

1. Create Supabase Storage buckets in the HOOD project (separate from ALIMODES):
   - `product-images` (public or signed, depending on design)
   - `payment-receipts` (private)
2. Add server-side Supabase Storage client/config (service-role key stored only in backend env, never `VITE_*`).
3. Replace `multer.diskStorage` local-disk persistence with upload to Supabase Storage (memory buffer or temp file then upload).
4. Store object keys/URLs in DB; generate signed URLs for private receipts.
5. Update download/access routes to proxy or redirect to signed URLs with auth checks.
6. Add cleanup/rollback on failed DB writes.
7. Test on Vercel deployment (not local disk).

### If receipts must be uploaded by customers
Current API requires admin/staff roles for receipt upload. A production design must define:
- authenticated customer ownership checks, or
- a secure order-token based upload flow
- anti-abuse/rate limits and file validation

Do not weaken admin-only controls without a designed replacement.

---

## 4. Environment / Config Notes

- `UPLOAD_MAX_SIZE_MB` controls max upload size (default 5).
- `UPLOAD_DIR` controls local disk path; on Vercel default is `/tmp/hood-uploads`.
- No Supabase Storage env vars are currently defined in code.
- Do not add secrets to frontend env vars.

---

## 5. Files Relevant to Future Storage Work

| File | Why |
|------|-----|
| `server/middleware/upload.ts` | Local multer disk storage + validation |
| `server/routes/uploads.ts` | Upload endpoints, DB metadata, local file delete/static assumptions |
| `server/index.ts` | `/uploads` static serving |
| `server/config/index.ts` | `uploadDir` default behavior |
| `api/index.ts` | Vercel serverless entry note |
| `docs/HOOD_FILE_STORAGE.md` | This document |

---

## 6. Audit Conclusion

File upload code exists for local/server disk use, but **durable production file storage is not configured**. Treat uploads/receipt file handling as a manual follow-up before production launch if those flows are required.
