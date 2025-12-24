
import { GoogleGenAI, Chat, GenerateContentResponse, Content } from "@google/genai";
import { SYSTEM_PROMPT } from "../constants";
import { Message, ServiceState } from "../types";

let chatSession: Chat | null = null;
let aiInstance: GoogleGenAI | null = null;

// --- OFFLINE / FALLBACK STATE MANAGEMENT ---
let useOfflineMode = false;
let offlineStoryIndex = 0;

// --- DYNAMIC TEMPORAL RIFT IMAGE GENERATION (REPLACEMENT FOR CAPTCHA) ---
/**
 * 生成一种写实的、带有噪点和碎裂玻璃感的时空裂缝图像
 */
const generateTemporalRiftImage = (seedText: string): string => {
  if (typeof document === 'undefined') return ""; 

  const width = 800;
  const height = 500;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return "";

  // 1. 背景：深邃的虚空
  const gradient = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, width);
  gradient.addColorStop(0, '#101025');
  gradient.addColorStop(1, '#050508');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // 2. 基础噪点层
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const size = Math.random() * 1.5;
    ctx.fillStyle = Math.random() > 0.5 ? '#ffffff08' : '#00f3ff08';
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();

  // 3. 核心：玻璃碎片 (Procedural Shards)
  const drawShard = (x: number, y: number, size: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI * 2);
    
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const points = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * Math.PI * 2 + (Math.random() * 0.5);
      const r = size * (0.5 + Math.random() * 0.5);
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();

    // 填充碎片：半透明反射感
    const shardGrad = ctx.createLinearGradient(-size, -size, size, size);
    shardGrad.addColorStop(0, color + '44');
    shardGrad.addColorStop(0.5, '#ffffff11');
    shardGrad.addColorStop(1, color + '22');
    
    ctx.fillStyle = shardGrad;
    ctx.fill();
    
    // 碎片边缘：锐利的白光/彩光
    ctx.strokeStyle = '#ffffff88';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    
    // 增加色散边缘
    ctx.strokeStyle = '#ff005544';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  };

  // 散落大型碎片
  for (let i = 0; i < 15; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const size = 50 + Math.random() * 150;
    const colors = ['#00f3ff', '#ff0055', '#bd00ff', '#ffffff'];
    drawShard(x, y, size, colors[Math.floor(Math.random() * colors.length)]);
  }

  // 4. 时空扭曲感：色散条纹
  ctx.save();
  ctx.globalAlpha = 0.2;
  for (let i = 0; i < 10; i++) {
    const h = Math.random() * 2;
    const y = Math.random() * height;
    ctx.fillStyle = '#ff0055';
    ctx.fillRect(0, y, width, h);
    ctx.fillStyle = '#00f3ff';
    ctx.fillRect(0, y + 2, width, h);
  }
  ctx.restore();

  // 5. 扫描线与颗粒覆盖
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < height; i += 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(0, i, width, 1);
  }
  
  // 随机噪点像素
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    if (Math.random() < 0.08) {
      const noise = Math.random() * 40;
      data[i] = Math.min(255, data[i] + noise);
      data[i+1] = Math.min(255, data[i+1] + noise);
      data[i+2] = Math.min(255, data[i+2] + noise);
    }
  }
  ctx.putImageData(imageData, 0, 0);
  ctx.restore();

  // 6. 边缘暗角
  const vignette = ctx.createRadialGradient(width/2, height/2, width/4, width/2, height/2, width);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.8)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  return canvas.toDataURL('image/jpeg', 0.85);
};

// --- RICH LOCAL SCRIPT ---
const LOCAL_STORY_SCRIPT = [
  // Index 0: Intro
  `[系统：时间链路已建立。当前时间：2034.11.04]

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
[图片：由于时空挤压，周围的景象已经完全碎裂了，到处都是发光的玻璃棱镜和杂讯噪点。]
米娅: 看得到这张图吗？这是我现在的环境读数。熵值在升高，这意味着裂缝正在变得不稳定。

A. 图片很模糊，但能看到光。
B. 注意安全，别再冒险了。
C. 这个环境... 感觉非常危险。`,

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

(故事阶段性体验结束)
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
  offlineStoryIndex = 0;
  useOfflineMode = false;
  return createSessionAndGetFirstMessage();
};

