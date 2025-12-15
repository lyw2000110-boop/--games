import React, { useState, useEffect, useRef } from 'react';

// --- 样式定义 (如果没有 Tailwind，这些样式会保证基本布局) ---
const styles = {
  container: {
    height: '100vh',
    width: '100vw',
    backgroundColor: '#050510',
    color: '#e2e8f0',
    fontFamily: 'sans-serif',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    position: 'relative',
  },
  loginBox: {
    padding: '2rem',
    background: 'rgba(15, 23, 42, 0.9)',
    border: '1px solid #334155',
    borderRadius: '8px',
    textAlign: 'center',
    maxWidth: '400px',
    margin: 'auto',
  },
  input: {
    width: '100%',
    padding: '12px',
    background: '#0f172a',
    border: '1px solid #334155',
    color: 'white',
    borderRadius: '4px',
    marginTop: '10px',
    marginBottom: '10px',
  },
  button: {
    width: '100%',
    padding: '12px',
    background: 'rgba(0, 243, 255, 0.1)',
    color: '#00f3ff',
    border: '1px solid #00f3ff',
    cursor: 'pointer',
    fontWeight: 'bold',
    borderRadius: '4px',
    transition: 'all 0.3s',
  },
  chatArea: {
    flex: 1,
    overflowY: 'auto',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '15px',
  },
  messageUser: {
    alignSelf: 'flex-end',
    background: 'rgba(255, 0, 85, 0.1)',
    border: '1px solid rgba(255, 0, 85, 0.3)',
    color: '#ffe4e6',
    padding: '10px 15px',
    borderRadius: '8px 8px 0 8px',
    maxWidth: '80%',
  },
  messageMia: {
    alignSelf: 'flex-start',
    background: 'rgba(15, 23, 42, 0.8)',
    border: '1px solid rgba(0, 243, 255, 0.3)',
    color: '#cffafe',
    padding: '10px 15px',
    borderRadius: '8px 8px 8px 0',
    maxWidth: '80%',
  },
  inputArea: {
    padding: '20px',
    background: '#020205',
    borderTop: '1px solid #334155',
    display: 'flex',
    gap: '10px',
  },
  systemAlert: {
    textAlign: 'center',
    color: '#ff3333',
    fontSize: '0.8rem',
    border: '1px solid #ff3333',
    background: 'rgba(255, 51, 51, 0.1)',
    padding: '5px',
    margin: '10px 0',
    display: 'inline-block',
    alignSelf: 'center',
  }
};

// --- 系统提示词 (定义米娅的人格) ---
const SYSTEM_PROMPT = `
You are "Mia", a researcher trapped in a time rift in 2045. 
Strict Output Rules:
1. Keep responses SHORT (1-3 sentences).
2. Use [[CHOICE: Option A | Option B]] for branches.
3. Use [[IMAGE: description]] for visuals.
4. Use [[SYSTEM: message]] for alerts.
Start with Chapter 1 panic.
`;

