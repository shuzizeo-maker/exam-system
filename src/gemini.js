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
    if(r.status===429)throw Error('已達到用量或額度上限。請稍候再試，或到 Google AI Studio 查看額度。');
    if(r.status===413)throw Error('教材檔案太大，請減少頁數或改貼文字。');
    if(r.status>=500)throw Error('Gemini 目前忙碌，請過幾分鐘再試。');
    throw Error(`Gemini 無法處理這次要求：${err.message||r.status}`);
  }
}
export function createAI({key,model,fetch:f=(...a)=>globalThis.fetch(...a),wait,signal}){
  return async({parts,schema})=>{
    const body={contents:[{role:'user',parts}],generationConfig:{responseMimeType:'application/json',...(schema&&{responseSchema:schema})}};
    const d=await request(`${BASE}models/${encodeURIComponent(model)}:generateContent`,{method:'POST',signal,headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)},{fetch:f,wait});
    const c=d.candidates?.[0];
    if(d.promptFeedback?.blockReason||['SAFETY','PROHIBITED_CONTENT','BLOCKLIST'].includes(c?.finishReason))throw Error('內容被 Gemini 的安全機制擋下，請調整教材或要求後再試。');
    if(c?.finishReason==='MAX_TOKENS')throw Error('AI 的回覆太長而中斷，請減少題數或教材長度。');
    const t=(c?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('').trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
    try{return JSON.parse(t)}catch{throw Error('AI 回覆的格式不正確，請再試一次。')}
  };
}
export async function listModels(key,f=(...a)=>globalThis.fetch(...a)){
  const d=await request(`${BASE}models?pageSize=1000`,{headers:{'x-goog-api-key':key}},{fetch:f});
  return(d.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent')).map(m=>m.name.replace('models/',''))
    .filter(n=>n.startsWith('gemini')&&!/tts|image|embed|live|audio|robotics|computer|transcri/.test(n));
}
export const pickDefault=l=>l.find(n=>n==='gemini-flash-latest')||l.find(n=>/flash/.test(n)&&!/lite|preview|exp/.test(n))||l.find(n=>/flash/.test(n))||l[0]||'';
