
import React from 'react';

interface SettingsModalProps {
  bgmVolume: number;
  setBgmVolume: (v: number) => void;
  sfxVolume: number;
  setSfxVolume: (v: number) => void;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ 
  bgmVolume, setBgmVolume, sfxVolume, setSfxVolume, onClose 
}) => {
  return (
    <div className="fixed inset-0 z-[1000] bg-black/90 backdrop-blur-xl flex items-center justify-center p-6 animate-fade-in select-none">
      <div className="w-full max-w-[320px] bg-cyber-dark border border-neon-cyan/30 p-6 rounded-lg shadow-[0_0_60px_rgba(0,243,255,0.1)] relative">
        <h2 className="text-[14px] font-bold text-neon-cyan tracking-[0.4em] uppercase font-mono mb-8 flex items-center gap-3">
          <div className="w-2 h-2 bg-neon-cyan rounded-full animate-pulse"></div>
          Neural_Settings
        </h2>

        <div className="space-y-8">
          {/* BGM Volume */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-white/60 font-mono tracking-widest uppercase">Music_Sync</span>
              <span className="text-[10px] text-neon-cyan font-mono">{Math.round(bgmVolume * 100)}%</span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.01" 
              value={bgmVolume} 
              onChange={(e) => setBgmVolume(parseFloat(e.target.value))}
              className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-neon-cyan"
            />
          </div>

          {/* SFX Volume */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-white/60 font-mono tracking-widest uppercase">Neural_Echoes</span>
              <span className="text-[10px] text-neon-pink font-mono">{Math.round(sfxVolume * 100)}%</span>
            </div>
            <input 
              type="range" 
              min="0" 
              max="1" 
              step="0.01" 
              value={sfxVolume} 
              onChange={(e) => setSfxVolume(parseFloat(e.target.value))}
              className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-neon-pink"
            />
          </div>
        </div>

        <button 
          onClick={onClose}
          className="mt-10 w-full py-3 border border-neon-cyan/20 hover:border-neon-cyan hover:bg-neon-cyan/10 text-neon-cyan text-[11px] font-mono tracking-widest uppercase transition-all"
        >
          Confirm_Link
        </button>

        <div className="absolute top-2 right-2 opacity-10 pointer-events-none">
          <span className="text-[40px] font-mono font-bold italic">0X7F</span>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
