import * as D from 'docx';
import JSZip from 'jszip';
import {typeName,LETTERS,paperPoints,answerText} from './model.js';
import {splitMath,toOmml,plainMath} from './math.js';
import {drawFigure,isDrawn} from './figure.js';import {verticalCells} from './vertical.js';
const FONT={ascii:'Times New Roman',hAnsi:'Times New Roman',eastAsia:'標楷體',cs:'Times New Roman'};
const run=(t,o={})=>new D.TextRun({text:t,size:24,font:FONT,...o});
// 公式先放記號，產生文件後再換成 Word 方程式
let formulas=[];
const runs=(s,o={})=>splitMath(s).flatMap(p=>{
  if(p.tex==null)return p.text.split('\n').map((t,i)=>run(t,{...o,...(i&&{break:1})}));
  try{const base=o.size||24;formulas.push(toOmml(p.tex,/frac/.test(p.tex)?Math.round(base*1.2):base));return[run(`\uE000${formulas.length-1}\uE001`)]}catch{return[run(p.tex,o)]}});
const P=(children,o={})=>new D.Paragraph({...o,spacing:{after:80,line:340,...o.spacing,lineRule:D.LineRuleType.AUTO},children:[].concat(children)});
const NUM='一二三四五六七八九十';
const HANG=480;
const width=s=>[...plainMath(s)].reduce((n,c)=>n+(c.charCodeAt(0)>255?2:1),0);
function options(q){
  const texts=q.options.map((o,i)=>`(${LETTERS[i]}) ${o}`),m=Math.max(...texts.map(width));
  const per=m<=17?4:m<=36?2:1,rows=[];
  for(let i=0;i<texts.length;i+=per){const kids=[];texts.slice(i,i+per).forEach((t,j)=>{if(j)kids.push(run('\t'));kids.push(...runs(t))});
    rows.push(P(kids,{indent:{left:HANG},keepLines:true,keepNext:i+per<texts.length,tabStops:Array.from({length:per-1},(_,k)=>({type:D.TabStopType.LEFT,position:HANG+Math.round(9000/per)*(k+1)}))}))}
  return rows;
}
const NONE={style:D.BorderStyle.NONE,size:0,color:'auto'},THIN={style:D.BorderStyle.SINGLE,size:8,color:'000000'};
const NOB={top:NONE,bottom:NONE,left:NONE,right:NONE,insideHorizontal:NONE,insideVertical:NONE};
function verticalTable(f,solved){const rows=verticalCells(f,solved),W=380;return new D.Table({width:{size:W*rows[0].length,type:D.WidthType.DXA},columnWidths:rows[0].map(()=>W),layout:D.TableLayoutType.FIXED,borders:NOB,indent:{size:300,type:D.WidthType.DXA},
  rows:rows.map(r=>new D.TableRow({cantSplit:true,height:{value:410,rule:D.HeightRule.EXACT},children:r.map(c=>new D.TableCell({width:{size:W,type:D.WidthType.DXA},margins:{left:0,right:0,top:0,bottom:0},verticalAlign:D.VerticalAlign.CENTER,borders:{top:c.line?THIN:NONE,bottom:NONE,left:NONE,right:NONE},children:[P(run(c.t,{size:28,...(solved&&c.answer&&{color:'C00000',bold:true})}),{alignment:D.AlignmentType.CENTER,spacing:{after:0,line:240}})]}))}))})}
function verticals(qs,from,{teacher,showPoints}){// 並排以節省版面
  const wide=Math.max(...qs.map(q=>q.figure?verticalCells(q.figure,true)[0].length:0)),per=wide>7?2:3,W=Math.floor(9700/per),rows=[];
  for(let i=0;i<qs.length;i+=per)rows.push(new D.TableRow({cantSplit:true,children:Array.from({length:per},(_,j)=>{const q=qs[i+j];return new D.TableCell({width:{size:W,type:D.WidthType.DXA},borders:NOB,margins:{bottom:260},children:q?.figure?[P(run(`${from+i+j}. ${q.figure.style==='digits'?'':`${q.figure.a} ${q.figure.op} ${q.figure.b}`}${showPoints?`（${q.points} 分）`:''}`)),verticalTable(q.figure,teacher),P(teacher?run(`答案：${q.answer}`,{size:20,color:'C00000'}):[])]:[P([])]})})}));
  return[new D.Table({width:{size:W*per,type:D.WidthType.DXA},columnWidths:Array(per).fill(W),layout:D.TableLayoutType.FIXED,borders:NOB,rows})]}
