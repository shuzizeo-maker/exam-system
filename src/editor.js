import {MathfieldElement} from 'mathlive';
import 'mathlive/fonts.css';
import {splitMath,toMathML,normalizeMath} from './math.js';
import {drawFigure,isDrawn,normalizeFigure,KIND_NAMES} from './figure.js';
import {verticalCells,OPS} from './vertical.js';
import {tokens,plain,parseSyllable,readings} from './zhuyin.js';
MathfieldElement.fontsDirectory=null;MathfieldElement.soundsDirectory=null;MathfieldElement.locale='zh-tw';
export const el=(tag,p={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(p)){if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='value')e.value=v;else if(v!=null&&v!==false)e.setAttribute(k,v===true?'':v)}e.append(...kids.flat(9).filter(x=>x!=null&&x!==false));return e};

function show(node,tex){try{node.innerHTML=toMathML(tex);node.classList.remove('broken')}catch{node.textContent=tex;node.classList.add('broken')}}
// 一個字與右側的直排注音；注音不會被複製，也不會被重複朗讀
function zhuyinChar(t,z,part){
  const kids=[t.c];
  if(t.show){const{body,tone,light}=parseSyllable(t.reading);kids.push(el('span',{class:'zb'+(light?' li':''),'aria-hidden':'true'},el('span',{class:'zs'},light&&el('i',{class:'dot'},'˙'),body.map(b=>el('i',{},b==='ㄧ'?'一':b))),el('i',{class:'zt'},tone)))}
  const s=el('span',{class:'zc'+(t.show&&t.state==='unsure'?' u':'')+(z.pick?' can':'')},kids);
  if(z.pick){s.addEventListener('click',()=>readingDialog(t,z,part));if(t.show&&t.list.length>1){s.tabIndex=0;s.setAttribute('role','button');s.setAttribute('aria-label',`${t.c}，讀音 ${t.reading}，${t.state==='unsure'?'待確認，':''}按一下更改`);s.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();readingDialog(t,z,part)}})}}
  return s}
function readingDialog(t,z,part){
  const d=el('dialog',{class:'zd','aria-label':`「${t.c}」的注音`});const go=f=>()=>{d.close();f()};
  d.append(el('h2',{},`「${t.c}」的注音`),el('div',{class:'keys'},readings(t.c).map(r=>el('button',{type:'button','aria-pressed':String(t.show&&r===t.reading),onclick:go(()=>z.pick({...t,part},r))},r))),
    el('div',{class:'bar',style:'margin:16px 0 0'},t.show&&el('button',{type:'button',onclick:go(()=>z.hide(t.c,true))},'本題不標這個字'),!t.show&&el('button',{type:'button',onclick:go(()=>z.hide(t.c,false))},'標上注音'),el('button',{type:'button',onclick:()=>d.close()},'取消')));
  d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal()}
