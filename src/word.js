import * as D from 'docx';
import {TYPES,LETTERS,paperPoints,answerText} from './model.js';
const FONT={ascii:'Times New Roman',hAnsi:'Times New Roman',eastAsia:'標楷體',cs:'Times New Roman'};
const run=(t,o={})=>new D.TextRun({text:t,size:24,font:FONT,...o});
const runs=(s,o)=>String(s).split('\n').map((t,i)=>run(t,{...o,...(i&&{break:1})}));
const P=(children,o={})=>new D.Paragraph({spacing:{after:80,line:340},...o,children:[].concat(children)});
const NUM='一二三四五六七八九十';
const HANG=480;
const width=s=>[...s].reduce((n,c)=>n+(c.charCodeAt(0)>255?2:1),0);
function options(q){
  const texts=q.options.map((o,i)=>`(${LETTERS[i]}) ${o}`),m=Math.max(...texts.map(width));
  const per=m<=17?4:m<=36?2:1,rows=[];
  for(let i=0;i<texts.length;i+=per){const kids=[];texts.slice(i,i+per).forEach((t,j)=>{if(j)kids.push(run('\t'));kids.push(...runs(t))});
    rows.push(P(kids,{indent:{left:HANG},keepLines:true,keepNext:i+per<texts.length,tabStops:Array.from({length:per-1},(_,k)=>({type:D.TabStopType.LEFT,position:HANG+Math.round(9000/per)*(k+1)}))}))}
  return rows;
}
function block(q,no,{teacher,showPoints}){
  const out=[],bracket=['tf','single','multi'].includes(q.type);
  const mark=bracket?(teacher?[run('（'),run(` ${q.answer||'　'} `,{bold:true,color:'C00000'}),run('）')]:[run('（　　）')]):[];
  out.push(P([...mark,run(`${no}. `),...runs(q.stem),...(showPoints?[run(`（${q.points} 分）`)]:[])],{indent:{left:HANG,hanging:HANG},keepLines:true,keepNext:!!q.options.length}));
  if(q.type==='match'){
    const n=Math.max(q.left.length,q.options.length),cell=(t,w)=>new D.TableCell({width:{size:w,type:D.WidthType.DXA},margins:{top:50,bottom:50,left:100,right:100},children:[P(runs(t),{spacing:{after:0}})]});
    out.push(new D.Table({width:{size:9000,type:D.WidthType.DXA},columnWidths:[4500,4500],indent:{size:HANG,type:D.WidthType.DXA},rows:Array.from({length:n},(_,i)=>new D.TableRow({cantSplit:true,children:[cell(q.left[i]?`（　　）${i+1}. ${q.left[i]}`:'',4500),cell(q.options[i]?`(${LETTERS[i]}) ${q.options[i]}`:'',4500)]}))}),P([]));
  }else if(q.options.length)out.push(...options(q));
  if(!teacher){if(q.type==='short')for(let i=0;i<4;i++)out.push(P([],{indent:{left:HANG},spacing:{before:260,after:0},border:Object.fromEntries(['between','bottom'].map(k=>[k,{style:D.BorderStyle.SINGLE,size:4,color:'999999',space:1}]))}));if(q.type==='short')out.push(P([]));return out}
  const note=(l,t)=>t&&out.push(P([run(l+'：',{bold:true,size:21,color:'C00000'}),...runs(t,{size:21,color:'444444'})],{indent:{left:HANG},spacing:{after:40}}));
  if(!bracket)note('答案',answerText(q));
  note('詳解',q.explanation);
  if(q.rubric?.length)note('評分規準','\n'+q.rubric.map(r=>`${r.points} 分：${r.desc}`).join('\n'));
  note('考查重點',[q.focus,q.bloom&&`認知層次：${q.bloom}`,q.difficulty&&`預估難度：${q.difficulty}`].filter(Boolean).join('　｜　'));
  return out;
}
export function makeWord({questions,meta,teacher,type='blob'}){
  const kids=[P(run(meta.school||'',{bold:true,size:32}),{alignment:D.AlignmentType.CENTER}),
    P(run(`${meta.grade}${meta.subject}　${meta.title}${teacher?'（教師卷）':''}`,{bold:true,size:30}),{alignment:D.AlignmentType.CENTER})];
  if(!teacher)kids.push(P(run('____年____班　座號：______　姓名：______________　得分：________'),{alignment:D.AlignmentType.CENTER,spacing:{before:120}}));
  kids.push(P(run(`共 ${paperPoints(questions)} 分`,{size:21}),{alignment:D.AlignmentType.RIGHT,spacing:{after:160},border:{bottom:{style:D.BorderStyle.SINGLE,size:8,color:'000000',space:4}}}));
  const sections=[];questions.forEach(q=>{const s=sections.at(-1);s?.type===q.type?s.qs.push(q):sections.push({type:q.type,qs:[q]})});
  sections.forEach(({type:t,qs},si)=>{
    const leaf=t==='group'?qs.flatMap(q=>q.sub):qs,same=leaf.every(q=>q.points===leaf[0].points)&&leaf[0]?.points>0,sum=paperPoints(qs);
    kids.push(P(run(`${NUM[si]||si+1}、${TYPES[t].name}`+(same?`（每${t==='group'?'小':''}題 ${leaf[0].points} 分，共 ${sum} 分）`:sum?`（共 ${sum} 分）`:''),{bold:true,size:26}),{spacing:{before:240,after:120},keepNext:true}));
    let no=0;const opt={teacher,showPoints:!same&&sum>0};
    qs.forEach((q,gi)=>{
      if(t!=='group')return kids.push(...block(q,++no,opt));
      const from=no+1,to=no+q.sub.length;
      kids.push(P(run(`▲閱讀下文，回答第 ${from}${to>from?`–${to}`:''} 題：`,{bold:true}),{keepNext:true,spacing:{before:gi?200:0,after:80}}));
      if(q.stem)kids.push(P(runs(q.stem)));
      const b={style:D.BorderStyle.SINGLE,size:6,color:'666666',space:6};
      kids.push(P(runs(q.passage),{border:{top:b,bottom:b,left:b,right:b},indent:{left:140,right:140},spacing:{after:200,line:360}}));
      q.sub.forEach(s=>kids.push(...block(s,++no,opt)));
    });
  });
  const doc=new D.Document({creator:'出題與審題系統',title:meta.title,sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1000,bottom:900,left:1000,right:1000}}},
    footers:{default:new D.Footer({children:[P([new D.TextRun({size:20,font:FONT,children:['第 ',D.PageNumber.CURRENT,' 頁，共 ',D.PageNumber.TOTAL_PAGES,' 頁']})],{alignment:D.AlignmentType.CENTER})]})},children:kids}]});
  return type==='blob'?D.Packer.toBlob(doc):D.Packer.toBuffer(doc);
}
