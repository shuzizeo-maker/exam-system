// 題庫抽題：讀取固定格式的 Excel、Word，抽題、換數字、重排選項。全程不使用 AI。
import JSZip from 'jszip';import * as D from 'docx';
import {TYPES,LETTERS,normalizeQuestion,structureProblems,newId} from './model.js';
import {evaluate} from './calc.js';import {splitMath} from './math.js';
const COLS=['題型','題目','選項A','選項B','選項C','選項D','選項E','選項F','答案','詳解','單元','難度','題組','文章','變數','條件'];
const TYPE=Object.fromEntries([...Object.entries(TYPES).filter(([t])=>!['match','listen','group'].includes(t)).flatMap(([t,{name}])=>[[name,t],[name.replace('題',''),t]]),['選擇題','single'],['選擇','single'],['填空題','fill'],['計算題','short'],['應用題','short'],['問答題','short'],['直式填空','digits']]);
const SAMPLE=/^（範例）/;
// ── 換數字
const word=/[a-zA-Z]+/g,num=v=>{const s=String(+v.toFixed(6));return Math.abs(+s-v)<1e-9?s:null};
function parseVars(t){const out={};for(const part of String(t||'').normalize('NFKC').split(/[;\n]+/).map(x=>x.trim()).filter(Boolean)){
  const m=part.match(/^([a-z])\s*=\s*(.+)$/i),r=m?.[2].match(/^(-?[\d.]+)\s*(?:~|到|-)\s*(-?[\d.]+)(?:\s*間隔\s*([\d.]+))?$/),l=m?.[2].split(/\s*[,、]\s*/).map(Number);if(!m)return null;
  if(r){const p=Math.max(...[r[1],r[2],r[3]||''].map(x=>(x.split('.')[1]||'').length)),k=10**p,step=Math.round((r[3]?+r[3]:1/k)*k),lo=Math.round(r[1]*k),hi=Math.round(r[2]*k);if(!(hi>=lo&&step>0))return null;out[m[1]]={lo,step,n:Math.floor((hi-lo)/step)+1,k}}
  else if(l.length&&l.every(Number.isFinite))out[m[1]]={list:l};else return null}
  return out}
const calc=(e,v)=>{let ok=true;const s=e.replace(word,w=>w in v?`(${v[w]})`:/^(sqrt|abs)$/.test(w)?w:(ok=false,w));return ok?evaluate(s):null};
function holds(c,v){const w=c.match(/^整數\s*[::]?\s*(.+)$/)||c.match(/^(.+?)\s*是整數$/);if(w){const x=calc(w[1],v);return x!=null&&Math.abs(x-Math.round(x))<1e-9}
  const m=c.match(/^(.+?)(>=|<=|≥|≤|≠|!=|>|<|=)(.+)$/);if(!m)return null;const a=calc(m[1],v),b=calc(m[3],v);if(a==null||b==null)return null;const d=Math.abs(a-b)<1e-9;return{'>':a>b&&!d,'<':a<b&&!d,'>=':a>b||d,'≥':a>b||d,'<=':a<b||d,'≤':a<b||d,'=':d,'≠':!d,'!=':!d}[m[2]]}
// {算式} 換成數值；公式內保留大括號，只換含有變數的部分
function fill(text,v){let bad=false;const one=(s,keep)=>s.replace(/\{([^{}]+)\}/g,(m,e)=>{if(!(e.match(word)||[]).some(w=>w in v)&&(keep||!/[a-z]/i.test(e)))return m;const x=calc(e.normalize('NFKC'),v),n=x==null?null:num(x);if(n==null){bad=x==null?'calc':bad||'decimal';return m}return keep?`{${n}}`:n});
  const out=splitMath(String(text??'')).map(p=>p.tex!=null?`$${one(p.tex,true)}$`:one(p.text,false)).join('');return{out,bad}}
