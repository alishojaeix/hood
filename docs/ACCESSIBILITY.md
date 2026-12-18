# ACCESSIBILITY — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. RTL SUPPORT

The application is fully right-to-left (RTL) for Persian (Farsi) language:

| Element | Implementation | Status |
|---------|---------------|--------|
| `lang` attribute | `lang="fa"` on `<html>` | VERIFIED |
| `dir` attribute | `dir="rtl"` on `<html>` | VERIFIED |
| Layout direction | CSS `dir="rtl"` on layout containers | VERIFIED |
| Font | Vazirmatn (Persian) | VERIFIED |
| Code font | JetBrains Mono | VERIFIED |
| Digit conversion | `toPersianDigits()` utility | VERIFIED |

---

## 2. SEMANTIC HTML

| Element | Implementation | Status |
|---------|---------------|--------|
| `<header>` | PublicLayout header | VERIFIED |
| `<nav>` | Navigation menus | VERIFIED |
| `<main>` | Page content area | PARTIAL |
| `<footer>` | PublicLayout footer | VERIFIED |
| `<button>` | All interactive buttons | VERIFIED |
| `<form>` | Form elements | VERIFIED |
| `<label>` | Form labels | PARTIAL |

---

## 3. IMAGE ACCESSIBILITY

The `SafeImage` component provides:

| Feature | Implementation | Status |
|---------|---------------|--------|
| `alt` attribute | Required prop | VERIFIED |
| `aria-label` | On fallback div | VERIFIED |
| Error fallback | Gradient placeholder with text | VERIFIED |
| `referrerPolicy` | `no-referrer` | VERIFIED |
| `onError` handler | Graceful degradation | VERIFIED |

---

## 4. KEYBOARD NAVIGATION

| Feature | Implementation | Status |
|---------|---------------|--------|
| Tab order | Natural DOM order | VERIFIED |
| Focus visible | Tailwind focus styles | PARTIAL |
| Skip links | Not implemented | NOT IMPLEMENTED |
| Focus trap | Modals/dialogs | PARTIAL |

---

## 5. COLOR AND CONTRAST

| Feature | Implementation | Status |
|---------|---------------|--------|
| Dark mode | CSS custom properties | VERIFIED |
| Light mode | CSS custom properties | VERIFIED |
| Semantic colors | success, warning, error, info | VERIFIED |
| Contrast ratios | Material Design tokens | NOT VERIFIED |

---

## 6. FORM ACCESSIBILITY

| Feature | Implementation | Status |
|---------|---------------|--------|
| Error messages | Toast notifications | VERIFIED |
| Required fields | HTML `required` attribute | PARTIAL |
| Input types | `email`, `tel`, `text` | PARTIAL |
| Autocomplete | Not consistently applied | NOT IMPLEMENTED |

---

## 7. WCAG 2.2 AA CHECKLIST

| Criterion | Status | Notes |
|-----------|--------|-------|
| 1.3.1 Info and Relationships | PARTIAL | Semantic HTML used, some ARIA missing |
| 1.4.3 Contrast (Minimum) | NOT VERIFIED | Requires browser testing |
| 2.1.1 Keyboard | PARTIAL | Tab order follows DOM |
| 2.4.7 Focus Visible | PARTIAL | Default browser focus |
| 2.4.2 Page Titled | VERIFIED | `<title>` on each page |
| 2.4.4 Link Purpose (In Context) | PARTIAL | Link text is descriptive |
| 3.3.2 Labels or Instructions | PARTIAL | Some inputs lack explicit labels |
| 4.1.2 Name, Role, Value | PARTIAL | Custom components may lack ARIA |

---

## 8. VERIFICATION STATUS

| Check | Method | Status |
|-------|--------|--------|
| RTL layout | Code review | VERIFIED |
| Semantic HTML | Code review | PARTIAL |
| Image alt text | Code review | VERIFIED (SafeImage component) |
| Keyboard navigation | Code review | PARTIAL |
| Color contrast | Browser testing | NOT AVAILABLE (no browser) |
| Screen reader | Browser testing | NOT AVAILABLE (no browser) |
| Mobile responsiveness | Browser testing | NOT AVAILABLE (no browser) |

**Note:** Visual accessibility verification (contrast ratios, screen reader testing, responsive breakpoints) requires browser automation, which is not available in this environment.

---

## 9. RECOMMENDATIONS

| Recommendation | Priority |
|---------------|----------|
| Add `skip-to-content` link | Medium |
| Ensure all form inputs have `<label>` | High |
| Add `aria-label` to icon buttons | Medium |
| Verify contrast ratios with browser tools | High |
| Test with screen reader (NVDA/JAWS) | High |
| Test mobile responsiveness at 390px, 768px, 1280px, 1440px | High |
