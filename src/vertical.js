// 直式算式：由程式計算與排版。每格一個數字；line 表示上方有橫線，given 表示題目給的數字。
export const OPS=['+','−','×','÷'];
export const normalizeOp=o=>({'-':'−','–':'−','*':'×',x:'×',X:'×','/':'÷'}[o]||o);
// 小數以「數字串＋小數位數」計算，避免浮點誤差；最多三位小數
const dec=v=>{const m=String(v).match(/^(\d+)(?:\.(\d{1,3}))?$/);return m&&{s:m[1]+(m[2]||''),p:(m[2]||'').length,n:+(m[1]+(m[2]||''))}};
const fmt=(n,p)=>{const s=String(n).padStart(p+1,'0');return p?s.slice(0,-p)+'.'+s.slice(-p):s};
const tidy=s=>s.includes('.')?s.replace(/\.?0+$/,''):s;
const scale=(A,B)=>{const p=Math.max(A.p,B.p);return[A.n*10**(p-A.p),B.n*10**(p-B.p),p]};
const ratio=(A,B,k)=>[A.n*10**(B.p+k),B.n*10**A.p];
export function validVertical({a,b,op,places=0}){const A=dec(a),B=dec(b);if(!A||!B||!OPS.includes(op)||!A.n||A.s.length>6||B.s.length>(op==='+'||op==='−'?6:4)||((op==='×'||op==='÷')&&B.n>999))return false;
  if(op==='−'){const[x,y]=scale(A,B);return x>=y}
  if(op!=='÷')return true;if(!B.n)return false;const[x,y]=ratio(A,B,places);return x>=y&&A.s.length-A.p+B.p+places<=8}
const exact=(a,b)=>{const A=dec(a),B=dec(b);if(!A||!B?.n)return null;for(let k=0;k<=3;k++){const[x,y]=ratio(A,B,k);if(x%y===0)return k}return null};
// 商的小數位數：沒指定時整數題求餘數、小數題除到盡；已除盡就不再往下除
export function fixPlaces({a,b,op,places}){if(op!=='÷')return 0;const e=exact(a,b),w=Number.isInteger(places)?Math.min(3,Math.max(0,places)):Number.isInteger(+a)&&Number.isInteger(+b)?0:e??0;return Math.min(w,e??w)}
const blank=n=>Array.from({length:n},()=>({t:''}));
const put=(row,v,end,src)=>{const s=String(v);[...s].forEach((t,i)=>Object.assign(row[end-s.length+1+i],{t,given:!!src,...(src&&{src,at:i})}))};
const line=(row,from=0,to=row.length-1)=>{for(let i=from;i<=to;i++)row[i].line=true};
export function layout(a,b,op,places=0){
  if(op==='÷')return division(a,b,places);
  const A=dec(a),B=dec(b),mul=op==='×',p=mul?A.p+B.p:Math.max(A.p,B.p),[x,y]=scale(A,B);
  const total=fmt(mul?A.n*B.n:op==='+'?x+y:x-y,p).replace('.',''),parts=mul?[...B.s].reverse().map((d,i)=>[A.n*+d,i]).filter(q=>q[0]):[];
  const gap=X=>mul?0:p-X.p,la=A.s.length+gap(A),lb=B.s.length+gap(B),n=Math.max(la+1,lb+1,total.length),rows=[];
  const add=(v,shift=0,src,q=0)=>{const r=blank(n);put(r,v,n-1-shift,src);if(q)Object.assign(r[n-1-shift-q],{dot:true,dotGiven:!!src});rows.push(r);return r};
  add(A.s,gap(A),'a',A.p);const second=add(B.s,gap(B),'b',B.p);second[n-1-Math.max(la,lb)]={t:op,given:true,sign:true};
  if(parts.length>1)parts.forEach(([v,i],k)=>{const r=add(v,i);if(!k)line(r)});
  line(add(total,0,null,p));return rows;
}
function division(a,b,places){
  const A=dec(a),B=dec(b),d=B.n,int=A.s.length-A.p,ones=int-1+B.p,need=ones+1+places,s=A.s.padEnd(need,'0'),after=s.length-int;
  const k=B.s.length,off=k+1,n=off+s.length,q=blank(n),top=blank(n);
  put(top,B.s,k-1,'b');top[k]={t:')',given:true,sign:true};put(top,s.slice(A.s.length),n-1);put(top,A.s,off+A.s.length-1,'a');line(top,off);
  // old 是移動小數點後要劃掉的原小數點
  if(B.p)top[k-B.p-1].old=true;
  if(A.p)Object.assign(top[off+int-1],B.p?{old:true}:{dot:true,dotGiven:true});
  if((B.p||!A.p)&&s.length>ones+1)top[off+ones].dot=true;
  if(places)q[off+ones].dot=true;
  const rows=[q,top],steps=[];let rem=0,started=false;
  [...s.slice(0,need)].forEach((c,i)=>{const cur=rem*10+ +c,x=Math.floor(cur/d);if(x||started||i>=ones){started=true;q[off+i].t=String(x)}if(x)steps.push({i,cur,sub:x*d});rem=cur-x*d});
  const left=rem*10**(s.length-need)+ +(s.slice(need)||0);
  steps.forEach((st,j)=>{
    if(j){const r=blank(n),p=steps[j-1];put(r,st.cur,off+st.i);line(r,off+p.i-String(p.sub).length+1,off+st.i);rows.push(r)}
    const r=blank(n);put(r,st.sub,off+st.i);rows.push(r);
    if(j===steps.length-1){const e=blank(n),dot=left&&after;put(e,dot?String(left).padStart(after+1,'0'):left,n-1);if(dot)e[off+int-1].dot=true;line(e,off+st.i-String(st.sub).length+1);rows.push(e)}});
  return rows;
}
const key=(y,x)=>y+','+x;
export function solutions(a,b,op,hide,limit=2,places=0){
  const base=layout(a,b,op,places),hidden=new Set(hide.map(([y,x])=>key(y,x)));
  const digits=src=>base.flatMap((r,y)=>r.flatMap((c,x)=>c.src===src?[{at:c.at,t:hidden.has(key(y,x))?null:c.t}]:[])).sort((p,q)=>p.at-q.at).map(c=>c.t);
  const expand=(ds,p)=>ds.reduce((acc,t,i)=>acc.flatMap(q=>t!=null?[q+t]:Array.from({length:10},(_,n)=>q+n).filter(v=>ds.length-p===1||i||v!=='0')),['']).map(v=>p?v.slice(0,-p)+'.'+v.slice(-p):v);
  const out=[];
  for(const A of expand(digits('a'),dec(a).p))for(const B of expand(digits('b'),dec(b).p)){
    if(!validVertical({a:A,b:B,op,places}))continue;const r=layout(A,B,op,places);
    if(r.length!==base.length||r[0].length!==base[0].length)continue;
    if(base.every((row,y)=>row.every((c,x)=>hidden.has(key(y,x))?/\d/.test(r[y][x].t):r[y][x].t===c.t))){out.push([A,B]);if(out.length>=limit)return out}}
  return out;
}
export function digitsHide(a,b,op,places=0){
  const cells=layout(a,b,op,places).flatMap((r,y)=>r.flatMap((c,x)=>/\d/.test(c.t)?[[y,x,c.given]]:[]));
  let seed=a*31+b*17+op.charCodeAt(0);const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for(let n=cells.length<8?2:cells.length<14?3:4;n>=1;n--)for(let t=0;t<60;t++){
    const pool=[...cells],pick=[];while(pick.length<n)pick.push(...pool.splice(Math.floor(rnd()*pool.length),1));
    if(pick.filter(p=>p[2]).length>2||(n>1&&new Set(pick.map(p=>p[0])).size<2))continue;
    const h=pick.map(([y,x])=>[y,x]).sort((p,q)=>p[0]-q[0]||p[1]-q[1]);if(solutions(a,b,op,h,2,places).length===1)return h}
  return[];
}
function result(f){const A=dec(f.a),B=dec(f.b),k=f.places||0;
  if(f.op==='×')return tidy(fmt(A.n*B.n,A.p+B.p));if(f.op!=='÷'){const[x,y,p]=scale(A,B);return tidy(fmt(f.op==='+'?x+y:x-y,p))}
  const[x,y]=ratio(A,B,k),r=x%y;return tidy(fmt(Math.floor(x/y),k))+(r?` 餘 ${tidy(fmt(r,A.p+B.p+k))}`:'')}
