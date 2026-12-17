export type NavSection = "session" | "journal" | "guides" | "macapp" | "settings";

export type LiveConnectionState = "idle" | "connecting" | "live" | "error";

export type AssistantStyle = "concise" | "pedagogical";

export type VoiceOptionId = "Aoede" | "Zephyr" | "Kore" | "Puck" | "Charon";

export type ListeningMode = "continuous" | "push-to-talk";

export interface AssistantSettings {
  voiceName: VoiceOptionId;
  style: AssistantStyle;
  frameRateFps: 0.5 | 1;
  listeningMode: ListeningMode;
  autoLogSpeech: boolean;
}

export interface JournalStepItem {
  id: string;
  text: string;
  done: boolean;
}

export type JournalEntryKind =
  | "observation"
  | "diagnostic"
  | "voice_user"
  | "voice_gemini";

export interface ShortcutItem {
  keys: string;
  action: string;
}

export interface JournalEntry {
  id: string;
  timestamp: string;
  kind: JournalEntryKind;
  title: string;
  summary: string;
  currentAction?: string;
  steps?: JournalStepItem[];
  shortcuts?: ShortcutItem[];
  thumbnailDataUrl?: string;
}

export type PlaybookCategory =
  | "Finder"
  | "Fenêtres"
  | "Capture"
  | "Réseau"
  | "Terminal"
  | "Système"
  | "Personnalisée";

export interface TroubleshootingCard {
  id: string;
  category: PlaybookCategory;
  title: string;
  symptom: string;
  steps: string[];
  shortcuts: ShortcutItem[];
  origin: "builtin" | "ai";
}

export interface ScreenDiagnosisResponse {
  title: string;
  currentAction: string;
  diagnosis: string;
  steps: string[];
  macShortcuts: ShortcutItem[];
}
