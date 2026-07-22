import { db } from "./db";
import {
  users,
  userCredits,
  transactions,
  type User,
  type InsertUser,
  musicProjects,
  filmScripts,
  type MusicProject,
  type InsertMusicProject,
  type FilmScript,
  type InsertFilmScript,
} from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  // Auth / Users
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserById(id: number): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Music
  getMusicProjects(): Promise<MusicProject[]>;
  getMusicProject(id: number): Promise<MusicProject | undefined>;
  createMusicProject(project: InsertMusicProject): Promise<MusicProject>;
  updateMusicProject(id: number, updates: Partial<MusicProject>): Promise<MusicProject | undefined>;

  // Film
  getFilmScripts(): Promise<FilmScript[]>;
  getFilmScript(id: number): Promise<FilmScript | undefined>;
  createFilmScript(script: InsertFilmScript): Promise<FilmScript>;

  // Billing
  getUserCredits(userId: number): Promise<number>;
  addCredits(userId: number, credits: number, meta?: any, amount?: number): Promise<{ credits: number; transaction: any }>;
  deductCredits(userId: number, credits: number, reason?: string): Promise<{ credits: number; transaction: any }>;
  getUserTransactions(userId: number): Promise<any[]>;
  restorePurchases(userId: number, purchases: Array<any>): Promise<{ credits: number; added: number }>;
}

export class DatabaseStorage implements IStorage {
  async getUserByEmail(email: string): Promise<User | undefined> {
    if (!db) throw new Error("Database is not configured.");
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return user;
  }

  async getUserById(id: number): Promise<User | undefined> {
    if (!db) throw new Error("Database is not configured.");
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    if (!db) throw new Error("Database is not configured.");
    const [created] = await db.insert(users).values(user).returning();
    return created;
  }

  async getMusicProjects(): Promise<MusicProject[]> {
    if (!db) throw new Error("Database is not configured.");
    return await db.select().from(musicProjects);
  }

  async getMusicProject(id: number): Promise<MusicProject | undefined> {
    if (!db) throw new Error("Database is not configured.");
    const [project] = await db.select().from(musicProjects).where(eq(musicProjects.id, id));
    return project;
  }

  async createMusicProject(project: InsertMusicProject): Promise<MusicProject> {
    if (!db) throw new Error("Database is not configured.");
    const [created] = await db.insert(musicProjects).values(project).returning();
    return created;
  }

  async updateMusicProject(id: number, updates: Partial<MusicProject>): Promise<MusicProject | undefined> {
    if (!db) throw new Error("Database is not configured.");
    const [updated] = await db.update(musicProjects).set(updates).where(eq(musicProjects.id, id)).returning();
    return updated;
  }

  async getFilmScripts(): Promise<FilmScript[]> {
    if (!db) throw new Error("Database is not configured.");
    return await db.select().from(filmScripts);
  }

  async getFilmScript(id: number): Promise<FilmScript | undefined> {
    if (!db) throw new Error("Database is not configured.");
    const [script] = await db.select().from(filmScripts).where(eq(filmScripts.id, id));
    return script;
  }

  async createFilmScript(script: InsertFilmScript): Promise<FilmScript> {
    if (!db) throw new Error("Database is not configured.");
    const [created] = await db.insert(filmScripts).values(script).returning();
    return created;
  }

  // Billing implementations
  async getUserCredits(userId: number): Promise<number> {
    const [row] = await db.select().from(userCredits).where(eq(userCredits.userId, userId)).limit(1);
    return row ? Number(row.credits) : 0;
  }

  async addCredits(userId: number, credits: number, meta?: any, amount?: number) {
    // Upsert userCredits
    const existing = await db.select().from(userCredits).where(eq(userCredits.userId, userId)).limit(1);
    if (existing && existing.length > 0) {
      const next = Number(existing[0].credits) + Number(credits);
      await db.update(userCredits).set({ credits: next }).where(eq(userCredits.userId, userId));
    } else {
      await db.insert(userCredits).values({ userId, credits: Number(credits) });
    }

    const tx = await db.insert(transactions).values({ userId, type: "purchase", amount: Number(amount || 0), credits: Number(credits), meta: JSON.stringify(meta || {}) }).returning();
    const current = await this.getUserCredits(userId);
    return { credits: current, transaction: tx[0] };
  }

  async deductCredits(userId: number, credits: number, reason?: string) {
    const current = await this.getUserCredits(userId);
    if (current < credits) throw new Error("Insufficient credits");
    const next = current - credits;
    await db.update(userCredits).set({ credits: next }).where(eq(userCredits.userId, userId));
    const tx = await db.insert(transactions).values({ userId, type: "deduction", amount: 0, credits: -Number(credits), meta: JSON.stringify({ reason }) }).returning();
    return { credits: next, transaction: tx[0] };
  }

  async getUserTransactions(userId: number) {
    return await db.select().from(transactions).where(eq(transactions.userId, userId)).orderBy(transactions.createdAt, "desc");
  }

