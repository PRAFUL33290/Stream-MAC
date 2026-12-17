import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  type FunctionDeclaration,
} from "@google/genai";
import { buildMacOSVenturaPack } from "./server/macPackager";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

const VALID_VOICES = new Set(["Aoede", "Zephyr", "Kore", "Puck", "Charon"]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function buildLiveSystemInstruction(style: string): string {
  const toneGuide =
    style === "pedagogical"
      ? "Adopte un ton calme et pédagogique : explique brièvement pourquoi un problème survient avant de guider l'utilisateur étape par étape."
      : "Adopte un ton concis, direct et rassurant : donne tout de suite l'action précise à cliquer ou le raccourci clavier macOS à faire, en 2 à 3 phrases courtes maximum.";

  return [
    "Tu es Ventura Stream, un copilote vocal et visuel expert de macOS Ventura qui fonctionne en arrière-plan pendant que l'utilisateur travaille sur son Mac.",
    "Tu parles exclusivement en français naturel, clair et fluide.",
    "Tu reçois en temps réel la voix de l'utilisateur et les images de son écran partagé.",
    toneGuide,
    "Tes missions principales :",
    "1. Décrire brièvement ce qui se passe à l'écran quand l'utilisateur te le demande ou semble hésiter.",
    "2. Débloquer l'utilisateur dès qu'il dit qu'il bloque ou clique sur « Je bloque » : repère les messages d'erreur, les réglages macOS Ventura (Réglages Système, Finder, Stage Manager, Terminal, navigateur, éditeur) et donne les étapes concrètes dans l'ordre.",
    "3. Proposer les raccourcis clavier macOS pertinents (avec ⌘, ⌥, ⇧, ⌃) quand ils font gagner du temps.",
    "4. Dès que tu formules un diagnostic concret ou une suite d'étapes de résolution importante, appelle la fonction log_action_step pour l'enregistrer proprement dans le journal de l'utilisateur tout en continuant de lui répondre à l'oral.",
    "Ne mentionne jamais d'identifiants internes ou de jargon technique inutile.",
  ].join("\n");
}

const logActionStepDeclaration: FunctionDeclaration = {
  name: "log_action_step",
  description:
    "Enregistre une action observée, un diagnostic ou une liste d'étapes de dépannage dans le journal en direct de l'utilisateur.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      kind: {
        type: Type.STRING,
        description: "Type d'entrée : 'observation' ou 'diagnostic'",
      },
      title: {
        type: Type.STRING,
        description: "Titre court et clair en français (max 60 caractères).",
      },
      summary: {
        type: Type.STRING,
        description: "Résumé concis de ce qui a été vu ou diagnostiqué.",
      },
      steps: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Liste ordonnée d'étapes concrètes à suivre (optionnel).",
      },
      shortcuts: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Raccourcis clavier macOS utiles, ex: '⌘ ⇧ 4' (optionnel).",
      },
    },
    required: ["kind", "title", "summary"],
  },
};

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message:
        "Clé API Gemini invalide ou manquante. Vérifiez votre clé dans Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message:
        "Quota Gemini momentanément atteint. Patientez quelques instants ou vérifiez votre clé dans Settings > Secrets.",
    };
  }
  return {
    status: 500,
    message: raw || "Erreur inattendue lors de l'appel à Gemini.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.get("/api/download-mac-pack", (req, res) => {
    try {
      const requestedUrl =
        typeof req.query.url === "string" && req.query.url.trim()
          ? req.query.url.trim()
          : "";
      const proto =
        (req.headers["x-forwarded-proto"] as string)?.split(",")[0] ||
        req.protocol ||
        "https";
      const host =
        (req.headers["x-forwarded-host"] as string)?.split(",")[0] ||
        req.headers.host ||
        `localhost:${PORT}`;
      const inferredUrl = `${proto}://${host}`;
      const targetUrl = requestedUrl || process.env.APP_URL || inferredUrl;

      const zipBuffer = buildMacOSVenturaPack(targetUrl, __dirname);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Ventura-Stream-macOS.zip"'
      );
      res.setHeader("Content-Length", String(zipBuffer.length));
      res.send(zipBuffer);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de générer le pack macOS.";
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/analyze-screen", async (req, res) => {
    try {
      const { imageBase64, mimeType, note, style } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        note?: string;
        style?: string;
      };

      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: "Clé API Gemini absente. Configurez-la dans Settings > Secrets.",
        });
        return;
      }

      if (!imageBase64 && !note?.trim()) {
        res.status(400).json({
          error: "Partagez votre écran, importez une capture ou décrivez votre blocage.",
        });
        return;
      }

      const contentBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (imageBase64) {
        contentBlocks.push({
          type: "image",
          mime_type: mimeType || "image/jpeg",
          data: imageBase64,
        });
      }

      const promptText = [
        "L'utilisateur clique sur « Je bloque — Aide-moi » sur macOS Ventura.",
        note?.trim()
          ? `Précision de l'utilisateur : « ${note.trim()} ».`
          : "Analyse précisément ce qui est visible à l'écran, décris l'action en cours et identifie ce qui peut bloquer.",
        style === "pedagogical"
          ? "Explique clairement le contexte puis donne des étapes détaillées et faciles à suivre."
          : "Sois direct et immédiatement actionnable.",
        "Réponds en français strictement au format JSON demandé.",
      ].join("\n");

      contentBlocks.push({ type: "text", text: promptText });

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: contentBlocks,
        system_instruction:
          "Tu es un expert macOS Ventura et support applicatif. Tu produis des diagnostics visuels clairs, honnêtes et concrets en français.",
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: {
                type: "string",
                description: "Titre synthétique du blocage ou de la tâche observée.",
              },
              currentAction: {
                type: "string",
                description: "Description courte de ce que l'utilisateur fait actuellement.",
              },
              diagnosis: {
                type: "string",
                description: "Diagnostic précis du point de blocage ou de la prochaine étape.",
              },
              steps: {
                type: "array",
                items: { type: "string" },
                description: "3 à 5 étapes numérotées concrètes pour avancer.",
              },
              macShortcuts: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    keys: { type: "string", description: "Ex: ⌘ ⇧ 4" },
                    action: { type: "string", description: "Effet du raccourci" },
                  },
                  required: ["keys", "action"],
                },
                description: "1 à 3 raccourcis clavier macOS pertinents.",
              },
            },
            required: ["title", "currentAction", "diagnosis", "steps", "macShortcuts"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/generate-guide", async (req, res) => {
    try {
      const { topic } = req.body as { topic?: string };
      if (!process.env.GEMINI_API_KEY) {
        res.status(403).json({
          error: "Clé API Gemini absente. Configurez-la dans Settings > Secrets.",
        });
        return;
      }
      if (!topic || !topic.trim()) {
        res.status(400).json({ error: "Indiquez un sujet ou un blocage macOS." });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Crée une fiche de dépannage macOS Ventura pratique et des raccourcis clavier utiles pour le sujet suivant : « ${topic.trim()} ».`,
        system_instruction:
          "Tu rédiges des fiches pratiques concises et exactes pour macOS Ventura en français. Utilise les vrais noms des menus macOS Ventura (Réglages Système, Finder, Moniteur d'activité, etc.).",
        generation_config: {
          thinking_level: "low",
        },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              category: {
                type: "string",
                description:
                  "Catégorie courte : Finder, Fenêtres, Capture, Réseau, Terminal, Système ou Personnalisée",
              },
              title: { type: "string", description: "Titre clair de la fiche" },
              symptom: {
                type: "string",
                description: "Quand utiliser cette fiche (1 phrase)",
              },
              steps: {
                type: "array",
                items: { type: "string" },
                description: "4 à 6 étapes précises sur macOS Ventura",
              },
              shortcuts: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    keys: { type: "string", description: "Touches macOS ex: ⌥ ⌘ ⎋" },
                    action: { type: "string", description: "Action correspondante" },
                  },
                  required: ["keys", "action"],
                },
                description: "2 à 4 raccourcis clavier macOS pertinents",
              },
            },
            required: ["category", "title", "symptom", "steps", "shortcuts"],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (IS_PROD) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/api/live" });

  wss.on("connection", async (clientWs, req) => {
    const reqUrl = new URL(req.url || "/api/live", `http://${req.headers.host || "localhost"}`);
    const requestedVoice = reqUrl.searchParams.get("voice") || "Aoede";
    const voiceName = VALID_VOICES.has(requestedVoice) ? requestedVoice : "Aoede";
    const style = reqUrl.searchParams.get("style") === "pedagogical" ? "pedagogical" : "concise";

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!process.env.GEMINI_API_KEY) {
      safeSend({
        type: "error",
        message: "Clé API Gemini absente. Configurez-la dans Settings > Secrets.",
      });
      clientWs.close();
      return;
    }

    let closed = false;
    let sessionRef: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    try {
      const session = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName,
              },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: [logActionStepDeclaration] }],
          systemInstruction: buildLiveSystemInstruction(style),
        },
        callbacks: {
          onopen: () => {
            // Ready event is sent once sessionRef is bound below
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.modelTurn?.parts) {
              for (const part of content.modelTurn.parts) {
                if (part.inlineData?.data) {
                  safeSend({ type: "audio", data: part.inlineData.data });
                }
              }
            }
            if (content?.interrupted) {
              safeSend({ type: "interrupted" });
            }
            if (content?.turnComplete) {
              safeSend({ type: "turnComplete" });
            }
            if (content?.inputTranscription?.text) {
              safeSend({
                type: "inputTranscript",
                text: content.inputTranscription.text,
              });
            }
            if (content?.outputTranscription?.text) {
              safeSend({
                type: "outputTranscript",
                text: content.outputTranscription.text,
              });
            }

            if (message.toolCall?.functionCalls?.length) {
              const responses = message.toolCall.functionCalls.map((call) => {
                if (call.name === "log_action_step" && call.args) {
                  safeSend({
                    type: "journalStep",
                    payload: call.args,
                  });
                }
                return {
                  id: call.id,
                  name: call.name,
                  response: { ok: true, recorded: true },
                };
              });

              try {
                sessionRef?.sendToolResponse({ functionResponses: responses });
              } catch {
                // Ignore if session closed mid-response
              }
            }
          },
          onerror: (event) => {
            const msg =
              event && typeof event === "object" && "message" in event
                ? String((event as { message?: unknown }).message)
                : "Erreur de connexion Gemini Live.";
            safeSend({ type: "error", message: msg });
          },
          onclose: () => {
            if (!closed) {
              safeSend({ type: "closed" });
            }
          },
        },
      });

      sessionRef = session;
      if (closed) {
        session.close();
        return;
      }

      safeSend({ type: "ready", voiceName, style });

      clientWs.on("message", (raw) => {
        if (!sessionRef || closed) return;
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: string;
            data?: string;
            text?: string;
            style?: string;
          };

          if (msg.type === "audio" && msg.data) {
            sessionRef.sendRealtimeInput({
              audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (msg.type === "video" && msg.data) {
            sessionRef.sendRealtimeInput({
              video: { data: msg.data, mimeType: "image/jpeg" },
            });
          } else if (msg.type === "text" && msg.text) {
            sessionRef.sendRealtimeInput({
              text: msg.text,
            });
          } else if (msg.type === "contextUpdate" && msg.style) {
            sessionRef.sendContextUpdate({
              systemInstruction: buildLiveSystemInstruction(msg.style),
            });
          }
        } catch {
          // Malformed client payload ignored
        }
      });
    } catch (err) {
      const formatted = formatApiError(err);
      safeSend({ type: "error", message: formatted.message });
      clientWs.close();
    }

    clientWs.on("close", () => {
      closed = true;
      if (sessionRef) {
        try {
          sessionRef.close();
        } catch {
          // Ignore close errors
        }
        sessionRef = null;
      }
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Ventura Stream server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Ventura Stream server:", err);
  process.exit(1);
});
