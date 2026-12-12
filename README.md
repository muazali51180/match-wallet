<div align="center">
  <img src="./docs/app-icon.png" alt="Match Wallet Icon" width="108" height="108" />
  <h1>Match Wallet</h1>
  <p><strong>Sunday Hardball Cricket Team Fund, Match Fee &amp; Kharcha Ledger</strong></p>
  <p>Built for <strong>iPhone (iOS PWA)</strong>, <strong>Android (Universal APK: 2010–2026)</strong>, and <strong>Mobile/Desktop Web</strong> — powered by live <strong>Supabase Realtime</strong> sync.</p>

  <p>
    <a href="https://muazali51180.github.io/match-wallet/"><img src="https://img.shields.io/badge/Live_App_(iPhone_%26_Web)-Open_Now-C2F542?style=for-the-badge&logo=apple&logoColor=10210A" alt="Open Live App" /></a>
    <a href="https://github.com/muazali51180/match-wallet/releases/latest/download/MatchWallet.apk"><img src="https://img.shields.io/badge/Download_Android_APK-v1.0.0_(238_KB)-1A9A5C?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" /></a>
    <a href="https://muazali51180.github.io/match-wallet/?showcase=1"><img src="https://img.shields.io/badge/Interactive_Preview-Demo_Mode-3ECF8E?style=for-the-badge&logo=supabase&logoColor=black" alt="Interactive Demo" /></a>
  </p>
</div>

---

## App Screenshots

| Home (Warm Graphite Dark) | Home (Crisp Pearl Daylight) | Matches & Partial/Junior Fees |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/01-home-dark.png" alt="Home Dark Mode" width="260" /> | <img src="./docs/screenshots/02-home-light.png" alt="Home Light Mode" width="260" /> | <img src="./docs/screenshots/03-matches.png" alt="Matches Ledger" width="260" /> |

| Squad (Regular & Guest Players) | Paisa (Wallets, Add Money & Kharcha) | Team (Supabase Code & Admin Approvals) |
| :---: | :---: | :---: |
| <img src="./docs/screenshots/04-squad.png" alt="Squad Players" width="260" /> | <img src="./docs/screenshots/05-paisa.png" alt="Paisa Wallets & Expenses" width="260" /> | <img src="./docs/screenshots/06-team.png" alt="Team Hub & Approvals" width="260" /> |

| Real-Time Team Group Chat (`Team Chat`) |
| :---: |
| <img src="./docs/screenshots/07-team-chat.png" alt="Real-Time Team Chat" width="260" /> |

---

## Key Features

- **Sunday Match Fee Collection (`Matches`):**
  - Select playing squad per Sunday match (Regulars + rotating Guest players).
  - Record **Full**, **Partial** (e.g., `Rs. 50` paid, `Rs. 50` pending due), or **Per-Player Custom Junior Fees** (e.g., `Rs. 50` full fee for junior/Gen-Alpha players vs `Rs. 100` for seniors).
  - Track exact wallet destination per payment chunk and export 1-tap **WhatsApp Match Summaries**.
- **Transparent Team Wallets & Kharcha (`Paisa`):**
  - Know **paisa abhi kis ke paas hai** across custom Cash, Easypaisa, JazzCash, or Bank holders.
  - Lump-sum **Add Money** deposits, itemized **Kharcha** (Hardball, Ground, Umpire, Water, Kit, Food) with edit/undo support, and **Move Paisa** handovers.
  - Strict **Non-Negative Wallet Balance Guard** — expenses, transfers, and edits never let a wallet drop below `Rs. 0`.
- **Squad Ledger (`Squad`):**
  - Manage Regular and Guest players, edit names/phones/roles anytime, view cumulative paid & pending dues, and settle pending dues across matches in one tap.
- **Multi-Team Admin, Approvals & Real-Time Group Chat (`Team`):**
  - **Option 1 (`Create Team as Admin`)**: Generates a guaranteed-unique **Supabase Team Code** (`MW-XXXX`) and launches direct **WhatsApp Contact Picker** (`Copy Code` + `WhatsApp Send`).
  - **Option 2 (`Join Team as Player`)**: Enter strictly **`Team Code + Name`** — data stays locked until **Admin** approves (`View Only` or `Free Hand`), automatically adding the approved member into **`Squad`**.
  - **Real-Time Deduplicated `Team Chat`**: Instant WebSocket + Postgres-backed group chat inside the `Team` tab with strict client-ID deduplication (zero duplicate messages).
  - Optional **4-Digit Admin PIN Lock** protecting destructive/admin actions and multi-device Admin login.
- **Dual Gen Z / Gen Alpha Theme + Offline Ground Support:**
  - Eye-friendly **Warm Graphite Dark Mode** + high-contrast **Crisp Pearl Light Mode**, plus `Lite Motion` toggle and offline **Service Worker** cache for weak ground signals.

---

## Install on Mobile (iPhone + Android)

### Android (`2010` Android 2.3 Gingerbread → `2026` Android 16)
1. Download **[`MatchWallet.apk`](./MatchWallet.apk)** directly from this repository.
2. Open the `.apk` on your Android phone and tap **Install** (`v1 + v2 + v3` signed universal package).

### iPhone / iPad (iOS Native Home-Screen App)
1. Open **[`https://muazali51180.github.io/match-wallet/`](https://muazali51180.github.io/match-wallet/)** in **Safari** on your iPhone.
2. Tap the **Share** button at the bottom of Safari and choose **"Add to Home Screen"**.
3. **Match Wallet** installs on your iPhone Home Screen with its HD icon and runs full-screen without browser bars, synced live with Android teammates!

---

## Local Development & Building

### 1. Install & Run Web App
```bash
npm install
cp .env.example .env
npm run dev
```
> Append `?showcase=1` (e.g., `http://localhost:5173/?showcase=1`) to preview interactive sample data without modifying your live team ledger.

### 2. Supabase Database Setup
Run [`supabase/schema.sql`](./supabase/schema.sql) inside your Supabase SQL Editor to create the `public.match_wallet_teams` table, Row-Level Security policies, and Realtime publication.

### 3. Production Build & Android APK Build
```bash
# Lint & build production Web / iOS PWA bundle into dist/
npm run lint
npm run build

# Build standalone universal Android APK (requires JDK 17 + Android SDK Build-Tools 34)
npm run build:apk
```

---

## Project Structure

```text
├── android/                  # Native Android WebView shell (API 9..36, Java + AndroidManifest)
├── docs/
│   ├── app-icon.png          # High-res Match Wallet brand icon
│   └── screenshots/          # Mobile UI screenshots (Dark, Light, Matches, Squad, Paisa, Friends)
├── public/                   # PWA manifest, Service Worker (sw.js), iOS apple-touch-icon, legacy-2010.js
├── scripts/
│   ├── build-apk.mjs         # End-to-end Vite IIFE + aapt2 + d8 + zipalign + apksigner pipeline
│   └── generate-pwa-icons.mjs# Pure Node PNG icon generator for iOS & Android
├── src/
│   ├── components/           # OverviewTab, MatchesTab, PlayersTab, FinanceTab, TeamShareTab, Modals
│   ├── data/                 # Fresh state & ?showcase=1 preview dataset
│   ├── types/                # TypeScript ledger models
│   └── utils/                # Ledger math, balance guards, local/invite sync & Supabase Realtime client
├── supabase/
│   └── schema.sql            # Postgres table, RLS grants & Realtime setup
└── MatchWallet.apk           # Ready-to-install universal Android package
```
