# QC POS — Quantum Point of Sale

Modern offline-first cloud & local Point of Sale (POS) system built with **Next.js 16 (App Router + Turbopack)**, **React 19**, **Tailwind CSS v4**, **Zustand**, and **Supabase / MySQL**.

---

## Project Architecture & Routing Map

- **Public Routes (Accessible without login)**:
  - `/` — Seamlessly serves the existing branded landing page (`public/landing.html`) with Sign In and Get Started CTAs.
  - `/login` — Canonical unified Sign In and Sign Up portal with instant tab toggling and `/login?mode=signup` query support.
  - `/forgot-password` — Password reset request portal via time-limited secure email token.
  - `/reset-password` — Password reset form with single-use token verification.
  - `/verify-email` — Signed email confirmation callback page.
  - `/demo` — Interactive POS demonstration environment.

- **Protected Routes (Require authentication & RBAC)**:
  - `/dashboard` — Main post-login overview for store owner and manager.
  - `/pos` — Point of Sale terminal (default landing page for cashiers).
  - `/sales`, `/products`, `/inventory`, `/customers`, `/suppliers`, `/purchases`, `/expenses`, `/reports` — Store management tools.
  - `/users`, `/roles`, `/branches`, `/settings` — Owner/Admin restricted configurations.

- **Automatic Canonical Redirects (`next.config.ts`)**:
  - `/signin`, `/sign-in`, `/auth/login` &rarr; `/login`
  - `/signup`, `/register` &rarr; `/login?mode=signup`

- **Authentication & Security Flow**:
  - Unauthenticated visitor on `/` &rarr; Sees landing page (`/`).
  - Unauthenticated visitor on protected route (e.g. `/sales`) &rarr; Redirects to `/login?next=%2Fsales` with strict open-redirect sanitization.
  - Unauthenticated visitor calling private API (e.g. `/api/users`) &rarr; Receives `401 Unauthorized` JSON.
  - Authenticated user visiting `/` or `/login` &rarr; Redirects to `/dashboard` (or `/pos` for cashier role).
  - User logging out &rarr; Destroys session cookies and lands on the landing page (`/`).
  - Non-existent route (e.g. `/unknown-url`) &rarr; Branded custom `not-found.tsx` with "Go to Home" and "Sign In" buttons.

---

## Running Locally on Windows (Command Prompt `cmd.exe`)

Follow these exact steps in **Windows Command Prompt (`cmd.exe`)**:

### 1. Install Node.js
Install **Node.js v20 LTS or newer** (v20+ / v24+ supported) from [https://nodejs.org](https://nodejs.org), then verify in Command Prompt:

```cmd
node -v
npm -v
```

### 2. Clone the Repository & Enter the Project Folder
If not already in `C:\xampp\htdocs\QC-pos`:

```cmd
cd C:\xampp\htdocs
git clone https://github.com/gackstonew-lgtm/QC-pos.git
cd C:\xampp\htdocs\QC-pos
```

### 3. Install Dependencies
```cmd
npm install
```

### 4. Configure Environment Variables (`.env`)
Copy `.env.example` to `.env`:

```cmd
copy .env.example .env
```

> **Note:** A pre-configured local `.env` with `http://localhost:3000` URLs and local database defaults is already set up in `C:\xampp\htdocs\QC-pos\.env`.

### 5. Start XAMPP MySQL
1. Open **XAMPP Control Panel** (`C:\xampp\xampp-control.exe`).
2. Click **Start** next to **MySQL** and wait until port `3306` turns green.
   *(Or run `C:\xampp\mysql_start.bat` from Command Prompt).*

### 6. Set Up & Seed the Database
Run the database setup and seed script to create the `qc_pos` tables and default admin/owner account:

```cmd
npm run db:setup
```

### 7. Start the Local Development Server
```cmd
npm run dev
```

---

## Local URL & Default Login Credentials

- **Local App URL**: [http://localhost:3000](http://localhost:3000)
- **Sign In Page**: [http://localhost:3000/login](http://localhost:3000/login)
- **Sign Up (Create Store) Page**: [http://localhost:3000/signup](http://localhost:3000/signup)

### Default Admin / Owner Login
| Field | Value |
| :--- | :--- |
| **Email** | `owner@pos.quantumcode.co.ke` |
| **Username** | `owner` |
| **Password** | `ChangeMe@123!` |
| **Role** | `owner` (Full access to Dashboard, POS, Products, Reports, Users, Settings) |

---

## Available NPM Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Next.js development server on `http://localhost:3000` (Service Worker caching disabled for instant hot-reload) |
| `npm run db:setup` | Verifies XAMPP MySQL (`127.0.0.1:3306` / `qc_pos`) and Supabase connectivity, creates tables, and seeds the default owner account |
| `npm run db:seed` | Seeds the default owner account (`owner@pos.quantumcode.co.ke`) in Supabase |
| `npm run build` | Builds the production application |
| `npm run start` | Starts the production server on `http://localhost:3000` |
| `npm run lint` | Runs ESLint checks |
