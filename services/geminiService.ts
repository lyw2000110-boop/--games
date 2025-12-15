import { GoogleGenAI, ChatSession, GenerateContentResponse, Content } from "@google/genai";
import { SYSTEM_PROMPT } from "../constants";
import { Message } from "../types";

let chatSession: ChatSession | null = null;
let aiInstance: GoogleGenAI | null = null;
let consecutiveErrors = 0; // Track consecutive failures

// FIXED ASSET: Cyberpunk City Placeholder (stored "internally" as const)
const INTERNAL_DECODED_IMAGE_ASSET = "https://images.unsplash.com/photo-1555680202-c86f0e12f086?q=80&w=600&auto=format&fit=crop";

const getAIInstance = () => {
  if (!aiInstance) {
    // If no key is found, we won't throw immediately, we'll let the try/catch handle it 
    // so we can fallback to the hardcoded intro.
    if (process.env.API_KEY) {
      aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY });
    }
  }
  return aiInstance;
};

// Fallback script in case API fails (Offline Mode / Error Recovery)
const FALLBACK_INTRO = `**Chapter 1: Midnight Signal**
[System: Temporal Connection Established. Date: 2034.11.04]
米娅: ...有人在吗？
米娅: 如果你能看到这条消息，请以此回复... 我这里出了大问题。
米娅: 我的时间锚点失效了，我现在被困在裂缝里。你是唯一能接收到我信号的人。`;

const FALLBACK_REPLY = `米娅: 信号好像很不稳定... 我只能断断续续收到你的消息。
米娅: 我们得快点。你那边显示的时间是多少？`;

export const initializeChat = async (): Promise<string> => {
  try {
    const ai = getAIInstance();
    if (!ai) throw new Error("No API Instance");

    // We use a model suitable for chat interactions
    chatSession = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8, // Slightly creative for roleplay
        maxOutputTokens: 500, // Keep responses relatively short as per rules
      },
    });

    // Start the game by sending an hidden trigger message
    // MODIFICATION: Inject current real-world time so the story syncs with reality.
    const now = new Date();
    const timeContext = `Current Real World Time: ${now.toLocaleTimeString()} (${now.getHours() < 6 || now.getHours() > 18 ? 'Night' : 'Day'}). Ensure the story atmosphere matches this time.`;
    
    const response: GenerateContentResponse = await chatSession.sendMessage({ message: `Start Chapter 1. ${timeContext}` });
    consecutiveErrors = 0; // Reset on success
    return response.text || FALLBACK_INTRO;
  } catch (error) {
    console.error("Error initializing chat (switching to offline script):", error);
    // FAILSAFE: Return narrative intro directly so the user is never stuck
    return FALLBACK_INTRO;
  }
};

/**
 * Reconstructs the AI session from saved message history.
 * We must combine 'mia' and 'system' messages into 'model' turns,
 * and 'user' messages into 'user' turns to maintain the conversation flow.
 */
export const restoreChatSession = async (messageHistory: Message[]) => {
  try {
    const ai = getAIInstance();
    if (!ai) return;

    const history: Content[] = [];
    
    // Initial implicit start context
    history.push({ role: 'user', parts: [{ text: "Start Chapter 1" }] });

    let currentRole: 'user' | 'model' | null = null;
    let currentParts: string[] = [];

    // Helper to push the accumulated parts
    const pushTurn = () => {
      if (currentRole && currentParts.length > 0) {
        history.push({
          role: currentRole,
          parts: [{ text: currentParts.join("\n") }]
        });
        currentParts = [];
      }
    };

    messageHistory.forEach(msg => {
      const targetRole = msg.sender === 'user' ? 'user' : 'model';

      if (targetRole !== currentRole) {
        pushTurn(); // Push previous turn
        currentRole = targetRole;
      }
      currentParts.push(msg.text);
    });
    
    // Push the final turn
    pushTurn();

    chatSession = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8,
        maxOutputTokens: 500,
      },
      history: history
    });

    console.log("Session restored with history length:", history.length);

  } catch (e) {
    console.error("Failed to restore session", e);
    // If restore fails, we just init a new one, context might be lost but game works
    await initializeChat(); 
  }
};

export const sendMessageToMia = async (userMessage: string): Promise<string> => {
  if (!chatSession) {
    // Try to re-init if session is lost
    try {
        await initializeChat();
    } catch(e) { 
        console.error("Re-init failed", e);
    }
  }
  
  try {
    if (!chatSession) throw new Error("Chat session not active");
    const response: GenerateContentResponse = await chatSession.sendMessage({ message: userMessage });
    consecutiveErrors = 0; // Reset on success
    return response.text || "";
  } catch (error) {
    console.error("Error sending message:", error);
    consecutiveErrors++;

    // FAILSAFE: If errors persist, use fallback dialogue to keep immersion
    // Avoid showing "SYSTEM ALERT" to the user.
    if (consecutiveErrors >= 1) {
        // Simple heuristic to vary the response could go here, but static for now to ensure stability
        return FALLBACK_REPLY;
    }

    return `米娅: ...滋...滋... (信号波动)`;
  }
};

export const generateGameImage = async (description: string): Promise<string | null> => {
  // Directly return the internal static asset.
  // No await needed, fast retrieval from "internal storage" (const).
  return INTERNAL_DECODED_IMAGE_ASSET;
};