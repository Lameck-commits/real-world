# Wempsy AI

A multi-mode creative AI platform powered by Google Gemini.

## Architecture

**Frontend:** React + Vite + TypeScript  
**Backend:** Express.js + TypeScript  
**Database:** PostgreSQL (Drizzle ORM)  
**Auth:** JWT in httpOnly cookies + bcrypt password hashing  
**AI:** Google Gemini 2.5 Flash via Replit AI Integrations  

## Modes

1. **General AI** (`/chat`) — Streaming chat with conversation history (localStorage)
2. **Film Studio** (`/film`) — AI script + shot list generation (localStorage)
3. **Music Lab** (`/music`) — Multi-step beat + vocal production workflow (localStorage)

## Authentication

- Email/password registration and login with bcrypt hashing
- JWT tokens stored in httpOnly cookies (7 day expiry)
- Google OAuth via manual redirect flow (requires `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`)
- Apple OAuth placeholder (UI button, not yet functional)
- Session persists across page refreshes
- Protected routes redirect to `/auth` if not logged in
- User info + logout button shown in sidebar

## Data Storage Strategy

- **User accounts** → PostgreSQL (via Drizzle ORM)
- **Chat conversations & messages** → Browser localStorage (per-device, private)
- **Film scripts** → Browser localStorage
- **Music projects** → Browser localStorage (vocals stored as base64)

## Key Files

- `shared/schema.ts` — Database schema + Zod validation schemas
- `server/auth.ts` — JWT helpers and `requireAuth` middleware
- `server/auth-routes.ts` — Auth API routes (register, login, logout, me, Google OAuth)
- `server/routes.ts` — Main API routes (AI streaming endpoints)
- `client/src/contexts/AuthContext.tsx` — Auth state context
- `client/src/pages/auth.tsx` — Login + Signup page
- `client/src/components/layout/SidebarLayout.tsx` — Main layout with sidebar
- `client/src/lib/localStore.ts` — localStorage CRUD utilities

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned)
- `SESSION_SECRET` — JWT signing secret
- `AI_INTEGRATIONS_GEMINI_API_KEY` — Gemini API key (auto via Replit integration)
- `AI_INTEGRATIONS_GEMINI_BASE_URL` — Gemini base URL (auto via Replit integration)
- `GOOGLE_CLIENT_ID` — Google OAuth client ID (optional, enables Google sign-in)
- `GOOGLE_CLIENT_SECRET` — Google OAuth client secret (optional)

## Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Create OAuth 2.0 credentials
3. Add authorized redirect URI: `https://<your-domain>/api/auth/google/callback`
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as Replit secrets
