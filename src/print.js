import {typeName,answerText,paperPoints,LETTERS} from './model.js';
import {rich,figureView,el} from './editor.js';
import {verticalLabel} from './vertical.js';
import {isYoung} from './zhuyin.js';
import {scriptText} from './listen.js';import {listenNote} from './word.js';
const NUM='一二三四五六七八九十';
// 直接列印或存成 PDF 的版面，注音由網頁排版，不需安裝字型
export function printView({questions,meta,teacher}){
  const z=q=>meta.zhuyin.mode==='none'?null:{...meta.zhuyin,nozy:q?.nozy,hard:q?.hard},head=t=>rich(t,null,meta.zhuyin.mode==='all'?z():null);
  const out=[el('h1',{},meta.school||''),el('h1',{class:'t2'},`${meta.grade}${meta.subject}　${meta.title}${teacher?'（教師卷）':''}`),!teacher&&el('p',{class:'who'},'____年____班　座號：______　姓名：______________　得分：________'),el('p',{class:'tot'},`共 ${paperPoints(questions)} 分`)];
  const sections=[];questions.forEach(q=>sections.at(-1)?.type===q.type?sections.at(-1).qs.push(q):sections.push({type:q.type,qs:[q]}));
  const item=(q,no,pts)=>{const br=['tf','single','multi','listen'].includes(q.type),width=Math.max(0,...q.options.map(o=>[...o].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.5),0))),per=q.type==='match'?1:width<=5?4:width<=13?2:1;
    const opts=q.options.length>0&&el('div',{class:'po',style:`grid-template-columns:repeat(${per},1fr)`},q.options.map((o,i)=>el('div',{},`(${LETTERS[i]}) `,rich(o,null,z(q)))));
    return el('div',{class:'pq'},el('div',{class:'ps'},br&&(teacher?['（ ',el('b',{class:'red'},q.answer||'　'),' ）']:'（　　）'),`${no}. `,(teacher||q.type!=='listen')&&rich(q.stem,null,z(q)),pts&&`（${q.points} 分）`),figureView(q.figure,teacher&&q.type==='vertical'),
      q.type==='match'?el('div',{class:'pm'},el('div',{},q.left.map((l,i)=>el('div',{},`（　　）${i+1}. `,rich(l,null,z(q))))),opts):opts,
      !teacher&&q.type==='short'&&el('div',{class:meta.subject==='數學'?'blank':'wl'},[1,2,3,4].map(()=>el('i'))),
      teacher&&el('div',{class:'pt'},q.script&&el('p',{style:'white-space:pre-wrap'},el('b',{},'聽力稿：\n'),scriptText(q.script)),!br&&el('p',{},el('b',{},'答案：'),rich(answerText(q))),q.explanation&&el('p',{},el('b',{},'詳解：'),rich(q.explanation)),q.rubric?.length>0&&el('p',{},el('b',{},'評分規準：'),q.rubric.map((r,i)=>[i?'；':'',`${r.points} 分 `,rich(r.desc)])),(q.focus||q.bloom)&&el('p',{},el('b',{},'考查重點：'),[q.focus,q.bloom,q.difficulty].filter(Boolean).join('｜'))))};
  sections.forEach(({type:t,qs},si)=>{const leaf=t==='group'?qs.flatMap(q=>q.sub):qs,same=leaf.every(q=>q.points===leaf[0].points)&&leaf[0]?.points>0,sum=paperPoints(qs),pts=!same&&sum>0;let no=0;
    out.push(el('h2',{},head(`${NUM[si]||si+1}、${typeName(t,meta.subject)}`+(same?`（每${t==='group'?'小':''}題 ${leaf[0].points} 分，共 ${sum} 分）`:sum?`（共 ${sum} 分）`:''))));
    if(t==='vertical'){if(qs.some(q=>q.figure?.style==='digits'))out.push(el('p',{},head(qs.every(q=>q.figure?.style==='digits')?'在 □ 中填入正確的數字。':'用直式計算；有 □ 的，在 □ 中填入正確的數字。')));
      out.push(el('div',{class:'pv'},qs.map(q=>el('div',{class:'pq'},`${++no}. `,q.figure?.style==='digits'?'':q.figure?verticalLabel(q.figure):'',pts&&`（${q.points} 分）`,figureView(q.figure,teacher),teacher&&el('div',{class:'pt'},`答案：${q.answer}`)))));return}
    if(t==='listen')out.push(el('p',{},listenNote(meta)));
    qs.forEach(q=>{if(t!=='group')return out.push(item(q,++no,pts));const a=no+1,b=no+q.sub.length;
      out.push(el('h3',{},head(`▲閱讀下文，回答第 ${a}${b>a?`–${b}`:''} 題：`)),q.stem&&el('div',{class:'ps'},rich(q.stem,null,z(q))),el('div',{class:'pp'},rich(q.passage,null,z(q))),figureView(q.figure),...q.sub.map(s=>item(s,++no,pts)))})});
  return el('div',{id:'print',class:isYoung(meta)?(meta.grade==='三年級'?'mid':'big'):''},out)}
export async function printPaper(o){document.getElementById('print')?.remove();const v=printView(o),t=document.title;document.body.append(v);
  await Promise.all([...v.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
  document.title=o.name;window.print();document.title=t}
