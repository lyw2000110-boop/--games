
import React, { useState, useEffect, useRef } from 'react';
import { Message, SaveSlot } from '../types';
import MessageBubble from './MessageBubble';
import { 
  initializeChat, 
  sendMessageToMia, 
  generateGameImage, 
  restoreChatSession,
  getServiceState,
  restoreServiceState
} from '../services/geminiService';
import { INITIAL_SIGNAL_STRENGTH } from '../constants';

// Updated interface to support parsed message objects
interface ParsedMessage {
  text: string;
  sender: 'mia' | 'narrative' | 'kai';
}

interface ParsedResponse {
  messages: ParsedMessage[];
  choices: string[];
  systemNotes: string[];
  isEnded: boolean; 
}

const TYPING_SPEED = 80; 
const ACTIVE_SESSION_KEY = 'echoes_active_session';
const SAVE_SLOTS_KEY = 'echoes_save_slots';

const ChatInterface: React.FC = () => {
  // Game State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false); 
  const [signalStrength, setSignalStrength] = useState(INITIAL_SIGNAL_STRENGTH);
  const [currentChoices, setCurrentChoices] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isGameEnded, setIsGameEnded] = useState(false); 
  
  // UI State
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  
  const [isSystemBusy, setIsSystemBusy] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [isTextAnimating, setIsTextAnimating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clock Effect
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Persistent Active Session Sync
  useEffect(() => {
    if (messages.length > 0 && !initialLoading) {
      const sessionData = {
        messages,
        signalStrength,
        currentChoices,
        isGameEnded,
        serviceState: getServiceState()
      };
      localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(sessionData));
    }
  }, [messages, signalStrength, currentChoices, isGameEnded, initialLoading]);

  // Load Save Slots & Active Session on mount
  useEffect(() => {
    const savedSlots = localStorage.getItem(SAVE_SLOTS_KEY);
    if (savedSlots) {
      try {
        const parsed = JSON.parse(savedSlots);
        const fixed = parsed.map((slot: any) => ({
           ...slot,
           messages: slot.messages.map((m: any) => ({
             ...m,
             timestamp: new Date(m.timestamp)
           }))
        }));
        setSaveSlots(fixed);
      } catch (e) {
        console.error("Failed to parse saves", e);
      }
    }

    const restoreActiveSession = async () => {
      const activeData = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (activeData) {
        try {
          const parsed = JSON.parse(activeData);
          const fixedMessages = parsed.messages.map((m: any) => ({
            ...m,
            timestamp: new Date(m.timestamp)
          }));
          
          setMessages(fixedMessages);
          setSignalStrength(parsed.signalStrength || INITIAL_SIGNAL_STRENGTH);
          setCurrentChoices(parsed.currentChoices || []);
          setIsGameEnded(parsed.isGameEnded || false);
          
          if (parsed.serviceState) {
            restoreServiceState(parsed.serviceState);
          }
          
          // Re-sync AI context
          await restoreChatSession(fixedMessages);
          setInitialLoading(false);
          return true;
        } catch (e) {
          console.error("Failed to restore active session", e);
        }
      }
      return false;
    };

    const autoStart = async () => {
      const restored = await restoreActiveSession();
      if (restored) return;

      setIsTyping(true);
      try {
        const response = await initializeChat();
        await handleAiResponse(response);
      } catch (e) {
        console.error("Auto-start failed", e);
        addMessage("Connection Interrupted. Please refresh.", 'system');
        setIsSystemBusy(true); 
      } finally {
        setInitialLoading(false);
      }
    };

    autoStart();
  }, []); 

  const formatTextWithEmojis = (text: string): string => {
    let formatted = text;
    const map: Record<string, string> = {
      '微笑': '😊', '大笑': '😂', '笑': '😄', '苦笑': '😅', '哭': '😭',
      '流泪': '😢', '伤心': '😢', '惊讶': '😲', '震惊': '😱', '思考': '🤔',
      '汗': '😓', '擦汗': '😅', '生气': '😠', '愤怒': '😡', '害怕': '😨',
      '发抖': '🥶', '无奈': '🤷', '叹气': '😮‍💨', '点头': '🙆', '摇头': '🙅',
      '握手': '🤝', '拥抱': '🤗', '眨眼': '😉', '疑问': '❓',
    };
    formatted = formatted.replace(/[\(\[（](.*?)[\)\]）]/g, (match, content) => {
      for (const key in map) {
        if (content.includes(key)) return map[key]; 
      }
      return match;
    });
    return formatted;
  };

  const parseResponse = (rawText: string): ParsedResponse => {
    const lines = rawText.split('\n');
    const parsedMessages: ParsedMessage[] = [];
    const choices: string[] = [];
    const systemNotes: string[] = [];
    let isEnded = false;

    lines.forEach(line => {
      let trimmed = line.replace(/\*+/g, '').trim();
      if (!trimmed) return;

      if (trimmed.includes('(End of Story)') || trimmed.includes('GAME OVER') || trimmed.includes('结局')) {
         isEnded = true;
         trimmed = trimmed.replace(/\(End of Story\)/gi, '').trim();
         if (!trimmed) return;
      }

      if (/^【.*】$/.test(trimmed)) return;
      if (/^(凌晨|上午|下午|晚上|深夜|Midnight|Morning|Noon|Afternoon|Evening)\s*\d{1,2}[:：]\d{2}/i.test(trimmed)) return;
      if (trimmed.includes("SPECIAL INSTRUCTION")) return;
      if (trimmed.includes("选择你的回复") || trimmed.includes("请选择") || trimmed.includes("Select your response") || trimmed.includes("Choose one")) return;
      if (trimmed.includes('系统后台数据') && trimmed.startsWith('[')) return;

      if (
        trimmed.startsWith('[系统') || trimmed.startsWith('[System') ||
        trimmed.startsWith('[System Alert') || /^(\*\*?)?(Chapter|第[一二三四五]章)/i.test(trimmed)
      ) {
        const lower = trimmed.toLowerCase();
        if (lower.includes('trust') || lower.includes('信任')) return;
        systemNotes.push(trimmed);
        return;
      }

      if (/^[A-Z](\.|、)\s*/.test(trimmed) || /^[A-Z]\s+/.test(trimmed)) {
        let cleanChoice = trimmed.replace(/^[A-Z](\.|、)\s*/, '').trim();
        cleanChoice = cleanChoice.replace(/^(回复|Reply|回答)[:：]\s*/i, '');
        choices.push(cleanChoice);
        return;
      }
      
      if (/^[\(（].*[\)）]$/.test(trimmed)) {
          const content = trimmed.substring(1, trimmed.length - 1);
          parsedMessages.push({ text: content, sender: 'narrative' });
          return;
      }
      
      let sender: 'mia' | 'kai' = 'mia';
      if (/^(凯|Kai)[:：]/.test(trimmed)) sender = 'kai';
      const cleanText = trimmed.replace(/^(米娅|Mia|米|Me|未|未知|凯|Kai)[:：]\s*/i, '');
      if (cleanText) parsedMessages.push({ text: formatTextWithEmojis(cleanText), sender });
    });

    return { messages: parsedMessages, choices, systemNotes, isEnded };
  };

  const addMessage = (text: string, sender: 'user' | 'mia' | 'kai' | 'system' | 'narrative', choices?: string[]) => {
    const id = Math.random().toString(36).substr(2, 9);
    const isMedia = /\[(图片|Image|音频|Audio)[:：]/.test(text);
    if ((sender === 'mia' || sender === 'kai') && !isMedia) setIsTextAnimating(true);
    else setIsTextAnimating(false);

    const newMessage: Message = { id, sender, text, timestamp: new Date(), choices };
    setMessages(prev => [...prev, newMessage]);
    return id; 
  };

  const handleTypingComplete = () => {
     setTimeout(() => setIsTextAnimating(false), 200); 
  };

  const processImageGeneration = async (messageId: string, text: string) => {
    const match = text.match(/\[(图片|Image)[:：](.*?)\]/i);
    if (match && match[2]) {
       const description = match[2];
       try {
         const base64Image = await generateGameImage(description);
         if (base64Image) {
           setMessages(prev => prev.map(msg => msg.id === messageId ? { ...msg, imageUrl: base64Image } : msg));
         }
       } catch (e) { console.error("Failed to generate image", e); }
    }
  };

  const handleAiResponse = async (rawText: string) => {
    const { messages: parsedMessages, choices, systemNotes, isEnded } = parseResponse(rawText);
    setIsTyping(false);

    if (systemNotes.length > 0) {
      systemNotes.forEach(note => addMessage(note, 'system'));
      const interruption = systemNotes.find(n => n.includes("通讯已中断") || n.includes("Signal Lost") || n.includes("断开"));
      if (interruption) {
        setIsSystemBusy(true); setIsShaking(true);
        setTimeout(() => setIsShaking(false), 1000); 
        if (!isEnded) {
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = setTimeout(() => {
                addMessage("ATTEMPTING RECONNECTION [1/3]...", 'system');
                setTimeout(async () => {
                    addMessage("SIGNAL_RECOVERY_PROTOCOL_INITIATED...", 'system');
                    setIsTyping(true);
                    const response = await sendMessageToMia("[System: Signal restored. Resume.]");
                    await handleAiResponse(response);
                    reconnectTimeoutRef.current = null;
                    setIsSystemBusy(false); 
                }, 4000);
            }, 1000);
        }
      }
      if (parsedMessages.length > 0) await new Promise(resolve => setTimeout(resolve, 800));
    }

    if (parsedMessages.length > 0) {
      for (const item of parsedMessages) {
        setIsTyping(true);
        await new Promise(resolve => setTimeout(resolve, 600 + Math.random() * 500));
        setIsTyping(false);
        const msgId = addMessage(item.text, item.sender);
        if (/\[(图片|Image)[:：]/.test(item.text)) {
           processImageGeneration(msgId, item.text);
           await new Promise(resolve => setTimeout(resolve, 1000));
        } else {
            const typingDuration = item.sender === 'narrative' ? 1200 : item.text.length * TYPING_SPEED;
            await new Promise(resolve => setTimeout(resolve, typingDuration + 800));
        }
      }
    }

    if (isEnded) {
        setIsGameEnded(true);
        addMessage("--- CONNECTION TERMINATED ---", 'system');
        setTimeout(async () => {
            addMessage("系统：检测到紧急时空干预协议...", 'system');
            await new Promise(r => setTimeout(r, 2000));
            setIsGameEnded(false); setIsTyping(true);
            const response = await sendMessageToMia("[系统提示：已执行紧急重启。]");
            await handleAiResponse(response);
        }, 5000);
    } else if (choices.length > 0) {
      setCurrentChoices(choices);
    }
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isGameEnded) return;
    if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
        setIsSystemBusy(false);
    }
    addMessage(text, 'user');
    setInputValue('');
    setCurrentChoices([]); 
    setIsTyping(true);
    const responseText = await sendMessageToMia(text);
    await handleAiResponse(responseText);
  };

  const handleRestart = async () => {
    if (!window.confirm("WARNING: REBOOTING SYSTEM WILL ERASE MEMORY LOGS.\n\n确定要重启连接吗？")) return;
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    setMessages([]); setInputValue(''); setCurrentChoices([]); setSignalStrength(INITIAL_SIGNAL_STRENGTH);
    setInitialLoading(true); setIsSystemBusy(false); setIsTextAnimating(false); setIsGameEnded(false); 
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    const response = await initializeChat();
    await handleAiResponse(response);
    setInitialLoading(false);
  };

  const handleSaveGame = (slotId: number) => {
    const timeString = new Date().toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    let summary = `存档 ${slotId} - ${timeString}`;
    const lastSystem = [...messages].reverse().find(m => m.sender === 'system' && (m.text.includes("Chapter") || m.text.includes("第")));
    if (lastSystem) summary = `${lastSystem.text.replace(/\*\*/g, '')} - ${timeString}`;

    const newSlot: SaveSlot = {
      id: slotId,
      timestamp: new Date().toISOString(),
      summary,
      messages,
      signalStrength,
      currentChoices,
      serviceState: getServiceState()
    };

    const updatedSlots = saveSlots.filter(s => s.id !== slotId);
    updatedSlots.push(newSlot);
    updatedSlots.sort((a, b) => a.id - b.id);
    setSaveSlots(updatedSlots);
    localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(updatedSlots));
    alert("记忆已存入系统归档。");
  };

  const handleLoadGame = async (slotId: number) => {
    const slot = saveSlots.find(s => s.id === slotId);
    if (!slot) return;
    if (!window.confirm(`确认读取存档 ${slot.id}？\n当前未保存的通讯进度将丢失。`)) return;

    // Reset UI to clean state
    setIsTyping(false);
    setIsSystemBusy(false);
    setIsTextAnimating(false);
    setIsGameEnded(false);
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);

    // Restore saved variables
    setMessages(slot.messages);
    setSignalStrength(slot.signalStrength);
    setCurrentChoices(slot.currentChoices);
    setInputValue('');
    
    // Restore Service Context
    if (slot.serviceState) {
        restoreServiceState(slot.serviceState);
    }
    
    // Signal re-loading to service
    await restoreChatSession(slot.messages);
    
    // Immediately update active session cache to match loaded archive
    const sessionData = {
      messages: slot.messages,
      signalStrength: slot.signalStrength,
      currentChoices: slot.currentChoices,
      isGameEnded: false,
      serviceState: slot.serviceState
    };
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(sessionData));
    
    setShowSaveMenu(false);
    alert("时空链路已回溯至存档点。");
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, currentChoices, isTextAnimating]);

  const isInputActive = !isTyping && !isTextAnimating && currentChoices.length === 0 && !initialLoading && !isSystemBusy && !reconnectTimeoutRef.current && !isGameEnded;

  return (
    <div className={`flex flex-col h-full max-w-lg mx-auto bg-cyber-black/95 border-x border-slate-800 shadow-[0_0_50px_rgba(0,0,0,0.8)] relative overflow-hidden backdrop-blur-sm ${isShaking ? 'animate-[glitch_0.2s_ease-in-out_infinite]' : ''}`}>
      <div className="bg-cyber-dark/80 backdrop-blur-md border-b border-white/10 p-3 flex justify-between items-center z-20 sticky top-0 shadow-lg">
        <div className="flex items-center gap-3">
           <div className="relative">
             <div className={`w-3 h-3 rounded-full ${isGameEnded ? 'bg-red-600' : 'bg-neon-pink'} ${isGameEnded ? '' : 'animate-pulse'}`}></div>
             {!isGameEnded && <div className="absolute inset-0 rounded-full bg-neon-pink animate-ping opacity-75"></div>}
           </div>
           <div>
             <h1 className="text-base font-bold tracking-widest text-white font-sans">ECHO_LINK <span className="text-neon-pink">///</span></h1>
             <div className="text-[9px] text-slate-400 font-mono tracking-[0.2em] leading-none">
                {isGameEnded ? 'CONNECTION LOST' : 'TEMPORAL CONNECTION ESTABLISHED'}
             </div>
           </div>
        </div>
        <div className="flex items-center gap-3">
             <div className="text-neon-cyan font-mono text-sm font-bold tracking-widest drop-shadow-[0_0_5px_rgba(0,243,255,0.5)] hidden sm:block">
                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
             </div>
             <button onClick={() => setShowSaveMenu(true)} disabled={isGameEnded} className="px-2 py-1 border border-neon-cyan/30 bg-slate-900/50 hover:bg-neon-cyan/10 hover:border-neon-cyan text-neon-cyan text-[10px] font-mono tracking-widest flex items-center gap-1 transition-all disabled:opacity-30">
               <span>存档</span>
               <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
                 <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
               </svg>
             </button>
             <button onClick={handleRestart} className="group relative p-1.5 text-slate-500 hover:text-neon-pink transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 group-hover:animate-spin">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                </svg>
             </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2 relative z-10">
        <div className="fixed inset-0 pointer-events-none opacity-5 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]"></div>
        {initialLoading && (
           <div className="flex items-center justify-center h-full flex-col gap-4 text-neon-cyan animate-pulse">
              <div className="w-12 h-12 border-4 border-t-transparent border-neon-cyan rounded-full animate-spin"></div>
              <div className="text-sm font-mono tracking-widest uppercase">Initializing Link...</div>
           </div>
        )}
        {messages.map((msg, idx) => (
          <MessageBubble key={msg.id} message={msg} isLast={idx === messages.length - 1} onTypingComplete={handleTypingComplete} typingSpeed={TYPING_SPEED} />
        ))}
        {isTyping && (
          <div className="flex justify-start animate-fade-in pl-14">
             <div className="bg-slate-900/80 px-4 py-3 rounded-sm border-l-2 border-neon-pink">
               <div className="flex gap-1.5">
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
               </div>
             </div>
          </div>
        )}
        {!isTyping && !isTextAnimating && currentChoices.length > 0 && !isGameEnded && (
          <div className="flex flex-col gap-3 mt-6 pl-4 pr-4 pb-4 animate-fade-in">
            {currentChoices.map((choice, idx) => {
              const isCritical = choice.includes('⚠️');
              return (
              <button key={idx} onClick={() => handleSend(choice)} className={`w-full text-left p-4 relative group overflow-hidden transition-all duration-300 ${isCritical ? 'border border-red-500/50 shadow-[0_0_15px_rgba(255,0,0,0.2)]' : ''}`}>
                <div className={`absolute inset-0 bg-slate-900/90 transform skew-x-[-12deg] transition-all ${isCritical ? 'group-hover:bg-red-900/20 group-hover:border-red-500' : 'group-hover:bg-neon-cyan/10 group-hover:border-neon-cyan'}`}></div>
                <div className={`absolute left-0 top-0 bottom-0 w-1 transform skew-x-[-12deg] translate-x-[-5px] group-hover:translate-x-0 transition-transform duration-300 ${isCritical ? 'bg-red-600' : 'bg-neon-cyan'}`}></div>
                <span className={`relative z-10 flex items-center text-sm font-sans transition-all ${isCritical ? 'text-red-100 group-hover:text-white' : 'text-slate-200 group-hover:text-white'}`}>
                   <span className={`${isCritical ? 'text-red-500' : 'text-neon-cyan'} mr-3 font-mono text-xs italic`}>{String.fromCharCode(65 + idx)} //</span> 
                   {choice}
                </span>
              </button>
            )})}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="bg-cyber-dark border-t border-slate-800 p-4 z-20 relative">
        <div className="flex gap-3">
          <input
            type="text" value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSend(inputValue)}
            placeholder={isGameEnded ? "【通讯已彻底中断】" : (currentChoices.length > 0 ? "..." : "在此输入以通讯...")}
            disabled={!isInputActive || isGameEnded}
            className={`flex-1 bg-slate-950/50 border rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-neon-cyan text-neon-cyan font-mono transition-all ${isInputActive ? 'border-neon-cyan/50' : 'border-slate-700'}`}
          />
          <button onClick={() => handleSend(inputValue)} disabled={!isInputActive || !inputValue.trim()} className="bg-neon-pink/90 hover:bg-neon-pink text-white px-6 py-2 rounded-sm transition-all shadow-[0_0_15px_rgba(255,0,85,0.4)] disabled:opacity-30 disabled:grayscale">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
            </svg>
          </button>
        </div>
      </div>

      {showSaveMenu && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-sm bg-cyber-dark border border-neon-cyan/50 p-6 relative">
             <button onClick={() => setShowSaveMenu(false)} className="absolute top-2 right-2 text-slate-500 hover:text-white">
               <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
             </button>
             <h2 className="text-xl font-bold text-neon-cyan mb-6 tracking-widest border-b border-neon-cyan/20 pb-2 uppercase italic font-mono">Memory Archives</h2>
             <div className="space-y-4">
               {[1, 2, 3, 4].map(slotId => {
                 const slot = saveSlots.find(s => s.id === slotId);
                 return (
                   <div key={slotId} className="flex flex-col gap-2 p-3 bg-slate-900/50 border border-slate-700 hover:border-neon-pink/50 transition-colors">
                      <div className="flex justify-between items-center">
                         <span className="text-xs text-neon-pink font-mono uppercase">Archive 0{slotId}</span>
                         <span className="text-[10px] text-slate-400 font-mono">{slot ? slot.timestamp.split('T')[0] : "Empty"}</span>
                      </div>
                      <div className="text-sm text-white font-sans truncate">{slot ? slot.summary : "No data recorded"}</div>
                      <div className="flex gap-2 mt-2">
                         <button onClick={() => handleSaveGame(slotId)} className="flex-1 bg-slate-800 hover:bg-neon-cyan/20 hover:text-neon-cyan text-xs py-1 border border-slate-600 transition-all uppercase font-mono">Save</button>
                         {slot && (
                           <button onClick={() => handleLoadGame(slotId)} className="flex-1 bg-neon-pink/10 hover:bg-neon-pink/30 text-neon-pink border border-neon-pink/30 text-xs py-1 transition-all uppercase font-mono">Load</button>
                         )}
                      </div>
                   </div>
                 );
               })}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatInterface;
