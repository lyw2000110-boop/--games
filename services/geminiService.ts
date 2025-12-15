
import { GoogleGenAI, ChatSession, GenerateContentResponse, Content } from "@google/genai";
import { SYSTEM_PROMPT } from "../constants";
import { Message, ServiceState } from "../types";

let chatSession: ChatSession | null = null;
let aiInstance: GoogleGenAI | null = null;

// --- OFFLINE / FALLBACK STATE MANAGEMENT ---
let useOfflineMode = false;
let offlineStoryIndex = 0;

// --- DYNAMIC IMAGE GENERATION (CANVAS) ---
// Generates a vivid cyberpunk captcha-style image
const generateCaptchaImage = (text: string): string => {
  if (typeof document === 'undefined') return ""; // Guard for SSR

  const width = 600;
  const height = 400;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return "";

  // 1. Background (Cyber Dark)
  ctx.fillStyle = '#050510';
  ctx.fillRect(0, 0, width, height);

  // 2. Neon Noise/Glitch Background
  const colors = ['#ff0055', '#00f3ff', '#bd00ff', '#00ff41']; // Neon Pink, Cyan, Purple, Green
  
  // Random lines
  for (let i = 0; i < 30; i++) {
    ctx.beginPath();
    ctx.strokeStyle = colors[Math.floor(Math.random() * colors.length)] + '40'; // Low opacity
    ctx.lineWidth = Math.random() * 5 + 1;
    ctx.moveTo(Math.random() * width, Math.random() * height);
    ctx.lineTo(Math.random() * width, Math.random() * height);
    ctx.stroke();
  }

  // Random blocks
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)] + '20';
    ctx.fillRect(Math.random() * width, Math.random() * height, Math.random() * 100, Math.random() * 50);
  }

  // 3. The "Code" or Text
  // Extract numbers or use random fallback
  let displayCode = text.match(/\d+/g)?.join(' ') || "";
  
  // If no numbers found in prompt, verify if prompt implies a specific visual or just abstract
  if (!displayCode) {
      // Generate a random hex code for aesthetics if no specific number was requested
      displayCode = Math.random().toString(16).substr(2, 6).toUpperCase(); 
  }

  ctx.save();
  // Center transform
  ctx.translate(width / 2, height / 2);
  
  // Skew/Rotate for Captcha feel
  ctx.rotate((Math.random() - 0.5) * 0.2); 
  
  ctx.font = 'bold 80px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Glitch Text Effect (Layers)
  // Layer 1: Cyan Offset
  ctx.fillStyle = '#00f3ff';
  ctx.globalAlpha = 0.7;
  ctx.fillText(displayCode, -5, -5);

  // Layer 2: Pink Offset
  ctx.fillStyle = '#ff0055';
  ctx.globalAlpha = 0.7;
  ctx.fillText(displayCode, 5, 5);

  // Layer 3: White Main
  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 1.0;
  ctx.fillText(displayCode, 0, 0);

  ctx.restore();

  // 4. Foreground Interference (Scanlines)
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (let i = 0; i < height; i += 4) {
    ctx.fillRect(0, i, width, 1);
  }

  // 5. Digital Noise Overlay
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
     if (Math.random() < 0.1) {
         const val = Math.random() * 255;
         data[i] = val; // r
         data[i+1] = val; // g
         data[i+2] = val; // b
     }
  }
  ctx.putImageData(imageData, 0, 0);

  return canvas.toDataURL('image/jpeg', 0.8);
};

// --- RICH LOCAL SCRIPT (Follows Chapter 1 Flow) ---
const LOCAL_STORY_SCRIPT = [
  // Index 0: Intro
  `**第一章：午夜讯号 (Chapter 1: Midnight Signal)**
[系统：时间链路已建立。当前时间：2034.11.04]

米娅: ...有人在吗？
米娅: 我不确定这道波段能否传达到现在的时空... 仪器显示我的坐标已经彻底乱了。
米娅: 我的“时间锚”断裂了，我现在被困在两个维度的夹缝里。如果你能接收到这个信号，请回话... 哪怕只有一个字。

A. 我能看到你的消息，你是谁？
B. 这是一个什么模拟游戏吗？
C. (保持沉默，静静观察) ...`,

  // Index 1
  `米娅: 谢天谢地，信号接通了！
米娅: 我叫米娅 (Mia)。我知道这听起来很疯狂，但我来自你未来的某个时间点。
米娅: 刚才的一次实验事故导致维度坍缩，我被抛到了这个时空裂缝里。
米娅: 这里... 很黑，周围只有像代码一样流动的光带。

A. 未来的时间？现在是2025年。
B. 听起来像是科幻小说的开头。
C. 2025年... 告诉我下期彩票号码？`,

  // Index 2
  `米娅: 2025年... 也就是说我回溯了九年。
米娅: 听着，在这个裂缝里，信息就是生命线。只有保持与你（现实世界）的“观测连接”，我才不会由于波函数坍缩而消失。
米娅: 糟糕，我的雷达上有个红点在靠近... 可能是“清道夫”程序。

A. 清道夫是什么？
B. 快跑，别被发现了！
C. 你确定不是自己在吓自己？`,

  // Index 3
  `米娅: 它们是修正时间悖论的自动防御机制。如果被抓到，我会被当作“错误数据”彻底删除。
米娅: (急促的呼吸声) 我躲在一块漂浮的巨大记忆碎片后面了。它看起来像是一个废弃的电话亭。
米娅: 它停住了... 正在扫描这一片区域。我想我需要屏住呼吸。

A. 别出声，等它过去。
B. 你的手电筒还能用吗？干扰它！
C. 扔块石头到反方向引开它！`,

  // Index 4
  `米娅: ...
米娅: 它离开了。好险。
米娅: 你的建议很管用。看来保持冷静是关键。
[图片：模糊的霓虹光影，倒影中隐约能看到一只发着蓝光的手表，数值显示 015999]
米娅: 看得到这张图吗？这是我现在的环境读数。熵值在升高，这意味着裂缝正在变得不稳定。

A. 图片很模糊，但能看到光。
B. 注意安全，别再冒险了。
C. 那个数值 015999 是什么意思？`,

  // Index 5
  `米娅: 我得继续移动了，这里不能久留。
米娅: 前面好像有个稳定的数据节点，但我需要破解密码才能进去。
[系统提示：外部干扰增强，信号即将中断]
米娅: 糟糕，连接不稳定了！裂缝在闭合！
米娅: 别关掉通讯器，我会尝试重连的！你是我的锚点！

A. 我会等你的。
B. 米娅？还能听到吗？
C. 保持冷静，我在。`,

  // Index 6 (End of Demo Flow)
  `[系统：信号源丢失]
[系统：尝试重连... 失败]
[系统：正在缓存当前会话数据...]

(第一章 体验结束)
(检测到 API 配额限制或网络波动，已自动运行至本地剧本终点。请稍后重试连接以继续冒险。)
[系统：通讯待机中...]`
];

