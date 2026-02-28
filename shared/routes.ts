import { z } from "zod";
import { insertMusicProjectSchema, insertFilmScriptSchema, musicProjects, filmScripts, conversations, messages } from "./schema";

export const errorSchemas = {
  validation: z.object({ message: z.string(), field: z.string().optional() }),
  notFound: z.object({ message: z.string() }),
  internal: z.object({ message: z.string() }),
};

export const api = {
  chat: {
    list: {
      method: "GET" as const,
      path: "/api/conversations",
      responses: {
        200: z.array(z.custom<typeof conversations.$inferSelect>()),
      }
    },
    create: {
      method: "POST" as const,
      path: "/api/conversations",
      input: z.object({ title: z.string().optional() }),
      responses: {
        201: z.custom<typeof conversations.$inferSelect>(),
      }
    },
    get: {
      method: "GET" as const,
      path: "/api/conversations/:id",
      responses: {
        200: z.custom<typeof conversations.$inferSelect & { messages: typeof messages.$inferSelect[] }>(),
        404: errorSchemas.notFound,
      }
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/conversations/:id",
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      }
    },
    sendMessage: {
      method: "POST" as const,
      path: "/api/conversations/:id/messages",
      input: z.object({ content: z.string() }),
      responses: {
        // Handled as SSE stream, but we type it generally
        200: z.any(),
      }
    }
  },
  music: {
    list: {
      method: "GET" as const,
      path: "/api/music",
      responses: {
        200: z.array(z.custom<typeof musicProjects.$inferSelect>()),
      }
    },
    create: {
      method: "POST" as const,
      path: "/api/music",
      input: z.object({ name: z.string(), genre: z.string() }),
      responses: {
        201: z.custom<typeof musicProjects.$inferSelect>(),
      }
    },
    get: {
      method: "GET" as const,
      path: "/api/music/:id",
      responses: {
        200: z.custom<typeof musicProjects.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    },
    uploadVocal: {
      method: "POST" as const,
      path: "/api/music/:id/vocals",
      // input is FormData (multipart/form-data)
      responses: {
        200: z.custom<typeof musicProjects.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    },
    mix: {
      method: "POST" as const,
      path: "/api/music/:id/mix",
      responses: {
        200: z.custom<typeof musicProjects.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    }
  },
  film: {
    list: {
      method: "GET" as const,
      path: "/api/film",
      responses: {
        200: z.array(z.custom<typeof filmScripts.$inferSelect>()),
      }
    },
    create: {
      method: "POST" as const,
      path: "/api/film",
      input: z.object({ idea: z.string() }),
      responses: {
        201: z.custom<typeof filmScripts.$inferSelect>(),
      }
    },
    get: {
      method: "GET" as const,
      path: "/api/film/:id",
      responses: {
        200: z.custom<typeof filmScripts.$inferSelect>(),
        404: errorSchemas.notFound,
      }
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