const SAFE=/[以上下]{2}[皆均都]|[皆均都](是|非|對|錯)|[A-F]\s*[、,和與及]\s*[A-F]|[(（][A-F][)）]|選項\s*[A-F]/;
function shuffleOptions(raw,random){if(!['single','multi'].includes(raw.type)||SAFE.test([raw.stem,...raw.options,raw.explanation].join('\n')))return raw;
  const order=raw.options.map((_,i)=>i);for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  return{...raw,options:order.map(i=>raw.options[i]),answer:raw.answer.split(',').map(l=>LETTERS[order.indexOf(LETTERS.indexOf(l))]).sort().join(',')}}
function build(raw,points){const p=points??0,pre=x=>x.type!=='vertical'?{...x,points:p}:{...x,points:p,figure:vertical(x)};return normalizeQuestion(raw.type==='group'?{...raw,sub:raw.sub.map(pre)}:pre(raw))}
function vertical(x){const m=x.stem.normalize('NFKC').replace(/\s|=\s*\??$/g,'').match(/^([\d.]+)([-+−×÷*/xX])([\d.]+)$/);return m&&{kind:'vertical',a:+m[1],op:m[2],b:+m[3],style:x.style||'work'}}
// 產生一題；做不出來時 throw 原因
function realize(item,{random=Math.random,shuffle=false,points}={}){
  const vars=item.vars?parseVars(item.vars):null;if(item.vars&&!vars)throw Error('變數寫法不正確，例如 a=1~9；b=2,4,6');
  const conds=String(item.cond||'').normalize('NFKC').split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);let why='找不到符合條件的數字，請放寬條件或範圍';
  for(let t=0;t<(vars?2000:1);t++){let raw=item.raw;
    if(vars){const v={};for(const[k,r]of Object.entries(vars))v[k]=r.list?r.list[Math.floor(random()*r.list.length)]:(r.lo+r.step*Math.floor(random()*r.n))/r.k;
      const c=conds.map(x=>holds(x,v));if(c.includes(null))throw Error('條件寫法不正確，例如 a>b；整數 a/b');if(c.includes(false))continue;
      let bad=false;const f=x=>{const r=fill(x,v);bad=bad==='calc'?bad:r.bad||bad;return r.out},one=x=>({...x,stem:f(x.stem),options:(x.options||[]).map(f),answer:f(x.answer),explanation:f(x.explanation)});
      raw=raw.type==='group'?{...raw,passage:f(raw.passage),sub:raw.sub.map(one)}:one(raw);
      if(bad==='calc')throw Error('有 { } 裡的算式算不出來，請確認變數名稱');if(bad){why='答案一直除不盡，請加上條件，例如「整數 a/b」';continue}}
    if(shuffle)raw=raw.type==='group'?{...raw,sub:raw.sub.map(s=>shuffleOptions(s,random))}:shuffleOptions(raw,random);
    const q=build(raw,points),p=[q,...(q.sub||[])].flatMap(structureProblems).filter(x=>!x.includes('原題有附圖'));if(!p.length)return{...q,bankId:item.id};why=p[0];if(!vars)break}
  throw Error(why)}
export function instantiate(item,o){try{return realize(item,o)}catch{return null}}

// ── 整理成題目
const guess=x=>x.options.length>1?(/[A-F].*[A-F]/.test(x.answer.normalize('NFKC').toUpperCase())&&x.answer.length<14?'multi':'single'):/^[○✕×〇OXＯＸ對錯]$/i.test(x.answer)?'tf':/_{2,}|＿|（\s*）|\(\s*\)/.test(x.stem)?'fill':'short';
function toRaw(r){const options=r.options.map(o=>o.trim()).filter(Boolean),stem=r.stem.trim(),answer=r.answer.trim(),x={stem,options,answer,explanation:r.explanation||'',difficulty:/易|難/.exec(r.difficulty||'')?.[0]||(r.difficulty?'中':'')};
  let type=r.type?TYPE[r.type.trim()]:guess(x);if(!type)throw Error(`題型「${r.type}」不支援，請用是非題、單選題、多選題、填充題、簡答題或直式題`);
  if(type==='digits'){type='vertical';x.style='digits'}if(!stem)throw Error('沒有題目');if(r.omml)throw Error('含有 Word 方程式，請改寫成 $LaTeX$，例如 $\\frac{1}{2}$');if(!answer&&type!=='vertical')throw Error('沒有答案');
  if(type==='vertical'&&!vertical({stem:stem.replace(/\{[^}]*\}/g,'1')}))throw Error('直式題請只寫算式，例如 3.6 × 2.4');
  return{...x,type,answer:type==='vertical'?'':normalizeQuestion({...x,type}).answer}}
