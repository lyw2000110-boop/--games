import React, { useState, useEffect, useRef } from 'react';

// ==========================================
// 1. 样式定义 (安全版：去掉了复杂的背景特效，防止遮挡)
// ==========================================
const s = {
  // 主容器：纯黑背景，防止花里胡哨的特效遮挡
  container: { height: '100vh', width: '100vw', background: '#000000', color: '#e2e8f0', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column' },
  
  // 菜单
  menu: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '20px', background: '#0a0a0a' },
  title: { fontSize: '40px', color: '#00f3ff', fontWeight: 'bold', marginBottom: '20px', textShadow: '0 0 10px #00f3ff' },
  inputKey: { padding: '10px', width: '300px', background: '#222', border: '1px solid #444', color: '#fff', borderRadius: '4px' },
  menuBtn: { width: '250px', padding: '15px', background: '#111', border: '1px solid #00f3ff', color: '#00f3ff', cursor: 'pointer', fontSize: '16px', borderRadius: '4px' },
  
  // 顶部栏
  header: { padding: '10px 20px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', background: '#111' },
  
  // 聊天区
  chatList: { flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' },
  bubbleModel: { alignSelf: 'flex-start', background: '#1a1a1a', borderLeft: '4px solid #00f3ff', padding: '15px', borderRadius: '4px', maxWidth: '85%', lineHeight: '1.5' },
  bubbleUser: { alignSelf: 'flex-end', background: '#2d1b2e', borderRight: '4px solid #ff0055', padding: '15px', borderRadius: '4px', maxWidth: '85%', color: '#ffb3c6' },
  
  // 底部输入区
  inputArea: { padding: '20px', borderTop: '1px solid #333', background: '#0a0a0a', display: 'flex', gap: '10px' },
  input: { flex: 1, padding: '12px', background: '#222', border: 'none', color: '#fff', borderRadius: '4px' },
  sendBtn: { padding: '10px 25px', background: '#00f3ff', color: '#000', border: 'none', fontWeight: 'bold', cursor: 'pointer' },
  choiceBtn: { flex: 1, padding: '15px', background: '#0a1a1a', border: '1px solid #00f3ff', color: '#00f3ff', cursor: 'pointer', margin: '5px' },
  
  // 弹窗
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }, // zIndex 9999 保证在最上层
  popup: { background: '#111', border: '2px solid #fbbf24', padding: '30px', textAlign: 'center', width: '300px' }
};

// ==========================================
// 2. 系统设定
// ==========================================
const SYSTEM_PROMPT = `
你扮演2045年被困在时间裂缝的研究员 Mia。
规则：
1. 第一条消息必须描述现状并给出两个选项 [[CHOICE: A | B]]。
2. 回复简短。
3. 如果达成结局，输出：[故事已圆满结束。感谢您的游玩！]
`;

