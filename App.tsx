import React, { useState, useEffect, useRef } from 'react';

// 样式定义
const s = {
  container: { position: 'fixed' as 'fixed', inset: 0, background: '#000', color: '#fff', fontFamily: 'monospace', display: 'flex', flexDirection: 'column' as 'column', zIndex: 99999 },
  menu: { flex: 1, display: 'flex', flexDirection: 'column' as 'column', alignItems: 'center', justifyContent: 'center', gap: '20px' },
  chat: { flex: 1, overflowY: 'auto' as 'auto', padding: '20px', display: 'flex', flexDirection: 'column' as 'column', gap: '15px' },
  inputArea: { padding: '20px', borderTop: '1px solid #333', display: 'flex', gap: '10px', background: '#111' },
  bubbleM: { alignSelf: 'flex-start', background: '#111', border: '1px solid #0ff', padding: '10px', borderRadius: '5px', maxWidth: '80%' },
  bubbleU: { alignSelf: 'flex-end', background: '#222', border: '1px solid #f05', padding: '10px', borderRadius: '5px', maxWidth: '80%' },
  btn: { padding: '10px 20px', background: '#333', color: '#fff', border: '1px solid #fff', cursor: 'pointer' },
  input: { flex: 1, padding: '10px', background: '#222', border: '1px solid #444', color: '#fff' }
};

const SYSTEM_PROMPT = "你扮演Mia。第一句话必须描述现状并给出两个选项[[CHOICE: A | B]]。回复简短。";

export default function App() {
  const [view, setView] = useState('menu');
  const [apiKey, setApiKey] = useState(localStorage.getItem('gemini_key') || '');
  const [msgs, setMsgs] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [choices, setChoices] = useState<string[] | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { localStorage.setItem('gemini_key', apiKey); }, [apiKey]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, choices, loading]);

  const start = () => {
    if (!apiKey) return alert("请输入Key");
    setMsgs([]); setChoices(null); setView('game');
    callAI([{ role: 'user', text: '[系统: 游戏开始]' }]);
  };

  const callAI = async (history: any[]) => {
    setLoading(true);
    setChoices(null);
    try {
      const contents = [{ role: 'user', parts: [{ text: SYSTEM_PROMPT }] }, ...history.map(m => ({ role: m.role==='user'?'user':'model', parts: [{ text: m.text }] }))];
      
      // ✅✅✅ 重点：这里必须是 gemini-pro ✅✅✅
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents })
      });
      const data = await res.json();
      
      if (data.error) throw new Error(data.error.message);
      
      const text = data.candidates[0].content.parts[0].text;
      const match = text.match(/\[\[CHOICE:(.*?)\]\]/);
      const cleanText = text.replace(match ? match[0] : '', '');
      const newChoices = match ? match[1].split('|').map((c: string) => c.trim()) : null;

      setMsgs([...history, { role: 'model', text: cleanText }]);
      setChoices(newChoices);
    } catch (e: any) {
      alert("API 错误: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const send = (txt: string) => {
    const newHist = [...msgs, { role: 'user', text: txt }];
    setMsgs(newHist); setInput('');
    callAI(newHist);
  };

  if (view === 'menu') return (
    <div style={s.container}>
      <h1>ECHOES (TSX版)</h1>
      <input style={s.input} type="password" placeholder="粘贴您的 API Key" value={apiKey} onChange={e=>setApiKey(e.target.value)} />
      <button style={s.btn} onClick={start}>开始连接</button>
    </div>
  );

  return (
    <div style={s.container}>
      <div style={s.chat}>
        {msgs.map((m, i) => <div key={i} style={m.role==='model'?s.bubbleM:s.bubbleU}>{m.text}</div>)}
        {loading && <div>...</div>}
        <div ref={endRef}></div>
      </div>
      <div style={s.inputArea}>
        {choices ? choices.map(c => <button key={c} style={s.btn} onClick={()=>send(c)}>{c}</button>) : 
        <><input style={s.input} value={input} onChange={e=>setInput(e.target.value)} /><button style={s.btn} onClick={()=>send(input)}>发送</button></>}
      </div>
    </div>
  );
}