  async restorePurchases(userId: number, purchases: Array<any>) {
    if (!Array.isArray(purchases) || purchases.length === 0) {
      return { credits: await this.getUserCredits(userId), added: 0 };
    }
    let added = 0;
    const existingTxs = await this.getUserTransactions(userId);
    for (const p of purchases) {
      const already = existingTxs.some((t) => t.meta && JSON.parse(t.meta || "{}").purchaseId === p.id);
      if (already) continue;
      const credits = Number(p.credits || 0);
      await this.addCredits(userId, credits, { purchaseId: p.id, productId: p.productId }, Number(p.amount || 0));
      added += credits;
    }
    return { credits: await this.getUserCredits(userId), added };
  }
}

export class MemoryStorage implements IStorage {
  private userId = 1;
  private projectId = 1;
  private scriptId = 1;
  private users: User[] = [];
  private musicProjects: MusicProject[] = [];
  private filmScripts: FilmScript[] = [];
  private creditsMap: Map<number, number> = new Map();
  private txMap: Map<number, any[]> = new Map();

  async getUserByEmail(email: string): Promise<User | undefined> {
    return this.users.find((user) => user.email === email);
  }

  async getUserById(id: number): Promise<User | undefined> {
    return this.users.find((user) => user.id === id);
  }

  async createUser(user: InsertUser): Promise<User> {
    const created: User = {
      id: this.userId++,
      fullName: user.fullName,
      email: user.email,
      passwordHash: user.passwordHash || null,
      googleId: user.googleId || null,
      provider: user.provider || "local",
      createdAt: new Date(),
    } as User;
    this.users.push(created);
    return created;
  }

  async getMusicProjects(): Promise<MusicProject[]> {
    return [...this.musicProjects];
  }

  async getMusicProject(id: number): Promise<MusicProject | undefined> {
    return this.musicProjects.find((project) => project.id === id);
  }

  async createMusicProject(project: InsertMusicProject): Promise<MusicProject> {
    const created: MusicProject = {
      id: this.projectId++,
      name: project.name,
      genre: project.genre || null,
      status: project.status || "draft",
      beatUrl: project.beatUrl || null,
      vocalUrl: project.vocalUrl || null,
      finalMixUrl: project.finalMixUrl || null,
      createdAt: new Date(),
    } as MusicProject;
    this.musicProjects.push(created);
    return created;
  }

  async updateMusicProject(id: number, updates: Partial<MusicProject>): Promise<MusicProject | undefined> {
    const project = await this.getMusicProject(id);
    if (!project) return undefined;
    Object.assign(project, updates);
    return project;
  }

  async getFilmScripts(): Promise<FilmScript[]> {
    return [...this.filmScripts];
  }

  async getFilmScript(id: number): Promise<FilmScript | undefined> {
    return this.filmScripts.find((script) => script.id === id);
  }

  async createFilmScript(script: InsertFilmScript): Promise<FilmScript> {
    const created: FilmScript = {
      id: this.scriptId++,
      idea: script.idea,
      content: script.content || null,
      createdAt: new Date(),
    } as FilmScript;
    this.filmScripts.push(created);
    return created;
  }

  // Billing (memory)
  async getUserCredits(userId: number): Promise<number> {
    return this.creditsMap.get(userId) || 0;
  }

  async addCredits(userId: number, credits: number, meta?: any, amount?: number) {
    const prev = this.creditsMap.get(userId) || 0;
    const next = prev + Number(credits || 0);
    this.creditsMap.set(userId, next);
    const tx = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, type: 'purchase', amount: Number(amount || 0), credits: Number(credits), meta, createdAt: new Date().toISOString() };
    const arr = this.txMap.get(userId) || [];
    arr.unshift(tx);
    this.txMap.set(userId, arr);
    return { credits: next, transaction: tx };
  }

  async deductCredits(userId: number, credits: number, reason?: string) {
    const prev = this.creditsMap.get(userId) || 0;
    if (prev < credits) throw new Error('Insufficient credits');
    const next = prev - Number(credits);
    this.creditsMap.set(userId, next);
    const tx = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, type: 'deduction', amount: 0, credits: -Number(credits), meta: { reason }, createdAt: new Date().toISOString() };
    const arr = this.txMap.get(userId) || [];
    arr.unshift(tx);
    this.txMap.set(userId, arr);
    return { credits: next, transaction: tx };
  }

  async getUserTransactions(userId: number) {
    return this.txMap.get(userId) || [];
  }

  async restorePurchases(userId: number, purchases: Array<any>) {
    if (!Array.isArray(purchases) || purchases.length === 0) {
      return { credits: this.creditsMap.get(userId) || 0, added: 0 };
    }
    let added = 0;
    const existing = this.txMap.get(userId) || [];
    for (const p of purchases) {
      const already = existing.some((t) => t.meta?.purchaseId === p.id);
      if (already) continue;
      const credits = Number(p.credits || 0);
      await this.addCredits(userId, credits, { purchaseId: p.id, productId: p.productId }, Number(p.amount || 0));
      added += credits;
    }
    return { credits: this.creditsMap.get(userId) || 0, added };
  }
}

export const storage: IStorage = process.env.DATABASE_URL ? new DatabaseStorage() : new MemoryStorage();