export default function App() {
  const [view, setView] = useState('menu'); 
  const [apiKey, setApiKey] = useState(localStorage.getItem('gemini_key') || '');
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentChoices, setCurrentChoices] = useState(null);
  const [achievementPopup, setAchievementPopup] = useState(null);
  
  const [userData, setUserData] = useState(() => {
    const saved = localStorage.getItem('echoes_data');
    return saved ? JSON.parse(saved) : { achievements: [], archives: [] };
  });

  const chatEndRef = useRef(null);

  useEffect(() => { localStorage.setItem('echoes_data', JSON.stringify(userData)); }, [userData]);
  useEffect(() => { localStorage.setItem('gemini_key', apiKey); }, [apiKey]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, currentChoices, loading]);

  // --- 核心功能 ---

  const startNewGame = () => {
    if(!apiKey) return alert("请输入 API Key");
    setMsgs([]);
    setCurrentChoices(null);
    setView('game');
    callAI([{ role: 'user', text: '[系统: 游戏开始，请给出开场剧情和选项]' }], true);
  };

  const loadGame = () => {
    const savedMsgs = localStorage.getItem('echoes_save_msgs');
    if (savedMsgs) {
      setMsgs(JSON.parse(savedMsgs));
      setView('game');
    } else {
      alert("无存档");
    }
  };

  const callAI = async (history, isInit = false) => {
    setLoading(true);
    setCurrentChoices(null);
    
    try {
      const payload = [
        { role: 'user', parts: [{ text: SYSTEM_PROMPT }] },
        ...history.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] }))
      ];

      // 注意：这里模型改为了 gemini-pro 以保证兼容性，如果报错再改回 gemini-1.5-flash
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: payload })
      });
      
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);

      const reply = data.candidates[0].content.parts[0].text;
      processResponse(reply, history);

    } catch (e) {
      alert("API 错误: " + e.message + "\n(可能是 Key 额度用完或模型不支持)");
    } finally {
      setLoading(false);
    }
  };

  const processResponse = (text, prevHistory) => {
    let cleanText = text;
    let choices = null;

    // 解析选项
    const match = cleanText.match(/\[\[CHOICE:(.*?)\]\]/);
    if (match) {
      choices = match[1].split('|').map(c => c.trim());
      cleanText = cleanText.replace(match[0], '');
    }

    // 解析图片 (存入图鉴)
    const imgMatch = cleanText.match(/\[\[IMAGE:(.*?)\]\]/g);
    if (imgMatch) {
      imgMatch.forEach(tag => {
        const desc = tag.match(/\[\[IMAGE:(.*?)\]\]/)[1];
        cleanText = cleanText.replace(tag, '');
        setUserData(prev => ({...prev, archives: [...new Set([...prev.archives, desc])]}));
      });
    }

    const newMsgs = [...prevHistory, { role: 'model', text: cleanText.trim() }];
    setMsgs(newMsgs);
    setCurrentChoices(choices);
    localStorage.setItem('echoes_save_msgs', JSON.stringify(newMsgs));

    if (cleanText.includes("[故事已圆满结束")) handleEnding();
  };

  const handleEnding = () => {
    setTimeout(() => {
      setUserData(prev => ({...prev, achievements: [...new Set([...prev.achievements, "时空观测者"])]}));
      setAchievementPopup("时空观测者");
    }, 1000);
  };

  const handleSend = (txt) => {
    if (!txt.trim()) return;
    const newHistory = [...msgs, { role: 'user', text: txt }];
    setMsgs(newHistory);
    setInput('');
    callAI(newHistory);
  };

  // --- 渲染 ---

  if (view === 'menu') return (
    <div style={s.container}>
      <div style={s.menu}>
        <div style={s.title}>ECHOES</div>
        <input style={s.inputKey} type="password" placeholder="API Key" value={apiKey} onChange={e=>setApiKey(e.target.value)} />
        <button style={s.menuBtn} onClick={startNewGame}>开始</button>
        <button style={s.menuBtn} onClick={loadGame}>继续</button>
        <button style={s.menuBtn} onClick={()=>setView('archive')}>档案/成就</button>
      </div>
    </div>
  );

  if (view === 'archive') return (
    <div style={{...s.container, overflowY:'auto', alignItems:'center', paddingTop:'50px'}}>
      <h2 style={{color:'#00f3ff'}}>成就 & 档案</h2>
      <button onClick={()=>setView('menu')} style={{color:'#fff', margin:'20px', background:'transparent', border:'1px solid #fff', padding:'5px'}}>返回</button>
      <div style={{color:'#fbbf24', margin:'20px'}}>🏆 成就: {userData.achievements.join(', ') || "无"}</div>
      <div style={{color:'#00f3ff'}}>📷 收集: {userData.archives.map(a=><div key={a}>{a}</div>)}</div>
    </div>
  );

  return (
    <div style={s.container}>
      <div style={s.header}>
        <span style={{color:'#00ff41'}}>SIGNAL: ONLINE</span>
        <button onClick={()=>setView('menu')} style={{background:'transparent', color:'#aaa', border:'1px solid #333'}}>MENU</button>
      </div>

      <div style={s.chatList}>
        {msgs.map((m, i) => (
          <div key={i} style={m.role==='model'?s.bubbleModel:s.bubbleUser}>
            {m.text}
          </div>
        ))}
        {loading && <div style={{color:'#666', paddingLeft:'20px'}}>Mia 正在输入...</div>}
        <div ref={chatEndRef}></div>
      </div>

      <div style={s.inputArea}>
        {achievementPopup ? (
          <div style={{color:'#fbbf24', width:'100%', textAlign:'center'}}>连接断开</div>
        ) : currentChoices ? (
          currentChoices.map((c, i) => (
            <button key={i} style={s.choiceBtn} onClick={() => handleSend(c)} disabled={loading}>▶ {c}</button>
          ))
        ) : (
          <>
            <input style={s.input} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==='Enter'&&handleSend(input)} />
            <button style={s.sendBtn} onClick={()=>handleSend(input)}>发送</button>
          </>
        )}
      </div>

      {achievementPopup && (
        <div style={s.overlay}>
          <div style={s.popup}>
            <h2 style={{color:'#fbbf24'}}>🏆 成就解锁</h2>
            <p style={{color:'#fff'}}>{achievementPopup}</p>
            <button style={s.menuBtn} onClick={()=>{setAchievementPopup(null);setView('menu')}}>返回</button>
          </div>
        </div>
      )}
    </div>
  );
}