export default function App() {
  const [apiKey, setApiKey] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [choices, setChoices] = useState(null);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  // 处理 API 响应
  const processAIResponse = (text) => {
    let cleanText = text;
    let foundChoices = null;
    let imageDesc = null;
    let isSystem = false;

    const choiceMatch = text.match(/\[\[CHOICE:(.*?)\]\]/);
    if (choiceMatch) {
      foundChoices = choiceMatch[1].split('|').map(c => c.trim());
      cleanText = cleanText.replace(choiceMatch[0], '');
    }

    const imgMatch = text.match(/\[\[IMAGE:(.*?)\]\]/);
    if (imgMatch) {
      imageDesc = imgMatch[1].trim();
      cleanText = cleanText.replace(imgMatch[0], '');
    }

    const sysMatch = text.match(/\[\[SYSTEM:(.*?)\]\]/);
    if (sysMatch) {
      isSystem = true;
      cleanText = sysMatch[1].trim();
    }

    return { text: cleanText.trim(), choices: foundChoices, imageDesc, isSystem };
  };

  // --- 核心：直接调用 API (无需 npm install) ---
  const callGemini = async (currentHistory) => {
    setIsLoading(true);
    setError(null);
    try {
      // 构造请求数据
      const contents = [
        { role: "user", parts: [{ text: SYSTEM_PROMPT }] },
        ...currentHistory.map(msg => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.originalText || msg.text }]
        }))
      ];
      // 添加最后一条指令
      if (currentHistory[currentHistory.length -1].role !== 'user') {
          contents.push({ role: "user", parts: [{ text: "Continue." }] });
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: contents })
        }
      );

      const data = await response.json();
      
      if (data.error) {
        throw new Error(data.error.message);
      }

      const rawText = data.candidates[0].content.parts[0].text;
      const processed = processAIResponse(rawText);

      setHistory(prev => [...prev, {
        role: 'model',
        text: processed.text,
        originalText: rawText,
        imageDesc: processed.imageDesc,
        isSystem: processed.isSystem
      }]);
      setChoices(processed.choices);

    } catch (err) {
      console.error(err);
      if (err.message.includes('quota') || err.message.includes('429')) {
         setError("信号中断：配额已耗尽，请稍后再试。");
      } else {
         setError(`连接错误: ${err.message}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStart = () => {
    if (!apiKey) return alert("请输入 API Key");
    setIsStarted(true);
    const startMsg = { role: 'user', text: "[System: Link Established]" };
    setHistory([startMsg]);
    callGemini([startMsg]);
  };

  const handleSend = () => {
    if (!input.trim()) return;
    const userMsg = { role: 'user', text: input };
    setHistory(prev => [...prev, userMsg]);
    setInput('');
    callGemini([...history, userMsg]);
  };

  const handleChoice = (c) => {
    const userMsg = { role: 'user', text: c };
    setHistory(prev => [...prev, userMsg]);
    setChoices(null);
    callGemini([...history, userMsg]);
  };

  // --- 渲染界面 ---
  if (!isStarted) {
    return (
      <div style={styles.container}>
        <div style={{...styles.container, justifyContent: 'center'}}>
          <div style={styles.loginBox}>
            <h1 style={{color: '#00f3ff', marginBottom: '20px', fontSize: '2rem'}}>ECHOES</h1>
            <p style={{color: '#94a3b8', marginBottom: '10px'}}>请输入 Google API Key</p>
            <input 
              style={styles.input}
              type="password" 
              value={apiKey} 
              onChange={e => setApiKey(e.target.value)} 
              placeholder="AI Studio Key..."
            />
            <button style={styles.button} onClick={handleStart}>
              初始化连接
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {/* 顶部栏 */}
      <div style={{padding: '15px', borderBottom: '1px solid #334155', background: 'rgba(5, 5, 16, 0.95)'}}>
        <span style={{color: '#00ff41', fontSize: '12px', letterSpacing: '2px'}}>● SIGNAL STABLE</span>
      </div>

      {/* 聊天区 */}
      <div style={styles.chatArea}>
        {history.map((msg, idx) => {
          if (idx === 0) return null; // 隐藏系统启动消息
          if (msg.isSystem) return <div key={idx} style={styles.systemAlert}>⚠ {msg.text}</div>;

          return (
            <div key={idx} style={{display: 'flex', flexDirection: 'column', width: '100%'}}>
              <div style={msg.role === 'model' ? styles.messageMia : styles.messageUser}>
                {msg.imageDesc && (
                  <div style={{border: '1px dashed #00f3ff', padding: '10px', marginBottom: '5px', fontSize: '12px', color: '#00f3ff'}}>
                    [视觉数据: {msg.imageDesc}]
                  </div>
                )}
                {msg.text}
              </div>
            </div>
          );
        })}
        {isLoading && <div style={{color: '#00f3ff', fontSize: '12px'}}>MIA 正在输入...</div>}
        {error && <div style={styles.systemAlert}>{error}</div>}
        <div ref={bottomRef} />
      </div>

      {/* 输入区 */}
      <div style={styles.inputArea}>
        {choices ? (
          <div style={{display: 'flex', flexDirection: 'column', gap: '10px', width: '100%'}}>
            {choices.map((c, i) => (
              <button key={i} style={styles.button} onClick={() => handleChoice(c)}>
                ► {c}
              </button>
            ))}
          </div>
        ) : (
          <>
            <input 
              style={{...styles.input, margin: 0}} 
              value={input} 
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              placeholder="发送消息..."
            />
            <button style={{...styles.button, width: '80px'}} onClick={handleSend} disabled={isLoading}>
              发送
            </button>
          </>
        )}
      </div>
    </div>
  );
}