// 題目上的橫式；除法寫明商要算到哪裡
export function verticalLabel(f){let note='';if(f.op==='÷'&&f.style!=='digits'){const left=result(f).includes('餘');if(left&&(f.places||!Number.isInteger(+f.a)||!Number.isInteger(+f.b)))note=`（商算到${f.places?`小數第 ${f.places} 位`:'個位'}，並寫出餘數）`;else if(!left&&f.places)note='（除到沒有餘數）'}return`${f.a} ${f.op} ${f.b}${note}`}
export const verticalAnswer=f=>{if(f.style!=='digits')return result(f);const r=layout(f.a,f.b,f.op,f.places);return f.hide.map(([y,x])=>r[y][x].t).join('、')};
export const verticalExplanation=f=>`${f.a} ${f.op} ${f.b} = ${result(f)}${f.style==='digits'?'（答案依由上到下、由左到右的 □ 排列）':''}`;
export const verticalStem=f=>f.style==='digits'?'在 □ 中填入正確的數字。':`用直式計算：${verticalLabel(f)}`;
// 供畫面與 Word 使用：學生看到的樣子，或含答案的樣子
export function verticalCells(f,solved){const hid=new Set((f.hide||[]).map(([y,x])=>key(y,x)));
  const full=solved||f.style==='digits';
  return layout(f.a,f.b,f.op,f.places).map((r,y)=>r.map((c,x)=>{const open=f.style==='digits'?hid.has(key(y,x)):!c.given&&!!c.t;
    return{t:!open||solved?c.t:f.style==='digits'?'□':'',line:!!c.line&&(solved||f.style==='digits'||c.given||(f.op!=='÷'&&y===2)||(f.op==='÷'&&y===1)),answer:open,...((c.old||(c.dot&&(full||c.dotGiven)))&&{dot:true,strike:!!c.old&&full})}}))}
