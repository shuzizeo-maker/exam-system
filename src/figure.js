import {compile,valueOf} from './calc.js';import {plainMath} from './math.js';
import {fixPlaces,verticalLabel,validVertical,normalizeOp,digitsHide} from './vertical.js';
export const KIND_NAMES={geometry:'幾何圖',numberline:'數線',function:'函數圖',bar:'長條圖',line:'折線圖',pie:'圓形圖',table:'表格',image:'上傳圖片',vertical:'直式'};
const num=v=>v===''||v==null?NaN:+v,ok=(...v)=>v.every(Number.isFinite),txt=(v,n=60)=>String(v??'').replace(/[\u0000-\u001f\ufffe\uffff]/g,' ').trim().slice(0,n);
const pts=a=>(a||[]).slice(0,40).map(p=>({name:txt(p.name,4),label:txt(p.label,20),x:num(p.x),y:num(p.y)})).filter(p=>Number.isFinite(p.x));
export function normalizeFigure(f){
  if(!f||typeof f!=='object')return null;const k=f.kind;
  if(k==='vertical'){const v={kind:k,a:+f.a,b:+f.b,op:normalizeOp(f.op),style:f.style==='digits'?'digits':'work'};v.places=fixPlaces({...v,places:f.places===''||f.places==null?undefined:+f.places});if(!validVertical(v))return null;
    v.hide=v.style==='digits'?digitsHide(v.a,v.b,v.op,v.places):[];return v}
  if(k==='image')return/^data:image\/(png|jpeg);base64,/.test(f.dataUrl||'')&&ok(+f.width,+f.height)?{kind:k,dataUrl:f.dataUrl,width:+f.width,height:+f.height}:null;
  if(k==='table'){const headers=(f.headers||[]).map(x=>txt(x)),rows=(f.rows||[]).slice(0,30).map(r=>(Array.isArray(r)?r:r.cells||[]).map(x=>txt(x)));return headers.length&&rows.length?{kind:k,title:txt(f.title),headers,rows:rows.map(r=>headers.map((_,i)=>r[i]??''))}:null}
  if(['bar','line','pie'].includes(k)){const categories=(f.categories||[]).map(x=>txt(x,16)),values=(f.values||[]).map(num);
    if(!categories.length||categories.length>20||categories.length!==values.length||!ok(...values)||(k==='pie'&&(values.some(v=>v<0)||!values.some(v=>v>0))))return null;
    return{kind:k,title:txt(f.title),categories,values,xLabel:txt(f.xLabel,16),yLabel:txt(f.yLabel,16),showValues:!!f.showValues}}
  if(k==='numberline'){const o={kind:k,min:num(f.min),max:num(f.max),step:num(f.step),marks:pts(f.marks).map(({x,label,name})=>({x,label:label||name}))};return ok(o.min,o.max,o.step)&&o.max>o.min&&o.step>0&&(o.max-o.min)/o.step<=60?o:null}
  if(k==='function'){const o={kind:k,xmin:num(f.xmin),xmax:num(f.xmax),ymin:num(f.ymin),ymax:num(f.ymax),expressions:(f.expressions||[]).map(x=>txt(x,100)).filter(Boolean).slice(0,4),marks:pts(f.marks).filter(p=>ok(p.y)).map(({x,y,label,name})=>({x,y,label:label||name}))};
    return ok(o.xmin,o.xmax,o.ymin,o.ymax)&&o.xmax>o.xmin&&o.ymax>o.ymin&&(o.expressions.length||o.marks.length)&&o.expressions.every(compile)?o:null}
  if(k==='geometry'){const points=pts(f.points).filter(p=>p.name&&ok(p.y)).map(({name,x,y})=>({name,x,y}));if(!points.length)return null;
    const o={kind:k,points,segments:(f.segments||[]).map(x=>txt(x,10)),dashed:(f.dashed||[]).map(x=>txt(x,10)),circles:(f.circles||[]).map(c=>({center:txt(c.center,4),radius:num(c.radius)})).filter(c=>c.radius>0),
      lengths:(f.lengths||[]).map(l=>({segment:txt(l.segment,10),text:txt(l.text,24)})).filter(l=>l.text),angles:(f.angles||[]).map(a=>({name:txt(a.name,14),text:txt(a.text,16)}))};
    return o.segments.length||o.dashed.length||o.circles.length?o:null}
  return null;
}
const names=(s,P,n)=>{const by=[...P].sort((a,b)=>b.name.length-a.name.length),out=[];s=s.replace(/[∠△\s,-]/g,'');while(s&&out.length<n+1){const p=by.find(p=>s.startsWith(p.name));if(!p)return null;out.push(p);s=s.slice(p.name.length)}return out.length===n&&!s?out:null};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=([a,b,c])=>{const u=Math.atan2(a.y-b.y,a.x-b.x)-Math.atan2(c.y-b.y,c.x-b.x);let d=Math.abs(u*180/Math.PI);return d>180?360-d:d};
const numeric=t=>valueOf(plainMath(t).replace(/[°度]/g,''));
export function figureProblems(f){
  if(!f)return[];const out=[];
  if(f.kind==='geometry'){const P=f.points,bad=[...f.segments,...f.dashed,...f.lengths.map(l=>l.segment)].filter(s=>!names(s,P,2)).concat(f.angles.map(a=>a.name).filter(s=>!names(s,P,3)),f.circles.map(c=>c.center).filter(c=>!P.some(p=>p.name===c)));
    if(bad.length)out.push('圖中找不到這些點：'+[...new Set(bad)].join('、'));
    const L=f.lengths.map(l=>({l,p:names(l.segment,P,2),v:numeric(l.text)})).filter(x=>x.p&&x.v>0).map(x=>({...x,r:x.v/dist(...x.p)})),ref=[...L].sort((a,b)=>a.r-b.r)[L.length>>1]?.r;
    const off=L.filter(x=>Math.abs(x.r/ref-1)>.04);if(off.length)out.push(`圖形比例與標示的長度不符（${off.map(x=>x.l.segment+'＝'+x.l.text).join('、')}）`);
    f.angles.forEach(a=>{const p=names(a.name,P,3),v=numeric(a.text);if(p&&v!=null&&Math.abs(angle(p)-v)>3)out.push(`∠${a.name} 標示 ${a.text}，但圖上約為 ${Math.round(angle(p))}°`)})}
  if(f.kind==='numberline'&&f.marks.some(m=>m.x<f.min||m.x>f.max))out.push('數線上有標記超出範圍');
  if(f.kind==='function'&&f.marks.some(m=>m.x<f.xmin||m.x>f.xmax||m.y<f.ymin||m.y>f.ymax))out.push('座標圖上有點超出範圍');
  return out;
}
export function figureText(f){
  if(!f)return'';if(f.kind==='image')return'附圖：見附上的圖片';
  if(f.kind==='vertical')return`直式：${verticalLabel(f)}`;
  if(f.kind==='table')return`附表${f.title?`「${f.title}」`:''}：\n${[f.headers,...f.rows].map(r=>r.join('｜')).join('\n')}`;
  if(f.categories)return`附${KIND_NAMES[f.kind]}${f.title?`「${f.title}」`:''}（${f.yLabel||'數值'}${f.showValues?'，圖上有標數值':'，圖上沒有標數值'}）：${f.categories.map((c,i)=>`${c} ${f.values[i]}`).join('、')}`;
  const{kind,...d}=f;return`附${KIND_NAMES[kind]}，資料：${JSON.stringify(d)}`;
}
// ── 繪圖：黑白，方便影印
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const R=n=>Math.round(n*100)/100,INK='#111',FONT='"Times New Roman","DFKai-SB","BiauKai","標楷體","PingFang TC","Microsoft JhengHei",serif';
const T=(x,y,s,o={})=>`<text x="${R(x)}" y="${R(y)}" text-anchor="${o.a||'middle'}" dominant-baseline="${o.b||'central'}" font-size="${o.s||15}"${o.i?' font-style="italic"':''}${o.halo?' stroke="#fff" stroke-width="4" paint-order="stroke"':''} fill="${INK}">${esc(plainMath(s))}</text>`;
const Ln=(x1,y1,x2,y2,o='')=>`<line x1="${R(x1)}" y1="${R(y1)}" x2="${R(x2)}" y2="${R(y2)}" stroke="${INK}" stroke-width="1.5" ${o}/>`;
const wrap=(w,h,b)=>({svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${R(w)}" height="${R(h)}" viewBox="0 0 ${R(w)} ${R(h)}" font-family='${FONT}'><rect width="100%" height="100%" fill="#fff"/>${b}</svg>`,width:R(w),height:R(h)});
const nice=v=>{const p=10**Math.floor(Math.log10(v)),m=v/p;return(m<=1?1:m<=2?2:m<=5?5:10)*p};
const lab=v=>String(+(+v).toFixed(6));
const width=s=>[...plainMath(s)].reduce((n,c)=>n+(c.charCodeAt(0)>255?15:8),0);
function geometry(f){
  const P=f.points,xs=P.map(p=>p.x),ys=P.map(p=>p.y);f.circles.forEach(c=>{const p=P.find(p=>p.name===c.center);if(p){xs.push(p.x-c.radius,p.x+c.radius);ys.push(p.y-c.radius,p.y+c.radius)}});
  const x0=Math.min(...xs),y0=Math.min(...ys),W=Math.max(...xs)-x0||1e-9,H=Math.max(...ys)-y0||1e-9,k=Math.min(270/W,190/H),m=48,w=Math.max(W*k,40)+2*m,h=Math.max(H*k,10)+2*m;
  const X=p=>m+(p.x-x0)*k,Y=p=>h-m-(p.y-y0)*k,c={x:P.reduce((s,p)=>s+X(p),0)/P.length,y:P.reduce((s,p)=>s+Y(p),0)/P.length};let b='';
  f.circles.forEach(o=>{const p=P.find(p=>p.name===o.center);if(p)b+=`<circle cx="${R(X(p))}" cy="${R(Y(p))}" r="${R(o.radius*k)}" fill="none" stroke="${INK}" stroke-width="1.5"/><circle cx="${R(X(p))}" cy="${R(Y(p))}" r="2.5" fill="${INK}"/>`});
  const seg=(s,o)=>{const q=names(s,P,2);if(q)b+=Ln(X(q[0]),Y(q[0]),X(q[1]),Y(q[1]),o)};f.segments.forEach(s=>seg(s));f.dashed.forEach(s=>seg(s,'stroke-dasharray="5 4"'));
  f.angles.forEach(a=>{const q=names(a.name,P,3);if(!q)return;const[u,v,z]=q,A=Math.atan2(Y(u)-Y(v),X(u)-X(v));let d=Math.atan2(Y(z)-Y(v),X(z)-X(v))-A;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;
    const at=(t,r)=>[X(v)+r*Math.cos(t),Y(v)+r*Math.sin(t)],right=Math.abs(angle(q)-90)<.5&&/^\s*90/.test(plainMath(a.text));
    if(right){const p=at(A,13),r=at(A+d,13);b+=`<path d="M${R(p[0])} ${R(p[1])}L${R(p[0]+r[0]-X(v))} ${R(p[1]+r[1]-Y(v))}L${R(r[0])} ${R(r[1])}" fill="none" stroke="${INK}"/>`}
    else{const p=at(A,20),r=at(A+d,20),l=at(A+d/2,Math.abs(d)<.7?48:36);b+=`<path d="M${R(p[0])} ${R(p[1])}A20 20 0 0 ${d>0?1:0} ${R(r[0])} ${R(r[1])}" fill="none" stroke="${INK}"/>`+(a.text?T(...l,a.text,{s:14,halo:1}):'')}});
  f.lengths.forEach(l=>{const q=names(l.segment,P,2);if(!q)return;const mx=(X(q[0])+X(q[1]))/2,my=(Y(q[0])+Y(q[1]))/2;let nx=-(Y(q[1])-Y(q[0])),ny=X(q[1])-X(q[0]);const n=Math.hypot(nx,ny)||1;nx/=n;ny/=n;// 一般邊長標在圖形外側；虛線（高）標在內側
    const inside=f.dashed.some(d=>{const e=names(d,P,2);return e&&e.includes(q[0])&&e.includes(q[1])});if((nx*(mx-c.x)+ny*(my-c.y)<0)!==inside){nx=-nx;ny=-ny}
    b+=T(mx+nx*(10+Math.abs(nx)*width(l.text)/2),my+ny*14,l.text,{s:14,halo:1})});
  const lines=[...f.segments,...f.dashed].map(z=>names(z,P,2)).filter(Boolean);
  P.forEach(p=>{let dx=0,dy=0;lines.forEach(([u,v])=>{const o=u===p?v:v===p?u:null;if(o){const n=Math.hypot(X(o)-X(p),Y(o)-Y(p))||1;dx-=(X(o)-X(p))/n;dy-=(Y(o)-Y(p))/n}});
    if(Math.hypot(dx,dy)<.2){dx=X(p)-c.x;dy=Y(p)-c.y}const n=Math.hypot(dx,dy);if(n<.2){dx=-.7;dy=.7}else{dx/=n;dy/=n}b+=T(X(p)+dx*15,Y(p)+dy*15,p.name,{i:1,s:16,halo:1})});
  // 標示可能超出邊界，左右各留空間
  const pad=Math.max(0,...f.lengths.map(l=>width(l.text)-36));return wrap(w+2*pad,h,`<g transform="translate(${R(pad)} 0)">${b}</g>`);
}
function numberline(f){const w=440,h=84,m=34,X=v=>m+(v-f.min)/(f.max-f.min)*(w-2*m),n=Math.round((f.max-f.min)/f.step),skip=Math.ceil((n+1)*Math.max(...[f.min,f.max].map(v=>width(lab(v))+8),20)/(w-2*m)),every=Math.max(1,skip),whole=!Number.isInteger(f.step)&&Array.from({length:n+1},(_,i)=>+(f.min+i*f.step).toFixed(6)).filter(Number.isInteger).length>1;let b=Ln(8,46,w-12,46)+`<path d="M${w-14} 41L${w-4} 46L${w-14} 51z" fill="${INK}"/>`;
  for(let i=0;i<=n;i++){const v=f.min+i*f.step;b+=Ln(X(v),40,X(v),52);if(whole?Number.isInteger(+v.toFixed(6)):i%every===0)b+=T(X(v),66,lab(v),{s:14})}
  f.marks.forEach(p=>b+=`<circle cx="${R(X(p.x))}" cy="46" r="4" fill="${INK}"/>`+T(X(p.x),24,p.label,{s:15}));return wrap(w,h,b)}
function graph(f){const k=Math.min(300/(f.xmax-f.xmin),260/(f.ymax-f.ymin)),uneven=k*(f.xmax-f.xmin)<120||k*(f.ymax-f.ymin)<120,kx=uneven?300/(f.xmax-f.xmin):k,ky=uneven?240/(f.ymax-f.ymin):k,m=26,gw=kx*(f.xmax-f.xmin),gh=ky*(f.ymax-f.ymin),w=gw+2*m,h=gh+2*m,X=v=>m+(v-f.xmin)*kx,Y=v=>h-m-(v-f.ymin)*ky;let b='';
  const ox=Math.min(Math.max(0,f.xmin),f.xmax),oy=Math.min(Math.max(0,f.ymin),f.ymax),sx=nice(28/kx),sy=nice(24/ky);
  for(let v=Math.ceil(f.xmin/sx)*sx;v<=f.xmax+1e-9;v+=sx){b+=Ln(X(v),m,X(v),h-m,'style="stroke:#ccc;stroke-width:1"');if(Math.abs(v)>1e-9)b+=T(X(v),Y(oy)+12,lab(v),{s:12,halo:1})}
  for(let v=Math.ceil(f.ymin/sy)*sy;v<=f.ymax+1e-9;v+=sy){b+=Ln(m,Y(v),w-m,Y(v),'style="stroke:#ccc;stroke-width:1"');if(Math.abs(v)>1e-9)b+=T(X(ox)-5,Y(v),lab(v),{s:12,a:'end',halo:1})}
  b+=Ln(m-8,Y(oy),w-8,Y(oy))+Ln(X(ox),h-m+8,X(ox),8)+`<path d="M${R(w-12)} ${R(Y(oy)-4)}l9 4l-9 4z M${R(X(ox)-4)} 12l4 -9l4 9z" fill="${INK}"/>`+T(w-6,Y(oy)+14,'x',{i:1})+T(X(ox)+13,10,'y',{i:1});
  f.expressions.forEach((e,n)=>{const g=compile(e);let d='',pen=false,last;for(let i=0;i<=400;i++){const x=f.xmin+(f.xmax-f.xmin)*i/400,y=g(x);const inside=Number.isFinite(y)&&y>=f.ymin&&y<=f.ymax;if(inside&&!(pen&&Math.abs(y-last)>(f.ymax-f.ymin)/2)){d+=`${pen?'L':'M'}${R(X(x))} ${R(Y(y))}`;pen=true}else pen=false;last=y}
    if(d)b+=`<path d="${d}" fill="none" stroke="${INK}" stroke-width="2"${['',' stroke-dasharray="7 4"',' stroke-dasharray="2 4"',' stroke-dasharray="9 3 2 3"'][n]}/>`});
  f.marks.forEach(p=>b+=`<circle cx="${R(X(p.x))}" cy="${R(Y(p.y))}" r="3.5" fill="${INK}"/>`+T(X(p.x)+13,Y(p.y)-12,p.label,{halo:1}));return wrap(w,h,b)}
function chart(f){const top=f.title?34:14,b=[];if(f.kind==='pie'){const w=380,h=250+top,cx=w/2,cy=top+120,r=88,sum=f.values.reduce((a,v)=>a+v,0);let a=-Math.PI/2;
    f.values.forEach((v,i)=>{const d=v/sum*2*Math.PI,e=a+d,mid=a+d/2,fill=['#fff','#d9d9d9','#a6a6a6','#f0f0f0','#c0c0c0'][i%5];
      b.push(d>=2*Math.PI-1e-9?`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${INK}"/>`:d>0?`<path d="M${cx} ${cy}L${R(cx+r*Math.cos(a))} ${R(cy+r*Math.sin(a))}A${r} ${r} 0 ${d>Math.PI?1:0} 1 ${R(cx+r*Math.cos(e))} ${R(cy+r*Math.sin(e))}z" fill="${fill}" stroke="${INK}"/>`:'');
      const c=Math.cos(mid);b.push(T(cx+(r+12)*c,cy+(r+16)*Math.sin(mid),f.categories[i]+(f.showValues?` ${lab(v)}${f.yLabel}`:''),{a:Math.abs(c)<.25?'middle':c>0?'start':'end',s:14}));a=e});
    return wrap(w,h,(f.title?T(w/2,16,f.title,{s:16}):'')+b.join(''))}
  const n=f.values.length,need=Math.max(...f.categories.map(width))+14,step=Math.min(Math.max(44,need),90),l=58,w=Math.max(l+step*n+24,280),st=(w-l-24)/n,ph=170,h=top+ph+(f.xLabel?58:38)+(f.yLabel?16:0),y0=top+(f.yLabel?16:0);
  const lo=Math.min(0,...f.values),hi=Math.max(0,...f.values),s=nice(((hi-lo)||1)/5),a=Math.floor(lo/s+1e-9)*s,z=Math.max(Math.ceil(hi/s-1e-9)*s,a+s),Y=v=>y0+ph-(v-a)/(z-a)*ph,X=i=>l+st*(i+.5);
  for(let v=a;v<=z+s/1e6;v+=s)b.push(Ln(l,Y(v),w-24,Y(v),`style="stroke:${Math.abs(v)<s/1e6?INK:'#c4c4c4'};stroke-width:1"`),T(l-7,Y(v),lab(v),{a:'end',s:13}));
  b.push(Ln(l,y0,l,y0+ph));
  if(f.kind==='bar')f.values.forEach((v,i)=>b.push(`<rect x="${R(X(i)-st*.28)}" y="${R(Math.min(Y(v),Y(0)))}" width="${R(st*.56)}" height="${R(Math.abs(Y(v)-Y(0)))}" fill="#bdbdbd" stroke="${INK}"/>`));
  else b.push(`<polyline points="${f.values.map((v,i)=>R(X(i))+','+R(Y(v))).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.8"/>`,...f.values.map((v,i)=>`<circle cx="${R(X(i))}" cy="${R(Y(v))}" r="3.5" fill="${INK}"/>`));
  f.values.forEach((v,i)=>{b.push(T(X(i),y0+ph+16,f.categories[i],{s:14}));if(f.showValues)b.push(T(X(i),Y(v)-(v<0&&f.kind==='bar'?-10:11),lab(v),{s:13,halo:1}))});
  if(f.title)b.push(T(w/2,14,f.title,{s:16}));if(f.yLabel)b.push(T(l,y0-13,f.yLabel,{s:13}));if(f.xLabel)b.push(T((l+w-24)/2,h-10,f.xLabel,{s:14}));return wrap(w,h,b.join(''))}
export const drawFigure=f=>({geometry,numberline,function:graph}[f.kind]||chart)(f);
export const isDrawn=f=>['geometry','numberline','function','bar','line','pie'].includes(f?.kind);
