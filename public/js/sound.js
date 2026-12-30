// Original short non-musical synthetic tile click; no asset downloads or network TTS.
const WORDS = Object.freeze({lizhi:'リーチ', peng:'ポン', chi:'チー', gang:'カン', rong:'ロン', zimo:'ツモ', start:'対局開始'});
const CUES = Object.freeze({lizhi:[0,.12], peng:[0,.08], chi:[0,.055,.11], gang:[0,.09,.18], rong:[0,.17,.34], zimo:[0,.045,.19], start:[0]});
export function makeSound(host=globalThis) {
  let enabled=true, ctx=null, sample=null, speechCount=0, generation=0, primed=false;
  const active=new Set();
  const localVoice=()=>{ try { return host.speechSynthesis?.getVoices().find(v=>v.localService===true && /^ja(?:[-_]|$)/i.test(v.lang)); } catch { return null; } };
  function stop() { generation++; speechCount=0; for(const source of active){try{source.stop();}catch{}} active.clear();try{host.speechSynthesis?.cancel();}catch{} }
  function setEnabled(value) { enabled=!!value; if(!enabled) { stop(); primed=false; } }
  // Called synchronously from actual user click, never in an AI/render loop.
  function unlock() { if(!enabled)return;try { const Audio=host.AudioContext||host.webkitAudioContext;if(!ctx&&Audio)ctx=new Audio();if(ctx && ctx.state!=='running' && ctx.state!=='closed')ctx.resume().catch(()=>{}); } catch{} }
  function click(delay=0,level=1) {
    if(!enabled||!ctx||ctx.state!=='running')return;
    try {
      if(!sample){const n=Math.round(ctx.sampleRate*.065);sample=ctx.createBuffer(1,n,ctx.sampleRate);const y=sample.getChannelData(0);let seed=12345,lp=0;for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const x=seed/2147483648-1;lp=.70*lp+.30*x;const t=i/ctx.sampleRate;y[i]=(x-lp)*Math.exp(-t/.011)*.48;}}
      const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=sample;g.gain.value=.26*level;s.connect(g);g.connect(ctx.destination);active.add(s);s.onended=()=>{active.delete(s);try{s.disconnect();g.disconnect();}catch{}};s.start(ctx.currentTime+delay);
    }catch{}
  }
  function speak(name) {
    const voice=localVoice();if(!voice||!host.SpeechSynthesisUtterance||speechCount>=2)return false;
    try {const u=new host.SpeechSynthesisUtterance(WORDS[name]);u.voice=voice;u.lang='ja-JP';u.rate=1.15;u.volume=.7;const gen=generation;speechCount++;let done=false;const finish=()=>{if(!done&&gen===generation)speechCount=Math.max(0,speechCount-1);done=true;};u.onend=finish;u.onerror=()=>{finish();if(gen===generation&&enabled)for(const delay of CUES[name])click(delay,.65);};host.speechSynthesis.speak(u);return true;}catch{speechCount=Math.max(0,speechCount-1);return false;}
  }
  function announce(name) { if(!enabled||!Object.hasOwn(WORDS,name))return; if(!speak(name))for(const delay of CUES[name])click(delay,.65); }
  function start() { if(!enabled)return;unlock();stop();primed=true;announce('start'); }
  function gesture() { if(!enabled)return;unlock();if(!primed){primed=true;announce('start');} }
  return { unlock,gesture,start,stop,setEnabled,announce,tile:()=>click() };
}