const getAIInstance = () => {
  if (!aiInstance) {
    if (process.env.API_KEY) {
      aiInstance = new GoogleGenAI({ apiKey: process.env.API_KEY });
    }
  }
  return aiInstance;
};

// --- STATE IMPORT/EXPORT FOR SAVES ---

export const getServiceState = (): ServiceState => {
  return {
    offlineStoryIndex,
    useOfflineMode
  };
};

export const restoreServiceState = (state: ServiceState) => {
  offlineStoryIndex = state.offlineStoryIndex;
  useOfflineMode = state.useOfflineMode;
};

// --- MAIN FUNCTIONS ---

export const initializeChat = async (): Promise<string> => {
  // Reset states
  offlineStoryIndex = 0;
  useOfflineMode = false;
  
  try {
    const ai = getAIInstance();
    if (!ai) throw new Error("No API Instance");

    chatSession = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8,
        maxOutputTokens: 1024,
      },
    });

    const now = new Date();
    const timeContext = `Current Real World Time: 2025-${now.getMonth() + 1}-${now.getDate()} ${now.toLocaleTimeString()}.`;
    
    const response: GenerateContentResponse = await chatSession.sendMessage({ 
        message: `Start Chapter 1. ${timeContext} Important: Provide 2-3 choices for the user immediately to stabilize the link. Do NOT use "Reply:" prefix in choices.` 
    });
    
    return response.text || LOCAL_STORY_SCRIPT[0];

  } catch (error) {
    console.warn("Init failed or Quota Exceeded. Switching to Offline Mode:", error);
    useOfflineMode = true;
    offlineStoryIndex = 1;
    return LOCAL_STORY_SCRIPT[0];
  }
};

export const restoreChatSession = async (messageHistory: Message[]) => {
  try {
    const ai = getAIInstance();
    // Use stored offline mode state if applicable
    if (useOfflineMode || !ai) {
        return; 
    }

    const history: Content[] = [];
    history.push({ role: 'user', parts: [{ text: "Start Chapter 1" }] });

    let currentRole: 'user' | 'model' | null = null;
    let currentParts: string[] = [];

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
      // Map system/narrative to model for context continuity
      const mappedRole = (msg.sender === 'system' || msg.sender === 'narrative' || msg.sender === 'kai') ? 'model' : targetRole;
      
      if (mappedRole !== currentRole) {
        pushTurn(); 
        currentRole = mappedRole;
      }
      currentParts.push(msg.text);
    });
    pushTurn();

    chatSession = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8,
        maxOutputTokens: 1024,
      },
      history: history
    });

  } catch (e) {
    console.error("Failed to restore session", e);
    useOfflineMode = true;
  }
};

export const sendMessageToMia = async (userMessage: string): Promise<string> => {
  if (useOfflineMode) {
     return getNextOfflineMessage();
  }

  try {
    if (!chatSession) {
         try {
            await initializeChat();
            if (useOfflineMode) return getNextOfflineMessage();
         } catch {
            useOfflineMode = true;
            return getNextOfflineMessage();
         }
    }
    
    if (!chatSession) throw new Error("Session creation failed");

    const response: GenerateContentResponse = await chatSession.sendMessage({ message: userMessage });
    return response.text || "";

  } catch (error: any) {
    console.warn("API Call Failed (Likely Quota). Switching to Offline Script:", error);
    useOfflineMode = true;
    return getNextOfflineMessage();
  }
};

const getNextOfflineMessage = async (): Promise<string> => {
    const randomDelay = Math.floor(Math.random() * 1000) + 500; 
    await new Promise(resolve => setTimeout(resolve, randomDelay));

    let content = "";
    if (offlineStoryIndex < LOCAL_STORY_SCRIPT.length) {
        content = LOCAL_STORY_SCRIPT[offlineStoryIndex];
        offlineStoryIndex++;
    } else {
        content = LOCAL_STORY_SCRIPT[LOCAL_STORY_SCRIPT.length - 1];
    }
    return content;
};

export const generateGameImage = async (description: string): Promise<string | null> => {
  // Use Client-Side Canvas Generation for Cyberpunk Captcha style
  // We extract numbers from description if possible to link to dialogue
  return generateCaptchaImage(description);
};
