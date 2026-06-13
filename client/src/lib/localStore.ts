export interface LocalConversation {
  id: string;
  title: string;
  createdAt: string;
  messages: LocalMessage[];
}

export interface LocalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface LocalFilmScript {
  id: string;
  idea: string;
  content: string;
  createdAt: string;
}

export interface MusicComposition {
  bpm: number;
  key: string;
  scale: "major" | "minor";
  chords: string[];
  drums: {
    kick: number[];
    snare: number[];
    hihat: number[];
    openHat?: number[];
  };
  bassNotes: string[];
  melody?: string[];
  bars: number;
  energy: "low" | "medium" | "high";
}

export interface LocalMusicProject {
  id: string;
  name: string;
  genre: string;
  status: "beat_ready" | "vocal_added" | "mixed";
  composition?: MusicComposition;
  vocalUrl?: string;
  finalMixUrl?: string;
  createdAt: string;
}

function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// --- Chat ---
const CONV_KEY = "wempsy_conversations";

export function getConversations(): LocalConversation[] {
  try {
    return JSON.parse(localStorage.getItem(CONV_KEY) || "[]");
  } catch {
    return [];
  }
}

export function getConversation(id: string): LocalConversation | null {
  return getConversations().find((c) => c.id === id) ?? null;
}

export function createConversation(title: string): LocalConversation {
  const conv: LocalConversation = {
    id: genId(),
    title,
    createdAt: new Date().toISOString(),
    messages: [],
  };
  const all = getConversations();
  localStorage.setItem(CONV_KEY, JSON.stringify([conv, ...all]));
  return conv;
}

export function addMessage(
  convId: string,
  role: "user" | "assistant",
  content: string
): LocalMessage {
  const msg: LocalMessage = {
    id: genId(),
    role,
    content,
    createdAt: new Date().toISOString(),
  };
  const all = getConversations().map((c) => {
    if (c.id !== convId) return c;
    const title =
      c.messages.length === 0 && role === "user"
        ? content.slice(0, 40) + (content.length > 40 ? "…" : "")
        : c.title;
    return { ...c, title, messages: [...c.messages, msg] };
  });
  localStorage.setItem(CONV_KEY, JSON.stringify(all));
  return msg;
}

export function deleteConversation(id: string): void {
  const all = getConversations().filter((c) => c.id !== id);
  localStorage.setItem(CONV_KEY, JSON.stringify(all));
}

// --- Film ---
const FILM_KEY = "wempsy_film_scripts";

export function getFilmScripts(): LocalFilmScript[] {
  try {
    return JSON.parse(localStorage.getItem(FILM_KEY) || "[]");
  } catch {
    return [];
  }
}

export function getFilmScript(id: string): LocalFilmScript | null {
  return getFilmScripts().find((s) => s.id === id) ?? null;
}

export function saveFilmScript(idea: string, content: string): LocalFilmScript {
  const script: LocalFilmScript = {
    id: genId(),
    idea,
    content,
    createdAt: new Date().toISOString(),
  };
  const all = getFilmScripts();
  localStorage.setItem(FILM_KEY, JSON.stringify([script, ...all]));
  return script;
}

export function deleteFilmScript(id: string): void {
  const all = getFilmScripts().filter((s) => s.id !== id);
  localStorage.setItem(FILM_KEY, JSON.stringify(all));
}

// --- Music ---
const MUSIC_KEY = "wempsy_music_projects";

export function getMusicProjects(): LocalMusicProject[] {
  try {
    return JSON.parse(localStorage.getItem(MUSIC_KEY) || "[]");
  } catch {
    return [];
  }
}

export function getMusicProject(id: string): LocalMusicProject | null {
  return getMusicProjects().find((p) => p.id === id) ?? null;
}

export function saveMusicProject(
  data: Omit<LocalMusicProject, "id" | "createdAt">
): LocalMusicProject {
  const project: LocalMusicProject = {
    id: genId(),
    createdAt: new Date().toISOString(),
    ...data,
  };
  const all = getMusicProjects();
  localStorage.setItem(MUSIC_KEY, JSON.stringify([project, ...all]));
  return project;
}

export function updateMusicProject(
  id: string,
  patch: Partial<LocalMusicProject>
): LocalMusicProject | null {
  let updated: LocalMusicProject | null = null;
  const all = getMusicProjects().map((p) => {
    if (p.id !== id) return p;
    updated = { ...p, ...patch };
    return updated;
  });
  localStorage.setItem(MUSIC_KEY, JSON.stringify(all));
  return updated;
}

export function deleteMusicProject(id: string): void {
  const all = getMusicProjects().filter((p) => p.id !== id);
  localStorage.setItem(MUSIC_KEY, JSON.stringify(all));
}

// --- Create: AI-generated tracks ---
const CREATE_MUSIC_KEY = "wempsy_created_tracks";

export interface SongStructure {
  verse1: string[];
  chorus: string[];
  verse2: string[];
  bridge: string[];
}

export interface LocalCreatedTrack {
  id: string;
  prompt: string;
  style: string;
  mood: string;
  title: string;
  description: string;
  genre: string;
  lyrics?: string[];
  songStructure?: SongStructure;
  composition: MusicComposition;
  createdAt: string;
}

export function getCreatedTracks(): LocalCreatedTrack[] {
  try {
    return JSON.parse(localStorage.getItem(CREATE_MUSIC_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveCreatedTrack(
  data: Omit<LocalCreatedTrack, "id" | "createdAt">
): LocalCreatedTrack {
  const track: LocalCreatedTrack = {
    id: genId(),
    createdAt: new Date().toISOString(),
    ...data,
  };
  const all = getCreatedTracks();
  localStorage.setItem(CREATE_MUSIC_KEY, JSON.stringify([track, ...all]));
  return track;
}

export function deleteCreatedTrack(id: string): void {
  const all = getCreatedTracks().filter((t) => t.id !== id);
  localStorage.setItem(CREATE_MUSIC_KEY, JSON.stringify(all));
}

// --- Create: AI video storyboards ---
const CREATE_VIDEO_KEY = "wempsy_video_storyboards";

export interface VideoScene {
  number: number;
  duration: string;
  description: string;
  cameraAngle: string;
  lighting: string;
  visualNotes: string;
}

export interface LocalVideoStoryboard {
  id: string;
  prompt: string;
  style: string;
  title: string;
  duration: string;
  concept: string;
  colorPalette: string[];
  scenes: VideoScene[];
  musicMood: string;
  productionNotes: string;
  createdAt: string;
}

export function getVideoStoryboards(): LocalVideoStoryboard[] {
  try {
    return JSON.parse(localStorage.getItem(CREATE_VIDEO_KEY) || "[]");
  } catch {
    return [];
  }
}

export function saveVideoStoryboard(
  data: Omit<LocalVideoStoryboard, "id" | "createdAt">
): LocalVideoStoryboard {
  const board: LocalVideoStoryboard = {
    id: genId(),
    createdAt: new Date().toISOString(),
    ...data,
  };
  const all = getVideoStoryboards();
  localStorage.setItem(CREATE_VIDEO_KEY, JSON.stringify([board, ...all]));
  return board;
}

export function deleteVideoStoryboard(id: string): void {
  const all = getVideoStoryboards().filter((b) => b.id !== id);
  localStorage.setItem(CREATE_VIDEO_KEY, JSON.stringify(all));
}

export function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
