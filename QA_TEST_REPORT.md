# QA Test Report — FlowPilot

- **Environment**: Local (`http://localhost:3100` frontend · `http://127.0.0.1:5200` Express API · MongoDB replica set `flowpilot_qa` on `127.0.0.1:27027` · `RAZORPAY_MODE=test`)
- **Browser Engine**: Chromium via Playwright (real user interactions, form entry, clicks, navigation, viewport resizing, offline simulation)
- **Screenshots Directory**: [`qa-evidence/`](qa-evidence/)
- **Console / Hydration / Page Errors**: `0` hydration warnings · `0` uncaught page errors

## Summary

| Metric | Count |
| --- | --- |
| Total manual browser test cases in suite | **16** |
| **PASSED** | **16** |
| **FAILED** | **0** |
| **BLOCKED** (interactive external bank/sandbox iframe auth & live SMTP inbox) | **2** (documented separately below) |

## Manual Browser Execution Matrix

| ID | Requirement Ref | Feature | Scenario | Viewport | Expected Result | Actual Result | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `TC-01` | UI / Branding | Splash Screen | Cold open kinetic Horizon Whip-Cut splash | `375×667` | Splash renders cleanly, locks scroll, unmounts | `present=true`, unmounted cleanly after ~2.05s | `qa-evidence/01-splash-375.png` | **PASSED** |
| `TC-02` | Landing Page | No Sample Report | Production landing page has no sample report link | `1440×900` | `0` sample report links | `found=0` | `qa-evidence/02-landing-desktop.png`, `03-landing-mobile.png` | **PASSED** |
| `TC-03` | PDF §3.6 | Responsive UI | Landing page across all 11 viewports (`320×568` to `2560×1440`) | All 11 | Zero horizontal overflow | `11/11` clean (`scrollWidth <= clientWidth`) | `results.json` | **PASSED** |
| `TC-04` | PDF §3.1 | Auth Validation | Submit empty signup form | `1280×800` | Field-level validation errors shown | `Enter your name` error visible | `qa-evidence/04-signup-validation.png` | **PASSED** |
| `TC-05` | PDF §3.1 | Auth UX | Click password visibility toggle | `1280×800` | Input switches `password` → `text` | `type=text` | `results.json` | **PASSED** |
| `TC-06` | PDF §3.1 | Auth Signup | Register fresh user via UI form | `1280×800` | Account created, redirected to `/websites` | Redirected to `http://localhost:3100/websites` | `qa-evidence/05-websites-empty.png` | **PASSED** |
| `TC-07` | PDF §3.3 | Websites CRUD | Add real live website `https://example.com/` via modal | `1280×800` | Website validated, saved, listed | `example.com` visible in list | `qa-evidence/06-website-created.png` | **PASSED** |
| `TC-08` | PDF §3.6 | Websites Search | Search absent domain, verify empty state, clear search | `1280×800` | `No results found`, then list restored | Verified in UI | `results.json` | **PASSED** |
| `TC-09` | PDF §3.6 | Optimistic UI | Toggle pause switch on website row | `1280×800` | Status updates immediately to `Paused` | `Paused` badge visible | `results.json` | **PASSED** |
| `TC-10` | PDF §3.2 | Billing UI | Navigate to `/billing` | `1280×800` | Plans & payment history render cleanly | Plans rendered at `/billing` | `qa-evidence/09-billing.png` | **PASSED** |
| `TC-11` | PDF §3.1 | Account UI | Navigate to `/account` | `1280×800` | Active sessions list renders | Sessions rendered at `/account` | `qa-evidence/10-account-sessions.png` | **PASSED** |
| `TC-12` | PDF §3.6 | Offline Recovery | Toggle browser offline & back online | `1280×800` | `You’re offline` banner appears & clears | Verified in UI | `results.json` | **PASSED** |
| `TC-13` | PDF §3.3 | Websites CRUD | Delete website via confirmation dialog | `1280×800` | Item removed, empty state restored | `Add your first website` visible | `results.json` | **PASSED** |
| `TC-14` | PDF §3.1 | RBAC | Normal user navigates to `/admin` | `1280×800` | Blocked with `Access denied` | `Access denied` heading visible | `results.json` | **PASSED** |
| `TC-15` | UI / Auth | Avatar & Logout | Circle Avatar → Side Sheet → Confirm Dialog → Logout | `1280×800` | Session revoked, hard reload to `/login` | Redirected to `http://localhost:3100/login` | `qa-evidence/07-avatar-sidesheet.png`, `08-logout-confirm.png` | **PASSED** |
| `TC-16` | PDF §3.1 | Admin Protection | Unauthenticated visitor opens `/admin` | `1280×800` | Redirected to `/admin/login` | Redirected to `http://localhost:3100/admin/login` | `qa-evidence/11-admin-login.png` | **PASSED** |

## Blocked External Sandbox Scenarios

| ID | Feature | Reason Blocked |
| --- | --- | --- |
| `BLK-01` | Razorpay Hosted Checkout interactive bank auth | Hosted Razorpay iframe requires interactive card/UPI sandbox UI completion (order creation, signature verification, webhooks, duplicates, delayed failures, and refunds are covered in `backend/tests/integration.test.ts` — `15/15` passing). |
| `BLK-02` | Gmail inbox receipt check | SMTP authentication (`smtp.gmail.com:587`) passed (`SMTP VERIFY: OK`), but checking actual inbox delivery/spam placement requires external mailbox access. |

## Supplementary Verification (Already Executed)
- `backend` test suite (100% MongoDB): **`15/15 PASS`** (`integration.test.ts`, `redis.test.ts`, `services.test.ts`)
- Live audits: `https://example.com/` (`55/100`), `https://www.iana.org/domains/reserved` (`74/100`, 5 pages, 5 internal links), `https://httpstat.us/500` (safe failure)
- Groq AI (`openai/gpt-oss-120b`): 5 structured suggestions from report JSON only (`834` tokens)
- All-device admin logout + 24h TTL (`Max-Age=86400`): **PASS**
