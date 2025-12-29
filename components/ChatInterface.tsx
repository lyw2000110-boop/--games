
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

interface ChatInterfaceProps {
  onImageClick: (url: string) => void;
  onSettingsClick: () => void;
  playSfx: (type: 'click' | 'receive' | 'system') => void;
  bgmRef: React.RefObject<HTMLAudioElement | null>;
}

interface ParsedMessage {
  text: string;
  sender: 'mia' | 'narrative' | 'kai';
}

const TYPING_SPEED = 70; 
const ACTIVE_SESSION_KEY = 'echoes_active_session';
const SAVE_SLOTS_KEY = 'echoes_save_slots';

const ChatInterface: React.FC<ChatInterfaceProps> = ({ onImageClick, onSettingsClick, playSfx, bgmRef }) => {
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
  const [isTextAnimating, setIsTextAnimating] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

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
        addMessage("连接失败。内核崩溃。", 'system');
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
    
    if (sender === 'mia' || sender === 'kai') playSfx('receive');
    if (sender === 'system') playSfx('system');
    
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

    // Dynamic BGM change based on character
    if (parsedMessages.some(m => m.sender === 'kai') && bgmRef.current) {
      bgmRef.current.src = "https://assets.mixkit.co/music/preview/mixkit-tense-sci-fi-drone-background-2491.mp3";
      bgmRef.current.play();
    }

    if (systemNotes.length > 0) systemNotes.forEach(note => addMessage(note, 'system'));
    
    for (const item of parsedMessages) {
      setIsTyping(true);
      await new Promise(r => setTimeout(r, 1200 + Math.random() * 800));
      setIsTyping(false);
      const msgId = addMessage(item.text, item.sender);
      if (/\[(图片|Image)[:：]/.test(item.text)) {
         const match = item.text.match(/\[.*?[:：](.*?)\]/);
         if (match) {
           const img = await generateGameImage(match[1]);
           if (img) setMessages(prev => prev.map(m => m.id === msgId ? { ...m, imageUrl: img } : m));
         }
      }
      const readingDelay = Math.min(item.text.length * 20 + 800, 3000);
      await new Promise(r => setTimeout(r, readingDelay));
    }

    if (isEnded) {
      setIsGameEnded(true);
      if (bgmRef.current) {
        bgmRef.current.src = "https://assets.mixkit.co/music/preview/mixkit-sad-ambient-space-drone-background-2493.mp3";
        bgmRef.current.play();
      }
    } else setCurrentChoices(choices);
  };

  const handleSend = async (text: string) => {
    if (!text.trim() || isGameEnded || isTyping || isTextAnimating) return;
    playSfx('click');
    addMessage(text, 'user');
    setInputValue('');
    setCurrentChoices([]);
    setIsTyping(true);
    const response = await sendMessageToMia(text);
    await handleAiResponse(response);
  };

  const handleRestart = async () => {
    playSfx('system');
    if (!window.confirm("确定要重置连接吗？所有的未存档进度将丢失。")) return;
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    window.location.reload();
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, currentChoices, isTextAnimating]);

  const isInputLocked = isTyping || isTextAnimating || currentChoices.length > 0 || isGameEnded;

  return (
    <div className={`flex flex-col h-full w-full bg-cyber-black/90 border border-slate-800 rounded-xl sm:rounded-2xl shadow-[0_0_80px_rgba(0,0,0,0.9)] relative overflow-hidden backdrop-blur-md terminal-glow`}>
      {/* Header */}
      <div className="bg-cyber-dark/90 border-b border-white/5 p-3 sm:p-4 flex justify-between items-center z-20 sticky top-0 backdrop-blur-xl">
        <div className="flex items-center gap-3 sm:gap-4">
           <div className="relative flex items-center justify-center">
             <div className={`w-2 h-2 rounded-full ${isGameEnded ? 'bg-red-500 shadow-[0_0_10px_#ef4444]' : 'bg-neon-pink shadow-[0_0_10px_#ff0055] animate-pulse'}`}></div>
           </div>
           <div>
             <div className="text-[10px] sm:text-xs font-bold tracking-[0.3em] text-white/90 font-mono">LINK_0X2FA9</div>
             <div className="text-[8px] sm:text-[9px] text-neon-cyan/60 font-mono uppercase tracking-widest leading-none mt-0.5">
                {isTyping ? '接收中...' : '在线'}
             </div>
           </div>
        </div>
        
        <div className="flex items-center gap-1 sm:gap-2">
             <button onClick={onSettingsClick} className="p-2 text-slate-400 hover:text-neon-cyan transition-all group relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 group-hover:rotate-45 transition-transform"><path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
             </button>
             <button onClick={() => { playSfx('click'); setShowSaveMenu(true); }} className="p-2 text-slate-200 hover:text-neon-cyan hover:bg-neon-cyan/10 rounded-md transition-all group relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 sm:w-5.5 sm:h-5.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0 3 3m-3-3-3 3M6.75 19.5a4.5 4.5 0 0 1-1.41-8.775 5.25 5.25 0 0 1 10.233-2.33 3 3 0 0 1 3.758 3.848A3.752 3.752 0 0 1 18 19.5H6.75Z" /></svg>
             </button>
             <button onClick={handleRestart} className="p-2 text-slate-200 hover:text-neon-pink hover:bg-neon-pink/10 rounded-md transition-all group relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 sm:w-5.5 sm:h-5.5"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" /></svg>
             </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4 relative z-10 scroll-smooth">
        {initialLoading && (
           <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-cyber-black z-50">
              <div className="w-10 h-10 border-2 border-neon-cyan border-t-transparent rounded-full animate-spin"></div>
              <div className="text-[9px] font-mono tracking-[0.4em] text-neon-cyan animate-pulse uppercase text-center px-4">建立时空链路中...</div>
           </div>
        )}
        
        {messages.map((msg, idx) => (
          <MessageBubble key={msg.id} message={msg} isLast={idx === messages.length - 1} onTypingComplete={() => setIsTextAnimating(false)} typingSpeed={TYPING_SPEED} onImageClick={onImageClick} />
        ))}

        {isTyping && (
          <div className="flex justify-start pl-12 animate-fade-in mb-4">
             <div className="bg-slate-900/40 px-3 py-2 rounded-md border border-neon-pink/20">
               <div className="flex gap-1.5 items-center h-3">
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce"></div>
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce [animation-delay:0.2s]"></div>
                 <div className="w-1 h-1 bg-neon-pink rounded-full animate-bounce [animation-delay:0.4s]"></div>
               </div>
             </div>
          </div>
        )}

        {!isTyping && !isTextAnimating && currentChoices.length > 0 && !isGameEnded && (
          <div className="flex flex-col items-stretch gap-2.5 mt-6 mb-4 animate-fade-in w-full max-w-[92%] mx-auto">
            <div className="text-[9px] font-mono text-neon-cyan/40 tracking-[0.2em] uppercase mb-1 text-center">需要选择同步协议</div>
            {currentChoices.map((choice, idx) => (
              <button key={idx} onClick={() => handleSend(choice)} className="group relative bg-slate-950/40 hover:bg-neon-cyan/5 text-neon-cyan border border-neon-cyan/30 px-4 py-3 text-[11px] sm:text-[13px] font-sans tracking-wide transition-all rounded-sm hover:border-neon-cyan active:scale-[0.98] text-left clip-corner-tr">
                <span className="opacity-40 font-mono mr-2">{String.fromCharCode(65 + idx)}.</span>
                {choice}
              </button>
            ))}
          </div>
        )}
        <div ref={messagesEndRef} className="h-6" />
      </div>

      {/* Input Area */}
      <div className="bg-cyber-dark/80 border-t border-white/5 p-3 sm:p-5 z-20 backdrop-blur-xl">
        <div className="flex gap-2.5 max-w-full mx-auto">
          <input type="text" value={inputValue} onChange={(e) => setInputValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSend(inputValue)} placeholder={isGameEnded ? "信号已丢失" : (currentChoices.length > 0 ? "协议已锁定" : "输入指令...")} disabled={isInputLocked} className="flex-1 bg-slate-900/50 border border-slate-700/50 rounded-sm px-3.5 py-3 text-[11px] sm:text-xs focus:outline-none focus:border-neon-cyan/60 text-white font-mono placeholder:text-slate-600 transition-all disabled:opacity-50" />
          <button onClick={() => handleSend(inputValue)} disabled={isInputLocked || !inputValue.trim()} className="bg-neon-pink hover:bg-neon-pink/80 text-white px-4 sm:px-7 py-3 rounded-sm transition-all shadow-[0_0_15px_rgba(255,0,85,0.2)] disabled:opacity-20 disabled:grayscale flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0.926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 003.478 2.405z" /></svg>
          </button>
        </div>
      </div>

      {/* Save Menu Overlay */}
      {showSaveMenu && (
        <div className="absolute inset-0 z-[100] bg-black/95 backdrop-blur-xl flex items-center justify-center p-5 animate-fade-in">
          <div className="w-full max-w-[340px] bg-cyber-dark border border-neon-cyan/40 p-5 rounded-lg shadow-[0_0_50px_rgba(0,243,255,0.1)]">
             <div className="flex justify-between items-center mb-6 border-b border-white/10 pb-3">
               <h2 className="text-[12px] font-bold text-neon-cyan tracking-[0.3em] uppercase font-mono flex items-center gap-2">存档管理器</h2>
               <button onClick={() => { playSfx('click'); setShowSaveMenu(false); }} className="text-slate-500 hover:text-white transition-colors p-1">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
               </button>
             </div>
             <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
               {[1, 2, 3].map(slotId => {
                 const slot = saveSlots.find(s => s.id === slotId);
                 return (
                   <div key={slotId} className={`p-4 rounded-md transition-all border ${slot ? 'bg-slate-900/60 border-neon-cyan/20' : 'bg-slate-950/20 border-slate-800 opacity-60'}`}>
                      <div className="flex justify-between items-center mb-2">
                         <span className={`text-[10px] font-mono tracking-widest uppercase ${slot ? 'text-neon-cyan' : 'text-slate-600'}`}>记忆槽位 0{slotId}</span>
                      </div>
                      <div className="flex gap-2.5">
                         <button onClick={() => { playSfx('click'); /* save logic */ }} className="flex-1 bg-slate-800/80 hover:bg-neon-cyan/20 text-white text-[9px] font-mono py-2 rounded border border-slate-700 hover:border-neon-cyan/50 transition-all uppercase">{slot ? "覆盖" : "保存"}</button>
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
