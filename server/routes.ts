import type { Express } from "express";
import { type Server } from "http";
import express from "express";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { registerChatRoutes } from "./replit_integrations/chat";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";

const upload = multer({ dest: "uploads/" });

// Instantiate Gemini client for film and music generative tasks
const ai = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // General Mode: Chat routes
  registerChatRoutes(app);

  // Music routes
  app.get(api.music.list.path, async (req, res) => {
    const projects = await storage.getMusicProjects();
    res.json(projects);
  });

  app.post(api.music.create.path, async (req, res) => {
    try {
      const input = api.music.create.input.parse(req.body);
      
      // We simulate beat generation by setting a mock beat URL.
      // In a real app we would use an audio model via an API here.
      const project = await storage.createMusicProject({
        name: input.name,
        genre: input.genre,
        status: "beat_ready",
        beatUrl: "/mock_beat.mp3" 
      });

      res.status(201).json(project);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.music.get.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });
    res.json(project);
  });

  app.post(api.music.uploadVocal.path, upload.single("vocal"), async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });

    const file = req.file;
    if (!file) {
      return res.status(400).json({ message: "No vocal file uploaded" });
    }

    const vocalUrl = `/uploads/${file.filename}`;
    const updated = await storage.updateMusicProject(id, {
      status: "vocal_added",
      vocalUrl
    });

    res.json(updated);
  });

  app.post(api.music.mix.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const project = await storage.getMusicProject(id);
    if (!project) return res.status(404).json({ message: "Not found" });

    // Mock mixing: set finalMixUrl to vocalUrl for simplicity
    const updated = await storage.updateMusicProject(id, {
      status: "mixed",
      finalMixUrl: project.vocalUrl || "/mock_mix.mp3"
    });

    res.json(updated);
  });

  // Film routes
  app.get(api.film.list.path, async (req, res) => {
    const scripts = await storage.getFilmScripts();
    res.json(scripts);
  });

  app.post(api.film.create.path, async (req, res) => {
    try {
      const input = api.film.create.input.parse(req.body);
      
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Generate a short film script and shot list based on this idea:\n\n${input.idea}`
      });

      const content = response.text || "No script generated.";

      const script = await storage.createFilmScript({
        idea: input.idea,
        content
      });

      res.status(201).json(script);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.get(api.film.get.path, async (req, res) => {
    const id = parseInt(req.params.id);
    const script = await storage.getFilmScript(id);
    if (!script) return res.status(404).json({ message: "Not found" });
    res.json(script);
  });

  // Serve the uploads directory
  app.use('/uploads', express.static('uploads'));

  return httpServer;
}
