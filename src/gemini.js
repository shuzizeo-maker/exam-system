import {concat,fromBase64} from './listen.js';
const BASE='https://generativelanguage.googleapis.com/v1beta/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function request(url,options,{fetch:f,wait=sleep}){
  for(let n=0;;n++){
    let r;
    try{r=await f(url,options)}catch(e){if(e.name==='AbortError')throw e;throw Error('連不上 Gemini。請檢查網路，或確認學校網路沒有封鎖 Google AI 服務。')}
    if(r.ok)return r.json();
    if(r.status>=500&&n<2){await wait(1500*(n+1));options.signal?.throwIfAborted();continue}
    const err=(await r.json().catch(()=>({}))).error||{};
    if(JSON.stringify(err).includes('API_KEY_INVALID')||r.status===401)throw Error('API 金鑰不正確，請重新複製貼上。');
    if(r.status===403)throw Error('這組 API 金鑰沒有使用權限，請到 Google AI Studio 確認設定。');
    if(r.status===404)throw Error('找不到這個模型，請到「基本設定」重新讀取模型清單並改選。');
    if(r.status===429){const t=JSON.stringify(err),d=t.match(/"retryDelay":"([\d.]+)s"/);throw Object.assign(Error('已達到用量或額度上限。請稍候再試，或到 Google AI Studio 查看額度。'),{quota:/PerDay/i.test(t)?'day':'minute',delay:d?+d[1]:null})}
    if(r.status===413)throw Error('教材檔案太大，請減少頁數或改貼文字。');
    if(r.status>=500)throw Error('Gemini 目前忙碌，請過幾分鐘再試。');
    if(r.status===400&&/schema|states|constraint/i.test(err.message||''))throw Object.assign(Error('這個模型不支援所需的格式，請改選其他模型。'),{schema:true});
    throw Error(`Gemini 無法處理這次要求：${err.message||r.status}`);
  }
}
// AI 有時少寫 LaTeX 的反斜線（\frac 在 JSON 會變成換頁符號），解析前先補上
const TEX=/^(frac|text|times|theta|tan|tau|triangle|to|top|right|rightarrow|rho|rm|neq|ne|neg|nu|not|beta|bar|begin|big|bigl|bigr|because|binom|boxed|bullet|forall|flat|nabla|therefore|tfrac|tilde|textbf|rangle|rceil|rfloor)$/;
export function parseReply(t){
  t=t.trim().replace(/^```(?:json)?\s*|\s*```$/g,'').replace(/\\(\\|["/]|u[0-9a-fA-F]{4}|[a-zA-Z]+|[\s\S])/g,(m,g)=>{
    if(g==='\\'||g==='"'||g==='/'||/^u[0-9a-fA-F]{4}$/.test(g))return m;
    return/^[bfnrt]/.test(g)&&!TEX.test(g)?m:'\\'+m});
  return JSON.parse(t);
}
export function createAI({key,model,fetch:f=(...a)=>globalThis.fetch(...a),wait,signal}){
  const call=async({parts,schema})=>{
    const body={contents:[{role:'user',parts}],generationConfig:{responseMimeType:'application/json',...(schema&&{responseSchema:schema})}};
    const d=await request(`${BASE}models/${encodeURIComponent(model)}:generateContent`,{method:'POST',signal,headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)},{fetch:f,wait});
    const c=d.candidates?.[0];
    if(d.promptFeedback?.blockReason||['SAFETY','PROHIBITED_CONTENT','BLOCKLIST'].includes(c?.finishReason))throw Error('內容被 Gemini 的安全機制擋下，請調整教材或要求後再試。');
    if(c?.finishReason==='MAX_TOKENS')throw Error('AI 的回覆太長而中斷，請減少題數或教材長度。');
    const t=(c?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
    try{return parseReply(t)}catch{throw Error('AI 回覆的格式不正確，請再試一次。')}
  };
  // 少數模型不接受較複雜的回傳格式，改以文字說明格式再試一次
  return async o=>{try{return await call(o)}catch(e){if(!o.schema||!e.schema)throw e;return call({parts:[...o.parts,{text:'只回傳符合以下格式的 JSON，不要其他文字：\n'+JSON.stringify(o.schema)}]})}};
}
export async function listModels(key,f=(...a)=>globalThis.fetch(...a)){
  const d=await request(`${BASE}models?pageSize=1000`,{headers:{'x-goog-api-key':key}},{fetch:f});
  return(d.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')).map(m=>m.name.replace('models/',''))
    .filter(n=>n.startsWith('gemini')&&!/tts|image|embed|live|audio|robotics|computer|transcri/.test(n));
}
export const pickDefault=l=>l.find(n=>n==='gemini-flash-latest')||l.find(n=>/flash/.test(n)&&!/lite|preview|exp/.test(n))||l.find(n=>/flash/.test(n))||l[0]||'';

// ── 語音
export const listSpeech=async(key,f=(...a)=>globalThis.fetch(...a))=>((await request(`${BASE}models?pageSize=1000`,{headers:{'x-goog-api-key':key}},{fetch:f})).models||[]).map(m=>m.name.replace('models/','')).filter(n=>/tts/.test(n));
const version=n=>+(n.match(/(\d+(?:\.\d+)?)/)||[0,0])[1];
export const pickSpeech=l=>l.filter(n=>/tts/.test(n)).sort((a,b)=>/flash/.test(b)-/flash/.test(a)||version(b)-version(a))[0]||'';
const VOICE={M:'Charon',W:'Kore'},NAME={M:'Man',W:'Woman'},voice=s=>({prebuiltVoiceConfig:{voiceName:VOICE[s]}});
export function createSpeech({key,model,fetch:f=(...a)=>globalThis.fetch(...a),wait=sleep,signal,onWait=()=>{}}){
  return async({lines,speed='slow',direction=''})=>{
    const who=[...new Set(lines.map(l=>l.speaker))],two=who.length>1;
    const how=direction||`${speed==='slow'?'Speak slowly and clearly':'Speak clearly at a natural pace'}, in a standard American accent, for an English listening test. Read only the lines, exactly as written.`;
    const text=`${how}\n${two?'TTS the following conversation between Man and Woman:\n':''}${lines.map(l=>(two?NAME[l.speaker]+': ':'')+l.text).join('\n')}`;
    const body={contents:[{role:'user',parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:two?{multiSpeakerVoiceConfig:{speakerVoiceConfigs:['M','W'].map(s=>({speaker:NAME[s],voiceConfig:voice(s)}))}}:{voiceConfig:voice(who[0])}}};
    for(let n=0,empty=0;;n++){
      try{const d=await request(`${BASE}models/${encodeURIComponent(model)}:generateContent`,{method:'POST',signal,headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)},{fetch:f,wait});
        const parts=(d.candidates?.[0]?.content?.parts||[]).filter(p=>p.inlineData?.data);if(parts.length)return concat(parts.map(p=>fromBase64(p.inlineData.data)));
        if(empty++)throw Error('Gemini 沒有回傳聲音，請稍後再試，或修改聽力稿。')}
      catch(e){if(!e.quota)throw e;if(e.quota==='day')throw Error('今天的語音額度用完了。已完成的音檔都有保留，明天可以接著做。');
        if(n>=4||(e.delay??30)>90)throw Error('語音額度已達上限。已完成的音檔都有保留，請稍後再按一次。');const s=Math.ceil(e.delay??30)+1;onWait(s);await wait(s*1000);signal?.throwIfAborted()}
    }
  };
}
