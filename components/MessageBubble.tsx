
import React, { useState } from 'react';
import { Message } from '../types';
import Typewriter from './Typewriter';

interface MessageBubbleProps {
  message: Message;
  isLast: boolean;
  onTypingComplete?: () => void;
  typingSpeed?: number;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isLast, onTypingComplete, typingSpeed = 50 }) => {
  const isMia = message.sender === 'mia';
  const isKai = message.sender === 'kai';
  const isSystem = message.sender === 'system';
  const isNarrative = message.sender === 'narrative';
  
  const [isZoomed, setIsZoomed] = useState(false);
  
  // Format timestamp
  const timeStr = message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Check if it is a Chapter Title (starts with **Chapter or **第)
  const isChapter = isSystem && (/^(\*\*?)?(Chapter|第[一二三四五]章)/i.test(message.text) || message.text.includes("Chapter"));

  if (isChapter) {
    return (
      <div className="flex flex-col items-center justify-center my-10 animate-fade-in w-full">
         <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-neon-cyan to-transparent opacity-50 mb-2"></div>
         <span className="text-neon-cyan font-bold tracking-[0.3em] uppercase text-sm font-sans relative z-10 px-4 py-1 bg-cyber-black/80 border-y border-neon-cyan/20">
            {message.text.replace(/\*\*/g, '')}
         </span>
         <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-neon-cyan to-transparent opacity-50 mt-2"></div>
      </div>
    );
  }

  if (isSystem) {
    // Clean up text for display
    const cleanText = message.text.replace(/^\[?系统(提示)?：?|\[System\]/i, '').replace(/\]$/, '').trim();
    
    // System messages are "Log entries"
    return (
      <div className="flex flex-col items-center justify-center my-3 animate-fade-in w-full px-8 opacity-80">
         <div className="text-[10px] text-neon-green/80 font-mono tracking-wider text-center border-l-2 border-neon-green/30 pl-2">
            <span className="opacity-50 mr-2">&gt;&gt; SYSTEM_LOG:</span>
            {cleanText}
         </div>
      </div>
    );
  }

  // Narrative messages (Dramatic Scene Descriptions)
  // Re-styled as per user request: Blue-green (Cyan), Centered, Reduced Brightness (Lower opacity)
  if (isNarrative) {
    return (
      <div className="flex w-full justify-center my-10 animate-fade-in px-10 relative">
        <span className="text-xs sm:text-sm text-neon-cyan/50 font-medium font-sans text-center leading-relaxed max-w-[85%] tracking-widest italic">
          {message.text}
        </span>
      </div>
    );
  }

  // Check for special media tags if no imageUrl is present yet
  const hasImageTag = message.text.includes('[图片：') || message.text.includes('[Image:');
  const isAudio = message.text.includes('[音频：') || message.text.includes('[Audio:');
  
  // Determine if we are in a "Loading Image" state
  const isLoadingImage = hasImageTag && !message.imageUrl;
  
  let content: React.ReactNode = message.text;
  let mediaDescription = "";

  if (message.imageUrl) {
     content = (
      <div className="flex flex-col gap-2 mt-1">
        <div 
          className="relative overflow-hidden rounded-sm w-48 sm:w-56 bg-black border border-neon-cyan/50 shadow-[0_0_15px_rgba(0,243,255,0.15)] group cursor-zoom-in transition-transform hover:scale-[1.02]"
          onDoubleClick={() => setIsZoomed(true)}
          title="Double click to enlarge"
        >
           <img 
             src={message.imageUrl} 
             alt="Transmission" 
             className="object-contain w-full h-auto animate-fade-in opacity-80 group-hover:opacity-100 transition-opacity"
           />
           {/* Cyber overlay */}
           <div className="absolute inset-0 bg-gradient-to-b from-transparent via-neon-cyan/5 to-black/50 pointer-events-none"></div>
           <div className="absolute top-1 left-1 text-[6px] text-neon-cyan font-mono bg-black/60 px-1 border border-neon-cyan/30">
             IMG_SRC_ERR
           </div>
        </div>
        <div className="text-[8px] text-neon-cyan/70 font-mono tracking-widest uppercase flex items-center gap-2">
          <div className="w-1.5 h-1.5 bg-neon-cyan/50 rounded-full animate-pulse"></div>
          <span>VISUAL_FRAG</span>
        </div>
        
        {/* Fullscreen Zoom Overlay */}
        {isZoomed && (
           <div 
             className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md animate-fade-in cursor-default"
             onClick={(e) => {
               e.stopPropagation();
               setIsZoomed(false);
             }}
           >
              {/* Close Button */}
              <button 
                className="absolute top-6 right-6 text-neon-cyan hover:text-white border border-neon-cyan hover:bg-neon-cyan/20 rounded-full p-2 transition-all z-[110]"
                onClick={(e) => {
                    e.stopPropagation();
                    setIsZoomed(false);
                }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>

              <div className="relative w-full h-full flex items-center justify-center p-4">
                 <img 
                   src={message.imageUrl} 
                   alt="Zoomed Transmission" 
                   className="max-w-full max-h-full object-contain border border-neon-cyan/30 shadow-[0_0_50px_rgba(0,243,255,0.3)] bg-black"
                   onClick={(e) => e.stopPropagation()} 
                 />
                 <div className="absolute bottom-10 left-1/2 transform -translate-x-1/2 text-neon-cyan text-xs font-mono bg-black/80 border border-neon-cyan/50 px-4 py-1 rounded-sm tracking-[0.2em]">
                   DECODED_IMAGE_FULL_RES
                 </div>
              </div>
           </div>
        )}
      </div>
    );
  } else if (isLoadingImage) {
    const match = message.text.match(/\[(图片|Image)：(.*?)\]/);
    mediaDescription = match ? match[2] : "Unknown Image";
    
    content = (
      <div className="flex flex-col gap-2 p-2 border border-dashed border-neon-pink/50 bg-neon-pink/5 rounded-sm w-[200px] h-[100px] items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/diagmonds-light.png')] opacity-10"></div>
        <div className="w-6 h-6 border-2 border-neon-pink border-t-transparent rounded-full animate-spin"></div>
        <div className="text-[10px] text-neon-pink font-mono animate-pulse text-center px-4 leading-tight">
          DOWNLOADING_FRAGMENTS: {mediaDescription}...
        </div>
      </div>
    );
  } else if (isAudio) {
    const match = message.text.match(/\[(音频|Audio)：(.*?)\]/);
    mediaDescription = match ? match[2] : "Unknown Audio";
    content = (
      <div className="flex items-center gap-3 bg-cyber-dark/80 p-3 rounded-sm border border-neon-purple/50 shadow-[0_0_10px_rgba(189,0,255,0.1)]">
        <div className="w-8 h-8 rounded-full bg-neon-purple/20 border border-neon-purple flex items-center justify-center animate-pulse-fast">
          <svg className="w-4 h-4 text-neon-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div className="flex flex-col">
           <div className="flex gap-0.5 items-end h-4 w-24 overflow-hidden mb-1">
             {[...Array(12)].map((_, i) => (
                <div key={i} className="w-1.5 bg-neon-purple/50 animate-[pulse_1s_ease-in-out_infinite]" style={{ height: `${Math.random() * 100}%`, animationDelay: `${i * 0.1}s` }}></div>
             ))}
           </div>
           <span className="text-[10px] text-neon-purple/80 uppercase font-mono">{mediaDescription}</span>
        </div>
      </div>
    );
  } else if (isLast && (isMia || isKai) && !message.imageUrl) {
    // Slower typewriter speed (80ms per char)
    content = <Typewriter text={message.text} onComplete={onTypingComplete} speed={typingSpeed} />;
  }

  // Visuals for Kai vs Mia
  const accentColor = isKai ? 'border-blue-500 shadow-[0_0_10px_#3b82f633]' : 'border-neon-pink/50 shadow-[0_0_10px_#ff005533]';
  const nameColor = isKai ? 'text-blue-500' : 'text-neon-pink';
  const bgPulse = isKai ? 'bg-blue-500/10' : 'bg-neon-pink/10';
  const iconColor = isKai ? 'text-blue-500' : 'text-neon-pink';

  return (
    <div className={`flex w-full mb-4 ${isMia || isKai ? 'justify-start' : 'justify-end'} animate-fade-in group items-start`}>
      {(isMia || isKai) && (
        <div className="flex flex-col items-center mr-3 flex-shrink-0">
          <span className={`text-[9px] font-bold ${nameColor} mb-1 tracking-widest font-mono`}>{isKai ? 'KAI' : 'MIA'}</span>
          <div className={`w-10 h-10 rounded-sm bg-slate-900 border ${accentColor} overflow-hidden flex items-center justify-center relative`}>
               <div className={`absolute inset-0 ${bgPulse} animate-pulse`}></div>
               {/* Simple Avatar Icon */}
               <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={`w-6 h-6 ${iconColor} relative z-10`}>
                 <path fillRule="evenodd" d="M7.5 6a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0zM3.751 20.105a8.25 8.25 0 0116.498 0 .75.75 0 01-.437.695A18.683 18.683 0 0112 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 01-.437-.695z" clipRule="evenodd" />
               </svg>
          </div>
        </div>
      )}
      
      <div className={`max-w-[85%] flex flex-col ${(isMia || isKai) ? 'items-start mt-4' : 'items-end'}`}>
        {/* Name tag for user */}
        {!(isMia || isKai) && <span className="text-[10px] text-neon-cyan font-mono mb-1 mr-1">YOU</span>}

        <div className={`px-4 py-3 relative backdrop-blur-md ${
          (isMia || isKai)
            ? `bg-slate-900/90 text-slate-100 clip-corner-tl border-l-2 ${isKai ? 'border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.1)]' : 'border-neon-pink shadow-[0_0_10px_rgba(255,0,85,0.1)]'}` 
            : 'bg-slate-900/90 text-neon-cyan clip-corner-tr border-r-2 border-neon-cyan shadow-[0_0_10px_rgba(0,243,255,0.1)]'
        }`}>
           {content}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