let pictures=new Map;
function figure(f){
  if(!f)return[];
  if(f.kind==='table'){const n=f.headers.length,W=Math.floor(Math.min(9000,n*2200)/n),cell=(t,b)=>new D.TableCell({width:{size:W,type:D.WidthType.DXA},margins:{top:40,bottom:40,left:80,right:80},children:[P(runs(t,b?{bold:true}:{}),{alignment:D.AlignmentType.CENTER,spacing:{after:0}})]});
    return[...(f.title?[P(run(f.title),{alignment:D.AlignmentType.CENTER,keepNext:true})]:[]),new D.Table({alignment:D.AlignmentType.CENTER,width:{size:W*n,type:D.WidthType.DXA},columnWidths:Array(n).fill(W),rows:[f.headers,...f.rows].map((r,i)=>new D.TableRow({cantSplit:true,children:r.map(t=>cell(t,!i))}))}),P([])]}
  const p=pictures.get(f);if(!p)return[];const k=Math.min(.85,440/p.width,250/p.height);
  return[P(new D.ImageRun({type:p.type,data:p.data,transformation:{width:Math.round(p.width*k),height:Math.round(p.height*k)}}),{alignment:D.AlignmentType.CENTER,spacing:{before:60,after:120}})]}
function block(q,no,{teacher,showPoints,blankSpace}){
  const out=[],bracket=['tf','single','multi'].includes(q.type);
  const mark=bracket?(teacher?[run('（'),run(` ${q.answer||'　'} `,{bold:true,color:'C00000'}),run('）')]:[run('（　　）')]):[];
  out.push(P([...mark,run(`${no}. `),...runs(q.stem),...(showPoints?[run(`（${q.points} 分）`)]:[])],{indent:{left:HANG,hanging:HANG},keepLines:true,keepNext:!!(q.options.length||q.figure)}));
  out.push(...figure(q.figure));
  if(q.type==='match'){
    const n=Math.max(q.left.length,q.options.length),cell=(t,w)=>new D.TableCell({width:{size:w,type:D.WidthType.DXA},margins:{top:50,bottom:50,left:100,right:100},children:[P(runs(t),{spacing:{after:0}})]});
    out.push(new D.Table({width:{size:9000,type:D.WidthType.DXA},columnWidths:[4500,4500],indent:{size:HANG,type:D.WidthType.DXA},rows:Array.from({length:n},(_,i)=>new D.TableRow({cantSplit:true,children:[cell(q.left[i]?`（　　）${i+1}. ${q.left[i]}`:'',4500),cell(q.options[i]?`(${LETTERS[i]}) ${q.options[i]}`:'',4500)]}))}),P([]));
  }else if(q.options.length)out.push(...options(q));
  if(!teacher){if(q.type==='short')for(let i=0;i<4;i++)out.push(P([],{indent:{left:HANG},spacing:{before:260,after:0},...(!blankSpace&&{border:Object.fromEntries(['between','bottom'].map(k=>[k,{style:D.BorderStyle.SINGLE,size:4,color:'999999',space:1}]))})}));if(q.type==='short')out.push(P([]));return out}
  const note=(l,t)=>t&&out.push(P([run(l+'：',{bold:true,size:21,color:'C00000'}),...runs(t,{size:21,color:'444444'})],{indent:{left:HANG},spacing:{after:40}}));
  if(!bracket)note('答案',answerText(q));
  note('詳解',q.explanation);
  if(q.rubric?.length)note('評分規準','\n'+q.rubric.map(r=>`${r.points} 分：${r.desc}`).join('\n'));
  note('考查重點',[q.focus,q.bloom&&`認知層次：${q.bloom}`,q.difficulty&&`預估難度：${q.difficulty}`].filter(Boolean).join('　｜　'));
  return out;
}
async function load(questions,rasterize){const m=new Map;
  for(const f of questions.flatMap(q=>[q.figure,...(q.sub||[]).map(s=>s.figure)])){
    if(f?.kind==='image'){const b=atob(f.dataUrl.split(',')[1]);m.set(f,{type:f.dataUrl.startsWith('data:image/png')?'png':'jpg',data:Uint8Array.from(b,c=>c.charCodeAt(0)),width:f.width,height:f.height})}
    else if(isDrawn(f)){const d=drawFigure(f);m.set(f,{type:'png',data:await rasterize(d),width:d.width,height:d.height})}}
  return m}