// recs：{where,type,stem,options,answer,explanation,unit,difficulty,vars,cond,group,passage}
function collect(recs){const items=[],issues=[],groups=new Map;
  for(const r of recs){if(SAMPLE.test(r.stem)||SAMPLE.test(r.passage||''))continue;let raw;try{raw=toRaw(r)}catch(e){issues.push(`${r.where}：${e.message}`);continue}
    if(r.group){let g=groups.get(r.group);if(!g){g={id:newId(),unit:r.unit||'',vars:'',cond:'',where:r.where,raw:{type:'group',passage:'',sub:[],difficulty:raw.difficulty}};groups.set(r.group,g);items.push(g)}
      g.raw.passage||=r.passage||'';g.vars=[g.vars,r.vars].filter(Boolean).join(';');g.cond=[g.cond,r.cond].filter(Boolean).join(';');g.raw.sub.push(raw)}
    else items.push({id:newId(),unit:r.unit||'',vars:r.vars||'',cond:r.cond||'',where:r.where,raw})}
  const good=items.filter(it=>{try{realize(it);return true}catch(e){issues.push(`${it.where}：${e.message}`);return false}});
  const at=x=>+x.match(/\d+/)[0];issues.sort((a,b)=>at(a)-at(b));
  return{items:good.map(({where,...x})=>x),issues,empty:!recs.some(r=>!SAMPLE.test(r.stem)&&!SAMPLE.test(r.passage||''))}}
export function fromRows(rows){const at=rows.slice(0,10).findIndex(r=>r.some(c=>c.trim()==='題目'));if(at<0)return null;const head=rows[at].map(x=>x.replace(/\s/g,'').normalize('NFKC')),get=(r,k)=>r[head.indexOf(k)]?.trim()||'';
  return collect(rows.slice(at+1).flatMap((r,i)=>r.some(c=>c?.trim())?[{where:`第 ${at+i+2} 列`,type:get(r,'題型'),stem:get(r,'題目'),options:[...'ABCDEF'].map(l=>get(r,'選項'+l)),answer:get(r,'答案'),explanation:get(r,'詳解'),unit:get(r,'單元'),difficulty:get(r,'難度'),vars:get(r,'變數'),cond:get(r,'條件'),group:get(r,'題組'),passage:get(r,'文章')}]:[]))}
