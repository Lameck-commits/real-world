import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// --- Users / Auth ---
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  googleId: text("google_id").unique(),
  provider: text("provider").notNull().default("local"), // local | google
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export const registerSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

// --- Chat / General Mode ---
export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertConversationSchema = createInsertSchema(conversations).omit({
  id: true,
  createdAt: true,
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
});

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

// --- Music Mode ---
export const musicProjects = pgTable("music_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  genre: text("genre"),
  status: text("status").notNull().default("draft"), // draft, beat_ready, vocal_added, mixed
  beatUrl: text("beat_url"),
  vocalUrl: text("vocal_url"),
  finalMixUrl: text("final_mix_url"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMusicProjectSchema = createInsertSchema(musicProjects).omit({ id: true, createdAt: true });
export type MusicProject = typeof musicProjects.$inferSelect;
export type InsertMusicProject = z.infer<typeof insertMusicProjectSchema>;

// --- Film Mode ---
export const filmScripts = pgTable("film_scripts", {
  id: serial("id").primaryKey(),
  idea: text("idea").notNull(),
  content: text("content"), // AI generated script + shot list
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertFilmScriptSchema = createInsertSchema(filmScripts).omit({ id: true, createdAt: true });
export type FilmScript = typeof filmScripts.$inferSelect;
export type InsertFilmScript = z.infer<typeof insertFilmScriptSchema>;
