import {normalizeMath,badFormulas,splitMath} from './math.js';
import {evaluate,valueOf,close} from './calc.js';
import {role} from './listen.js';
import {plain,dropOrphans} from './zhuyin.js';
import {normalizeFigure,figureProblems} from './figure.js';
import {verticalAnswer,verticalExplanation,verticalStem,solutions} from './vertical.js';
export const STAGES={國小:['一年級','二年級','三年級','四年級','五年級','六年級'],國中:['七年級','八年級','九年級'],高中:['高一','高二','高三']};
export const SUBJECTS={國小:['國語文','數學','自然','社會','英語','其他'],國中:['國語文','數學','自然','社會','英語','其他'],高中:['國語文','數學','物理','化學','生物','地球科學','歷史','地理','公民與社會','英語','其他']};
export const PURPOSES=['小考','段考','補救教學'];
export const DIFFICULTIES=['偏易','適中','偏難'];
export const TYPES={
 tf:{name:'是非題'},single:{name:'單選題'},multi:{name:'多選題'},fill:{name:'填充題'},match:{name:'配合題'},short:{name:'簡答題'},group:{name:'題組'},vertical:{name:'直式題'},listen:{name:'聽力題'}};
export const TYPE_ORDER=Object.keys(TYPES);
export const typesFor=s=>TYPE_ORDER.filter(t=>t==='listen'?s.subject==='英語':t!=='vertical'||s.subject==='數學');
export const typeName=(t,subject)=>t==='short'&&subject==='數學'?'計算與應用題':TYPES[t].name;
export const isChoice=t=>['single','multi','listen'].includes(t);
const SCIENCE=['自然','物理','化學','生物','地球科學'];
export const usesMath=s=>s==='數學'||SCIENCE.includes(s);
export const LETTERS='ABCDEFGHIJKL';
export const gradesFor=s=>STAGES[s]||[];
let seq=0;
export const newId=()=>`q${Date.now().toString(36)}${(seq++).toString(36)}`;

export const rowPoints=r=>(+r.count||0)*(+r.points||0)*(r.type==='group'?(+r.subCount||0):1);
export const totalPoints=rows=>round(rows.reduce((s,r)=>s+rowPoints(r),0));
export const questionPoints=q=>round(q.type==='group'?q.sub.reduce((s,x)=>s+x.points,0):q.points);
export const paperPoints=qs=>round(qs.reduce((s,q)=>s+questionPoints(q),0));
const round=n=>Math.round(n*100)/100;

export function shortage(rows,questions){
  const have={};questions.forEach(q=>have[q.type]=(have[q.type]||0)+1);
  return rows.flatMap(r=>{const used=Math.min(have[r.type]||0,+r.count||0);have[r.type]=(have[r.type]||0)-used;
    const need=(+r.count||0)-used;return need>0?[{...r,count:need}]:[]});
}

// 移除 Word (XML) 不接受的控制字元
const clean=v=>dropOrphans(normalizeMath(String(v??''))).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/\r\n?/g,'\n').trim();
const stripLabel=(s,i)=>{const m=clean(s).match(/^[(（]?\s*([A-LＡ-Ｌ])\s*[)）.、．:：]\s*([\s\S]*)$/);
  return m&&m[1].normalize('NFKC')===LETTERS[i]&&m[2]?m[2]:clean(s)};
const letters=s=>{const t=String(s).normalize('NFKC').toUpperCase().trim();
  return /^[\s(（)）,，、;；.。A-L]+$/.test(t)?[...new Set(t.match(/[A-L]/g)||[])].sort():[]};

export function normalizeAnswer(type,answer,options=[]){
  const a=clean(answer);
  if(type==='tf'){
    const t=a.normalize('NFKC').toUpperCase();
    if(/^(✕|×|✗|X|錯|錯誤|非|否|不正確|FALSE|F)$/.test(t))return'✕';
    if(/^(○|〇|O|對|正確|是|TRUE|T)$/.test(t))return'○';
    return a;
  }
  if(isChoice(type)){
    const i=options.findIndex(o=>plain(o)===a);if(i>=0&&!letters(a).length)return LETTERS[i];
    const l=letters(a);return l.length?l.join(','):a;
  }
  return a;
}

