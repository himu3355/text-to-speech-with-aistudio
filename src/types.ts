export interface TestRecord {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  voice: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  tone: "cheerful" | "serious" | "energetic" | "calm" | "dramatic";
  audioBase64?: string; // Cache the generated base64 audio
}

export interface OperationLog {
  id: string;
  timestamp: string;
  type: "info" | "success" | "warn" | "audio" | "error";
  message: string;
}

export const PREBUILT_VOICES = [
  { name: "Kore", desc: "Clear Female", gender: "Female", lang: "English" },
  { name: "Puck", desc: "Cheerful Male", gender: "Male", lang: "English" },
  { name: "Charon", desc: "Deep Resonant", gender: "Male", lang: "English" },
  { name: "Fenrir", desc: "Bold Scandinavian Accent", gender: "Male", lang: "English" },
  { name: "Zephyr", desc: "Calm Whispers", gender: "Female", lang: "English" },
] as const;

export const SPEAKING_TONES = [
  { name: "cheerful", label: "Cheerful & Warm" },
  { name: "serious", label: "Serious & Professional" },
  { name: "energetic", label: "Excited & Energetic" },
  { name: "calm", label: "Calm & Meditative" },
  { name: "dramatic", label: "Dramatic & Intense" },
] as const;