// 標點跟著前一個字，避免落在行首
function zhuyinText(text,z,part){const out=[];for(const t of tokens(text,z)){if(t.reading)out.push(zhuyinChar(t,z,part));else if(/[，。、；：？！」』）…]/.test(t.c)&&out.at(-1)?.classList){const g=out.at(-1).classList.contains('zg')?out.pop():el('span',{class:'zg'},out.pop());g.append(t.c);out.push(g)}else typeof out.at(-1)==='string'?out.push(out.pop()+t.c):out.push(t.c)}return out}
// 顯示文字與公式；給 onSave 時，點公式即可修改；給 z 時加上注音
export function rich(text,onSave,z){
  const parts=splitMath(text);
  return parts.map((p,i)=>{if(p.tex==null)return z?zhuyinText(p.text,z,i):plain(p.text);const s=el('span',{class:'fx'});show(s,p.tex);
    if(onSave){s.classList.add('can');s.setAttribute('role','button');s.tabIndex=0;s.title='點一下修改公式';s.setAttribute('aria-label','修改公式');
      const open=()=>formulaDialog(p.tex,t=>onSave(parts.map((q,j)=>q.tex==null?q.text:j===i?(t?`$${t}$`:''):`$${q.tex}$`).join('')));
      s.addEventListener('click',open);s.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}})}
    return s});
}
export function formulaDialog(tex,done){
  const mf=new MathfieldElement;mf.setAttribute('aria-label','公式');mf.value=tex||'';mf.mathVirtualKeyboardPolicy='manual';
  const box=el('div',{class:'kbd'}),raw=el('input',{'aria-label':'LaTeX',value:tex||'',oninput:()=>{mf.value=raw.value.replace(/^\s*(\$\$?|\\\[|\\\()|(\$\$?|\\\]|\\\))\s*$/g,'').trim()}});
  mf.addEventListener('input',()=>raw.value=mf.value);
  const put=t=>{mf.insert(t);mf.focus()};
  const keys=[['分數','\\frac{#@}{#?}'],['帶分數','#?\\frac{#?}{#?}'],['根號','\\sqrt{#0}'],['次方','#@^{#?}'],['下標','#@_{#?}'],['×','\\times'],['÷','\\div'],['π','\\pi'],['°','^{\\circ}'],['∠','\\angle '],['△','\\triangle '],['≤','\\le'],['≥','\\ge'],['→','\\rightarrow']];
  const d=el('dialog',{class:'fxd','aria-label':'修改公式'},el('h2',{},'公式'),mf,el('div',{class:'keys'},keys.map(([t,l])=>el('button',{type:'button',onclick:()=>put(l)},t)),el('button',{type:'button',onclick:()=>{const k=window.mathVirtualKeyboard;k.container=box;k.visible?k.hide():k.show();box.classList.toggle('on',k.visible);mf.focus()}},'完整鍵盤')),box,
    el('details',{},el('summary',{},'貼上 LaTeX（可用 Mathcha、CodeCogs 產生）'),raw),
    el('div',{class:'bar',style:'margin:16px 0 0'},el('button',{type:'button',class:'main',onclick:()=>{const t=mf.getValue('latex-expanded').replace(/\\placeholder(\[[^\]]*\])?\{([^}]*)\}/g,'$2').replace(/\n/g,' ').trim();d.close();done(t)}},'完成'),el('button',{type:'button',onclick:()=>d.close()},'取消')));
  d.addEventListener('close',()=>{window.mathVirtualKeyboard?.hide();if(window.mathVirtualKeyboard)window.mathVirtualKeyboard.container=document.body;d.remove()});
  document.body.append(d);d.showModal();setTimeout(()=>mf.focus(),30);
}
// 可混合文字與公式的輸入框；公式以小方塊呈現，不會看到 LaTeX
export function richInput(label,value,onchange){
  const box=el('div',{class:'ri',contenteditable:'true',role:'textbox','aria-multiline':'true','aria-label':label});
  const chip=tex=>{const s=el('span',{class:'fx can',contenteditable:'false','data-tex':tex,title:'點一下修改公式'});show(s,tex);s.addEventListener('click',()=>formulaDialog(s.dataset.tex,t=>{if(t){s.dataset.tex=t;show(s,t)}else s.remove();emit()}));return s};
  const nodes=t=>splitMath(normalizeMath(t)).map(p=>p.tex!=null?chip(p.tex):document.createTextNode(p.text));
  const read=n=>[...n.childNodes].map((c,i)=>c.nodeType===3?c.data:c.dataset?.tex!=null?`$${c.dataset.tex}$`:c.tagName==='BR'?(c.nextSibling||n!==box?'\n':''):(i&&/^(DIV|P)$/.test(c.tagName)?'\n':'')+read(c)).join('');
  const emit=()=>onchange(read(box).replace(/\u200b/g,''));
  const insert=ns=>{const s=getSelection();let r=s.rangeCount&&box.contains(s.anchorNode)?s.getRangeAt(0):null;if(!r){r=document.createRange();r.selectNodeContents(box);r.collapse(false)}r.deleteContents();const f=document.createDocumentFragment();f.append(...ns);const last=f.lastChild;r.insertNode(f);if(last){r.setStartAfter(last);r.collapse(true);s.removeAllRanges();s.addRange(r)}emit()};
  box.append(...nodes(value));box.addEventListener('input',emit);
  box.addEventListener('paste',e=>{e.preventDefault();insert(nodes(e.clipboardData.getData('text/plain').replace(/\r/g,'')))});
  box.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();insert([document.createTextNode('\n'+(box.lastChild&&getSelection().anchorNode===box.lastChild&&getSelection().anchorOffset===(box.lastChild.length??0)?'\u200b':''))])}});
  let keep;box.addEventListener('blur',()=>{const s=getSelection();if(s.rangeCount&&box.contains(s.anchorNode))keep=s.getRangeAt(0).cloneRange()});
  const add=el('button',{type:'button',class:'text',onclick:()=>formulaDialog('',t=>{if(!t)return;if(keep){const s=getSelection();s.removeAllRanges();s.addRange(keep)}insert([chip(t)])})},'＋ 插入公式');
  return el('div',{class:'f'},el('div',{class:'lab rl'},el('span',{},label),add),box);
}

