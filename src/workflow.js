import {typeName,normalizeQuestion,structureProblems,mathProblems,sameAnswer,flatten,shortage} from './model.js';
import {generateParts,solveParts,reviewParts,splitParts,schemas,hasMaterial} from './prompts.js';
const BATCH=8;
const chunk=(a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
const label=q=>q.type==='vertical'?`${q.figure?.a} ${q.figure?.op} ${q.figure?.b}`:q.stem.slice(0,80);
const stems=qs=>flatten(qs).map(x=>label(x.q)).filter(Boolean);
const sortByRows=(qs,rows)=>{const o=rows.map(r=>r.type),at=q=>{const i=o.indexOf(q.type);return i<0?99:i};return[...qs].sort((a,b)=>at(a)-at(b))};

function build(raw,row){
  const q=normalizeQuestion({...raw,...(row.type==='vertical'&&{figure:{...raw,kind:'vertical',style:row.style}}),points:row.points,id:undefined,review:null},row.type);
  if(row.type==='group'){q.sub=q.sub.slice(0,row.subCount);q.sub.forEach(s=>{s.points=+row.points})}
  return q;
}
const usable=(q,row)=>row.type==='vertical'?!!q.figure:row.type==='group'?q.sub.length===+row.subCount&&!!q.passage:!!q.stem;

// 直式題以算式判斷重複
const fresh=qs=>{const seen=new Set(qs.filter(q=>q.type==='vertical').map(label));return q=>q.type!=='vertical'||(!seen.has(label(q))&&!!seen.add(label(q)))};

export async function generatePaper({config,ai,existing=[],onQuestions=()=>{},onProgress=()=>{}}){
  let all=[...existing];
  for(const row of shortage(config.rows,existing)){
    let need=row.count,tries=0;const limit=row.type==='group'?2:BATCH;
    // 每批最多兩次未補足就停，避免無止盡消耗額度
    while(need>0&&tries<2){
      const ask={...row,count:Math.min(need,limit)};
      onProgress(`正在出${typeName(row.type,config.subject)}，還差 ${need} 題`);
      const r=await ai({task:'generate',qtype:row.type,schema:schemas.generate(row.type,config),parts:generateParts({config,row:ask,avoid:stems(all)})});
      const got=(r.questions||[]).map(x=>build(x,row)).filter(q=>usable(q,row)).filter(fresh(all)).slice(0,ask.count);
      if(got.length<ask.count)tries++;
      need-=got.length;all=sortByRows([...all,...got],config.rows);onQuestions(all);
    }
  }
  return all;
}

export async function regenerateOne({question:q,questions,config,ai}){
  const row={type:q.type,count:1,points:q.points,...(q.type==='group'&&{subCount:q.sub.length||3,points:q.sub[0]?.points||0}),...(q.type==='vertical'&&{style:q.figure?.style})};
  const reasons=(q.type==='group'?q.sub:[q]).flatMap(x=>x.review?.reasons||[]).join('；');
  const r=await ai({task:'generate',qtype:q.type,schema:schemas.generate(q.type,config),parts:generateParts({config,row,avoid:stems(questions),feedback:reasons||'老師希望換一題'})});
  const n=(r.questions||[]).map(x=>build(x,row)).filter(x=>usable(x,row)).find(fresh(questions));
  if(!n)throw Error('AI 沒有產生可用的題目，請再試一次。');
  if(n.type==='group')n.sub.forEach((s,i)=>s.points=q.sub[i]?.points??s.points);
  return n;
}

export async function splitPaper({source,config,ai}){
  const r=await ai({task:'split',schema:schemas.split,parts:splitParts({config,source})});
  const qs=(r.questions||[]).map(x=>normalizeQuestion({...x,id:undefined})).filter(q=>q.stem||q.passage);
  if(!qs.length)throw Error('在內容裡找不到題目，請確認貼上的文字或檔案。');
  return qs;
}

export function judge(q,blind,r,{hasMaterial,outer}){
  const notes=hasMaterial?[]:['沒有教材，未核對是否超出範圍'];
  if(!r||!blind)return{verdict:'incomplete',reasons:['AI 沒有完成這一題的審查，請重新審題。'],suggestion:'',blind:blind||'',notes};
  const redo=[],revise=[];
  if(q.answer&&r.answerCorrect==='no')redo.push(`答案可能錯誤（AI 作答：${blind}）`);
  if(r.multipleCorrect)redo.push('可能沒有唯一答案');
  if(hasMaterial&&r.outOfScope)redo.push('超出教材範圍');
  const agree=sameAnswer(q,blind)||(['fill','short'].includes(q.type)&&r.sameMeaning);
  if(!q.answer)revise.push(`原題沒有附答案，AI 的答案是：${blind}`);
  else if(!agree&&r.answerCorrect!=='no')revise.push(`AI 獨立作答為「${blind}」，與原答案不同，請老師確認`);
  if(q.answer&&agree&&r.answerCorrect==='unsure')revise.push('AI 無法確定答案是否正確');
  const m=mathProblems(q);redo.push(...m.redo);
  revise.push(...m.revise,...structureProblems(q),...(outer?structureProblems({...outer,sub:[1]}):[]),...(r.issues||[]).map(i=>`${i.category}：${i.message}`));
  return{verdict:redo.length?'redo':revise.length?'revise':'pass',reasons:[...redo,...revise],suggestion:r.suggestion||'',blind,notes};
}

export async function reviewQuestions({questions,config,ai,onQuestions=()=>{},onProgress=()=>{}}){
  const out=structuredClone(questions);
  // 直式由程式計算與檢查，不需要 AI
  const byProgram=out.filter(q=>q.type==='vertical');
  byProgram.forEach(q=>{const p=structureProblems(q);q.review={verdict:p.length?'redo':'pass',reasons:p,suggestion:'',blind:'',notes:['答案由程式計算；數字是否符合教學進度請老師確認']}});
  if(byProgram.length)onQuestions(structuredClone(out));
  const leaves=flatten(out.filter(q=>q.type!=='vertical')).map((x,i)=>({...x,id:`Q${i+1}`}));
  let done=0;
  for(const items of chunk(leaves,BATCH)){
    onProgress(`正在審題，已完成 ${done}／${leaves.length} 題`);
    const s=await ai({task:'solve',items:items.map(({id})=>({id})),schema:schemas.solve,parts:solveParts({config,items})});
    const blind=Object.fromEntries((s.answers||[]).map(a=>[a.id,String(a.answer||'').trim()]));
    items.forEach(i=>i.blind=blind[i.id]);
    const r=await ai({task:'review',items:items.map(({id})=>({id})),schema:schemas.review,parts:reviewParts({config,items})});
    const by=Object.fromEntries((r.reviews||[]).map(x=>[x.id,x]));
    items.forEach(i=>i.q.review=judge(i.q,i.blind,by[i.id],{hasMaterial:hasMaterial(config),outer:i.parent}));
    done+=items.length;onQuestions(structuredClone(out));
  }
  return out;
}
export const verdictOf=q=>{if(q.type!=='group')return q.review?(q.review.stale?'stale':q.review.verdict):'none';
  const v=q.sub.map(verdictOf);return['redo','incomplete','stale','revise','none','pass'].find(x=>v.includes(x))||'none'};
