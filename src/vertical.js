// 國小直式算式：由程式計算與排版。每格一個數字；line 表示上方有橫線，given 表示題目給的數字。
export const OPS=['+','−','×','÷'];
export const normalizeOp=o=>({'-':'−','–':'−','*':'×',x:'×',X:'×','/':'÷'}[o]||o);
export const validVertical=({a,b,op})=>Number.isInteger(a)&&Number.isInteger(b)&&OPS.includes(op)&&a>0&&b>=(op==='÷'?1:0)&&a<=999999&&b<=(op==='+'||op==='−'?999999:999)&&!(op==='−'&&a<b)&&!(op==='÷'&&a<b);
const blank=n=>Array.from({length:n},()=>({t:''}));
const put=(row,v,end,given)=>{const s=String(v);[...s].forEach((t,i)=>Object.assign(row[end-s.length+1+i],{t,given:!!given}))};
const line=(row,from=0,to=row.length-1)=>{for(let i=from;i<=to;i++)row[i].line=true};
export function layout(a,b,op){
  if(op==='÷')return division(a,b);
  const la=String(a).length,lb=String(b).length,result=op==='+'?a+b:op==='−'?a-b:a*b;
  const parts=op==='×'?[...String(b)].reverse().map((d,i)=>[a*+d,i]).filter(p=>p[0]):[];
  const n=Math.max(Math.max(la,lb)+1,String(result).length),rows=[];
  const add=(v,shift=0,given)=>{const r=blank(n);put(r,v,n-1-shift,given);rows.push(r);return r};
  add(a,0,true);const second=add(b,0,true);second[n-1-Math.max(la,lb)]={t:op,given:true,sign:true};
  if(parts.length>1)parts.forEach(([v,i],k)=>{const r=add(v,i);if(!k)line(r)});
  line(add(result));return rows;
}
function division(N,d){
  const s=String(N),k=String(d).length,off=k+1,n=off+s.length,q=blank(n),top=blank(n);
  put(top,d,k-1,true);top[k]={t:')',given:true,sign:true};put(top,s,n-1,true);line(top,off);
  const rows=[q,top],steps=[];let rem=0,started=false;
  [...s].forEach((c,i)=>{const cur=rem*10+ +c,x=Math.floor(cur/d);if(x||started||i===s.length-1){started=true;q[off+i].t=String(x)}if(x)steps.push({i,cur,sub:x*d});rem=cur-x*d});
  steps.forEach((st,j)=>{
    if(j){const r=blank(n),p=steps[j-1];put(r,st.cur,off+st.i);line(r,off+p.i-String(p.sub).length+1,off+st.i);rows.push(r)}
    const r=blank(n);put(r,st.sub,off+st.i);rows.push(r);
    if(j===steps.length-1){const e=blank(n);put(e,rem,n-1);line(e,off+st.i-String(st.sub).length+1);rows.push(e)}});
  return rows;
}
const key=(y,x)=>y+','+x;
export function solutions(a,b,op,hide,limit=2){
  const base=layout(a,b,op),hidden=new Set(hide.map(([y,x])=>key(y,x)));
  const rowOf=op==='÷'?[1,1]:[0,1],digits=(v,which)=>{const r=base[rowOf[which]],len=String(v).length;
    const end=op==='÷'&&which===1?len-1:r.length-1;return[...String(v)].map((t,i)=>hidden.has(key(rowOf[which],end-len+1+i))?null:t)};
  const expand=ds=>ds.reduce((acc,t,i)=>acc.flatMap(p=>t!=null?[p+t]:Array.from({length:10},(_,n)=>p+n).filter(v=>ds.length===1||i||v!=='0')),['']).map(Number);
  const out=[];
  for(const A of expand(digits(a,0)))for(const B of expand(digits(b,1))){
    if(!validVertical({a:A,b:B,op}))continue;const r=layout(A,B,op);
    if(r.length!==base.length||r[0].length!==base[0].length)continue;
    if(base.every((row,y)=>row.every((c,x)=>hidden.has(key(y,x))?/\d/.test(r[y][x].t):r[y][x].t===c.t))){out.push([A,B]);if(out.length>=limit)return out}}
  return out;
}
export function digitsHide(a,b,op){
  const cells=layout(a,b,op).flatMap((r,y)=>r.flatMap((c,x)=>/\d/.test(c.t)?[[y,x,c.given]]:[]));
  let seed=a*31+b*17+op.charCodeAt(0);const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for(let n=cells.length<8?2:cells.length<14?3:4;n>=1;n--)for(let t=0;t<60;t++){
    const pool=[...cells],pick=[];while(pick.length<n)pick.push(...pool.splice(Math.floor(rnd()*pool.length),1));
    if(pick.filter(p=>p[2]).length>2||(n>1&&new Set(pick.map(p=>p[0])).size<2))continue;
    const h=pick.map(([y,x])=>[y,x]).sort((p,q)=>p[0]-q[0]||p[1]-q[1]);if(solutions(a,b,op,h).length===1)return h}
  return[];
}
const quotient=({a,b})=>a%b?`${Math.floor(a/b)} 餘 ${a%b}`:String(a/b);
const result=f=>f.op==='÷'?quotient(f):String(f.op==='+'?f.a+f.b:f.op==='−'?f.a-f.b:f.a*f.b);
export const verticalAnswer=f=>{if(f.style!=='digits')return result(f);const r=layout(f.a,f.b,f.op);return f.hide.map(([y,x])=>r[y][x].t).join('、')};
export const verticalExplanation=f=>`${f.a} ${f.op} ${f.b} = ${result(f)}${f.style==='digits'?'（答案依由上到下、由左到右的 □ 排列）':''}`;
export const verticalStem=f=>f.style==='digits'?'在 □ 中填入正確的數字。':`用直式計算：${f.a} ${f.op} ${f.b}`;
// 供畫面與 Word 使用：學生看到的樣子，或含答案的樣子
export function verticalCells(f,solved){const hid=new Set((f.hide||[]).map(([y,x])=>key(y,x)));
  return layout(f.a,f.b,f.op).map((r,y)=>r.map((c,x)=>{const open=f.style==='digits'?hid.has(key(y,x)):!c.given&&!!c.t;
    return{t:!open||solved?c.t:f.style==='digits'?'□':'',line:!!c.line&&(solved||f.style==='digits'||c.given||(f.op!=='÷'&&y===2)||(f.op==='÷'&&y===1)),answer:open}}))}
