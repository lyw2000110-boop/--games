
export interface Message {
  id: string;
  sender: 'user' | 'mia' | 'system' | 'narrative' | 'kai';
  text: string;
  timestamp: Date;
  type?: 'text' | 'image' | 'audio'; // For simulated media
  imageUrl?: string; // Real generated image base64
  imagePrompt?: string; // The prompt used to generate
  choices?: string[]; // If the message contains interactive choices
}

export interface GameState {
  chapter: number;
  signalStrength: number;
  isTyping: boolean;
  isOffline: boolean;
}

export interface ServiceState {
  offlineStoryIndex: number;
  useOfflineMode: boolean;
}

export interface SaveSlot {
  id: number;
  timestamp: string; // ISO string for storage
  summary: string; // e.g., "Chapter 1 - 20:04"
  messages: Message[];
  signalStrength: number;
  currentChoices: string[];
  serviceState: ServiceState; // Added to persist story progress
}

export enum MessageType {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  AUDIO = 'AUDIO',
  SYSTEM = 'SYSTEM',
  NARRATIVE = 'NARRATIVE',
}

// Helper type for parsed content from the LLM
export interface ParsedResponse {
  mainText: string;
  choices: string[];
  systemNotes: string[];
  media: { type: 'image' | 'audio', description: string }[];
}