export function figureView(f,solved){
  if(!f)return null;
  if(f.kind==='vertical')return el('table',{class:'vt','aria-label':`${f.a} ${f.op} ${f.b} 的直式`},verticalCells(f,solved).map(r=>el('tr',{},r.map(c=>el('td',{class:[c.line&&'ln',solved&&c.answer&&'an'].filter(Boolean).join(' ')||null},c.t,c.dot&&el('i',{class:'dp'+(c.strike?' x':'')},'.'))))));
  if(f.kind==='table')return el('div',{class:'fig'},el('table',{class:'dt'},f.title&&el('caption',{},f.title),el('tr',{},f.headers.map(x=>el('th',{},rich(x)))),f.rows.map(r=>el('tr',{},r.map(x=>el('td',{},rich(x)))))));
  if(f.kind==='image')return el('div',{class:'fig'},el('img',{src:f.dataUrl,alt:'題目附圖',width:Math.min(f.width,480)}));
  const w=el('div',{class:'fig',role:'img','aria-label':f.title||KIND_NAMES[f.kind]});w.innerHTML=drawFigure(f).svg;return w;
}
const load=src=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(Error('圖片無法讀取，請改用 PNG 或 JPG。'));i.src=src});
const canvas=(i,w,h)=>{const c=el('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(i,0,0,w,h);return c};
export async function rasterize({svg,width,height}){const i=await load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)),c=canvas(i,Math.round(width*3),Math.round(height*3));
  return new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/png'))).arrayBuffer())}
export async function imageFigure(file){const u=URL.createObjectURL(file);try{const i=await load(u),k=Math.min(1,1000/Math.max(i.naturalWidth,i.naturalHeight)),w=Math.round(i.naturalWidth*k),h=Math.round(i.naturalHeight*k),c=canvas(i,w,h);
  const png=c.toDataURL('image/png'),jpg=c.toDataURL('image/jpeg',.88);// 在 Word 裡以約 480px 寬顯示
  return{kind:'image',dataUrl:png.length<jpg.length*1.3?png:jpg,width:w,height:h}}finally{URL.revokeObjectURL(u)}}

// 圖形資料的簡易編輯：一行一項
const L=(k,label,hint,out,parse)=>({k,label,hint,out,parse}),rowsOf=s=>s.split('\n').map(x=>x.trim()).filter(Boolean),cut=s=>s.split(/[\s,，]+/).filter(Boolean);
const number=(k,label)=>({k,label,number:true}),text=(k,label)=>({k,label});
const xy=L('marks','標記的點','每行：x y 名稱',f=>f.marks.map(p=>`${p.x} ${p.y} ${p.label}`).join('\n'),s=>rowsOf(s).map(r=>{const[x,y,...l]=cut(r);return{x,y,label:l.join(' ')}}));
const data=[text('title','標題'),{k:'pairs',label:'資料',hint:'每行：名稱,數值',out:f=>f.categories.map((c,i)=>`${c},${f.values[i]}`).join('\n'),set:(f,s)=>{const r=rowsOf(s).map(x=>x.match(/^(.*?)[\s,，]+(-?[\d.]+)$/)).filter(Boolean);f.categories=r.map(m=>m[1]);f.values=r.map(m=>+m[2])}},text('yLabel','數值單位'),{k:'showValues',label:'在圖上標出數值',check:true}];
const FIELDS={bar:data,line:data,pie:data,
  table:[text('title','標題'),{k:'cells',label:'表格內容',hint:'第一行是欄名；欄位之間用 | 分隔',out:f=>[f.headers,...f.rows].map(r=>r.join(' | ')).join('\n'),set:(f,s)=>{const r=rowsOf(s).map(x=>x.split(/[|｜\t]/).map(c=>c.trim()));f.headers=r[0]||[];f.rows=r.slice(1)}}],
  numberline:[number('min','最小值'),number('max','最大值'),number('step','每格'),L('marks','標記的點','每行：位置 名稱',f=>f.marks.map(p=>`${p.x} ${p.label}`).join('\n'),s=>rowsOf(s).map(r=>{const[x,...l]=cut(r);return{x,label:l.join(' ')}}))],
  function:[L('expressions','函數','每行一個，例如 x^2-2x+1',f=>f.expressions.join('\n'),rowsOf),number('xmin','x 最小'),number('xmax','x 最大'),number('ymin','y 最小'),number('ymax','y 最大'),xy],
  geometry:[L('points','各點座標','每行：名稱 x y',f=>f.points.map(p=>`${p.name} ${p.x} ${p.y}`).join('\n'),s=>rowsOf(s).map(r=>{const[name,x,y]=cut(r);return{name,x,y}})),L('segments','線段','例如 AB BC CA',f=>f.segments.join(' '),cut),L('dashed','虛線','例如 AD',f=>f.dashed.join(' '),cut),
    L('lengths','長度標示','每行：AB 5 公分',f=>f.lengths.map(l=>`${l.segment} ${l.text}`).join('\n'),s=>rowsOf(s).map(r=>{const m=r.match(/^(\S+)\s+(.+)$/);return{segment:m?.[1],text:m?.[2]}})),L('angles','角度標示','每行：ABC 60°',f=>f.angles.map(a=>`${a.name} ${a.text}`).join('\n'),s=>rowsOf(s).map(r=>{const[name,...t]=r.split(/\s+/);return{name,text:t.join(' ')}})),L('circles','圓','每行：圓心 半徑',f=>f.circles.map(c=>`${c.center} ${c.radius}`).join('\n'),s=>rowsOf(s).map(r=>{const[center,radius]=cut(r);return{center,radius}}))],
  vertical:[number('a','第一個數'),{k:'op',label:'運算',options:OPS},number('b','第二個數'),number('places','商的小數位數（除法用，0–3）'),{k:'style',label:'形式',options:[['work','直式計算'],['digits','□ 填空']]}]};
const START={bar:{categories:['甲','乙','丙'],values:[10,20,15],yLabel:'人'},table:{headers:['項目','數量'],rows:[['甲','10'],['乙','20']]},numberline:{min:0,max:5,step:1,marks:[]},function:{expressions:['x'],xmin:-5,xmax:5,ymin:-5,ymax:5,marks:[]},geometry:{points:[{name:'A',x:0,y:3},{name:'B',x:0,y:0},{name:'C',x:4,y:0}],segments:['AB','BC','CA'],lengths:[],angles:[{name:'ABC',text:'90°'}]}};
START.line=START.pie=START.bar;
export function figureEditor(initial,onchange,fixed){
  const root=el('div',{class:'fe'});let f=structuredClone(initial),msg='';
  const set=(v,redraw=true)=>{f=v;onchange(f);if(redraw)draw()};
  function draw(){
    const view=el('div'),note=el('p',{class:'hint bad',role:'status'},msg);msg='';
    const refresh=()=>{const n=normalizeFigure(f);note.textContent=n?'':'資料還不完整，圖形暫時不更新。';if(n){onchange(n);view.replaceChildren(figureView(n,true))}};
    const fields=(FIELDS[f?.kind]||[]).map(x=>{let input;const change=v=>{if(x.set)x.set(f,v);else f[x.k]=x.parse?x.parse(v):x.number?(v===''?NaN:+v):v;refresh()};
      if(x.check){input=el('input',{type:'checkbox',onchange:e=>change(e.target.checked)});input.checked=!!f[x.k];return el('label',{class:'check'},input,x.label)}
      if(x.options){input=el('select',{'aria-label':x.label,onchange:e=>change(e.target.value)},x.options.map(o=>el('option',{value:Array.isArray(o)?o[0]:o},Array.isArray(o)?o[1]:o)));input.value=f[x.k]}
      else if(x.out)input=el('textarea',{'aria-label':x.label,rows:x.k==='segments'||x.k==='dashed'?1:3,value:x.out(f),oninput:e=>change(e.target.value)});
      else input=el('input',{'aria-label':x.label,...(x.number&&{type:'number',step:'any'}),value:f[x.k]??'',oninput:e=>change(e.target.value)});
      return el('label',{class:'f'},el('span',{},x.label),input,x.hint&&el('p',{class:'hint'},x.hint))});
    const up=el('input',{type:'file',accept:'image/png,image/jpeg,image/webp','aria-label':'上傳圖片',onchange:async e=>{try{set(await imageFigure(e.target.files[0]))}catch(x){msg=x.message;draw()}}});
    const pick=el('select',{'aria-label':'圖表種類',onchange:e=>{const k=e.target.value;set(k==='none'?null:k==='image'?{kind:'image'}:normalizeFigure({kind:k,...START[k]}))}},[['none','沒有圖表'],...Object.entries(KIND_NAMES).filter(([k])=>k!=='vertical')].map(([v,t])=>el('option',{value:v},t)));pick.value=f?.kind||'none';
    const n=normalizeFigure(f);if(n)view.append(figureView(n,true));
    root.replaceChildren(...[!fixed&&el('label',{class:'f'},el('span',{},'圖表'),pick),f?.kind==='image'&&el('label',{class:'f'},el('span',{},'上傳圖片（PNG、JPG）'),up),view,note,fields.length?el('div',{class:'two'},fields):null].filter(Boolean));
  }
  draw();return root;
}
export {isDrawn};
