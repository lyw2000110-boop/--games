
import React from 'react';
import ChatInterface from './components/ChatInterface';

const App: React.FC = () => {
  return (
    <div className="flex items-center justify-center h-screen bg-cyber-black relative overflow-hidden p-0 sm:p-4">
       {/* Background Layer */}
      <div className="absolute inset-0 overflow-hidden z-0 pointer-events-none">
         {/* Base Gradient */}
         <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a1f] via-[#050510] to-black"></div>
         
         {/* Animated Neon Mist */}
         <div className="absolute top-[15%] left-[10%] w-[60vw] h-[60vw] rounded-full bg-neon-purple/5 blur-[120px] animate-float"></div>
         <div className="absolute bottom-[10%] right-[10%] w-[50vw] h-[50vw] rounded-full bg-neon-cyan/5 blur-[120px] animate-float" style={{ animationDelay: '2s' }}></div>
         
         {/* Grid Environment */}
         <div className="absolute bottom-0 left-0 right-0 h-[60vh] bg-gradient-to-t from-neon-cyan/10 to-transparent opacity-20"></div>
         <div className="absolute bottom-0 left-[-50%] right-[-50%] h-[100vh] opacity-[0.07]" 
              style={{ 
                backgroundImage: `linear-gradient(0deg, transparent 24%, #00f3ff 25%, #00f3ff 26%, transparent 27%, transparent 74%, #00f3ff 75%, #00f3ff 76%, transparent 77%, transparent), 
                                 linear-gradient(90deg, transparent 24%, #00f3ff 25%, #00f3ff 26%, transparent 27%, transparent 74%, #00f3ff 75%, #00f3ff 76%, transparent 77%, transparent)`,
                backgroundSize: '60px 60px',
                transform: 'perspective(1000px) rotateX(75deg) translateY(200px)'
              }}>
         </div>

         {/* Scanline Effect */}
         <div className="absolute inset-0 bg-scanline pointer-events-none opacity-[0.03] z-50 animate-scanline"></div>
      </div>
      
      {/* Main Terminal Container */}
      <div className="w-full h-full sm:h-[92vh] sm:max-h-[960px] max-w-[520px] z-10 relative flex flex-col shadow-2xl">
        <ChatInterface />
        
        {/* Aesthetic Detail: Edge Lights (Desktop) */}
        <div className="hidden lg:block absolute -left-6 top-20 bottom-20 w-[2px] bg-gradient-to-b from-transparent via-neon-cyan/40 to-transparent"></div>
        <div className="hidden lg:block absolute -right-6 top-20 bottom-20 w-[2px] bg-gradient-to-b from-transparent via-neon-pink/40 to-transparent"></div>
        
        {/* Status Bar (Mobile-friendly) */}
        <div className="absolute -bottom-6 left-0 right-0 flex justify-between px-4 opacity-30 hidden sm:flex">
          <div className="text-[10px] font-mono text-neon-cyan tracking-widest uppercase">Buffer_Status: Optimized</div>
          <div className="text-[10px] font-mono text-neon-pink tracking-widest uppercase">Temporal_Sync: Active</div>
        </div>
      </div>
    </div>
  );
};

export default App;