export async function makeWord({questions,meta,teacher,type='blob',rasterize}){
  const loaded=await load(questions,rasterize);pictures=loaded;formulas=[];// 以下到產生文件前都是同步執行
  const kids=[P(run(meta.school||'',{bold:true,size:32}),{alignment:D.AlignmentType.CENTER}),
    P(run(`${meta.grade}${meta.subject}　${meta.title}${teacher?'（教師卷）':''}`,{bold:true,size:30}),{alignment:D.AlignmentType.CENTER})];
  if(!teacher)kids.push(P(run('____年____班　座號：______　姓名：______________　得分：________'),{alignment:D.AlignmentType.CENTER,spacing:{before:120}}));
  kids.push(P(run(`共 ${paperPoints(questions)} 分`,{size:21}),{alignment:D.AlignmentType.RIGHT,spacing:{after:160},border:{bottom:{style:D.BorderStyle.SINGLE,size:8,color:'000000',space:4}}}));
  const sections=[];questions.forEach(q=>{const s=sections.at(-1);s?.type===q.type?s.qs.push(q):sections.push({type:q.type,qs:[q]})});
  sections.forEach(({type:t,qs},si)=>{
    const leaf=t==='group'?qs.flatMap(q=>q.sub):qs,same=leaf.every(q=>q.points===leaf[0].points)&&leaf[0]?.points>0,sum=paperPoints(qs);
    kids.push(P(run(`${NUM[si]||si+1}、${typeName(t,meta.subject)}`+(same?`（每${t==='group'?'小':''}題 ${leaf[0].points} 分，共 ${sum} 分）`:sum?`（共 ${sum} 分）`:''),{bold:true,size:26}),{spacing:{before:240,after:120},keepNext:true}));
    let no=0;const opt={teacher,showPoints:!same&&sum>0,blankSpace:meta.subject==='數學'};
    if(t==='vertical'){if(qs.some(q=>q.figure?.style==='digits'))kids.push(P(run(qs.every(q=>q.figure?.style==='digits')?'在 □ 中填入正確的數字。':'用直式計算；有 □ 的，在 □ 中填入正確的數字。'),{keepNext:true}));kids.push(...verticals(qs,1,opt));return}
    qs.forEach((q,gi)=>{
      if(t!=='group')return kids.push(...block(q,++no,opt));
      const from=no+1,to=no+q.sub.length;
      kids.push(P(run(`▲閱讀下文，回答第 ${from}${to>from?`–${to}`:''} 題：`,{bold:true}),{keepNext:true,spacing:{before:gi?200:0,after:80}}));
      if(q.stem)kids.push(P(runs(q.stem)));
      const b={style:D.BorderStyle.SINGLE,size:6,color:'666666',space:6};
      kids.push(P(runs(q.passage),{border:{top:b,bottom:b,left:b,right:b},indent:{left:140,right:140},spacing:{after:200,line:360}}));
      kids.push(...figure(q.figure));
      q.sub.forEach(s=>kids.push(...block(s,++no,opt)));
    });
  });
  const doc=new D.Document({creator:'出題與審題系統',title:meta.title,sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1000,bottom:900,left:1000,right:1000}}},
    footers:{default:new D.Footer({children:[P([new D.TextRun({size:20,font:FONT,children:['第 ',D.PageNumber.CURRENT,' 頁，共 ',D.PageNumber.TOTAL_PAGES,' 頁']})],{alignment:D.AlignmentType.CENTER})]})},children:kids}]});
  const made=formulas,z=await JSZip.loadAsync(await D.Packer.toArrayBuffer(doc)),file='word/document.xml',x=await z.file(file).async('string');
  z.file(file,x.replace(/<w:p>(?:(?!<\/w:p>)[\s\S])*?\uE000[\s\S]*?<\/w:p>/g,p=>p.replace(/ w:line="\d+"| w:lineRule="\w+"/g,'')).replace(/<w:r>(?:(?!<\/w:r>)[\s\S])*?\uE000(\d+)\uE001<\/w:t><\/w:r>/g,(_,i)=>made[i]));
  return z.generateAsync({type:type==='blob'?'blob':'nodebuffer',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
