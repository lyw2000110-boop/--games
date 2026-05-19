
import React from 'react';
import { Message } from '../types';
import Typewriter from './Typewriter';

interface MessageBubbleProps {
  message: Message;
  isLast: boolean;
  onTypingComplete?: () => void;
  typingSpeed?: number;
  onImageClick?: (url: string) => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ 
  message, 
  isLast, 
  onTypingComplete, 
  typingSpeed = 50,
  onImageClick
}) => {
  const isMia = message.sender === 'mia';
  const isKai = message.sender === 'kai';
  const isSystem = message.sender === 'system';
  const isNarrative = message.sender === 'narrative';
  
  if (isSystem) {
    const cleanText = message.text.replace(/^\[?系统(提示)?：?|\[System\]/i, '').replace(/\]$/, '').trim();
    return (
      <div className="flex flex-col items-center justify-center my-2 animate-fade-in w-full px-4 opacity-80">
         <div className="text-[9px] text-neon-green/80 font-mono tracking-wider text-center border-l-2 border-neon-green/30 pl-2">
            <span className="opacity-50 mr-2">LOG:</span>
            {cleanText}
         </div>
      </div>
    );
  }

  if (isNarrative) {
    return (
      <div className="flex w-full justify-center my-6 animate-fade-in px-8 relative">
        <span className="text-[10px] sm:text-xs text-neon-cyan/50 font-medium font-sans text-center leading-relaxed max-w-[90%] tracking-widest italic">
          {message.text}
        </span>
      </div>
    );
  }

  const hasImageTag = message.text.includes('[图片：') || message.text.includes('[Image:');
  const isAudio = message.text.includes('[音频：') || message.text.includes('[Audio:');
  const isLoadingImage = hasImageTag && !message.imageUrl;
  
  let content: React.ReactNode = message.text;

  if (message.imageUrl) {
     content = (
      <div className="flex flex-col gap-1.5 mt-1">
        <div 
          className={`relative overflow-hidden rounded-sm w-40 sm:w-56 bg-black border border-neon-cyan/50 shadow-[0_0_15px_rgba(0,243,255,0.15)] group cursor-zoom-in transition-transform hover:scale-[1.02] ${isMia ? 'cyber-noise' : ''}`}
          onClick={() => onImageClick?.(message.imageUrl!)}
        >
           <img 
             src={message.imageUrl} 
             alt="Transmission" 
             className="object-contain w-full h-auto animate-fade-in opacity-80 group-hover:opacity-100 transition-opacity"
           />
           <div className="absolute top-1 left-1 text-[5px] text-neon-cyan font-mono bg-black/60 px-1 border border-neon-cyan/30 uppercase">
             Frag_Data
           </div>
           <div className="absolute inset-0 bg-neon-cyan/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 text-neon-cyan drop-shadow-[0_0_8px_rgba(0,243,255,0.8)]">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607ZM10.5 7.5v6m3-3h-6" />
              </svg>
           </div>
        </div>
        <div className="text-[7px] text-neon-cyan/70 font-mono tracking-widest uppercase flex items-center gap-1.5">
          <div className="w-1 h-1 bg-neon-cyan/50 rounded-full animate-pulse"></div>
          <span>VISUAL_DECODED</span>
        </div>
      </div>
    );
  } else if (isLoadingImage) {
    content = (
      <div className="flex flex-col gap-1.5 p-2 border border-dashed border-neon-pink/50 bg-neon-pink/5 rounded-sm w-[160px] h-[80px] items-center justify-center relative overflow-hidden">
        <div className="w-4 h-4 border-2 border-neon-pink border-t-transparent rounded-full animate-spin"></div>
        <div className="text-[8px] text-neon-pink font-mono animate-pulse text-center leading-tight">SYNCING_DATA...</div>
      </div>
    );
  } else if (isAudio) {
    content = (
      <div className="flex items-center gap-2.5 bg-cyber-dark/80 p-2 rounded-sm border border-neon-purple/50">
        <div className="w-6 h-6 rounded-full bg-neon-purple/20 border border-neon-purple flex items-center justify-center animate-pulse-fast">
          <svg className="w-3 h-3 text-neon-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /></svg>
        </div>
        <div className="flex flex-col">
           <div className="flex gap-0.5 items-end h-3 w-20 overflow-hidden mb-0.5">
             {[...Array(10)].map((_, i) => (
                <div key={i} className="w-1 bg-neon-purple/50 h-[40%]" style={{ height: `${20 + Math.random() * 80}%` }}></div>
             ))}
           </div>
           <span className="text-[8px] text-neon-purple/80 uppercase font-mono">Audio_Rec</span>
        </div>
      </div>
    );
  } else if (isLast && (isMia || isKai) && !message.imageUrl) {
    content = <Typewriter text={message.text} onComplete={onTypingComplete} speed={typingSpeed} />;
  }

  const accentColor = isKai ? 'border-blue-500 shadow-[0_0_8px_#3b82f633]' : 'border-neon-pink/50 shadow-[0_0_8px_#ff005533]';
  const nameColor = isKai ? 'text-blue-500' : 'text-neon-pink';
  const iconColor = isKai ? 'text-blue-500' : 'text-neon-pink';

  return (
    <div className={`flex w-full mb-3 ${isMia || isKai ? 'justify-start' : 'justify-end'} animate-fade-in group items-start`}>
      {(isMia || isKai) && (
        <div className="flex flex-col items-center mr-2.5 flex-shrink-0">
          <span className={`text-[8px] font-bold ${nameColor} mb-0.5 tracking-widest font-mono uppercase`}>{isKai ? 'KAI' : 'MIA'}</span>
          <div className={`w-8 h-8 rounded-sm bg-slate-900 border ${accentColor} flex items-center justify-center relative`}>
               <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={`w-5 h-5 ${iconColor} opacity-70`}>
                 <path fillRule="evenodd" d="M7.5 6a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0zM3.751 20.105a8.25 8.25 0 0116.498 0 .75.75 0 01-.437.695A18.683 18.683 0 0112 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 01-.437-.695z" clipRule="evenodd" />
               </svg>
          </div>
        </div>
      )}
      
      <div className={`max-w-[85%] flex flex-col ${(isMia || isKai) ? 'items-start mt-2' : 'items-end'}`}>
        {!(isMia || isKai) && <span className="text-[8px] text-neon-cyan font-mono mb-0.5 mr-1 opacity-50 uppercase tracking-widest">User</span>}

        <div className={`px-3 py-2 text-[11px] sm:text-[13px] relative backdrop-blur-md leading-relaxed ${
          (isMia || isKai)
            ? `bg-slate-900/90 text-slate-100 clip-corner-tl border-l border-${isKai ? 'blue-500' : 'neon-pink'}` 
            : 'bg-slate-900/90 text-neon-cyan clip-corner-tr border-r border-neon-cyan shadow-[0_0_10px_rgba(0,243,255,0.05)]'
        }`}>
           {content}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
