import { db } from "./db";
import { musicProjects, filmScripts, type MusicProject, type InsertMusicProject, type FilmScript, type InsertFilmScript } from "@shared/schema";
import { eq } from "drizzle-orm";

export interface IStorage {
  // Music
  getMusicProjects(): Promise<MusicProject[]>;
  getMusicProject(id: number): Promise<MusicProject | undefined>;
  createMusicProject(project: InsertMusicProject): Promise<MusicProject>;
  updateMusicProject(id: number, updates: Partial<MusicProject>): Promise<MusicProject | undefined>;
  
  // Film
  getFilmScripts(): Promise<FilmScript[]>;
  getFilmScript(id: number): Promise<FilmScript | undefined>;
  createFilmScript(script: InsertFilmScript): Promise<FilmScript>;
}

export class DatabaseStorage implements IStorage {
  async getMusicProjects(): Promise<MusicProject[]> {
    return await db.select().from(musicProjects);
  }

  async getMusicProject(id: number): Promise<MusicProject | undefined> {
    const [project] = await db.select().from(musicProjects).where(eq(musicProjects.id, id));
    return project;
  }

  async createMusicProject(project: InsertMusicProject): Promise<MusicProject> {
    const [created] = await db.insert(musicProjects).values(project).returning();
    return created;
  }

  async updateMusicProject(id: number, updates: Partial<MusicProject>): Promise<MusicProject | undefined> {
    const [updated] = await db.update(musicProjects).set(updates).where(eq(musicProjects.id, id)).returning();
    return updated;
  }

  async getFilmScripts(): Promise<FilmScript[]> {
    return await db.select().from(filmScripts);
  }

  async getFilmScript(id: number): Promise<FilmScript | undefined> {
    const [script] = await db.select().from(filmScripts).where(eq(filmScripts.id, id));
    return script;
  }

  async createFilmScript(script: InsertFilmScript): Promise<FilmScript> {
    const [created] = await db.insert(filmScripts).values(script).returning();
    return created;
  }
}

export const storage = new DatabaseStorage();
