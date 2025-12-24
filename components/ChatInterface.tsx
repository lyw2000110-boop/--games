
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

const TYPING_SPEED = 70; 
const ACTIVE_SESSION_KEY = 'echoes_active_session';
const SAVE_SLOTS_KEY = 'echoes_save_slots';

const ChatInterface: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false); 
  const [signalStrength, setSignalStrength] = useState(INITIAL_SIGNAL_STRENGTH);
  const [currentChoices, setCurrentChoices] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isGameEnded, setIsGameEnded] = useState(false); 
  
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlot[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  
  const [isSystemBusy, setIsSystemBusy] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [isTextAnimating, setIsTextAnimating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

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

  useEffect(() => {
    const savedSlots = localStorage.getItem(SAVE_SLOTS_KEY);
    if (savedSlots) {
      try {
        const parsed = JSON.parse(savedSlots);
        setSaveSlots(parsed.map((slot: any) => ({
           ...slot,
           messages: slot.messages.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }))
        })));
      } catch (e) { console.error(e); }
    }

    const startSession = async () => {
      const activeData = localStorage.getItem(ACTIVE_SESSION_KEY);
      if (activeData) {
        try {
          const parsed = JSON.parse(activeData);
          const fixedMessages = parsed.messages.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }));
          setMessages(fixedMessages);
          setSignalStrength(parsed.signalStrength || INITIAL_SIGNAL_STRENGTH);
          setCurrentChoices(parsed.currentChoices || []);
          setIsGameEnded(parsed.isGameEnded || false);
          if (parsed.serviceState) restoreServiceState(parsed.serviceState);
          await restoreChatSession(fixedMessages);
          setInitialLoading(false);
          return;
        } catch (e) { console.error(e); }
      }

      setIsTyping(true);
      try {
        const response = await initializeChat();
        await handleAiResponse(response);
      } catch (e) {
        addMessage("Connection Failure. Kernel Panic.", 'system');
      } finally {
        setInitialLoading(false);
      }
    };

    startSession();
  }, []); 

  const addMessage = (text: string, sender: 'user' | 'mia' | 'kai' | 'system' | 'narrative') => {
    const id = Math.random().toString(36).substr(2, 9);
    const isMedia = /\[(图片|Image|音频|Audio)[:：]/.test(text);
    if ((sender === 'mia' || sender === 'kai') && !isMedia) setIsTextAnimating(true);
    else setIsTextAnimating(false);
    setMessages(prev => [...prev, { id, sender, text, timestamp: new Date() }]);
    return id; 
  };

  const handleAiResponse = async (rawText: string) => {
    const lines = rawText.split('\n');
    const parsedMessages: ParsedMessage[] = [];
    const choices: string[] = [];
    const systemNotes: string[] = [];
    let isEnded = false;

    lines.forEach(line => {
      let trimmed = line.replace(/\*+/g, '').trim();
      if (!trimmed || /^(\*\*?)?(Chapter|第[一二三四五]章|第一阶段)/i.test(trimmed)) return;
      if (trimmed.includes('(End of Story)') || trimmed.includes('GAME OVER')) isEnded = true;
      if (trimmed.startsWith('[系统') || trimmed.startsWith('[System')) { systemNotes.push(trimmed); return; }
      
      const choiceMatch = trimmed.match(/^[A-Za-z](\.|\)|、|：|:)?\s*(.*)/);
      if (choiceMatch && (choiceMatch[1] || (choiceMatch[0].length < 50 && !choiceMatch[0].includes(' ')))) {
          choices.push(choiceMatch[2] || trimmed); return;
      }

      if (/^[\(（].*[\)）]$/.test(trimmed)) {
          parsedMessages.push({ text: trimmed.slice(1, -1), sender: 'narrative' });
          return;
      }

      let sender: 'mia' | 'narrative' | 'kai' = 'mia';
      if (/^(凯|Kai)[:：]/.test(trimmed)) sender = 'kai';
      let cleanText = trimmed.replace(/^(米娅|Mia|凯|Kai)[:：]\s*/i, '');
      if (cleanText) parsedMessages.push({ text: cleanText, sender });
    });

    setIsTyping(false);
    if (systemNotes.length > 0) systemNotes.forEach(note => addMessage(note, 'system'));
    
    for (const item of parsedMessages) {
      setIsTyping(true);
      await new Promise(r => setTimeout(r, 800 + Math.random() * 400));
      setIsTyping(false);
      const msgId = addMessage(item.text, item.sender);
      if (/\[(图片|Image)[:：]/.test(item.text)) {
         const match = item.text.match(/\[.*?[:：](.*?)\]/);
         if (match) {
           const img = await generateGameImage(match[1]);
           if (img) setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageUrl: img } : m));
         }
      }
      await new Promise(r => setTimeout(r, item.text.length * 30 + 1000));
    }

    if (isEnded) setIsGameEnded(true);
    else setCurrentChoices(choices);
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isGameEnded || isTyping || isTextAnimating) return;
    addMessage(text, 'user');
    setInputValue('');
    setCurrentChoices([]);
    setIsTyping(true);
    const response = await sendMessageToMia(text);
    await handleAiResponse(response);
  };

  const handleRestart = async () => {
    if (!window.confirm("确定要重置连接吗？")) return;
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    window.location.reload();
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, currentChoices, isTextAnimating]);

  const isInputLocked = isTyping || isTextAnimating || currentChoices.length > 0 || isGameEnded;

  return (
    <div className={`flex flex-col h-full w-full bg-cyber-black/90 border border-slate-800 sm:rounded-2xl shadow-[0_0_80px_rgba(0,0,0,0.9)] relative overflow-hidden backdrop-blur-md terminal-glow ${isShaking ? 'animate-[glitch_0.2s_infinite]' : ''}`}>
      {/* Header */}
      <div className="bg-cyber-dark/90 border-b border-white/5 p-4 flex justify-between items-center z-20 sticky top-0 backdrop-blur-xl">
        <div className="flex items-center gap-4">
           <div className="relative flex items-center justify-center">
             <div className={`w-2.5 h-2.5 rounded-full ${isGameEnded ? 'bg-red-500 shadow-[0_0_10px_#ef4444]' : 'bg-neon-pink shadow-[0_0_10px_#ff0055] animate-pulse'}`}></div>
           </div>
           <div>
             <div className="text-xs font-bold tracking-[0.3em] text-white/90 font-mono">LINK_0X2FA9</div>
             <div className="text-[9px] text-neon-cyan/60 font-mono uppercase tracking-widest leading-none mt-0.5">
                {isTyping ? 'Receiving Data...' : 'Terminal Online'}
             </div>
           </div>
        </div>
        
        <div className="flex items-center gap-4">
             <div className="text-neon-cyan/40 font-mono text-[10px] tracking-widest hidden xs:block">
                SYNC_TIME: {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
             </div>
             <div className="flex gap-2">
               <button onClick={() => setShowSaveMenu(true)} className="p-2 text-slate-400 hover:text-neon-cyan hover:bg-neon-cyan/10 rounded-md transition-all">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" /></svg>
               </button>
               <button onClick={handleRestart} className="p-2 text-slate-400 hover:text-neon-pink hover:bg-neon-pink/10 rounded-md transition-all">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
               </button>
             </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 relative z-10 scroll-smooth">
        {initialLoading && (
           <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-cyber-black z-50">
              <div className="w-12 h-12 border-2 border-neon-cyan border-t-transparent rounded-full animate-spin"></div>
              <div className="text-[10px] font-mono tracking-[0.4em] text-neon-cyan animate-pulse uppercase">Establishing Temporal Link...</div>
           </div>
        )}
        
        {messages.map((msg, idx) => (
          <MessageBubble 
            key={msg.id} 
            message={msg} 
            isLast={idx === messages.length - 1} 
            onTypingComplete={() => setIsTextAnimating(false)} 
            typingSpeed={TYPING_SPEED} 
          />
        ))}

        {isTyping && (
          <div className="flex justify-start pl-14">
             <div className="bg-slate-900/40 px-4 py-3 rounded-md border border-neon-pink/20">
               <div className="flex gap-1.5 items-center h-4">
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce"></div>
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce [animation-delay:0.2s]"></div>
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce [animation-delay:0.4s]"></div>
               </div>
             </div>
          </div>
        )}

        {/* Dynamic Choice Buttons - Reverted to centered/stretch layout and clip-corner-tr */}
        {!isTyping && !isTextAnimating && currentChoices.length > 0 && !isGameEnded && (
          <div className="flex flex-col items-stretch gap-3 mt-8 mb-4 animate-fade-in w-full max-w-[90%] mx-auto">
            <div className="text-[10px] font-mono text-neon-cyan/40 tracking-[0.3em] uppercase mb-1 text-center">Protocol Selection Required</div>
            {currentChoices.map((choice, idx) => (
              <button 
                key={idx} 
                onClick={() => handleSend(choice)} 
                className="group relative bg-slate-950/40 hover:bg-neon-cyan/5 text-neon-cyan border border-neon-cyan/30 px-5 py-3.5 text-xs sm:text-sm font-sans tracking-wide transition-all rounded-sm hover:border-neon-cyan active:scale-[0.98] text-left clip-corner-tr"
              >
                <span className="opacity-40 font-mono mr-3">{String.fromCharCode(65 + idx)}.</span>
                {choice}
                <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </div>
              </button>
            ))}
          </div>
        )}
        <div ref={messagesEndRef} className="h-8" />
      </div>

      {/* Input Area */}
      <div className="bg-cyber-dark/80 border-t border-white/5 p-4 sm:p-5 z-20 backdrop-blur-xl">
        <div className="flex gap-3 max-w-full mx-auto">
          <input
            type="text" 
            value={inputValue} 
            onChange={(e) => setInputValue(e.target.value)} 
            onKeyDown={(e) => e.key === 'Enter' && handleSend(inputValue)}
            placeholder={isGameEnded ? "SIGNAL_LOST_RECONNECTING..." : (currentChoices.length > 0 ? "PROTOCOL_LOCKED" : "Transmit message...")}
            disabled={isInputLocked}
            className="flex-1 bg-slate-900/50 border border-slate-700/50 rounded-sm px-4 py-3.5 text-xs sm:text-sm focus:outline-none focus:border-neon-cyan/60 text-white font-mono placeholder:text-slate-600 transition-all disabled:opacity-50"
          />
          <button 
            onClick={() => handleSend(inputValue)} 
            disabled={isInputLocked || !inputValue.trim()} 
            className="bg-neon-pink hover:bg-neon-pink/80 text-white px-5 sm:px-7 py-3 rounded-sm transition-all shadow-[0_0_20px_rgba(255,0,85,0.3)] disabled:opacity-20 disabled:grayscale flex items-center justify-center"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4"><path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0.926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 003.478 2.405z" /></svg>
          </button>
        </div>
      </div>

      {/* Save Menu Overlay */}
      {showSaveMenu && (
        <div className="absolute inset-0 z-[100] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in">
          <div className="w-full max-w-[360px] bg-cyber-dark border border-neon-cyan/20 p-6 rounded-lg shadow-2xl">
             <div className="flex justify-between items-center mb-6 border-b border-white/5 pb-4">
               <h2 className="text-sm font-bold text-neon-cyan tracking-[0.3em] uppercase font-mono">Archive_Manager</h2>
               <button onClick={() => setShowSaveMenu(false)} className="text-slate-500 hover:text-white transition-colors">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
               </button>
             </div>
             
             <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1">
               {[1, 2, 3].map(slotId => {
                 const slot = saveSlots.find(s => s.id === slotId);
                 return (
                   <div key={slotId} className="p-4 bg-slate-900/40 border border-slate-800 rounded-sm hover:border-neon-pink/40 transition-all">
                      <div className="flex justify-between items-center mb-2">
                         <span className="text-[10px] text-neon-pink font-mono tracking-widest uppercase">Memory_Slot_0{slotId}</span>
                         <span className="text-[9px] text-slate-500 font-mono">{slot ? slot.timestamp.split('T')[0] : "Empty"}</span>
                      </div>
                      <div className="text-[11px] text-white/70 font-sans mb-4 line-clamp-1">{slot ? slot.summary : "No synchronization recorded"}</div>
                      <div className="flex gap-2">
                         <button 
                            onClick={() => {
                              const timeStr = new Date().toLocaleString();
                              const lastMsg = [...messages].reverse().find(m => m.sender === 'mia' || m.sender === 'user');
                              const summary = lastMsg ? `${lastMsg.text.substring(0, 20)}...` : `Log ${timeStr}`;
                              const newSlot: SaveSlot = { id: slotId, timestamp: new Date().toISOString(), summary, messages, signalStrength: 100, currentChoices: [], serviceState: getServiceState() };
                              const nextSlots = saveSlots.filter(s => s.id !== slotId).concat(newSlot).sort((a,b)=>a.id-b.id);
                              setSaveSlots(nextSlots);
                              localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(nextSlots));
                            }} 
                            className="flex-1 bg-slate-800 hover:bg-neon-cyan/20 text-white text-[9px] font-mono py-2 rounded-sm border border-slate-700 tracking-widest transition-all uppercase"
                         >
                            Write
                         </button>
                         {slot && (
                           <button 
                              onClick={() => {
                                if(window.confirm("Restore this state?")) {
                                  setMessages(slot.messages);
                                  setCurrentChoices(slot.currentChoices || []);
                                  if (slot.serviceState) restoreServiceState(slot.serviceState);
                                  setShowSaveMenu(false);
                                }
                              }} 
                              className="flex-1 bg-neon-pink/10 hover:bg-neon-pink/30 text-neon-pink border border-neon-pink/30 text-[9px] font-mono py-2 rounded-sm tracking-widest transition-all uppercase"
                           >
                              Load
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
