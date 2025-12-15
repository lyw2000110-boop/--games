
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
}

const ChatInterface: React.FC = () => {
  // Game State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false); 
  const [signalStrength, setSignalStrength] = useState(INITIAL_SIGNAL_STRENGTH);
  const [currentChoices, setCurrentChoices] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // UI State
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  
  // Track system status to prevent input glow during errors/reconnects
  const [isSystemBusy, setIsSystemBusy] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  
  // Track text animation to delay choices/input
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

  // Load Save Slots from LocalStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('echoes_save_slots');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Need to fix Dates because JSON strings them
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
  }, []);

  // AUTO START GAME Logic
  useEffect(() => {
    let mounted = true;

    const autoStart = async () => {
      // If we already have messages (restored from save), don't restart
      if (messages.length > 0) {
        setInitialLoading(false);
        return;
      }

      setIsTyping(true);
      try {
        const response = await initializeChat();
        if (mounted) {
           await handleAiResponse(response);
           setInitialLoading(false);
        }
      } catch (e) {
        console.error("Auto-start failed", e);
        if (mounted) {
           addMessage("Connection Interrupted. Please refresh.", 'system');
           setInitialLoading(false);
           setIsSystemBusy(true); // Permanent error state until refresh
        }
      }
    };

    autoStart();

    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount

  // HELPER: Convert text descriptions to Emojis
  const formatTextWithEmojis = (text: string): string => {
    let formatted = text;
    // Map common bracket descriptions to emojis
    const map: Record<string, string> = {
      '微笑': '😊',
      '大笑': '😂',
      '笑': '😄',
      '苦笑': '😅',
      '哭': '😭',
      '流泪': '😢',
      '伤心': '😢',
      '惊讶': '😲',
      '震惊': '😱',
      '思考': '🤔',
      '汗': '😓',
      '擦汗': '😅',
      '生气': '😠',
      '愤怒': '😡',
      '害怕': '😨',
      '发抖': '🥶',
      '无奈': '🤷',
      '叹气': '😮‍💨',
      '点头': '🙆',
      '摇头': '🙅',
      '握手': '🤝',
      '拥抱': '🤗',
      '眨眼': '😉',
      '疑问': '❓',
    };

    // Regex to match (xx) or [xx] or （xx）
    // We capture the content inside the brackets
    formatted = formatted.replace(/[\(\[（](.*?)[\)\]）]/g, (match, content) => {
      // Check if the content contains any of our keywords
      for (const key in map) {
        if (content.includes(key)) {
          return map[key]; 
        }
      }
      // If no mapping found, return original (or could strip it if desired, but better keep it safe)
      // Check for specific "sent a smile" patterns which are longer
      if (content.includes('表情') || content.includes('smile') || content.includes('emoji')) {
          if (content.includes('微') || content.includes('smile')) return '😊';
          if (content.includes('哭') || content.includes('cry')) return '😭';
      }
      return match;
    });

    return formatted;
  };

  // Helper to parse the AI text response
  const parseResponse = (rawText: string): ParsedResponse => {
    const lines = rawText.split('\n');
    const parsedMessages: ParsedMessage[] = [];
    const choices: string[] = [];
    const systemNotes: string[] = [];

    lines.forEach(line => {
      // Global Cleanup: Remove asterisks (*) from all lines for cleaner UI
      let trimmed = line.replace(/\*+/g, '').trim();
      if (!trimmed) return;

      // --- FILTERING ---
      
      // Explicitly filter out AI-generated phone UI artifacts that should not be in the chat flow
      if (/^【.*】$/.test(trimmed)) return;
      if (/^(凌晨|上午|下午|晚上|深夜|Midnight|Morning|Noon|Afternoon|Evening)\s*\d{1,2}[:：]\d{2}/i.test(trimmed)) return;
      
      // Filter out raw instructions from model if it leaks them
      if (trimmed.includes("SPECIAL INSTRUCTION")) return;

      // New: Intercept hidden system stats for debug, do not display
      if (trimmed.includes('系统后台数据') && trimmed.startsWith('[')) {
          console.debug("🕵️ GAME STATS DETECTED:", trimmed);
          return;
      }

      // Extract system prompts OR Chapter Headers
      if (
        trimmed.startsWith('[系统') || 
        trimmed.startsWith('[System') ||
        trimmed.startsWith('[System Alert') ||
        /^(\*\*?)?(Chapter|第[一二三四五]章)/i.test(trimmed)
      ) {
        const lower = trimmed.toLowerCase();
        if (lower.includes('trust') || lower.includes('信任') || lower.includes('信心')) return;
        if (lower.includes('end') || lower.includes('完') || lower.includes('结束')) return;
        if (
             (lower.includes('signal') || lower.includes('信号')) && 
             !lower.includes('error') && 
             !lower.includes('断') && 
             !lower.includes('lost') &&
             !lower.includes('interrupted') &&
             !lower.includes('中断')
           ) return;
        
        systemNotes.push(trimmed);
        return;
      }

      // Extract choices
      if (/^[A-Z](\.|、)\s*/.test(trimmed) || /^[A-Z]\s+/.test(trimmed)) {
        let cleanChoice = trimmed.replace(/^[A-Z](\.|、)\s*/, '').trim();
        // REMOVED: "Reply:" prefix if generated
        cleanChoice = cleanChoice.replace(/^(回复|Reply)[:：]\s*/i, '');
        choices.push(cleanChoice);
        return;
      }
      
      // Check for Narrative (lines completely enclosed in brackets)
      // Example: （你揉了揉眼睛...） or (You look around...)
      if (/^[\(（].*[\)）]$/.test(trimmed)) {
          // Strip the brackets for display as pure narrative text
          const content = trimmed.substring(1, trimmed.length - 1);
          parsedMessages.push({ text: content, sender: 'narrative' });
          return;
      }
      
      // Clean up character names for standard dialogue
      let sender: 'mia' | 'kai' = 'mia';
      if (/^(凯|Kai)[:：]/.test(trimmed)) {
          sender = 'kai';
      }
      
      const cleanText = trimmed.replace(/^(米娅|Mia|米|Me|未|未知|凯|Kai)[:：]\s*/i, '');
      
      // MODIFICATION: Apply Emoji formatting to the main text
      parsedMessages.push({ text: formatTextWithEmojis(cleanText), sender });
    });

    return {
      messages: parsedMessages,
      choices,
      systemNotes,
    };
  };

  const addMessage = (text: string, sender: 'user' | 'mia' | 'kai' | 'system' | 'narrative', choices?: string[]) => {
    const id = Math.random().toString(36).substr(2, 9);
    
    // Determine if we should wait for typing animation
    // Only animate if it's Mia or Kai AND it's not a media placeholder
    const isMedia = /\[(图片|Image|音频|Audio)[:：]/.test(text);
    if ((sender === 'mia' || sender === 'kai') && !isMedia) {
        setIsTextAnimating(true);
    } else {
        setIsTextAnimating(false);
    }

    const newMessage: Message = {
      id,
      sender,
      text,
      timestamp: new Date(),
      choices
    };
    setMessages(prev => [...prev, newMessage]);
    return id; 
  };

  // Callback passed to MessageBubble to trigger when typing finishes
  const handleTypingComplete = () => {
     // Enforce 0.6s delay before showing choices/input
     setTimeout(() => {
         setIsTextAnimating(false);
     }, 600);
  };

  const processImageGeneration = async (messageId: string, text: string) => {
    const match = text.match(/\[(图片|Image)[:：](.*?)\]/i);
    if (match && match[2]) {
       const description = match[2];
       try {
         // Direct call, no fake generation delay here if service is fast
         const base64Image = await generateGameImage(description);
         if (base64Image) {
           setMessages(prev => prev.map(msg => 
             msg.id === messageId ? { ...msg, imageUrl: base64Image } : msg
           ));
         }
       } catch (e) {
         console.error("Failed to generate image for message", messageId, e);
       }
    }
  };

  const handleAiResponse = async (rawText: string) => {
    const { messages: parsedMessages, choices, systemNotes } = parseResponse(rawText);

    setIsTyping(false);

    // 1. Process System Notes
    if (systemNotes.length > 0) {
      systemNotes.forEach(note => addMessage(note, 'system'));
      
      // Interruption Check
      const interruption = systemNotes.find(n => 
        n.includes("通讯已中断") || 
        n.includes("Communication Interrupted") || 
        n.includes("Connection Interrupted") ||
        n.includes("Signal Lost")
      );

      if (interruption) {
        setIsSystemBusy(true); // Mark system as busy/reconnecting
        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 1000); // 1s Shake
        
        // Clear any existing timer first
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        
        // Sequence: 2s delay -> Fail -> 4s delay -> Success
        reconnectTimeoutRef.current = setTimeout(() => {
             // Visual cue: Retry 1
             addMessage("ATTEMPTING RECONNECTION [1/3]...", 'system');
             
             setTimeout(async () => {
                 addMessage("CONNECTION FAILED. RETRYING...", 'system');
                 
                 setTimeout(async () => {
                    // Success
                    addMessage("SIGNAL_RECOVERY_PROTOCOL_INITIATED...", 'system');
                    setIsTyping(true);
                    
                    // Hidden prompt to AI to resume
                    const response = await sendMessageToMia("[System: Signal restored. Connection stable. Resume.]");
                    await handleAiResponse(response);
                    
                    reconnectTimeoutRef.current = null;
                    setIsSystemBusy(false); 
                 }, 4000); // 4s wait
             }, 2000); // 2s wait
             
        }, 1000);
      }

      if (parsedMessages.length > 0) {
        await new Promise(resolve => setTimeout(resolve, 800));
      }
    }

    // 2. Process Content Queue (Mia + Narrative)
    if (parsedMessages.length > 0) {
      for (let i = 0; i < parsedMessages.length; i++) {
        const item = parsedMessages[i];
        
        setIsTyping(true);
        // Delay calculations
        // Narrative reads faster or slower? Let's keep consistent timing for pacing.
        const delay = 1500 + Math.random() * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
        
        setIsTyping(false);
        const msgId = addMessage(item.text, item.sender);
        
        if (/\[(图片|Image)[:：]/.test(item.text)) {
           processImageGeneration(msgId, item.text);
        }

        if (i < parsedMessages.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 800));
        }
      }
    }

    // 3. Process Choices
    if (choices.length > 0) {
      if (parsedMessages.length > 0) {
          await new Promise(resolve => setTimeout(resolve, 500));
      }
      setCurrentChoices(choices);
    }
    
    setSignalStrength(prev => Math.max(10, Math.min(100, prev + (Math.random() * 10 - 5))));
  };

  const handleSend = async (text: string) => {
    if (!text.trim()) return;

    // If user interacts manually, cancel the auto-reconnect timer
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
    if (!window.confirm("WARNING: REBOOTING SYSTEM WILL ERASE MEMORY LOGS.\n\n确定要重启连接吗？当前进度将丢失。")) {
      return;
    }
    setMessages([]);
    setInputValue('');
    setCurrentChoices([]);
    setSignalStrength(INITIAL_SIGNAL_STRENGTH);
    setInitialLoading(true);
    setIsSystemBusy(false);
    setIsTextAnimating(false);
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    
    // Re-trigger auto start logic
    const response = await initializeChat();
    await handleAiResponse(response);
    setInitialLoading(false);
  };

  // --- SAVE / LOAD LOGIC ---

  const handleSaveGame = (slotId: number) => {
    const timeString = new Date().toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    
    // Find chapter info if available
    let summary = `存档 ${slotId} - ${timeString}`;
    const lastSystem = [...messages].reverse().find(m => m.sender === 'system' && (m.text.includes("Chapter") || m.text.includes("第")));
    if (lastSystem) {
        summary = `${lastSystem.text.replace(/\*\*/g, '')} - ${timeString}`;
    }

    const newSlot: SaveSlot = {
      id: slotId,
      timestamp: new Date().toISOString(),
      summary,
      messages: messages,
      signalStrength: signalStrength,
      currentChoices: currentChoices,
      serviceState: getServiceState() // Capture internal story state
    };

    const updatedSlots = saveSlots.filter(s => s.id !== slotId);
    updatedSlots.push(newSlot);
    updatedSlots.sort((a, b) => a.id - b.id); // Keep order 1-4

    setSaveSlots(updatedSlots);
    localStorage.setItem('echoes_save_slots', JSON.stringify(updatedSlots));
    alert("系统状态已成功归档。");
  };

  const handleLoadGame = async (slotId: number) => {
    const slot = saveSlots.find(s => s.id === slotId);
    if (!slot) return;

    if (!window.confirm(`确认读取存档 ${slot.id}？\n当前进度将被覆盖。`)) {
      return;
    }

    // 1. Restore UI State
    setMessages(slot.messages);
    setSignalStrength(slot.signalStrength);
    setCurrentChoices(slot.currentChoices);
    setInputValue('');
    setIsTyping(false);
    setIsSystemBusy(false);
    setIsTextAnimating(false);
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    
    // 2. Restore Internal Service State (Critical for Offline Script continuity)
    if (slot.serviceState) {
        restoreServiceState(slot.serviceState);
    }
    
    // 3. Restore AI Session
    await restoreChatSession(slot.messages);

    setShowSaveMenu(false);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, currentChoices, isTextAnimating]);

  // Determine input activity state
  // STRICTER LOGIC: Only show glow if strictly idle, not waiting for reconnect, not loading
  const isInputActive = !isTyping && !isTextAnimating && currentChoices.length === 0 && !initialLoading && !isSystemBusy && !reconnectTimeoutRef.current;

  // ------------------------------------------------------------------
  // RENDER
  // ------------------------------------------------------------------
  return (
    <div className={`flex flex-col h-full max-w-lg mx-auto bg-cyber-black/95 border-x border-slate-800 shadow-[0_0_50px_rgba(0,0,0,0.8)] relative overflow-hidden backdrop-blur-sm ${isShaking ? 'animate-[glitch_0.2s_ease-in-out_infinite]' : ''}`}>
      
      {/* Header / Status Bar */}
      <div className="bg-cyber-dark/80 backdrop-blur-md border-b border-white/10 p-3 flex justify-between items-center z-20 sticky top-0 shadow-lg">
        <div className="flex items-center gap-3">
           <div className="relative">
             <div className="w-3 h-3 rounded-full bg-neon-pink animate-pulse"></div>
             <div className="absolute inset-0 rounded-full bg-neon-pink animate-ping opacity-75"></div>
           </div>
           <div>
             <h1 className="text-base font-bold tracking-widest text-white font-sans" style={{textShadow: '0 0 10px rgba(255,255,255,0.5)'}}>
               ECHO_LINK <span className="text-neon-pink">///</span>
             </h1>
             <div className="text-[9px] text-slate-400 font-mono tracking-[0.2em] leading-none">TEMPORAL CONNECTION ESTABLISHED</div>
           </div>
        </div>
        
        <div className="flex items-center gap-3">
             {/* Time Display */}
             <div className="text-neon-cyan font-mono text-sm font-bold tracking-widest drop-shadow-[0_0_5px_rgba(0,243,255,0.5)] hidden sm:block">
                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
             </div>

             {/* Save/Archive Button */}
             <button
               onClick={() => setShowSaveMenu(true)}
               className="group px-2 py-1 border border-neon-cyan/30 bg-slate-900/50 hover:bg-neon-cyan/10 hover:border-neon-cyan text-neon-cyan text-[10px] font-mono tracking-widest flex items-center gap-1 transition-all"
             >
               {/* MODIFICATION: Translated text */}
               <span>存档</span>
               <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3 h-3">
                 <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
               </svg>
             </button>

             {/* Restart Button */}
             <button 
               onClick={handleRestart}
               className="group relative p-1.5 text-slate-500 hover:text-neon-pink transition-colors"
               title="Reboot System"
             >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 group-hover:animate-spin">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                </svg>
             </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2 relative z-10">
        <div className="fixed inset-0 pointer-events-none opacity-5 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]"></div>

        {initialLoading && (
           <div className="flex items-center justify-center h-full flex-col gap-4 text-neon-cyan animate-pulse">
              <div className="w-12 h-12 border-4 border-t-transparent border-neon-cyan rounded-full animate-spin"></div>
              <div className="text-sm font-mono tracking-widest">INITIALIZING LINK...</div>
           </div>
        )}

        {messages.map((msg, idx) => (
          <MessageBubble 
            key={msg.id} 
            message={msg} 
            isLast={idx === messages.length - 1} 
            onTypingComplete={handleTypingComplete}
          />
        ))}
        
        {isTyping && (
          <div className="flex justify-start animate-fade-in pl-14">
             <div className="bg-slate-900/80 px-4 py-3 rounded-sm border-l-2 border-neon-pink shadow-[0_0_15px_rgba(255,0,85,0.1)]">
               <div className="flex gap-1.5">
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                 <div className="w-1.5 h-1.5 bg-neon-pink rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
               </div>
             </div>
          </div>
        )}

        {/* Explicit Choices Buttons */}
        {/* ADDED: Slow fade transition for choices, wait for typing animation */}
        {!isTyping && !isTextAnimating && currentChoices.length > 0 && (
          <div className="flex flex-col gap-3 mt-6 pl-4 pr-4 pb-4 opacity-0 animate-[fadeIn_1.5s_ease-out_forwards]">
            {currentChoices.map((choice, idx) => {
              const isCritical = choice.includes('⚠️');
              return (
              <button
                key={idx}
                onClick={() => handleSend(choice)}
                className={`w-full text-left p-4 relative group overflow-hidden transition-all duration-300 ${isCritical ? 'border border-red-500/50 shadow-[0_0_15px_rgba(255,0,0,0.2)]' : ''}`}
              >
                {/* Background Styling */}
                <div className={`absolute inset-0 bg-slate-900/90 transform skew-x-[-12deg] transition-all ${
                  isCritical 
                    ? 'border-red-500/30 group-hover:bg-red-900/20 group-hover:border-red-500' 
                    : 'border-neon-cyan/30 group-hover:bg-neon-cyan/10 group-hover:border-neon-cyan'
                }`}></div>
                
                {/* Side Accent Bar */}
                <div className={`absolute left-0 top-0 bottom-0 w-1 transform skew-x-[-12deg] translate-x-[-5px] group-hover:translate-x-0 transition-transform duration-300 ${
                  isCritical ? 'bg-red-600' : 'bg-neon-cyan'
                }`}></div>
                
                {/* Text Content */}
                <span className={`relative z-10 flex items-center text-sm font-sans transition-all ${
                  isCritical 
                    ? 'text-red-100 group-hover:text-white group-hover:shadow-[0_0_10px_rgba(255,0,0,0.5)]'
                    : 'text-slate-200 group-hover:text-white group-hover:shadow-[0_0_10px_rgba(255,255,255,0.5)]'
                }`}>
                   <span className={`${isCritical ? 'text-red-500' : 'text-neon-cyan'} mr-3 font-mono text-xs`}>
                     {String.fromCharCode(65 + idx)} //
                   </span> 
                   {choice}
                </span>
              </button>
            )})}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="bg-cyber-dark border-t border-slate-800 p-4 z-20 relative">
        <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-neon-cyan to-transparent opacity-50"></div>
        <div className="flex gap-3">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend(inputValue)}
            placeholder={currentChoices.length > 0 ? "输入已锁定：请点击上方选项" : "可以自行输入内容..."}
            disabled={!isInputActive && !inputValue}
            className={`flex-1 bg-slate-950/50 border rounded-sm px-4 py-3 text-sm focus:outline-none focus:border-neon-cyan focus:shadow-[0_0_10px_rgba(0,243,255,0.2)] disabled:opacity-30 disabled:cursor-not-allowed text-neon-cyan font-mono tracking-wide transition-all ${
              isInputActive 
                ? 'border-neon-cyan/50 shadow-[0_0_5px_rgba(0,243,255,0.1)] placeholder-slate-400' 
                : 'border-slate-700 placeholder-slate-600'
            }`}
          />
          <button
            onClick={() => handleSend(inputValue)}
            disabled={isTyping || !inputValue.trim() || currentChoices.length > 0 || initialLoading}
            className="bg-neon-pink/90 hover:bg-neon-pink text-white px-6 py-2 rounded-sm transition-all shadow-[0_0_15px_rgba(255,0,85,0.4)] hover:shadow-[0_0_25px_rgba(255,0,85,0.6)] disabled:opacity-30 disabled:cursor-not-allowed disabled:shadow-none clip-corner-tr"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
            </svg>
          </button>
        </div>
      </div>

      {/* SAVE / LOAD MODAL */}
      {showSaveMenu && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-sm bg-cyber-dark border border-neon-cyan/50 shadow-[0_0_30px_rgba(0,243,255,0.2)] p-6 relative">
             <button 
               onClick={() => setShowSaveMenu(false)}
               className="absolute top-2 right-2 text-slate-500 hover:text-white"
             >
               <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
               </svg>
             </button>

             {/* MODIFICATION: Translated Header */}
             <h2 className="text-xl font-bold text-neon-cyan mb-6 tracking-widest border-b border-neon-cyan/20 pb-2">
               记忆存档 (MEMORY ARCHIVES)
             </h2>

             <div className="space-y-4">
               {[1, 2, 3, 4].map(slotId => {
                 const slot = saveSlots.find(s => s.id === slotId);
                 return (
                   <div key={slotId} className="flex flex-col gap-2 p-3 bg-slate-900/50 border border-slate-700 hover:border-neon-pink/50 transition-colors">
                      <div className="flex justify-between items-center">
                         {/* MODIFICATION: Translated Slot Label */}
                         <span className="text-xs text-neon-pink font-mono">存档 {slotId}</span>
                         <span className="text-[10px] text-slate-400 font-mono">
                           {/* MODIFICATION: Translated Empty State */}
                           {slot ? slot.timestamp.split('T')[0] : "空"}
                         </span>
                      </div>
                      <div className="text-sm text-white font-sans truncate">
                        {/* MODIFICATION: Translated No Data */}
                        {slot ? slot.summary : "无记录数据"}
                      </div>
                      
                      <div className="flex gap-2 mt-2">
                         <button 
                           onClick={() => handleSaveGame(slotId)}
                           className="flex-1 bg-slate-800 hover:bg-neon-cyan/20 hover:text-neon-cyan text-xs py-1 border border-slate-600 transition-all"
                         >
                           {/* MODIFICATION: Translated Save Button */}
                           保存
                         </button>
                         {slot && (
                           <button 
                             onClick={() => handleLoadGame(slotId)}
                             className="flex-1 bg-neon-pink/10 hover:bg-neon-pink/30 text-neon-pink border border-neon-pink/30 text-xs py-1 transition-all"
                           >
                             {/* MODIFICATION: Translated Load Button */}
                             读取
                           </button>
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
