-- Migration 004: Add session version for server-side session revocation
-- HOOD - Session versioning enables invalidation of issued JWTs on logout.
-- When a user logs out, their session_version is incremented, making all
-- previously issued JWTs invalid (version mismatch).

ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN users.session_version IS 'Version number for server-side session revocation. Incremented on login and logout to invalidate previous JWTs.';