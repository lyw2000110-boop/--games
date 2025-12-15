import React from 'react';
import ReactDOM from 'react-dom/client';
import ChatInterface from './components/ChatInterface';

const App: React.FC = () => {
  return (
    <div className="flex items-center justify-center h-screen bg-cyber-black relative overflow-hidden">
       {/* Anime/Cyberpunk Background Effects */}
      <div className="absolute inset-0 overflow-hidden z-0">
         {/* Deep gradient base */}
         <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-[#0a0a1a] to-black"></div>
         
         {/* Neon Orbs */}
         <div className="absolute top-[10%] left-[5%] w-[40vw] h-[40vw] rounded-full bg-neon-purple/10 blur-[120px] animate-pulse-fast"></div>
         <div className="absolute bottom-[10%] right-[5%] w-[40vw] h-[40vw] rounded-full bg-neon-cyan/10 blur-[120px] animate-pulse-fast" style={{ animationDelay: '1s' }}></div>
         
         {/* Grid Floor */}
         <div className="absolute bottom-0 left-0 right-0 h-[50vh] bg-[linear-gradient(to_bottom,transparent_0%,rgba(0,243,255,0.05)_100%)]"></div>
         <div className="absolute bottom-0 left-[-50%] right-[-50%] h-[50vh] opacity-20" 
              style={{ 
                backgroundImage: 'linear-gradient(0deg, transparent 24%, rgba(0, 243, 255, .3) 25%, rgba(0, 243, 255, .3) 26%, transparent 27%, transparent 74%, rgba(0, 243, 255, .3) 75%, rgba(0, 243, 255, .3) 76%, transparent 77%, transparent), linear-gradient(90deg, transparent 24%, rgba(0, 243, 255, .3) 25%, rgba(0, 243, 255, .3) 26%, transparent 27%, transparent 74%, rgba(0, 243, 255, .3) 75%, rgba(0, 243, 255, .3) 76%, transparent 77%, transparent)',
                backgroundSize: '50px 50px',
                transform: 'perspective(500px) rotateX(60deg) translateY(100px)'
              }}>
         </div>
      </div>
      
      <div className="w-full h-full md:h-[85vh] md:max-h-[900px] md:w-[500px] z-10 relative">
        <ChatInterface />
        
        {/* Decorative borders outside main chat */}
        <div className="hidden md:block absolute -left-4 top-10 bottom-10 w-[1px] bg-gradient-to-b from-transparent via-neon-cyan/50 to-transparent"></div>
        <div className="hidden md:block absolute -right-4 top-10 bottom-10 w-[1px] bg-gradient-to-b from-transparent via-neon-pink/50 to-transparent"></div>
      </div>
    </div>
  );
};

export default App;