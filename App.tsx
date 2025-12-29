
import React, { useState, useEffect, useRef } from 'react';
import ChatInterface from './components/ChatInterface';
import SettingsModal from './components/SettingsModal';

const App: React.FC = () => {
  const [viewImg, setViewImg] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  
  // Audio State
  const [bgmVolume, setBgmVolume] = useState(() => Number(localStorage.getItem('bgm_vol') ?? '0.4'));
  const [sfxVolume, setSfxVolume] = useState(() => Number(localStorage.getItem('sfx_vol') ?? '0.6'));
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);

  // Initialize Audio on first interaction
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (bgmRef.current && bgmRef.current.paused) {
      bgmRef.current.play().catch(e => console.log("Audio autoplay blocked", e));
    }
  };

  useEffect(() => {
    localStorage.setItem('bgm_vol', bgmVolume.toString());
    if (bgmRef.current) bgmRef.current.volume = bgmVolume;
  }, [bgmVolume]);

  useEffect(() => {
    localStorage.setItem('sfx_vol', sfxVolume.toString());
  }, [sfxVolume]);

  const handleWheel = (e: React.WheelEvent) => {
    if (!viewImg) return;
    const delta = e.deltaY * -0.001;
    const newScale = Math.min(Math.max(1, scale + delta), 5);
    setScale(newScale);
  };

  const closeViewer = () => {
    setViewImg(null);
    setScale(1);
  };

  const playSfx = (type: 'click' | 'receive' | 'system') => {
    if (!audioContextRef.current) return;
    const ctx = audioContextRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    gain.gain.setValueAtTime(sfxVolume * 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
    
    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.1);
    } else if (type === 'receive') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1800, ctx.currentTime + 0.05);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(100, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(10, ctx.currentTime + 0.2);
    }
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  };

  return (
    <div 
      className="flex flex-col items-center justify-center h-screen bg-cyber-black relative overflow-hidden p-4 pt-10 pb-6 sm:p-4"
      onClick={initAudio}
    >
       {/* Background Layer */}
      <div className="absolute inset-0 overflow-hidden z-0 pointer-events-none">
         <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a1f] via-[#050510] to-black"></div>
         <div className="absolute top-[15%] left-[10%] w-[60vw] h-[60vw] rounded-full bg-neon-purple/5 blur-[120px] animate-float"></div>
         <div className="absolute bottom-[10%] right-[10%] w-[50vw] h-[50vw] rounded-full bg-neon-cyan/5 blur-[120px] animate-float" style={{ animationDelay: '2s' }}></div>
         <div className="absolute bottom-0 left-0 right-0 h-[60vh] bg-gradient-to-t from-neon-cyan/10 to-transparent opacity-20"></div>
         <div className="absolute bottom-0 left-[-50%] right-[-50%] h-[100vh] opacity-[0.07]" 
              style={{ 
                backgroundImage: `linear-gradient(0deg, transparent 24%, #00f3ff 25%, #00f3ff 26%, transparent 27%, transparent 74%, #00f3ff 75%, #00f3ff 76%, transparent 77%, transparent)`,
                backgroundSize: '60px 60px',
                transform: 'perspective(1000px) rotateX(75deg) translateY(200px)'
              }}>
         </div>
         <div className="absolute inset-0 bg-scanline pointer-events-none opacity-[0.03] z-50 animate-scanline"></div>
      </div>
      
      {/* Hidden BGM Element */}
      <audio 
        ref={bgmRef}
        loop 
        src="https://assets.mixkit.co/music/preview/mixkit-glitchy-sci-fi-ambience-loop-450.mp3" 
      />

      {/* Main Terminal Container */}
      <div className="w-full h-full sm:h-[92vh] sm:max-h-[960px] sm:max-w-[520px] z-10 relative flex flex-col shadow-[0_0_100px_rgba(0,0,0,0.8)]">
        <ChatInterface 
          onImageClick={(url) => setViewImg(url)} 
          onSettingsClick={() => setShowSettings(true)}
          playSfx={playSfx}
          bgmRef={bgmRef}
        />
        
        {/* Aesthetic Detail: Edge Lights (Desktop) */}
        <div className="hidden lg:block absolute -left-6 top-20 bottom-20 w-[2px] bg-gradient-to-b from-transparent via-neon-cyan/40 to-transparent"></div>
        <div className="hidden lg:block absolute -right-6 top-20 bottom-20 w-[2px] bg-gradient-to-b from-transparent via-neon-pink/40 to-transparent"></div>
      </div>

      {showSettings && (
        <SettingsModal 
          bgmVolume={bgmVolume} 
          setBgmVolume={setBgmVolume} 
          sfxVolume={sfxVolume} 
          setSfxVolume={setSfxVolume} 
          onClose={() => setShowSettings(false)} 
        />
      )}

      {/* --- 全屏图片阅览器 (Lightbox) --- */}
      {viewImg && (
        <div 
          className="fixed inset-0 z-[99999] bg-black/95 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in select-none"
          onClick={closeViewer}
          onWheel={handleWheel}
        >
          <button className="absolute top-8 right-8 z-[100000] w-12 h-12 flex items-center justify-center rounded-full border border-neon-pink/50 text-neon-pink bg-black/40 hover:bg-neon-pink/20 transition-all shadow-[0_0_15px_rgba(255,0,85,0.3)] group" onClick={closeViewer}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6 group-hover:rotate-90 transition-transform"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-black/60 border border-neon-cyan/30 rounded-full text-neon-cyan font-mono text-[10px] tracking-[0.2em] uppercase backdrop-blur-sm">Scale: {Math.round(scale * 100)}%</div>
          <div className="relative transition-transform duration-200 ease-out cursor-zoom-out" style={{ transform: `scale(${scale})` }} onClick={(e) => e.stopPropagation()}>
            <img src={viewImg} alt="Deep View" className="max-w-[90vw] max-h-[80vh] object-contain border border-neon-cyan/40 shadow-[0_0_40px_rgba(0,243,255,0.2)]" />
            <div className="absolute -top-1 -left-1 w-4 h-4 border-t border-l border-neon-cyan"></div>
            <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b border-r border-neon-cyan"></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
