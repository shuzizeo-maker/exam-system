// 英語聽力：聽力稿、聲音處理（24 kHz 單聲道 16 位元）與完整音檔
export const RATE=24000;
const ROLE={m:'M',man:'M',boy:'M',w:'W',woman:'W',girl:'W'};
export const role=s=>ROLE[String(s||'').trim().toLowerCase()]||'W';
export function parseScript(t){const out=[];for(const l of String(t||'').split('\n').map(x=>x.trim()).filter(Boolean)){const m=l.match(/^(man|woman|boy|girl|m|w)\s*[:：]\s*(.*)$/i);if(m){if(m[2])out.push({speaker:role(m[1]),text:m[2]})}else if(out.length)out.at(-1).text+=' '+l;else out.push({speaker:'W',text:l})}return out}
export const scriptText=s=>(s||[]).map(l=>`${l.speaker}: ${l.text}`).join('\n');
// 念出的內容：對話，加上由另一位說話者念的提問
export const spokenLines=q=>[...q.script,...(q.stem?[{speaker:q.script.at(-1)?.speaker==='M'?'W':'M',text:'Question: '+q.stem}]:[])];
export const clipKey=(q,speed)=>JSON.stringify(['v1',speed,spokenLines(q).map(l=>[l.speaker,l.text])]);
export const NUMBERS=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
export const NUMBER_KEY='numbers-v1';

export const silence=s=>new Int16Array(Math.round(s*RATE));
export function concat(a){const o=new Int16Array(a.reduce((n,x)=>n+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o}
export function fromBase64(b){const s=atob(b),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
  let at=0,len=u.length;if(s.startsWith('RIFF')){const d=s.indexOf('data');at=d+8;len-=at}
  const v=new DataView(u.buffer,at,len),o=new Int16Array(len>>1);for(let i=0;i<o.length;i++)o[i]=v.getInt16(i*2,true);return o}
const FRAME=RATE/50;
function loud(p){const e=[];for(let i=0;i<p.length;i+=FRAME){let m=0;for(let j=i;j<Math.min(p.length,i+FRAME);j++)m=Math.max(m,Math.abs(p[j]));e.push(m)}const t=Math.max(200,e.reduce((a,b)=>Math.max(a,b),0)*.04);return e.map(x=>x>t)}
export function trim(p){const l=loud(p),a=l.indexOf(true),b=l.lastIndexOf(true);return a<0?p:p.slice(Math.max(0,(a-2)*FRAME),(b+4)*FRAME)}
// 取最長的 n-1 段停頓切成 n 段；停頓不夠明顯或長度不合理時回傳 null
export function splitSilence(p,n){const t=trim(p),l=loud(t),gaps=[];for(let i=0;i<l.length;){if(l[i]){i++;continue}let j=i;while(j<l.length&&!l[j])j++;if(i&&j<l.length)gaps.push([i,j]);i=j}
  gaps.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));const len=g=>g?g[1]-g[0]:0;if(n>1&&(len(gaps[n-2])<15||len(gaps[n-1])>len(gaps[n-2])*.7))return null;
  const cut=gaps.slice(0,n-1).map(g=>Math.round((g[0]+g[1])/2)*FRAME).sort((a,b)=>a-b),out=[0,...cut].map((s,i)=>trim(t.slice(s,cut[i]??t.length)));
  return out.every(x=>x.length>RATE*.3&&x.length<RATE*3)?out:null}
export const chime=()=>Int16Array.from({length:RATE*.6},(_,i)=>7000*Math.exp(-i/RATE*7)*Math.sin(2*Math.PI*880*i/RATE));
export function buildTrack({clips,numbers,repeat=2,gap=10}){return concat(clips.flatMap((c,i)=>[numbers?.[i]||chime(),silence(.8),...Array.from({length:repeat},(_,k)=>k?[silence(2),c]:[c]).flat(),silence(gap)]))}
export function wav(p){const h=new DataView(new ArrayBuffer(44)),s=(o,t)=>[...t].forEach((c,i)=>h.setUint8(o+i,c.charCodeAt(0)));
  s(0,'RIFF');h.setUint32(4,36+p.length*2,true);s(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);h.setUint32(24,RATE,true);h.setUint32(28,RATE*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);s(36,'data');h.setUint32(40,p.length*2,true);
  return new Blob([h.buffer,p],{type:'audio/wav'})}
// 依字數估計長度，抓出漏念或多念
export function suspicious(q,p){const l=spokenLines(q),words=l.map(x=>x.text).join(' ').split(/\s+/).length,want=words/2.2+l.length*.4,got=p.length/RATE;return got<want*.45||got>want*3+3}
export const clock=s=>`${Math.floor(s/60)}:${String(Math.round(s%60)).padStart(2,'0')}`;

// 做好的音檔存在瀏覽器資料庫，重新整理後不必重做
export function createClips(){const mem=new Map;let db;
  const open=()=>db??=new Promise((ok,no)=>{const r=indexedDB.open('exam-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('clips');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}).catch(()=>null);
  const tx=async(mode,fn)=>{const d=await open();if(!d)return;return new Promise(ok=>{try{const t=d.transaction('clips',mode),r=fn(t.objectStore('clips'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>ok()}catch{ok()}})};
  return{has:k=>mem.has(k),get:k=>mem.get(k),async save(k,c){mem.set(k,c);await tx('readwrite',s=>s.put(c,k))},async drop(k){mem.delete(k);await tx('readwrite',s=>s.delete(k))},
    async load(keys){let n=0;for(const k of keys)if(!mem.has(k)){const c=await tx('readonly',s=>s.get(k));if(c?.pcm){mem.set(k,c);n++}}return n},
    async clear(){mem.clear();await tx('readwrite',s=>s.clear())}}}
