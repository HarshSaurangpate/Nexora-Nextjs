<<<<<<< HEAD
# EduSphere AI — Unified Next.js Full-Stack LMS + PWA

EduSphere AI is a full-stack Learning Management System migrated from React/Vite + Express.js into one unified **Next.js App Router + TypeScript + MySQL + Progressive Web Application (PWA)**.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, Route Handlers, Edge Middleware)
- **UI & Styling:** React 19, Tailwind CSS v4, DaisyUI v5, Lucide React, Recharts, React Markdown, React Toastify
- **Database:** MySQL 8.x (`mysql2/promise` connection pool + parameterized SQL + transactions)
- **Authentication & Security:** `jsonwebtoken`, `jose`, `bcryptjs`, HTTP-only cookies, CSRF origin validation, sliding-window rate limiting, Zod validation, path-safe authenticated file serving
- **Email & AI:** Nodemailer SMTP OTP verification; Gemini / OpenAI / local fallback AI tutor with SSE streaming
- **PWA:** Web App Manifest (`public/manifest.json`), Custom Service Worker (`public/sw.js`), Offline fallback (`/offline`), cross-platform install prompt & iOS Safari guidance

---

## Setup & Local Development

### 1. Database

Use your existing `edusphere` MySQL database. If setting up a fresh instance, run the reference scripts in `database/`:

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
mysql -u root -p < database/pgcp_mc_syllabus.sql
```

### 2. Environment Variables

Copy `.env.example` to `.env` and populate your MySQL credentials, `JWT_SECRET`, `APP_URL`, `GEMINI_API_KEY`, and SMTP credentials:

```bash
cp .env.example .env
```

Never commit `.env` or expose private keys with `NEXT_PUBLIC_`.

### 3. Install & Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 4. Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

---

## Production Deployment Checklist

- Host on a Node.js-capable platform with persistent MySQL connectivity and disk storage for `uploads/` (or object storage).
- Set `NODE_ENV=production`, `APP_URL=https://your-domain.com`, and a strong random `JWT_SECRET` (minimum 16+ characters, 32+ recommended).
- Serve over **HTTPS** so `Secure` HTTP-only cookies and PWA Service Worker installation work across all browsers and mobile platforms.
=======
# EduSphere-Nextjs
>>>>>>> af618bfed780851e37a413996036b111a4f6f9a1
