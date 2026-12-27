export const STAGES={國小:['一年級','二年級','三年級','四年級','五年級','六年級'],國中:['七年級','八年級','九年級'],高中:['高一','高二','高三']};
export const SUBJECTS={國小:['國語文','數學','自然','社會','英語','其他'],國中:['國語文','數學','自然','社會','英語','其他'],高中:['國語文','數學','物理','化學','生物','地球科學','歷史','地理','公民與社會','英語','其他']};
export const PURPOSES=['小考','段考','補救教學'];
export const DIFFICULTIES=['偏易','適中','偏難'];
export const TYPES={
 tf:{name:'是非題'},single:{name:'單選題'},multi:{name:'多選題'},fill:{name:'填充題'},match:{name:'配合題'},short:{name:'簡答題'},group:{name:'題組'}};
export const TYPE_ORDER=Object.keys(TYPES);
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
const clean=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/\r\n?/g,'\n').trim();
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
  if(type==='single'||type==='multi'){
    const i=options.indexOf(a);if(i>=0&&!letters(a).length)return LETTERS[i];
    const l=letters(a);return l.length?l.join(','):a;
  }
  return a;
}

export function normalizeQuestion(raw,type=raw.type){
  type=TYPES[type]?type:'short';
  const options=(raw.options||[]).map(stripLabel).filter(Boolean);
  const q={id:raw.id||newId(),type,stem:clean(raw.stem),options:['single','multi','match'].includes(type)?options:[],
    answer:normalizeAnswer(type,raw.answer,options),explanation:clean(raw.explanation),focus:clean(raw.focus),
    bloom:clean(raw.bloom),difficulty:clean(raw.difficulty),points:Math.max(0,+raw.points||0),review:raw.review||null};
  if(type==='match')q.left=(raw.left||[]).map(clean).filter(Boolean);
  if(type==='short')q.rubric=(raw.rubric||[]).map(r=>({points:+r.points||0,desc:clean(r.desc)})).filter(r=>r.desc);
  if(type==='group'){q.passage=clean(raw.passage);q.sub=(raw.sub||[]).map(s=>normalizeQuestion(s,s.type==='group'?'short':s.type))}
  return q;
}

export function structureProblems(q){
  const p=[];
  if(q.type==='group'){if(!q.passage)p.push('題組沒有文章或資料');if(!q.sub.length)p.push('題組沒有小題');return p}
  if(!q.stem)p.push('沒有題目內容');
  if(q.type==='single'||q.type==='multi'){
    if(q.options.length<2)p.push('選項少於兩個');
    if(new Set(q.options).size<q.options.length)p.push('有重複的選項');
    if(q.answer){const l=letters(q.answer);
      if(!l.length||l.some(x=>LETTERS.indexOf(x)>=q.options.length))p.push('答案不在選項中');
      else if(q.type==='single'&&l.length>1)p.push('單選題卻有多個答案');}
  }
  if(q.type==='tf'&&q.answer&&!'○✕'.includes(q.answer))p.push('是非題的答案應為 ○ 或 ✕');
  if(q.type==='match'&&(!q.left.length||!q.options.length))p.push('配合題的左右兩欄不完整');
  if(q.type==='fill'&&!/_{2,}|（\s*）|\(\s*\)|＿/.test(q.stem))p.push('填充題沒有留空格');
  return p;
}

const loose=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s.,，。、:：'"「」()（）]/g,'');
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
