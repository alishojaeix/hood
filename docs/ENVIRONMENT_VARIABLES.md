# ENVIRONMENT VARIABLES — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. BACKEND (.env in server/)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `SESSION_SECRET` | Yes | — | JWT signing secret (min 64 chars random) |
| `PORT` | No | 3001 | Backend server port |
| `NODE_ENV` | No | development | Environment (development/production) |
| `BCRYPT_COST` | No | 12 | bcrypt cost factor |
| `CORS_ORIGIN` | No | http://localhost:3000 | Frontend origin for CORS |
| `FRONTEND_URL` | No | http://localhost:3000 | Frontend URL (for reset links) |
| `UPLOAD_MAX_SIZE_MB` | No | 5 | Max file upload size in MB |
| `UPLOAD_DIR` | No | ./server/uploads | Upload directory |
| `RATE_LIMIT_WINDOW_MS` | No | 900000 | Rate limit window (ms) |
| `RATE_LIMIT_MAX` | No | 100 | Global rate limit max |
| `AUTH_RATE_LIMIT_MAX` | No | 5 | Auth rate limit max |

## 2. FRONTEND (.env in root)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | No | http://localhost:3001/api | Backend API base URL |

## 3. EXAMPLE (.env.example)

Backend (`server/.env.example`):
```
DATABASE_URL="postgresql://user:password@host:port/database"
SESSION_SECRET="your-64-char-random-secret"
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000
```

Frontend (`.env.example`):
```
VITE_API_URL=http://localhost:3001/api
```

## 4. SECRET GENERATION

```bash
# Generate SESSION_SECRET
openssl rand -base64 64

# Generate DATABASE_URL (provided by your PostgreSQL host)
# Format: postgresql://user:password@host:port/database?sslmode=require
```

## 5. SECURITY RULES

- **Never** commit `.env` to version control (gitignored)
- **Never** paste secrets into chat or logs
- **Never** hardcode production credentials in source code
- **Use** `.env.example` with placeholder values only
- **Rotate** `SESSION_SECRET` if compromised

## 6. PRODUCTION CHECKLIST

- [ ] `DATABASE_URL` points to production database
- [ ] `SESSION_SECRET` is strong and random (64+ chars)
- [ ] `NODE_ENV=production`
- [ ] `CORS_ORIGIN` matches production frontend URL
- [ ] `FRONTEND_URL` matches production frontend URL
- [ ] HTTPS is enabled
- [ ] Database has SSL enabled