export function normalizeQuestion(raw,type=raw.type){
  type=TYPES[type]?type:'short';
  const options=(raw.options||[]).map(stripLabel).filter(Boolean);
  const q={id:raw.id||newId(),type,stem:clean(raw.stem),options:isChoice(type)||type==='match'?options:[],
    answer:normalizeAnswer(type,raw.answer,options),explanation:clean(raw.explanation),focus:clean(raw.focus),
    bloom:clean(raw.bloom),figure:normalizeFigure(raw.figure),calc:clean(raw.calc),nozy:String(raw.nozy||''),hard:String(raw.hard||''),zyDone:!!raw.zyDone,difficulty:clean(raw.difficulty),points:Math.max(0,+raw.points||0),review:raw.review||null};
  if(raw.bankId)q.bankId=String(raw.bankId);
  if(type==='listen')q.script=(raw.script||[]).map(l=>({speaker:role(l.speaker),text:clean(l.text).replace(/\s*\n\s*/g,' ')})).filter(l=>l.text);
  if(type==='match')q.left=(raw.left||[]).map(clean).filter(Boolean);
  if(type==='short')q.rubric=(raw.rubric||[]).map(r=>({points:+r.points||0,desc:clean(r.desc)})).filter(r=>r.desc);
  if(type==='group'){q.passage=clean(raw.passage);q.sub=(raw.sub||[]).map(s=>normalizeQuestion(s,s.type==='group'?'short':s.type))}
  if(type==='vertical'){if(q.figure?.kind!=='vertical')q.figure=null;else Object.assign(q,{stem:verticalStem(q.figure),answer:verticalAnswer(q.figure),explanation:verticalExplanation(q.figure)})}
  else if(q.figure?.kind==='vertical')q.figure=null;
  if(q.figure)q.stem=q.stem.replace(/\s*（原題附圖）/g,'');
  return q;
}

export function structureProblems(q){
  const p=[...figureProblems(q.figure)];
  const bad=[q.stem,q.passage,q.answer,q.explanation,...q.options,...(q.left||[])].flatMap(x=>badFormulas(x||''));
  if(bad.length)p.push('有公式無法顯示：'+bad.slice(0,3).join('、'));
  if(/（原題附圖）/.test(q.stem+(q.passage||''))&&!q.figure)p.push('原題有附圖，請在「修改」中上傳圖片');
  if(q.type==='vertical'){if(!q.figure)p.push('直式的數字不正確');else if(q.figure.style==='digits'&&solutions(q.figure.a,q.figure.b,q.figure.op,q.figure.hide,2,q.figure.places).length!==1)p.push('□ 的填法不只一種');return p}
  if(q.type==='group'){if(!q.passage)p.push('題組沒有文章或資料');if(!q.sub.length)p.push('題組沒有小題');return p}
  if(q.type==='listen'){if(!q.script.length)p.push('沒有聽力稿');else if(q.script.length>1&&!q.stem)p.push('沒有提問');if(/[\u4e00-\u9fff]/.test(q.script.map(l=>l.text).join('')+q.stem))p.push('聽力稿含有中文，可能會念錯')}
  else if(!q.stem)p.push('沒有題目內容');
  if(isChoice(q.type)){
    if(q.options.length<2)p.push('選項少於兩個');
    if(new Set(q.options.map(plain)).size<q.options.length)p.push('有重複的選項');
    if(q.answer){const l=letters(q.answer);
      if(!l.length||l.some(x=>LETTERS.indexOf(x)>=q.options.length))p.push('答案不在選項中');
      else if(q.type!=='multi'&&l.length>1)p.push('單選題卻有多個答案');}
  }
  if(q.type==='tf'&&q.answer&&!'○✕'.includes(q.answer))p.push('是非題的答案應為 ○ 或 ✕');
  if(q.type==='match'&&(!q.left.length||!q.options.length))p.push('配合題的左右兩欄不完整');
  if(q.type==='fill'&&!/_{2,}|（\s*）|\(\s*\)|＿/.test(q.stem))p.push('填充題沒有留空格');
  return p;
}

