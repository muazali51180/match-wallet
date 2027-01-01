<div align="center">
  <img src="./docs/app-icon.png" alt="Match Wallet Icon" width="108" height="108" />
  <h1>Match Wallet</h1>
  <p><strong>Sunday Hardball Cricket Team Fund, Match Fee &amp; Kharcha Ledger</strong></p>
  <p>Built for <strong>iPhone (iOS PWA)</strong>, <strong>Android (APK — Android 5.0+)</strong>, and <strong>Mobile/Desktop Web</strong> — powered by <strong>Supabase Postgres + Realtime</strong>.</p>

  <p>
    <a href="https://muazali51180.github.io/match-wallet/"><img src="https://img.shields.io/badge/Live_App_(iPhone_%26_Web)-Open_Now-C2F542?style=for-the-badge&logo=apple&logoColor=10210A" alt="Open Live App" /></a>
    <a href="https://github.com/muazali51180/match-wallet/releases/latest/download/MatchWallet.apk"><img src="https://img.shields.io/badge/Download_Android_APK-v2.0.0-1A9A5C?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" /></a>
    <a href="https://muazali51180.github.io/match-wallet/?showcase=1"><img src="https://img.shields.io/badge/Interactive_Preview-Demo_Mode-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black" alt="Interactive Demo" /></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Main_Chunk-154_kB_(38_kB_gzip)-22C55E?style=flat-square" alt="Main bundle size" />
    <img src="https://img.shields.io/badge/Tests-8%2F8_Passing-1A9A5C?style=flat-square" alt="Tests passing" />
    <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Case Study

**Problem:** Sunday hardball teams usually track match fees, team funds, and *kharcha* (expenses) in notebooks or scattered WhatsApp messages — so balances get disputed and nobody knows who has paid or who holds the cash.

**Solution:** Match Wallet gives the entire squad one shared ledger — match fees (full, partial, and custom junior fees), wallets, expenses, each player's *khata*, and a WhatsApp-style team chat — synced live across every phone.

**Architecture:**
- **Frontend:** React 19 + TypeScript + Vite 8 with lazy-loaded tab code splitting (`153.98 kB` main chunk / `38.27 kB` gzip) and vendor chunk separation (`vendor-react`, `vendor-supabase`, `vendor-icons`).
- **Backend:** Supabase Postgres with 5 tables, strict `auth.uid()` Row-Level Security (zero `USING (true)` policies, zero `anon` access), and `security definer` RPCs.
- **Realtime:** Supabase Realtime (`postgres_changes` + low-latency broadcast) for multi-team ledger sync and `public.match_wallet_messages`-backed group chat.
- **Auth & Security:** Email/Password + 5-minute Email OTP verification, bcrypt-hashed Admin PIN with **per-user** `FOR UPDATE` rate limiting, message anti-spoofing trigger, and CSV formula injection protection.
- **Distribution:** One codebase shipped as a Web App, installable iOS PWA (`sw.js` v3), and a hardened Android APK (`minSdkVersion 21` / Android 5.0+).

**Key Decisions:**
- One codebase for iPhone, Android, and web instead of three native apps so a real team tool stays fast to maintain.
- Demo/showcase mode (`?showcase=1`) so anyone can explore the app with sample data and zero sign-up.
- Atomic optimistic concurrency (`updated_at`) + auto-retry + non-empty overwrite guards to protect real money records.

