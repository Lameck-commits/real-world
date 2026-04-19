import type { Express, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { users } from "@shared/schema";
import { eq } from "drizzle-orm";
import { signToken, setAuthCookie, clearAuthCookie, requireAuth } from "./auth";
import { registerSchema, loginSchema } from "@shared/schema";
import { z } from "zod";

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
        return res.status(401).json({ error: "Invalid email or password." });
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

}
