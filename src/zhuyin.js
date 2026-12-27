import {READINGS,PHRASES} from './zhuyin-data.js';
// 選定的讀音以「字＋讀音代碼（U+E01E0 起）」保存，與注音字型的規格相同，可直接用於 Word
const SEL=/[\u{E01E0}-\u{E01EF}]/gu;
export const plain=s=>String(s??'').replace(SEL,'');
export const dropOrphans=s=>s.replace(/(^|[^\u3007\u4e00-\u9fff])[\u{E01E0}-\u{E01EF}]+/gu,'$1');
let R,P;
function load(){if(R)return;R=new Map(READINGS.split(' ').map(x=>[x[0],x.slice(1).split(',')]));
  P=new Map(PHRASES.split(' ').map(x=>{const fuzzy=x[1]==='~';return[x[0],{fuzzy,list:x.slice(fuzzy?2:1).split(';').flatMap(g=>g.slice(1).split('/').map(w=>[w,+g[0]]))}]}))}
export const readings=c=>{load();return R.get(c)||[]};
const TONES='ˊˇˋ';
export const canonical=s=>{let t=String(s||'').replace(/[\sˉ]/g,'').replace(/[・•·]/g,'˙');return t.includes('˙')?'˙'+t.replaceAll('˙',''):t};
export const parseSyllable=r=>{const light=r[0]==='˙',b=light?r.slice(1):r,tone=TONES.includes(b.at(-1))?b.at(-1):'';return{body:[...(tone?b.slice(0,-1):b)],tone,light}};
const EARLY=['一年級','二年級'];
export const hasZhuyin=s=>s.stage==='國小'&&s.subject!=='英語';
export const defaultMode=s=>!hasZhuyin(s)?'none':EARLY.includes(s.grade)?'all':s.grade==='三年級'?'hard':'none';
export const isYoung=s=>s.stage==='國小'&&[...EARLY,'三年級'].includes(s.grade);

function phrase(chars,i){// 找最長的詞；同長度卻不同音時視為無法判斷
  const e=P.get(chars[i]);if(!e)return null;let len=0,hit=new Set;
  for(const[w,r]of e.list){const n=w.length;if(n<len)continue;
    for(let k=0;k<n;k++){if(w[k]!=='*'||i-k<0||i-k+n>chars.length)continue;let ok=true;for(let j=0;j<n&&ok;j++)ok=chars[i-k+j]===(w[j]==='*'?chars[i]:w[j]);
      if(ok){if(n>len){len=n;hit=new Set}hit.add(r)}}}
  return hit.size===1?{r:[...hit][0],sure:!e.fuzzy||len>2}:null}
const NUM='一二三四五六七八九十百千零〇第月初';
function sandhi(chars,i,on,toneOf){
  const c=chars[i],n=chars[i+1],p=chars[i-1],four=()=>{let r=toneOf(i+1);if(r?.[0]==='˙')r=readings(n).find(x=>x[0]!=='˙');/* 輕聲字依本調 */return r&&parseSyllable(r).tone==='ˋ'};
  if(c==='不')return on&&n&&readings(n).length&&four()?'ㄅㄨˊ':'ㄅㄨˋ';
  if(!on||!n||!readings(n).length||(p&&NUM.includes(p))||NUM.slice(0,10).includes(n)||n==='月')return'ㄧ';
  return four()?'ㄧˊ':'ㄧˋ'}
export function tokens(text,{mode='all',sandhi:on=true,nozy='',hard=''}={}){
  load();const raw=[...String(text??'')],cells=[];
  for(const c of raw){if(/[\u{E01E0}-\u{E01EF}]/u.test(c)){if(cells.length)cells.at(-1).pick=c.codePointAt(0)-0xE01E0}else cells.push({c})}
  const chars=cells.map(x=>x.c),memo=[];
  const at=i=>{if(memo[i])return memo[i];const x=cells[i];if(!x)return{};const list=R.get(x.c);if(!list)return memo[i]={};
    let r=0,state='only';
    if(x.pick!=null&&list[x.pick]){r=x.pick;state='picked'}
    else if(x.c==='一'||x.c==='不'){r=Math.max(0,list.indexOf(sandhi(chars,i,on,j=>at(j).reading)));state='rule'}
    else if(list.length>1){const p=phrase(chars,i);r=p?p.r:0;state=p?.sure?'match':'unsure'}
    return memo[i]={reading:list[r],index:r,state,list}};
  return cells.map((x,i)=>{const a=at(i);if(!a.reading)return{c:x.c,i};return{c:x.c,i,...a,show:mode!=='none'&&!nozy.includes(x.c)&&(mode==='all'||hard.includes(x.c))}});
}
// i 是不含讀音代碼時的字元位置
export function setReading(text,c,i,reading){const list=readings(c),k=list.indexOf(reading);if(k<0)return text;
  const out=[];for(const x of String(text)){if(/[\u{E01E0}-\u{E01EF}]/u.test(x)&&out.length)out[out.length-1]+=x;else out.push(x)}
  if([...out[i]||''][0]!==c)return text;out[i]=c+String.fromCodePoint(0xE01E0+k);return out.join('')}
const units=s=>{const o=[];for(const x of String(s??''))/[\u{E01E0}-\u{E01EF}]/u.test(x)&&o.length?o[o.length-1]+=x:o.push(x);return o};
// 修改文字後，逐字比對新舊文字；字與至少一個相鄰字都沒變，才保留已選的讀音
export function carry(old,text){const a=units(old),b=[...plain(text)],p=a.map(plain),n=a.length,m=b.length;if(p.join('')===b.join(''))return a.join('');if(a.every((x,i)=>x===p[i]))return b.join('');
  const L=Array.from({length:n+1},()=>new Uint16Array(m+1));for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=p[i]===b[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const to=new Map;for(let i=0,j=0;i<n&&j<m;)p[i]===b[j]?to.set(i++,j++):L[i+1][j]>=L[i][j+1]?i++:j++;
  for(const[i,j]of to)if(a[i]!==p[i]&&(to.get(i-1)===j-1||to.get(i+1)===j+1))b[j]=a[i];return b.join('')}
export function carryQuestion(n,o){let changed=false;const one=(a,b)=>{if(plain(a)!==plain(b))changed=true;return carry(b,a)};
  const list=(a,b=[])=>{if(a.length!==b.length)changed=true;return a.map((t,i)=>one(t,b.find(x=>plain(x)===plain(t))??b[i]??''))};
  const r={...n,stem:one(n.stem,o.stem),options:list(n.options||[],o.options)};if(n.left)r.left=list(n.left,o.left);if(n.passage!=null)r.passage=one(n.passage,o.passage);
  if(n.sub)r.sub=n.sub.map((s,i)=>carryQuestion(s,o.sub[i]));if(changed)r.zyDone=false;return r}
export const plainQuestion=q=>{const c=structuredClone(q);for(const k of['stem','passage'])if(c[k])c[k]=plain(c[k]);for(const k of['options','left'])if(c[k])c[k]=c[k].map(plain);if(c.sub)c.sub=c.sub.map(plainQuestion);return c};
