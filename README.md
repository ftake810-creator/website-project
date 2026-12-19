# POM POM GROUP

Mobile-first **18+ Video Streaming & Community Platform** built with **React 19, Vite, Tailwind CSS v4, TypeScript, and Express**.

Includes streaming discovery, custom HTML5 player, **Multi-Part Video Unlock System** (1–20 parts per video with server-verified access & protected downloads), automatic guest accounts, nested comments with likes/replies/moderation, isolated Adsterra ad placement slots, legal/DMCA takedown workflow, community tools (tasks, wallet ledger, posts, referrals, notifications), PWA support, and a full Admin Dashboard.

> **Content & Compliance Notice:** Strictly restricted to consenting adults (18+). Self-attested entry confirmation alone may not satisfy jurisdiction-specific statutory age verification mandates; operators remain responsible for regional compliance and verifying content rights.

---

## Project Structure

```text
.
├── index.html                    # Entry HTML (meta tags, fonts, theme)
├── package.json                  # Dependencies & Node 22+ scripts
├── render.yaml                   # Free-tier full-stack Render deployment config
├── tsconfig.json                 # TypeScript configuration
├── vite.config.ts                # Vite + Tailwind + PWA + asset copy plugin
├── .env.example                  # Safe placeholder environment variables
├── .gitignore                    # Excludes secrets, data/, uploads, dist/
├── public/
│   └── icon.svg                  # App favicon & PWA icon
├── server.ts                     # Express entry point (API + Vite/static SPA)
├── server/
│   ├── db.ts                     # Atomic persistent JSON DB & migrations
│   ├── security.ts               # Hashing, rate limiting, cookies, sanitization
│   ├── types.ts                  # Shared backend schema types
│   ├── streamRoutes.ts           # Streaming, guest auth, ads, uploads, admin
│   └── multipartRoutes.ts        # Multi-part unlocks, downloads, reward webhooks
└── src/
    ├── main.tsx                  # React root entry point
    ├── App.tsx                   # Mobile-first shell, header, sidebar, routing
    ├── index.css                 # Tailwind v4 design tokens
    ├── assets/images/            # Local emblem & fallback visual assets
    ├── lib/                      # API client, asset map, formatting helpers
    └── components/
        ├── streaming/            # Home, Browse, Player, Unlock Modal, Library, Info
        ├── admin/                # Streaming, Multi-Part, Adsterra & Community Admin
        └── *.tsx                 # Age gate, Profile, Wallet, Tasks, Posts, PWA
```

---

## Prerequisites

- **Node.js `>= 22.18.0`** (runs `server.ts` natively with TypeScript type-stripping)
- **npm**

---

## Local Installation & Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create your local `.env` file (never commit `.env`):**
   ```bash
   cp .env.example .env
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   ```

5. **Run the production server locally:**
   ```bash
   NODE_ENV=production npm start
   ```

---

## Environment Variables

Configure these in your hosting dashboard or local `.env` file (**never commit real values to GitHub**):

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | No | Server port (default `3000`; auto-injected by most hosts) |
| `NODE_ENV` | Prod | Set to `production` to serve built `dist/` static assets |
| `DATA_DIR` | No | Persistent directory for `pompom-db.json` and uploads (default `./data`) |
| `PRIMARY_ADMIN_PHONE` | No | Designated owner phone eligible for `SUPER_ADMIN` after OTP verification |
| `SESSION_SECRET` | Recommended | Secret used for session signing |
| `DOWNLOAD_TOKEN_SECRET` | Recommended | Secret used to sign short-lived protected download URLs |
| `REWARD_WEBHOOK_SECRET` | Optional | HMAC-SHA256 secret for signed callbacks from approved reward providers |
| `SMS_API_KEY` | Optional | SMS gateway API key for delivering real OTP codes |
| `APP_URL` | Optional | Public origin URL of your deployed app |
| `GEMINI_API_KEY` | Optional | Reserved if enabling server-side AI features |

---

## Deployment (Free Full-Stack Hosting)

Because **POM POM GROUP** includes a real Express backend (`server.ts`) with server-side authentication, protected downloads, and persistent storage, **deploy it on a Node.js host** rather than a static-only host.

### Option A: Render (Blueprint Included)
1. Push this repository to GitHub (public or private).
2. In Render, click **New → Blueprint** and select your repository.
3. Render reads `render.yaml` automatically:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check:** `/api/health`
4. Set `PRIMARY_ADMIN_PHONE` and any optional secrets (`REWARD_WEBHOOK_SECRET`, `SMS_API_KEY`) in Render's **Environment** panel.
5. **Storage note:** Free ephemeral disks reset on redeploy/restart. For permanent production user data and uploaded videos, attach a **Render Persistent Disk** mounted at `DATA_DIR` or migrate `server/db.ts` to a hosted database (e.g., PostgreSQL/Supabase/Firebase).

### Option B: Railway / Fly.io
- Use Node `22.18+`
- Build: `npm install && npm run build`
- Start: `NODE_ENV=production npm start`
- Attach a persistent volume at `/app/data` and set `DATA_DIR=/app/data`.

---

## Security Checklist for Public GitHub Repositories

- `.gitignore` excludes `data/`, `*.tmp`, `*.db`, `dev-dist/`, `dist/`, `node_modules/`, and all `.env*` files except `.env.example`.
- No API keys, passwords, tokens, or private keys are hardcoded in source files.
- Protected video playback and download URLs are never exposed to unauthorized clients.
- Third-party Adsterra snippets execute inside isolated sandboxed `<iframe>` elements.
- Admin role elevation requires server-side authentication and OTP verification (never phone number alone).
- Approved reward callbacks (`POST /api/multipart/reward-callback`) require HMAC-SHA256 verification and unique nonces (ordinary Adsterra impressions/clicks/popunders are never treated as rewarded unlocks).