**Built by [Muaz Ali](https://muaz-ali-portfolio.vercel.app)** — full-stack developer, Lahore.

---

## App Screenshots

| Home (Warm Graphite Dark) | Home (Crisp Daylight) | Matches & Partial/Junior Fees |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/01-home-dark.png" alt="Home Dark Mode" width="260" /> | <img src="./docs/screenshots/02-home-light.png" alt="Home Light Mode" width="260" /> | <img src="./docs/screenshots/03-matches.png" alt="Matches Ledger" width="260" /> |

| Squad & My Khata | Paisa (Wallets, Add Money & Kharcha) | Team (Supabase Code & Approvals) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/04-squad.png" alt="Squad Players" width="260" /> | <img src="./docs/screenshots/05-paisa.png" alt="Paisa Wallets & Expenses" width="260" /> | <img src="./docs/screenshots/06-team.png" alt="Team Hub & Approvals" width="260" /> |

| Cloud Account & 5-Min OTP | Real-Time Team Group Chat (`Team Chat`) |
| :---: | :---: |
| <img src="./docs/screenshots/08-team-auth.png" alt="Cloud Account and OTP" width="260" /> | <img src="./docs/screenshots/07-team-chat.png" alt="Real-Time Team Chat" width="260" /> |

---

## Key Features

- **Cloud Account, 5-Min Email OTP & Hardened Security**
  - Email + Password signup/login with a dedicated full-page 6-digit OTP verification flow and readable password strength hints.
  - Rate-limited, bcrypt-hashed **Admin PIN** (`pgcrypto` on Supabase, per-user lockout table `match_wallet_pin_attempts` + `FOR UPDATE` serialization so no attacker can globally lock out the Admin).
  - Strict Supabase RLS across every table, immutable `team_code`, ownership guard even when `admin_user_id` is `null`, and trigger-protected admin settings inside `payload`.
- **Sunday Match Fee Collection (`Matches`)**
  - Build playing squads per Sunday match (Regulars + rotating Guest players).
  - Record **Full**, **Partial** (e.g., `Rs. 50` paid, `Rs. 50` pending), or **Per-Player Custom Junior Fees**.
  - Accurate **split-payment chunk reconciliation** — increasing appends to the new wallet; decreasing trims from the most recent chunk without reassigning earlier wallet balances.
  - 1-tap **WhatsApp Match Summaries**.
- **Transparent Team Wallets & Kharcha (`Paisa`)**
  - Know *paisa abhi kis ke paas hai* across custom Cash, Easypaisa, JazzCash, and Bank holders.
  - Lump-sum **Add Money** deposits, itemized **Kharcha** (Hardball, Ground, Umpire, Water, Kit, Food) with edit/delete/undo, **Move Paisa** handovers, and optional **Cashier Expense Approvals**.
  - Non-negative wallet balance guard & non-zero wallet delete protection so `Total Balance === Sum of Wallets` always holds.
- **Squad Ledger & Personal `My Khata` (`Squad`)**
  - Personal `My Khata` summary, Regular/Guest management, edit/remove players, cumulative match dues history, and 1-tap settle flows.
- **Multi-Team Admin & Dedicated Requests Page (`Team`)**
  - **Create Team (Admin):** Generates a unique Supabase **Team Code** (`MW-XXXX`) with 1-tap `Copy` + direct **WhatsApp Contact Picker**.
  - **Join Team (Player):** Paste Team Code or invite link (`#code=...`) + Name — ledger stays locked until Admin approves (`View Only` or `Free Hand` granular permissions). Rejected requests cannot self-reset to `pending`.
- **WhatsApp-Style Real-Time `Team Chat`**
  - Single source of truth in `public.match_wallet_messages` — **Admin, Editor, and Viewer** messages all persist reliably across reloads and devices.
  - **Unread-only badges** on the Chat pill and Team tab (hidden once seen — never shows total message count!), `"X unread messages"` divider on entry, and a **single grouped notification** that auto-clears when Chat opens.
  - **Multi-device seen sync** via monotonic `chat_last_seen_at` (`mark_team_chat_seen` RPC) with instant `localStorage` caching.
  - **Permissions:** Regular users can edit/delete **only their own** messages; **Admin can edit/delete any** message; anti-spoof trigger protects sender metadata; atomic `report_team_chat_message` RPC tracks reports without marking messages as edited.
- **Reports, Search, A11y & Offline Support**
  - Dual **Warm Graphite Dark** & **Crisp Daylight** themes, **Smart Search** (`Ctrl/Cmd+K`), **Activity Logs**, **Notifications**, **PDF / Excel CSV (formula-injection safe) / JSON Backup** exports & restore.
  - Accessible dialogs (`role="dialog"`, `aria-modal="true"`, `aria-label`, global `Escape` close), `ErrorBoundary`, `Lite Motion` toggle, and **Offline PWA Service Worker (`match-wallet-v3`)**.

---

## Install on Mobile (iPhone + Android)

### Android (Android 5.0+ / API 21 → Android 16)
1. Download **[`MatchWallet.apk`](https://github.com/muazali51180/match-wallet/releases/latest/download/MatchWallet.apk)** (or [`./MatchWallet.apk`](./MatchWallet.apk) from this repo).
2. Open the `.apk` on your Android phone and tap **Install** (`v1 + v2 + v3` signed package).
   - Uses a hardened WebView (`minSdkVersion 21`, mixed content blocked, `file://` and `content://` access disabled, path traversal guard).

### iPhone / iPad (iOS Home-Screen PWA)
1. Open **[`https://muazali51180.github.io/match-wallet/`](https://muazali51180.github.io/match-wallet/)** in **Safari** on your iPhone.
2. Tap **Share** → **"Add to Home Screen"**.
3. Launches full-screen with its HD icon and syncs live with Android teammates.

---

## Local Development, Testing & Building

### 1. Install & Run Locally
```bash
npm install
cp .env.example .env   # Fill in VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev
```
> Append `?showcase=1` (e.g., `http://localhost:5173/?showcase=1`) to preview interactive sample data without touching a live team.

### 2. Supabase Database Setup
Run [`supabase/schema.sql`](./supabase/schema.sql) in **Supabase Dashboard → SQL Editor**. It is idempotent and safe to re-run without losing existing team data.

Tables created:
- `public.match_wallet_teams` — Multi-team ledger & settings
- `public.match_wallet_team_secrets` — Bcrypt-hashed Admin PIN (RPC-only)
- `public.match_wallet_pin_attempts` — Per-user PIN rate-limiting (RPC-only)
- `public.match_wallet_members` — Authenticated roles, granular permissions & `chat_last_seen_at`
- `public.match_wallet_messages` — Authoritative real-time team chat & reports

### 3. Tests, Lint & Production Build
```bash
npm test         # Node built-in test runner (8/8 unit & security regression tests)
npm run lint     # oxlint (0 warnings, 0 errors)
npm run build    # TypeScript check (tsc -b) + code-split Vite build into dist/
```

### 4. Android APK Build
Requires **JDK 17** and **Android SDK Build-Tools 34** (`android-34`):
```bash
# Optional environment overrides for portable/production builds:
# JAVA_HOME, ANDROID_HOME, MW_KEYSTORE_PASSWORD
npm run build:apk
```
> GitHub Actions ([`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)) automatically runs `npm test && npm run lint && npm run build` on Node 24 and deploys `dist/` to GitHub Pages on every push to `main`.

---

## Project Structure

```text
├── .github/
│   ├── dependabot.yml        # Automated dependency updates
│   └── workflows/deploy.yml  # CI: test -> lint -> build -> GitHub Pages deploy
├── android/                  # Hardened Android WebView shell (minSdk 21, targetSdk 34)
├── docs/
│   ├── app-icon.png          # Brand icon
│   └── screenshots/          # Mobile UI screenshots (Dark, Light, Matches, Squad, Paisa, Team, Auth, Chat)
├── public/                   # PWA manifest, Service Worker (sw.js v3), icons, legacy fallback
├── scripts/
│   ├── build-apk.mjs         # Vite IIFE + aapt2 + d8 + zipalign + apksigner pipeline
│   └── generate-pwa-icons.mjs# Pure Node PNG icon generator
├── src/
│   ├── components/           # Lazy tabs (Matches, Players, Finance, Team) + Overview, AdminRequests, ErrorBoundary, Overlays
│   ├── data/                 # Fresh state & ?showcase=1 preview dataset
│   ├── types/                # TypeScript ledger, chat & notification models
│   └── utils/                # Ledger math & split chunks, PIN crypto, CSV/PDF/JSON exports, seen sync & Supabase client
├── supabase/
│   └── schema.sql            # 5 tables, strict auth.uid() RLS, anti-spoof triggers, bcrypt PIN & chat RPCs
├── tests/
│   └── ledger.test.ts        # Unit tests + SQL RLS & Android security regression checks
└── MatchWallet.apk           # Signed Android APK
```

---

## License

MIT — see [`LICENSE`](./LICENSE) for details.