const createSessionAndGetFirstMessage = async (): Promise<string> => {
  try {
    const ai = getAIInstance();
    if (!ai) throw new Error("No API Instance");

    chatSession = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8,
        maxOutputTokens: 1024,
      },
    });

    const now = new Date();
    const timeContext = `Current Real World Time: 2025-${now.getMonth() + 1}-${now.getDate()} ${now.toLocaleTimeString()}.`;
    
    const response: GenerateContentResponse = await chatSession.sendMessage({ 
        message: `Start the story. ${timeContext} Important: Do NOT output chapter titles like 'Chapter 1' or '第一章'. Provide 2-3 choices for the user immediately to stabilize the link.` 
    });
    
    return response.text || LOCAL_STORY_SCRIPT[0];

  } catch (error) {
    console.warn("Session creation failed. Fallback to offline mode.", error);
    useOfflineMode = true;
    if (offlineStoryIndex === 0) {
        offlineStoryIndex = 1;
        return LOCAL_STORY_SCRIPT[0];
    }
    return getNextOfflineMessage();
  }
};

export const restoreChatSession = async (messageHistory: Message[]) => {
  try {
    const ai = getAIInstance();
    if (useOfflineMode || !ai) return; 

    const history: Content[] = [];
    let currentRole: 'user' | 'model' | null = null;
    let currentTextParts: string[] = [];

    const pushTurn = () => {
      if (currentRole && currentTextParts.length > 0) {
        history.push({
          role: currentRole,
          parts: [{ text: currentTextParts.join("\n") }]
        });
        currentTextParts = [];
      }
    };

    messageHistory.forEach((msg) => {
      const role = msg.sender === 'user' ? 'user' : 'model';
      if (role !== currentRole) {
        pushTurn();
        currentRole = role;
      }
      currentTextParts.push(msg.text);
    });
    pushTurn();

    if (history.length > 0 && history[0].role === 'model') {
      history.unshift({
        role: 'user',
        parts: [{ text: "[系统指令：请开启通讯链路]" }]
      });
    }

    chatSession = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.8,
        maxOutputTokens: 1024,
      },
      history: history
    });

  } catch (e) {
    console.error("Failed to restore Gemini chat session", e);
  }
};

export const sendMessageToMia = async (userMessage: string): Promise<string> => {
  if (useOfflineMode) {
     return getNextOfflineMessage();
  }

  try {
    if (!chatSession) {
         const ai = getAIInstance();
         if (ai) {
            chatSession = ai.chats.create({
              model: 'gemini-3-flash-preview',
              config: { systemInstruction: SYSTEM_PROMPT }
            });
         } else {
             useOfflineMode = true;
             return getNextOfflineMessage();
         }
    }
    
    const response: GenerateContentResponse = await chatSession.sendMessage({ message: userMessage });
    return response.text || "";

  } catch (error: any) {
    console.warn("API Call Failed. Switching to Offline Script:", error);
    useOfflineMode = true;
    return getNextOfflineMessage();
  }
};

const getNextOfflineMessage = async (): Promise<string> => {
    const randomDelay = Math.floor(Math.random() * 800) + 400; 
    await new Promise(resolve => setTimeout(resolve, randomDelay));

    let content = "";
    if (offlineStoryIndex < LOCAL_STORY_SCRIPT.length) {
        content = LOCAL_STORY_SCRIPT[offlineStoryIndex];
        offlineStoryIndex++;
    } else {
        content = `[系统：信号极其微弱，链路已断开。]
(检测到网络异常且剧本内容已耗尽。请稍后重试。)`;
    }
    return content;
};

export const generateGameImage = async (description: string): Promise<string | null> => {
  // 忽略 description 的具体内容，统一生成符合游戏风格的时空裂缝图像
  return generateTemporalRiftImage(description);
};
