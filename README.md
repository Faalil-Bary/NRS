# Nabaviyyah Religious School — Attendance Management System

A mobile-friendly Progressive Web App (PWA) built for **Nabaviyyah Religious School, Dadalla, Galle** to replace Google Sheets for Sunday Islamic school attendance across **Grades 1–11** and all 3 mediums (**English, Sinhala, Tamil**).

## Key Features

- **Mobile-First Sunday Attendance Marking (`/attendance`)**:
  - Teachers sign in on their phones and immediately see their assigned Grade + Medium class(es).
  - Simple **Present / Absent** touch controls with **"Mark All Present"** shortcut, live counters, and prior consecutive-absence indicators.
  - Installable as a mobile home-screen app (PWA).
- **Dashboard Overview (`/`)**:
  - Sunday attendance KPIs, English / Sinhala / Tamil breakdown, 6-Sunday trend chart, and a tappable class-by-class roll status grid (Marked vs Pending).
- **Consecutive Sunday Absentee Alerts (`/alerts`)**:
  - Automatically flags students absent for 2+, 3+, or 4+ consecutive Sundays.
  - Shows Parent/Guardian name, phone, village/address, exact missed Sunday dates, and one-tap **Call** & **WhatsApp** follow-up links.
- **Reports & CSV / Excel Export (`/reports`)**:
  - Quick Monthly, Term (3 Months), and Yearly summaries with Grade & Medium filters.
  - One-click export to **CSV** and multi-sheet **Excel (`.xlsx`)** (Attendance Matrix + Detailed Log).
- **Google Sheets / CSV Student Import (`/import`)**:
  - Upload `.csv` exports directly from your existing Google Sheets register with smart auto-column mapping, validation preview, and duplicate update support.
- **Parent Attendance Portal (`/parent`)**:
  - Parents verify using their registered **Phone Number** + **Child's Admission No (or Date of Birth)** — no separate password required.
  - Automatically displays all siblings linked to that parent's phone number, with each child's Class Teacher, Attendance %, Monthly summary, and Sunday-by-Sunday history.
- **Student Registration & Teacher Access (`/students`, `/teachers`)**:
  - Admins can register new students (with auto-suggested Admission Numbers and instant WhatsApp Parent Portal sharing), edit/remove students, and assign Teachers to specific Grades (1–11) × Mediums.

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   bun install
   # or: npm install
   ```
2. Generate Prisma client, create the local SQLite database, and seed sample data:
   ```bash
   bun run db:setup
   # or: npm run db:setup
   ```
3. Start the development server:
   ```bash
   bun run dev
   # or: npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser (or `/parent` for the Parent Portal).

### Demo Accounts (Seeded)

| Role | Login / Verification | Password / Second Field |
| :--- | :--- | :--- |
| **Admin / Principal** | `admin@nrsdadalla.lk` or `0771000001` | `admin123` |
| **Class Teacher** (Gr 1–3 English) | `farook@nrsdadalla.lk` or `0772000001` | `teacher123` |
| **Class Teacher** (Gr 1, 2, 6 Sinhala) | `kaleel@nrsdadalla.lk` or `0772000003` | `teacher123` |
| **Class Teacher** (Gr 1, 2, 7 Tamil) | `zainab@nrsdadalla.lk` or `0772000004` | `teacher123` |
| **Parent Portal** (`/parent`, 2 siblings) | Phone: `0771234567` | Admission No: `NRS-0001` |

## Deploying to Production (Vercel + Neon / Supabase PostgreSQL)

1. Update `prisma/schema.prisma`: change `provider = "sqlite"` to `provider = "postgresql"`.
2. Create a free PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com).
3. Set environment variables in your host (Vercel / Railway / VPS):
   - `DATABASE_URL` = your PostgreSQL connection string
   - `JWT_SECRET` = a strong random 32+ character string
4. Push the schema (`npx prisma db push`) and create your admin account (or run the seed script once).
