# POM POM GROUP — Deployment, Database & Android APK Guide

## 1. Current Active Architecture

Because Firebase provisioning was declined during setup, **POM POM GROUP** runs out-of-the-box with a real full-stack **Express API + atomic persistent server database** (`data/pompom-db.json` and `data/uploads/`) implementing all 16 requested collections:

- `users`
- `admins`
- `tasks`
- `task_submissions`
- `videos`
- `posts`
- `comments`
- `referrals`
- `wallets`
- `transactions` (immutable append-only ledger)
- `deposits`
- `withdrawals`
- `notifications`
- `reports`
- `app_settings`
- `admin_logs` (immutable audit trail)

Plus internal security collections: `sessions`, `otp_codes`, and `password_resets`.

## 2. Primary Super Admin Setup (`01727936180`)

1. Start the app and confirm the **18+ Age Gate**.
2. Click **Create Account** and register using phone number **`01727936180`**.
3. Sign in and navigate to **Profile & Verification**.
4. Click **Send Verification Code** and enter the 6-digit code.
   - When `SMS_API_KEY` is configured in production environment variables, the code is delivered via SMS.
   - In preview/local environments without an SMS key, the code is shown inside the verification panel so you can complete testing.
5. Once verified, the backend assigns:
   - Role: `SUPER_ADMIN`
   - Exact account badge: `👑 SUPER ADMIN` / `POM POM GROUP`
   - Full Admin Panel access, protected from suspension, banning, or demotion by any other account.

## 3. Environment Variables

Configure these in your deployment secrets or `.env`:

- `SESSION_SECRET` — strong random secret for signing sessions (falls back to in-memory CSPRNG if unset).
- `PRIMARY_ADMIN_PHONE` — defaults to `01727936180`.
- `SMS_API_KEY` — optional SMS gateway key for live OTP delivery.
- `DATA_DIR` — persistent volume path for database and uploaded proofs (defaults to `./data`).

## 4. Optional Migration to Firebase (Auth + Firestore + Storage)

If you later choose to connect Firebase:

1. Create a Firebase project at `https://console.firebase.google.com`.
2. Enable **Authentication** (Email/Password and Phone Sign-In), **Cloud Firestore**, and **Firebase Storage**.
3. Create **Cloud Functions** for privileged server-side writes:
   - `verifyPrimaryAdminPhone` — checks `request.auth.token.phone_number` against `01727936180` and sets custom claim `{ role: 'SUPER_ADMIN' }`.
   - `reviewDeposit` / `reviewWithdrawal` / `reviewTaskSubmission` — atomic Firestore transactions that update status, wallet balance, and append to `transactions`.
4. Lock `wallets`, `transactions`, `admins`, `admin_logs`, and `app_settings` to server/admin writes only inside `firestore.rules`.

## 5. Building an Android APK

### Option A: Capacitor (Recommended for full native APK)

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "POM POM GROUP" "com.pompomgroup.app" --web-dir=dist
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio, select **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

### Option B: Trusted Web Activity (TWA via Bubblewrap)

```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest https://<YOUR-LIVE-HTTPS-DOMAIN>/manifest.webmanifest
bubblewrap build
```