const LIST='\uE010',OMML='\uE011';
export function fromText(text){const recs=[];let cur=null,last=null,unit='',type='',group=null,n=0;
  const start=s=>{cur={where:`第 ${++n} 題`,type,stem:s,options:[],answer:'',explanation:'',unit,vars:'',cond:'',difficulty:'',...(group&&{group:group.id,passage:group.passage})};recs.push(cur);last='stem'};
  for(let l of String(text).split('\n')){const listed=l.startsWith(LIST);l=l.replaceAll(LIST,'').trim();if(l.includes(OMML)){if(cur)cur.omml=true;l=l.replaceAll(OMML,'')}if(!l)continue;
    if(/^題組結束/.test(l)){group=null;cur=null;continue}
    const m=l.match(/^(題型|單元|文章|題目|答案|詳解|難度|變數|條件)\s*[:：]\s*(.*)$/);
    if(m){const[,k,v]=m;if(k==='題型'){type=v;cur=null;last=null}else if(k==='單元'){unit=v;group=null;cur=null;last=null}else if(k==='文章'){group={id:'g'+recs.length+'-'+n,passage:v};type='';cur=null;last='passage'}else if(k==='題目')start(v);
      else if(cur){const f={答案:'answer',詳解:'explanation',難度:'difficulty',變數:'vars',條件:'cond'}[k];cur[f]=v;last=f}continue}
    const q=l.match(/^\d{1,3}\s*[.、．]\s*(?!\d)(.+)$/);if(q&&(!cur||cur.answer)&&last!=='passage'){start(q[1]);continue}
    if(cur&&['stem','options'].includes(last)){const parts=[...l.matchAll(/[(（]([A-Fa-f])[)）]\s*([\s\S]*?)(?=\s*[(（][A-Fa-f][)）]|$)/g)],single=l.match(/^[A-F]\s*[.、．:：]\s*(.+)$/);
      if(parts.length&&/^[(（][A-Fa-f][)）]/.test(l)){cur.options.push(...parts.map(p=>p[2]));last='options';continue}if(single){cur.options.push(single[1]);last='options';continue}if(listed){cur.options.push(l);last='options';continue}
      if(last==='options'){cur.options[cur.options.length-1]+=l;continue}}
    if(last==='passage')group.passage+=(group.passage?'\n':'')+l;else if(cur)cur[last]+=(cur[last]?'\n':'')+l}
  return collect(recs)}