const val=v=>'#'+String(+v.toPrecision(10)).replace('.','p');
const mathWords=s=>s.replace(/\\[dt]frac/g,'\\frac').replace(/\\(left|right|,|;|!|text|mathrm)|[{}\s]/g,'');
const loose=s=>splitMath(String(s).normalize('NFKC')).map(p=>{if(p.tex!=null){const v=evaluate(p.tex);return v!=null?val(v):mathWords(p.tex)}return p.text.replace(/-?\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?/g,m=>{const v=evaluate(m);return v!=null?val(v):m})}).join('').normalize('NFKC').toLowerCase().replace(/[\s$.,，。、:：'"「」()（）]/g,'');
const pairs=s=>[...String(s).normalize('NFKC').toUpperCase().matchAll(/(\d+)\s*[-–—:：.→=]*\s*([A-L])/g)].map(m=>m[1]+m[2]).sort().join();
export function sameAnswer(q,other){
  if(!q.answer||!other)return false;
  const b=normalizeAnswer(q.type,other,q.options);
  if(q.type==='match')return !!pairs(b)&&pairs(q.answer)===pairs(b);
  if(q.type==='fill'){const f=s=>s.split(/[;；\n]/).map(loose).filter(Boolean).join('|');return f(q.answer)===f(b)}
  if(q.type==='short')return loose(q.answer)===loose(b);
  return q.answer===b;
}
export const flatten=qs=>qs.flatMap(q=>q.type==='group'?q.sub.map(s=>({q:s,passage:q.passage,parent:q})):[{q}]);
export const answerText=q=>q.answer||'（未提供）';

const show=v=>String(+v.toFixed(6));
// 由程式驗算：純計算題直接算題目；應用題用 AI 附的算式核對
export function mathProblems(q){
  const redo=[],revise=[];if(!['single','fill','short'].includes(q.type)||!q.answer||/約|四捨五入|無條件|概數|取到|最簡|化簡/.test(q.stem))return{redo,revise};
  const seg=splitMath(q.stem),f=seg.filter(p=>p.tex!=null),rest=seg.filter(p=>p.tex==null).map(p=>p.text).join('').replace(/_{2,}|[（(]\s*[)）]/g,'□');
  const tex=f.length===1?f[0].tex.replace(/\s*=\s*$/,''):'',pure=/[+\-−*×÷/^]|\\(times|div|frac|sqrt)/.test(tex)&&rest.length<=14&&!/\d/.test(rest)&&/計算|求|多少|[=＝]|□|答案|的值/.test(rest+(f[0]?.tex.endsWith('=')?'=':''))?evaluate(tex):null;
  const target=pure??(q.calc?evaluate(q.calc):null);if(target==null)return{redo,revise};const out=pure!=null?redo:revise;
  if(q.type==='single'){const i=LETTERS.indexOf(q.answer),v=q.options.map(valueOf);if(v[i]!=null&&!close(v[i],target))out.push(`程式重算為 ${show(target)}，與答案不同`);
    if(v[i]!=null&&close(v[i],target)){const also=v.flatMap((x,j)=>j!==i&&x!=null&&close(x,target)?[LETTERS[j]]:[]);if(also.length)out.push(`選項 ${also.join('、')} 的值也相同`)}}
  else{const v=valueOf(q.answer);if(v!=null&&!close(v,target))out.push(`程式重算為 ${show(target)}，與答案不同`)}
  return{redo,revise};
}
