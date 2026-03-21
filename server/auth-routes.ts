import type { Express, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";
import { signToken, setAuthCookie, clearAuthCookie, requireAuth } from "./auth";
import { registerSchema, loginSchema } from "@shared/schema";
import { z } from "zod";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

function getGoogleCallbackUrl(req: Request): string {
  const proto = req.headers["x-forwarded-proto"] || req.protocol;
  const host = req.headers.host;
  return `${proto}://${host}/api/auth/google/callback`;
}

export function registerAuthRoutes(app: Express): void {

  // GET /api/auth/me — return current user from cookie
  app.get("/api/auth/me", requireAuth, (req: Request, res: Response) => {
    const user = (req as any).user;
    res.json({ id: user.userId, email: user.email, fullName: user.fullName });
  });

  // POST /api/auth/register
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const data = registerSchema.parse(req.body);

      const existing = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }

      const passwordHash = await bcrypt.hash(data.password, 12);

      const [user] = await db.insert(users).values({
        fullName: data.fullName,
        email: data.email,
        passwordHash,
        provider: "local",
      }).returning();

      const token = signToken({ userId: user.id, email: user.email, fullName: user.fullName });
      setAuthCookie(res, token);

      res.status(201).json({ id: user.id, email: user.email, fullName: user.fullName });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: err.errors[0].message });
      }
      console.error("Register error:", err);
      res.status(500).json({ error: "Registration failed. Please try again." });
    }
  });

  // POST /api/auth/login
  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const data = loginSchema.parse(req.body);

      const [user] = await db.select().from(users).where(eq(users.email, data.email)).limit(1);
      if (!user) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      if (user.provider !== "local" || !user.passwordHash) {
        return res.status(401).json({ error: "This account uses Google sign-in. Please use 'Continue with Google'." });
      }

      const valid = await bcrypt.compare(data.password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      const token = signToken({ userId: user.id, email: user.email, fullName: user.fullName });
      setAuthCookie(res, token);

      res.json({ id: user.id, email: user.email, fullName: user.fullName });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: err.errors[0].message });
      }
      console.error("Login error:", err);
      res.status(500).json({ error: "Login failed. Please try again." });
    }
  });

  // POST /api/auth/logout
  app.post("/api/auth/logout", (req: Request, res: Response) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  // GET /api/auth/google — start Google OAuth flow
  app.get("/api/auth/google", (req: Request, res: Response) => {
    if (!GOOGLE_CLIENT_ID) {
      return res.status(501).json({ error: "Google OAuth is not configured." });
    }

    const callbackUrl = getGoogleCallbackUrl(req);
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: callbackUrl,
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "select_account",
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  // GET /api/auth/google/callback — handle Google OAuth callback
  app.get("/api/auth/google/callback", async (req: Request, res: Response) => {
    const { code, error } = req.query as { code?: string; error?: string };

    if (error || !code) {
      return res.redirect("/?auth_error=google_denied");
    }

    try {
      const callbackUrl = getGoogleCallbackUrl(req);

      // Exchange code for tokens
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID!,
          client_secret: GOOGLE_CLIENT_SECRET!,
          redirect_uri: callbackUrl,
          grant_type: "authorization_code",
        }),
      });

      const tokenData = await tokenRes.json() as any;
      if (!tokenData.access_token) {
        return res.redirect("/?auth_error=google_token");
      }

      // Get user info from Google
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const googleUser = await userInfoRes.json() as { sub: string; email: string; name: string };

      // Find or create user
      let [user] = await db.select().from(users).where(eq(users.googleId, googleUser.sub)).limit(1);

      if (!user) {
        // Check if email exists (merge account)
        const [existing] = await db.select().from(users).where(eq(users.email, googleUser.email)).limit(1);
        if (existing) {
          // Update existing account with googleId
          [user] = await db.update(users)
            .set({ googleId: googleUser.sub, provider: "google" })
            .where(eq(users.id, existing.id))
            .returning();
        } else {
          [user] = await db.insert(users).values({
            fullName: googleUser.name,
            email: googleUser.email,
            googleId: googleUser.sub,
            provider: "google",
          }).returning();
        }
      }

      const token = signToken({ userId: user.id, email: user.email, fullName: user.fullName });
      setAuthCookie(res, token);
      res.redirect("/chat");
    } catch (err) {
      console.error("Google OAuth error:", err);
      res.redirect("/?auth_error=google_failed");
    }
  });
}