// ── 檔案
const un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(x?)([0-9a-f]+);/gi,(_,h,n)=>String.fromCodePoint(parseInt(n,h?16:10))).replace(/&amp;/g,'&');
const texts=x=>un([...x.replace(/<rPh[\s\S]*?<\/rPh>/g,'').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>m[1]).join(''));
function sheetRows(x,shared){const rows=[];for(const r of x.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){const n=+(r[1].match(/\br="(\d+)"/)?.[1]||rows.length+1),row=[];
    for(const c of(r[2]||'').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){const ref=c[1].match(/\br="([A-Z]+)/)?.[1],col=ref?[...ref].reduce((s,ch)=>s*26+ch.charCodeAt(0)-64,0)-1:row.length,t=c[1].match(/\bt="(\w+)"/)?.[1],v=c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]??'';
      row[col]=t==='s'?shared[+v]??'':t==='inlineStr'?texts(c[2]||''):t==='b'?(v==='1'?'○':'✕'):t==='str'||t==='e'?un(v):v===''?'':String(+(+v).toPrecision(14))}
    rows[n-1]=Array.from(row,c=>c??'')}
  return Array.from(rows,r=>r||[])}
export async function readBank(f){const ext=f.name.split('.').pop().toLowerCase();
  if(ext==='xls'||ext==='doc')throw Error(`「${f.name}」是舊版格式，請另存成 .${ext}x 再上傳。`);if(ext!=='xlsx'&&ext!=='docx')throw Error('題庫只能用 Excel（.xlsx）或 Word（.docx）檔，請先下載範本。');
  let z,r=null;try{z=await JSZip.loadAsync(await f.arrayBuffer());if(ext==='docx'&&!z.file('word/document.xml'))throw 0}catch{throw Error(`「${f.name}」無法讀取，請確認檔案沒有損壞或加密。`)}
  if(ext==='xlsx'){const s=z.file('xl/sharedStrings.xml'),shared=s?[...(await s.async('string')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>texts(m[1])):[];
    const names=Object.keys(z.files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a,b)=>a.match(/\d+/)-b.match(/\d+/));for(const n of names)if((r=fromRows(sheetRows(await z.file(n).async('string'),shared))))break;
    if(!r)throw Error(`「${f.name}」找不到「題目」這個欄位，請使用範本。`)}
  else{const x=await z.file('word/document.xml').async('string');r=fromText([...x.matchAll(/<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g)].map(([,p=''])=>(/<w:numPr>/.test(p)?LIST:'')+(/<m:oMath/.test(p)?OMML:'')+un(p.replace(/<w:(drawing|pict|object)\b[\s\S]*?<\/w:\1>/g,'（原題附圖）').replace(/<w:tab\/>/g,' ').replace(/<w:br[^>]*\/>/g,'\n').replace(/<[^>]+>/g,''))).join('\n'))}
  if(r.empty)throw Error(`「${f.name}」裡沒有題目。`);return r}

// ── 題庫與抽題
const same=i=>JSON.stringify([i.raw.stem,i.raw.passage,i.raw.options,i.raw.sub?.map(s=>s.stem)]);
export function addItems(old,more){const seen=new Set(old.map(same)),add=more.filter(i=>!seen.has(same(i))&&seen.add(same(i)));return{items:[...old,...add],added:add.length}}
export function summary(items){const c={};items.forEach(i=>c[i.raw.type]=(c[i.raw.type]||0)+1);return{total:items.length,types:Object.keys(TYPES).filter(t=>c[t]).map(t=>[t,c[t]]),units:[...new Set(items.map(i=>i.unit).filter(Boolean))]}}
export const matching=(items,{type,units=[],difficulty=''})=>items.filter(i=>(!type||i.raw.type===type)&&(!units.length||units.includes(i.unit))&&(!difficulty||(i.raw.difficulty||'中')===difficulty));
export const available=(items,o)=>{const m=matching(items,o);return m.some(i=>i.vars)?Infinity:m.length};
export function draw({items,rows,units,difficulty,shuffle=true,random=Math.random,except=[]}){const questions=[],lack=[],used=new Set;
  for(const r of rows){let got=0;const pool=matching(items,{type:r.type,units,difficulty}).filter(i=>!except.includes(i.id)).map(i=>[i.used||0,random(),i]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    for(const[,,i]of pool){if(got>=r.count)break;const q=instantiate(i,{random,shuffle,points:+r.points||0});if(q){questions.push(q);used.add(i.id);got++}}
    // 不夠時，可換數字的題目再換一組數字；題目相同就不算
    const more=pool.filter(x=>x[2].vars).map(x=>x[2]),seen=new Set(questions.map(q=>q.stem+(q.passage||'')));
    for(let t=0;got<r.count&&more.length&&t<more.length*r.count*20;t++){const q=instantiate(more[t%more.length],{random,shuffle,points:+r.points||0}),k=q&&q.stem+(q.passage||'');if(q&&!seen.has(k)){seen.add(k);questions.push(q);got++}}
    if(got<r.count)lack.push({type:r.type,count:r.count-got})}
  return{questions,lack,items:items.map(i=>used.has(i.id)?{...i,used:(i.used||0)+1}:i)}}

// ── 範本
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colName=i=>String.fromCharCode(65+i);
// 所有儲存格都設為文字格式，避免 1/2 被 Excel 變成日期
export async function makeXlsx(sheets,type='blob'){const z=new JSZip,X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',N='http://schemas.openxmlformats.org/',M=N+'spreadsheetml/2006/main',O=N+'officeDocument/2006/relationships';
  z.file('[Content_Types].xml',`${X}<Types xmlns="${N}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  z.file('_rels/.rels',`${X}<Relationships xmlns="${N}package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml',`${X}<workbook xmlns="${M}" xmlns:r="${O}"><sheets>${sheets.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels',`${X}<Relationships xmlns="${N}package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${O}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml',`${X}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="12"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Microsoft JhengHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4A3D"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`);
  const WIDE={題目:44,文章:36,詳解:30,變數:24,條件:18};
  sheets.forEach((s,i)=>{const h=s.rows[0];z.file(`xl/worksheets/sheet${i+1}.xml`,`${X}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"${i?'':' tabSelected="1"'}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${h.map((t,k)=>`<col min="${k+1}" max="${k+1}" width="${WIDE[t]||13}" style="1" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r,y)=>`<row r="${y+1}">${r.map((c,k)=>c===''||c==null?'':`<c r="${colName(k)}${y+1}" s="${y?1:2}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${s.types?`<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="A2:A2000"><formula1>"${s.types}"</formula1></dataValidation></dataValidations>`:''}</worksheet>`)});
  return z.generateAsync({type,compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
const EX=[{題型:'單選題',題目:'臺灣最高的山是哪一座？',選項A:'玉山',選項B:'雪山',選項C:'合歡山',選項D:'大霸尖山',答案:'A',詳解:'玉山主峰是臺灣最高峰。',單元:'臺灣的地形',難度:'易'},{題型:'多選題',題目:'下列哪些是哺乳類？',選項A:'鯨魚',選項B:'鯊魚',選項C:'蝙蝠',選項D:'企鵝',答案:'A,C',單元:'動物',難度:'中'},{題型:'是非題',題目:'地球繞著太陽轉。',答案:'○',單元:'太陽系'},{題型:'填充題',題目:'水的化學式是 ________。',答案:'$\\mathrm{H_2O}$',單元:'水'},
 {題型:'單選題',題組:'甲',文章:'星期天，小明和爸爸去公園放風箏。',題目:'小明和誰去公園？',選項A:'爸爸',選項B:'媽媽',選項C:'弟弟',答案:'A',單元:'閱讀'},{題型:'簡答題',題組:'甲',題目:'他們去公園做什麼？',答案:'放風箏',單元:'閱讀'},
 {題型:'單選題',題目:'小明有 {a} 元，買書花了 {b} 元，還剩幾元？',選項A:'{a-b} 元',選項B:'{a+b} 元',選項C:'{a-b+10} 元',選項D:'{a-b-10} 元',答案:'A',單元:'減法',變數:'a=200~500；b=50~150'},{題型:'填充題',題目:'{a} 顆糖平分給 {b} 人，每人得到 ________ 顆。',答案:'{a/b}',單元:'除法',變數:'a=20~90；b=3~9',條件:'整數 a/b'},{題型:'直式題',題目:'{a} × {b}',單元:'小數乘法',變數:'a=1.1~9.9；b=1.1~3.9'}].map(x=>({...x,題目:'（範例）'+x.題目}));
export const excelTemplate=type=>makeXlsx([{name:'題庫',rows:[COLS],types:'是非題,單選題,多選題,填充題,簡答題,直式題,直式填空'},{name:'填寫範例',rows:[COLS,...EX.map(x=>COLS.map(c=>x[c]||''))]}],type);
export async function wordTemplate(type='blob'){const L=['題庫範本','每題都從「題目：」開始，接著寫選項與「答案：」。「單元：」和「題型：」寫一次，後面的題目會沿用。','標有（範例）的題目不會匯入，可以留著參考。','','單元：臺灣的地形','題型：單選題','題目：（範例）臺灣最高的山是哪一座？','(A) 玉山','(B) 雪山','(C) 合歡山','(D) 大霸尖山','答案：A','詳解：玉山主峰是臺灣最高峰。','難度：易','','題型：是非題','題目：（範例）臺灣四面環海。','答案：○','','單元：減法','題型：單選題','題目：（範例）小明有 {a} 元，花了 {b} 元，還剩幾元？','(A) {a-b} 元','(B) {a+b} 元','(C) {a-b+10} 元','答案：A','變數：a=200~500；b=50~150','','單元：閱讀','文章：（範例）星期天，小明和爸爸去公園放風箏。','題目：小明和誰去公園？','(A) 爸爸','(B) 媽媽','答案：A','題型：簡答題','題目：他們去公園做什麼？','答案：放風箏','題組結束',''];
  const doc=new D.Document({sections:[{children:L.map((t,i)=>new D.Paragraph({spacing:{after:60},children:[new D.TextRun({text:t,bold:!i,size:i?24:32,font:{ascii:'Times New Roman',eastAsia:'標楷體'}})]}))}]});return type==='blob'?D.Packer.toBlob(doc):D.Packer.toBuffer(doc)}
