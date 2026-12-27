import {STAGES,SUBJECTS,PURPOSES,DIFFICULTIES,typesFor,typeName,usesMath,LETTERS,gradesFor,totalPoints,isChoice,paperPoints,shortage,flatten,normalizeQuestion,answerText} from './model.js';
import {createAI,listModels,pickDefault,listSpeech,pickSpeech,createSpeech} from './gemini.js';
import {generatePaper,reviewQuestions,splitPaper,regenerateOne,verdictOf,addReadings,needsReadings,unsure,mapText,makeClips,makeNumbers} from './workflow.js';
import {makeWord} from './word.js';
import {rich,richInput,figureView,figureEditor,rasterize} from './editor.js';
import {hasMath} from './math.js';
import {hasZhuyin,defaultMode,setReading,carryQuestion,plainQuestion} from './zhuyin.js';
import {parseScript,scriptText,spokenLines,clipKey,buildTrack,wav,clock,createClips,RATE,NUMBERS,NUMBER_KEY} from './listen.js';
import {readBank,excelTemplate,wordTemplate,addItems,summary,available,draw as drawBank} from './bank.js';
import {createDb} from './db.js';
import {structureProblems,mathProblems} from './model.js';
import {printPaper} from './print.js';
import {createStore,toProject,fromProject} from './storage.js';
import {readFile,TOTAL_LIMIT} from './files.js';

const safe=n=>{try{return window[n]}catch{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}};
const store=createStore(safe('localStorage'),safe('sessionStorage'));
const h=(tag,props={},...kids)=>{const e=document.createElement(tag);
  for(const[k,v]of Object.entries(props||{})){if(v==null||v===false)continue;if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='value')e.value=v;else if(k==='checked'||k==='disabled')e[k]=!!v;else e.setAttribute(k,v===true?'':v)}
  e.append(...kids.flat(9).filter(x=>x!=null&&x!==false));if(tag==='select'&&props.value!=null)e.value=props.value;return e};
const defaults=()=>({purpose:'段考',unit:'',material:'',files:[],missingFiles:[],difficulty:'適中',extra:'',rows:[{type:'single',count:20,points:3},{type:'group',count:2,subCount:4,points:5}]});
const draft=store.loadDraft();
const S={settings:{stage:'國中',grade:'七年級',subject:'國語文',publisher:'',school:'',model:'',models:[],...store.loadSettings()},...store.loadKey(),
  config:{...defaults(),...draft?.config},questions:draft?.questions||[],title:draft?.title||'',mode:draft?.mode||'create',from:draft?.from||'create',source:{text:'',files:[]},
  editing:null,busy:null,error:'',toast:null};
const tn=t=>typeName(t,S.settings.subject);
// 換年級或科目後，移除不適用的題型
const fitRows=()=>{const ok=typesFor(S.settings);S.config.rows=S.config.rows.filter(r=>ok.includes(r.type))};
const zyMode=()=>hasZhuyin(S.settings)?S.config.zhuyin||defaultMode(S.settings):'none';
const zyOpts=()=>({mode:zyMode(),sandhi:S.config.sandhi!==false});
const cfg=()=>({...S.config,...S.settings,zhuyin:zyMode(),sandhi:S.config.sandhi!==false});
// ── 題庫：依年級與科目分開，存在這個瀏覽器
const bankDb=createDb('exam-bank','bank'),bankKey=()=>[S.settings.stage,S.settings.grade,S.settings.subject].join('/');
let bank={key:'',items:[],issues:[]};
async function loadBank(){const key=bankKey();if(bank.key===key)return;const shown=bank.items.length;bank={key,items:[],issues:[]};if(shown)draw();const items=await bankDb.get(key);if(bank.key===key&&items?.length){bank.items=items;draw()}}
const setBank=items=>{bank.items=items;bankDb.put(bank.key,items)};
async function uploadBank(e){const files=[...e.target.files];let added=0,same=0;bank.issues=[];S.error='';
  for(const f of files)try{const n=await readBank(f),a=addItems(bank.items,n.items);added+=a.added;same+=n.items.length-a.added;setBank(a.items);bank.issues.push(...n.issues.map(x=>files.length>1?`${f.name} ${x}`:x))}catch(x){S.error=x.message}
  const has=summary(bank.items).types.map(t=>t[0]);S.config.bankRows=bankRows().filter(r=>has.includes(r.type));if(!S.config.bankRows.length&&has.length)S.config.bankRows=has.slice(0,2).map(type=>({type,count:Math.min(5,available(bank.items,{type})),points:5}));
  save();draw();if(added||same)toast(`已加入 ${added} 題。`+(same?`另有 ${same} 題和原本重複，沒有再加入。`:''))}
const bankRows=()=>S.config.bankRows||[],bankUnits=()=>{const u=summary(bank.items).units;return(S.config.bankUnits||[]).filter(x=>u.includes(x))},bankOpts=()=>({units:bankUnits(),difficulty:S.config.bankDiff||'',shuffle:S.config.bankShuffle!==false});
function fromBank(){const rows=bankRows().filter(r=>r.count>0);if(!rows.length){S.error='請至少設定一種題型和題數。';draw();return}
  const old=S.questions,from=S.from,d=drawBank({items:bank.items,rows,...bankOpts()});if(!d.questions.length){S.error='沒有符合條件的題目，請放寬單元或難度。';draw();return}
  setBank(d.items);S.error='';S.from='bank';S.editing=null;setQuestions(d.questions);draw();
  toast(d.lack.length?`題庫不夠：${d.lack.map(l=>`${tn(l.type)}少 ${l.count} 題`).join('、')}。`:`已抽出 ${d.questions.length} ${d.questions.some(q=>q.type==='group')?'題（組）':'題'}。`,old.length?()=>{S.from=from;setQuestions(old)}:null)}
function swapFromBank(q){const p=q.type==='group'?q.sub[0]?.points:q.points,go=except=>drawBank({items:bank.items,rows:[{type:q.type,count:1,points:p}],...bankOpts(),except});
  let d=go(S.questions.map(x=>x.bankId));if(!d.questions.length){const self=bank.items.find(i=>i.id===q.bankId);if(self?.vars)d=drawBank({items:[self],rows:[{type:q.type,count:1,points:p}],shuffle:bankOpts().shuffle})}
  if(!d.questions.length){toast('題庫裡沒有其他符合條件的題目了。');return}
  if(d.items.length===bank.items.length)setBank(d.items);const n=d.questions[0];setQuestions(S.questions.map(x=>x.id===q.id?n:x));toast('已換成題庫裡的另一題。',()=>setQuestions(S.questions.map(x=>x.id===n.id?q:x)))}
const clips=createClips(),audio=new Audio;
const listenOpts=()=>({speed:'slow',repeat:2,gap:10,...S.config.listen});
const listening=()=>S.questions.filter(q=>q.type==='listen');
const clipOf=q=>clips.get(clipKey(q,listenOpts().speed));
const loadClips=async()=>{const l=listening();if(l.length&&await clips.load([NUMBER_KEY,...l.map(q=>clipKey(q,listenOpts().speed))]))drawPaper()};
let url;function play(pcm){speechSynthesis?.cancel();if(url)URL.revokeObjectURL(url);audio.src=url=URL.createObjectURL(wav(pcm));audio.play().catch(()=>toast('瀏覽器沒有播放聲音，請再按一次。'))}
// 不用額度：用電腦內建的英文語音試聽
function speak(q){audio.pause();if(!window.speechSynthesis){toast('這個瀏覽器沒有內建語音。');return}speechSynthesis.cancel();const v=speechSynthesis.getVoices().filter(x=>/^en/i.test(x.lang));
  if(!v.length)toast('這台電腦可能沒有英文語音。');for(const l of spokenLines(q)){const u=new SpeechSynthesisUtterance(l.text);u.lang='en-US';u.rate=listenOpts().speed==='slow'?.8:1;const w=v[l.speaker==='M'&&v.length>1?1:0];if(w)u.voice=w;u.pitch=l.speaker==='M'?.8:1.1;speechSynthesis.speak(u)}}
const makeAudio=(qs=listening())=>work('準備產生音檔',async(_,p,signal)=>{
  const model=pickSpeech(await listSpeech(S.key));if(!model)throw Error('這組金鑰沒有可用的語音模型。仍可用「電腦語音試聽」，或由老師照聽力稿念。');
  let label='';const say=createSpeech({key:S.key,model,signal,onWait:s=>p(`${label}，額度暫時用完，等待 ${s} 秒後繼續`)}),o={has:clips.has,save:async(k,c)=>{await clips.save(k,c);drawPaper()},say,onProgress:m=>p(label=m)};
  await makeClips({...o,questions:qs,speed:listenOpts().speed});
  if(listening().every(clipOf)&&listening().length<=NUMBERS.length){p(label='正在產生題號');await makeNumbers(o)}
});
const redoAudio=async q=>{const k=clipKey(q,listenOpts().speed),old=clips.get(k);await clips.drop(k);await makeAudio([q]);if(!clips.has(k)&&old){await clips.save(k,old);drawPaper()}};
function track(){const l=listening(),n=clips.get(NUMBER_KEY),o=listenOpts();return buildTrack({clips:l.map(q=>clipOf(q).pcm),numbers:l.length<=NUMBERS.length&&n&&!n.failed?n.pcm:null,repeat:o.repeat,gap:o.gap})}
const annotate=(ai,p)=>needsReadings(S.questions,cfg())?addReadings({questions:S.questions,config:cfg(),ai,onQuestions:setQuestions,onProgress:p}):null;
const title=()=>S.title||`${S.config.unit?S.config.unit+' ':''}${S.config.purpose}`;
let warned=false;
function save(){store.saveSettings(S.settings);
  if(!store.saveDraft({config:S.config,questions:S.questions,title:S.title,mode:S.mode,from:S.from})&&!warned){warned=true;toast('瀏覽器空間不足，無法自動暫存，請下載專案檔保存。')}}
let timer;function toast(msg,undo){S.toast={msg,undo};clearTimeout(timer);timer=setTimeout(()=>{S.toast=null;drawToast()},undo?12000:6000);drawToast()}
function setQuestions(q){S.questions=q;save();drawPaper()}

async function work(label,fn){
  if(S.busy)return;
  if(!S.key||!S.settings.model){openSettings('請先填寫 API 金鑰並選擇模型。');return}
  const ctl=new AbortController;S.busy={label,ctl};S.error='';S.editing=null;draw();
  const ai=createAI({key:S.key,model:S.settings.model,signal:ctl.signal});
  try{await fn(ai,m=>{if(S.busy){S.busy.label=m;drawPaper()}},ctl.signal)}
  catch(e){if(e.name==='AbortError')toast('已停止。完成的部分都有保留。');else S.error=e.message||'發生未預期的錯誤，請再試一次。'}
  finally{S.busy=null;save();draw()}
}
const review=(ai,p,qs=S.questions)=>reviewQuestions({questions:qs,config:cfg(),ai,onProgress:p,onQuestions:setQuestions});
function create(fill){
  const c=S.config;
  if(!c.unit.trim()&&!c.material.trim()&&!c.files.length){S.error='請填寫單元名稱，或提供教材。';draw();return}
  if(!c.rows.some(r=>r.count>0)){S.error='請至少設定一種題型和題數。';draw();return}
  const old=S.questions;
  work('準備出題',async(ai,p)=>{
    if(!fill){S.from='create';setQuestions([]);if(old.length)toast('已開始新的考卷，原本的題目可以復原。',()=>{S.busy?.ctl.abort();setTimeout(()=>setQuestions(old))})}
    const keep=fill?old:[];
    await generatePaper({config:cfg(),ai,existing:keep,onQuestions:setQuestions,onProgress:p});
    // 只審還沒審過的題目
    await reviewPending(ai,p);await annotate(ai,p);
  });
}
async function reviewPending(ai,p){
  const todo=S.questions.filter(q=>!['pass','revise','redo'].includes(verdictOf(q)));if(!todo.length)return;
  await reviewQuestions({questions:todo,config:cfg(),ai,onProgress:p,onQuestions:r=>{const m=new Map(r.map(q=>[q.id,q]));setQuestions(S.questions.map(q=>m.get(q.id)||q))}});
}
function split(){
  if(!S.source.text.trim()&&!S.source.files.length){S.error='請貼上考題或上傳考題檔案。';draw();return}
  const old=S.questions;
  work('正在拆解考題',async ai=>{const qs=await splitPaper({source:S.source,config:cfg(),ai});S.from='split';setQuestions(qs);if(old.length)toast('原本的題目可以復原。',()=>setQuestions(old))});
}
const replace=n=>setQuestions(S.questions.map(q=>q.id===n.id?n:q));
const reviewOne=q=>work('正在審這一題',async(ai,p)=>{await reviewQuestions({questions:[q],config:cfg(),ai,onProgress:p,onQuestions:([n])=>replace(n)})});
const redoOne=q=>q.bankId&&bank.items.length?swapFromBank(q):work('正在重出這一題',async(ai,p)=>{const n=await regenerateOne({question:q,questions:S.questions,config:cfg(),ai});const before=S.questions;
  setQuestions(before.map(x=>x.id===q.id?n:x));toast('已換成新題目。',()=>setQuestions(S.questions.map(x=>x.id===n.id?q:x)));
  await reviewQuestions({questions:[n],config:cfg(),ai,onProgress:p,onQuestions:([m])=>replace(m)});await annotate(ai,p)});
function remove(q){const old=S.questions;setQuestions(old.filter(x=>x.id!==q.id));toast('已刪除一題。',()=>setQuestions(old))}

const download=(blob,name)=>{const u=URL.createObjectURL(blob),a=h('a',{href:u,download:name.replace(/[\\/:*?"<>|\n]/g,'_')});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)};
async function word(teacher){
  try{download(await makeWord({questions:S.questions,meta:{...S.settings,title:title(),zhuyin:zyOpts(),listen:listenOpts()},teacher,rasterize}),`${S.settings.grade}${S.settings.subject}_${title()}_${teacher?'教師卷':'學生卷'}.docx`)}catch(e){S.error='無法產生 Word：'+e.message;draw()}
}
const print=teacher=>printPaper({questions:S.questions,meta:{...S.settings,title:title(),zhuyin:zyOpts(),listen:listenOpts()},teacher,name:`${S.settings.grade}${S.settings.subject}_${title()}_${teacher?'教師卷':'學生卷'}`});
const SITE=location.protocol.startsWith('http')?'':'https://shuzizeo-maker.github.io/exam-system/';
const FONT_URL=SITE+'fonts/BpmfZihiKaiStd-Regular.ttf';
async function openProject(f){try{const p=fromProject(await f.text());const old={...S};S.questions=p.questions.map(q=>normalizeQuestion(q));S.config={...defaults(),...p.config};
  const{school,stage,grade,subject,publisher}=p.settings||{};if(STAGES[stage])Object.assign(S.settings,{school:school||'',stage,grade,subject,publisher:publisher||''});
  fitRows();S.title=p.title||'';S.mode='create';S.from=['split','bank'].includes(p.mode)?p.mode:'create';S.editing=null;S.error='';save();draw();loadClips();loadBank();toast('已開啟專案檔。',()=>{Object.assign(S,{questions:old.questions,config:old.config,title:old.title,from:old.from});save();draw()})}catch(e){S.error=e.message;draw()}}

const field=(label,input,hint)=>(input.setAttribute('aria-label',label),h('label',{class:'f'},h('span',{},label),input,hint&&h('p',{class:'hint'},hint)));
const select=(value,opts,on,label)=>h('select',{value,'aria-label':label,onchange:e=>on(e.target.value)},opts.map(o=>Array.isArray(o)?h('option',{value:o[0]},o[1]):h('option',{value:o},o)));
const btn=(t,on,cls='',dis)=>h('button',{type:'button',class:cls,onclick:on,disabled:dis},t);

function uploader(target,label){
  const add=async e=>{const input=e.target;for(const f of input.files){try{const r=await readFile(f);
      if(target.files.reduce((s,x)=>s+x.size,0)+r.size>TOTAL_LIMIT)throw Error('檔案合計超過 15 MB，請減少檔案。');
      target.files.push(r);if(target.missingFiles)target.missingFiles=target.missingFiles.filter(n=>n!==r.name);S.error=''}catch(x){S.error=x.message}}
    draw()};
  return h('div',{},h('label',{class:'f'},h('span',{},label),h('input',{type:'file',multiple:true,accept:'.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp',onchange:add})),
    target.files.length>0&&h('ul',{class:'files'},target.files.map(f=>h('li',{},f.name,btn('移除',()=>{target.files.splice(target.files.indexOf(f),1);draw()},'text del')))),
    target.missingFiles?.length>0&&h('p',{class:'hint warn'},`重新開啟網頁後，附件不會保留。請再上傳：${target.missingFiles.join('、')}`,btn('不需要了',()=>{target.missingFiles=[];save();draw()},'text')));
}
const STYLE={vertical:[['work','計算'],['digits','填空']],listen:[['mix','綜合'],['response','基本問答'],['talk','對話短文']]};
function drawPanel(){
  const c=S.config,el=document.getElementById('panel'),s=S.settings;
  const bind=(o,k)=>e=>{o[k]=e.target.value;save()};
  const tabs=h('div',{class:'tabs'},[['create','AI 出題'],['split','審考題'],['bank','題庫抽題']].map(([m,t])=>h('button',{type:'button','aria-pressed':String(S.mode===m),disabled:S.busy,onclick:()=>{S.mode=m;S.error='';save();draw()}},t)));
  const who=h('p',{class:'hint',style:'margin:0 0 14px'},`${s.grade}・${s.subject}${s.publisher?`・${s.publisher}版`:''}`,btn('更改',()=>openSettings(),'text',S.busy));
  const order=typesFor(s);
  const mat=[h('label',{class:'f'},h('span',{},'教材內容'),h('textarea',{rows:5,value:c.material,placeholder:'貼上課文或講義重點',oninput:bind(c,'material')})),uploader(c,'或上傳教材（PDF、Word、圖片）')];
  const noMat=!c.material.trim()&&!c.files.length&&h('p',{class:'hint warn',style:'margin-bottom:14px'},'沒有教材時，審題不會核對是否超出範圍。');
  const zy=hasZhuyin(s)&&h('div',{class:'two'},field('注音',select(zyMode(),[['all','全部標注音'],['hard','只標難字'],['none','不加注音']],v=>{c.zhuyin=v;save();draw()})),zyMode()!=='none'&&field('「一」「不」',select(c.sandhi===false?'base':'sandhi',[['sandhi','標變調'],['base','標本調']],v=>{c.sandhi=v==='sandhi';save();drawPaper()})));
  const zyRow=zy?[zy]:[];
  if(S.mode==='split'){
    el.replaceChildren(tabs,who,...zyRow,field('考題內容',h('textarea',{rows:9,value:S.source.text,placeholder:'貼上整份考題；有答案也可以一起貼',oninput:e=>S.source.text=e.target.value})),
      uploader(S.source,'或上傳考題（PDF、Word、圖片）'),h('details',{style:'margin:14px 0'},h('summary',{},'提供教材，核對是否超出範圍（選填）'),h('div',{style:'margin-top:10px'},mat)),btn('拆解考題',split,'main',S.busy));
    return;
  }
  const inBank=S.mode==='bank',list=inBank?(c.bankRows||=[]):c.rows,kinds=inBank?summary(bank.items).types.map(t=>t[0]):order;
  const num=(r,k,label)=>h('label',{},h('small',{},label),h('input',{type:'number',min:0,max:k==='count'?50:100,step:k==='points'?'any':1,value:r[k],'aria-label':`${tn(r.type)}${label}`,oninput:e=>{const v=Math.max(0,+e.target.value||0);r[k]=k==='points'?v:Math.min(50,Math.floor(v));sum();save()}}));
  const sumEl=h('div',{class:'sum'});
  const sum=()=>{const t=inBank?null:totalPoints(list);sumEl.replaceChildren(t==null?h('span',{class:'hint'},list.map(r=>[r,available(bank.items,{type:r.type,...bankOpts()})]).filter(([r,n])=>n<r.count).map(([r,n])=>`${tn(r.type)}只有 ${n} 題可抽`).join('、')):h('span',{},h('b',{},`總分 ${t} 分`),t!==100&&h('span',{class:'hint warn'},'　不是 100 分')),
    list.length<kinds.length?btn('＋ 新增題型',()=>{const t=kinds.find(t=>!list.some(r=>r.type===t));list.push({type:t,count:inBank?Math.min(5,available(bank.items,{type:t,...bankOpts()})||1):5,points:2,subCount:3,style:STYLE[t]?.[0][0]});save();draw()},'text',S.busy):'')};
  sum();
  const lo=listenOpts(),setL=(k,v)=>{c.listen={...lo,[k]:v};save();draw();loadClips()};
  const lis=c.rows.some(r=>r.type==='listen')&&h('div',{class:'three'},field('語速',select(lo.speed,[['slow','慢'],['normal','一般']],v=>setL('speed',v))),field('播放次數',select(String(lo.repeat),['1','2','3'],v=>setL('repeat',+v))),field('作答秒數',h('input',{type:'number',min:3,max:60,value:lo.gap,onchange:e=>setL('gap',Math.min(60,Math.max(3,+e.target.value||10)))})));
  const rows=list.map(r=>h('div',{class:'row'+(!inBank&&['group','vertical','listen'].includes(r.type)?' g':'')},h('label',{},h('small',{},'題型'),select(r.type,kinds.filter(t=>t===r.type||!list.some(x=>x.type===t)).map(t=>[t,tn(t)]),v=>{r.type=v;r.subCount||=3;r.style=STYLE[v]?.[0][0];save();draw()})),
    num(r,'count',r.type==='group'?'組數':'題數'),!inBank&&r.type==='group'&&num(r,'subCount','每組小題'),!inBank&&STYLE[r.type]&&h('label',{},h('small',{},'形式'),select(r.style||STYLE[r.type][0][0],STYLE[r.type],v=>{r.style=v;save()},r.type==='listen'?'聽力形式':'直式形式')),num(r,'points',r.type==='group'?'每小題分':'每題配分'),h('button',{type:'button','aria-label':`移除${tn(r.type)}`,onclick:()=>{list.splice(list.indexOf(r),1);save();draw()}},'×')));
  if(inBank){const m=summary(bank.items),on=bankUnits();
    el.replaceChildren(tabs,who,h('p',{class:'note hint'},'抽題、換數字、排版都不需要 API 金鑰，題庫也不會傳出這台電腦。'),
      h('span',{class:'lab'},'1. 下載範本，把題目填進去'),h('div',{class:'bar'},btn('Excel 範本',async()=>download(await excelTemplate(),'題庫範本.xlsx')),btn('Word 範本',async()=>download(await wordTemplate(),'題庫範本.docx'))),
      h('label',{class:'f'},h('span',{},'2. 上傳題庫（可一次選多個檔案）'),h('input',{type:'file',multiple:true,accept:'.xlsx,.docx',onchange:uploadBank})),
      ...(bank.issues.length?[h('details',{class:'note',open:true},h('summary',{},`有 ${bank.issues.length} 處需要修正，這些題目沒有加入`),h('ul',{},bank.issues.slice(0,30).map(x=>h('li',{},x))))]:[]),
      ...(m.total?[h('p',{class:'hint',style:'margin-bottom:14px'},`${s.grade}${s.subject}題庫共 ${m.total} 題：${m.types.map(([t,n])=>`${tn(t)} ${n}`).join('、')}`,btn('清空題庫',()=>{const old=bank.items;setBank([]);bank.issues=[];draw();toast('已清空題庫。',()=>setBank(old))},'text del')),
        h('span',{class:'lab'},'3. 選擇要抽的題目'),...(m.units.length>1?[h('details',{class:'units'},h('summary',{},on.length?`單元：${on.join('、')}`:'單元：全部'),m.units.map(u=>h('label',{class:'check'},h('input',{type:'checkbox',checked:on.includes(u),onchange:e=>{c.bankUnits=e.target.checked?[...on,u]:on.filter(x=>x!==u);save();draw();document.querySelector('.units').open=true}}),u)))]:[]),
        field('難度',select(c.bankDiff||'',[['','不限'],['易','易'],['中','中'],['難','難']],v=>{c.bankDiff=v;save();draw()})),h('div',{class:'rows'},rows),sumEl,
        h('label',{class:'check',style:'margin-bottom:14px'},h('input',{type:'checkbox',checked:c.bankShuffle!==false,onchange:e=>{c.bankShuffle=e.target.checked;save()}}),'重排選項順序'),...zyRow,
        h('div',{class:'two'},field('評量目的',select(c.purpose,PURPOSES,v=>{c.purpose=v;save();drawPaper()})),field('單元名稱（印在考卷上）',h('input',{value:c.unit,oninput:bind(c,'unit')}))),btn(S.questions.length?'重新抽一份':'開始抽題',fromBank,'main',S.busy)]:[]));return}
  el.replaceChildren(tabs,who,
    h('div',{class:'two'},field('評量目的',select(c.purpose,PURPOSES,v=>{c.purpose=v;save();drawPaper()})),field('難度',select(c.difficulty,DIFFICULTIES,v=>{c.difficulty=v;save()}))),
    field('單元名稱',h('input',{value:c.unit,placeholder:'例如：第三課 大航海時代的臺灣',oninput:bind(c,'unit')})),...mat,...(noMat?[noMat]:[]),...zyRow,
    h('span',{class:'lab'},'題型與配分'),h('div',{class:'rows'},rows),sumEl,...(lis?[lis]:[]),
    field('其他要求（選填）',h('textarea',{rows:2,style:'min-height:60px',value:c.extra,placeholder:'例如：多一點生活情境題、不要考年代',oninput:bind(c,'extra')})),btn(S.questions.length?'重新出一份':'開始出題並審題',()=>create(false),'main',S.busy));
}

const VN={pass:'通過',revise:'建議修改',redo:'建議重出',incomplete:'未完成審題',stale:'需重新審題',none:'尚未審題'};
function reviewView(q){const r=q.review,v=verdictOf(q);if(!r&&q.bankId){const m=mathProblems(q),p=[...structureProblems(q),...m.redo,...m.revise];return h('div',{class:'rev'},h('span',{class:'stamp '+(p.length?'revise':'none')},p.length?'請確認':'題庫'),p.length?h('ul',{},p.map(x=>h('li',{},x))):h('span',{class:'hint'},'格式檢查沒有發現問題，內容以題庫為準。'))}
  if(!r)return h('div',{class:'rev'},h('span',{class:'stamp none'},VN.none));
  return h('div',{class:'rev'},h('span',{class:'stamp '+v},VN[v]),h('div',{},v==='stale'&&h('p',{style:'margin:0'},'題目已修改，以下是修改前的結果。'),r.reasons.length?h('ul',{},r.reasons.map(x=>h('li',{},x))):v==='pass'?h('span',{},q.type==='vertical'?'程式計算確認無誤。':'AI 獨立作答與原答案一致，沒有發現問題。'):null,
    r.suggestion&&r.verdict!=='pass'&&h('p',{},h('b',{},'建議：'),r.suggestion),r.notes?.map(n=>h('p',{class:'hint'},n))))}
// 點字選讀音：只改注音，不影響審題結果
function zhuyin(q){const o=zyOpts();if(o.mode==='none')return()=>null;
  const change=fn=>{const qs=structuredClone(S.questions),x=qs.flatMap(p=>[p,...(p.sub||[])]).find(p=>p.id===q.id);fn(x);setQuestions(qs)};
  return edit=>({...o,nozy:q.nozy,hard:q.hard,...(!S.busy&&{
    pick:(t,r)=>change(x=>{edit(x,s=>mapText(s,(u,i)=>i===t.part?setReading(u,t.c,t.i,r):u));x.nozy=x.nozy.replaceAll(t.c,'');if(!x.hard.includes(t.c))x.hard+=t.c}),
    hide:(c,off)=>change(x=>{if(o.mode==='all')x.nozy=off?x.nozy+c:x.nozy.replaceAll(c,'');else{x.hard=off?x.hard.replaceAll(c,''):x.hard+c;if(!off)x.nozy=x.nozy.replaceAll(c,'')}})})})}
function body(q,no){
  const on=isChoice(q.type)?q.answer.split(','):[],b=!!S.busy;
  // 直接點公式修改：改完標示需重新審題
  const fix=(change)=>b?null:t=>{const qs=structuredClone(S.questions),x=qs.flatMap(p=>[p,...(p.sub||[])]).find(p=>p.id===q.id);change(x,t);if(x.review)x.review.stale=true;setQuestions(qs)};
  const z=zhuyin(q);
  const rest=()=>[q.left?.length>0&&h('div',{class:'opts'},q.left.map((x,i)=>h('div',{},`${i+1}. `,rich(x,fix((y,t)=>y.left[i]=t),z((y,f)=>y.left[i]=f(y.left[i])))))),
    q.options.length>0&&h('div',{class:'opts'},q.options.map((o,i)=>h('div',{class:on.includes(LETTERS[i])?'on':null},`(${LETTERS[i]}) `,rich(o,fix((x,t)=>x.options[i]=t),z((x,f)=>x.options[i]=f(x.options[i])))))),
    h('div',{class:'meta'},h('p',{},h('b',{},'答案：'),rich(answerText(q),fix((x,t)=>x.answer=t))),q.explanation&&h('p',{},h('b',{},'詳解：'),rich(q.explanation,fix((x,t)=>x.explanation=t))),q.rubric?.length>0&&h('p',{},h('b',{},'評分規準：'),q.rubric.flatMap((r,i)=>[i?'；':'',`${r.points} 分 `,rich(r.desc)])),
      (q.focus||q.bloom||q.difficulty)&&h('p',{class:'hint'},[q.focus&&'考查重點：'+q.focus,q.bloom&&'認知層次：'+q.bloom,q.difficulty&&'預估難度：'+q.difficulty].filter(Boolean).join('　'))),reviewView(q)];
  if(q.type==='listen'){const c=clipOf(q);return[h('div',{class:'stem'},`${no}. `,q.points?`（${q.points} 分）`:''),h('div',{class:'script'},q.script.map(l=>h('p',{},h('b',{},l.speaker==='M'?'男：':'女：'),l.text)),q.stem&&h('p',{},h('b',{},'提問：'),q.stem),
      h('div',{class:'bar'},c?[btn('▶ 播放',()=>play(c.pcm)),h('span',{class:'hint'+(c.warn?' warn':'')},clock(c.pcm.length/RATE)+(c.warn?'　長度不太合理，可能漏念或多念，請仔細聽。':'')),btn('重做音檔',()=>redoAudio(q),'text',b)]:[btn('電腦語音試聽',()=>speak(q)),h('span',{class:'hint'},'還沒有音檔')])),...rest()]}
  return[h('div',{class:'stem'},`${no}. `,rich(q.stem,fix((x,t)=>x.stem=t),z((x,f)=>x.stem=f(x.stem))),q.points?`（${q.points} 分）`:''),figureView(q.figure,q.type==='vertical'),
    ...rest()];
}
function editor(q){
  const n=plainQuestion(q),mathy=usesMath(S.settings.subject)||hasMath(JSON.stringify([q.stem,q.passage,q.options,q.answer,q.explanation,q.sub])),lines=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
  // 數理科用可插入公式的輸入框，其他科用一般輸入框
  const area=(l,value,on,rows=2)=>mathy?richInput(l,value,on):field(l,h('textarea',{rows,value,oninput:e=>on(e.target.value)}));
  const form=(x,i)=>{const t=(k,l,r=2)=>area(l,x[k],v=>x[k]=v,r);
    if(x.type==='vertical')return h('div',{},figureEditor(x.figure,f=>x.figure=f,true),field('配分',h('input',{type:'number',min:0,step:'any',value:x.points,oninput:e=>x.points=+e.target.value||0})));
    return h('div',{class:i?'sub':null},i&&h('b',{},`小題 ${i}・${tn(x.type)}`),x.script&&field('聽力稿（M 是男聲、W 是女聲，一行一句）',h('textarea',{rows:5,value:scriptText(x.script),oninput:e=>x.script=parseScript(e.target.value)})),t('stem',x.script?'最後的提問（基本問答可留空）':'題目',3),!i&&!x.script&&figureEditor(x.figure,f=>x.figure=f),
      x.left&&area('左欄（一行一個）',x.left.join('\n'),v=>x.left=lines(v),4),
      (isChoice(x.type)||x.type==='match')&&area(x.type==='match'?'右欄（一行一個）':'選項（一行一個，不用寫 A、B、C、D）',x.options.join('\n'),v=>x.options=lines(v),4),
      h('div',{class:'two'},mathy&&['fill','short'].includes(x.type)?t('answer',x.type==='fill'?'答案（多格以；分隔）':'答案'):field('答案',h('input',{value:x.answer,oninput:e=>x.answer=e.target.value}),{multi:'例如 A,C',match:'例如 1-C；2-A',fill:'多格以；分隔',tf:'○ 或 ✕'}[x.type]),field('配分',h('input',{type:'number',min:0,step:'any',value:x.points,oninput:e=>x.points=+e.target.value||0}))),
      t('explanation','詳解'),x.rubric&&field('評分規準（一行一項，例如：3 分 說明完整）',h('textarea',{rows:3,value:x.rubric.map(r=>`${r.points} 分 ${r.desc}`).join('\n'),oninput:e=>x.rubric=lines(e.target.value).map(l=>{const m=l.match(/^([\d.]+)\s*分?\s*[:：]?\s*(.*)$/);return m?{points:+m[1],desc:m[2]}:{points:0,desc:l}})})))};
  const done=()=>{n.calc='';(n.sub||[]).forEach(x=>x.calc='');const r=normalizeQuestion(carryQuestion(n,q));const pairs=r.type==='group'?r.sub.map((x,i)=>[x,q.sub[i]]):[[r,q]];
    const core=x=>JSON.stringify([x.stem,x.options,x.left,x.answer,x.explanation,x.rubric,x.figure,x.script]);
    pairs.forEach(([x,o])=>{if(x.review&&(core(x)!==core(o)||r.passage!==q.passage||r.stem!==q.stem||JSON.stringify(r.figure)!==JSON.stringify(q.figure)))x.review={...x.review,stale:true}});S.editing=null;replace(r);drawPanel();loadClips()};
  return h('div',{class:'edit'},q.type==='group'?[area('共用文章',n.passage,v=>n.passage=v,8),figureEditor(n.figure,f=>n.figure=f),n.sub.map((x,i)=>form(x,i+1))]:form(n),
    h('div',{class:'bar'},btn('儲存修改',done,'main'),btn('取消',()=>{S.editing=null;drawPaper()})));
}
function drawPaper(){
  const el=document.getElementById('paper'),qs=S.questions,b=S.busy,out=[];
  if(b)out.push(h('div',{class:'busy',role:'status'},h('span',{},b.label+'…'),btn('停止',()=>b.ctl.abort())));
  if(S.error)out.push(h('div',{class:'note err',role:'alert'},S.error,S.error.includes('金鑰')||S.error.includes('模型')?btn('開啟基本設定',()=>openSettings(),'text'):null));
  if(!qs.length){out.push(!b&&h('div',{class:'empty'},S.mode==='bank'?[h('h2',{},'用自己的題庫出考卷'),h('ol',{},h('li',{},'下載範本，把題目貼進去。'),h('li',{},'上傳後選擇單元、題型與題數。'),h('li',{},'抽題後可以修改、換題，再列印或下載 Word。')),h('p',{},'數學題可以用 {a}、{b} 代替數字，每次抽題都會換數字並重新計算答案，寫法請看範本裡的範例。')]:S.mode==='split'?[h('h2',{},'檢查手邊的考題'),h('ol',{},h('li',{},'貼上或上傳考題，先拆成一題一題。'),h('li',{},'確認拆得正確，再開始審題。'),h('li',{},'依建議修改後下載。'))]
    :[h('h2',{},'從左邊開始出一份考卷'),h('ol',{},h('li',{},'填寫範圍、題型與配分。'),h('li',{},'AI 出題後，會在看不到答案的情況下重新作答，再逐題檢查。'),h('li',{},'你確認、修改，再下載 Word。'))]));el.replaceChildren(...out.filter(Boolean));return}
  const lack=S.from==='create'&&!b?shortage(S.config.rows,qs).reduce((s,r)=>s+r.count,0):0;
  const vs=qs.map(verdictOf),pending=vs.filter(v=>['none','stale','incomplete'].includes(v)).length,bad=flatten(qs).filter(x=>['redo','revise'].includes(verdictOf(x.q))).length;
  out.push(h('div',{class:'bar'},h('span',{class:'count'},`${flatten(qs).length} 題・共 ${paperPoints(qs)} 分`),btn('下載學生卷',()=>word(false),'',b),btn('下載教師卷',()=>word(true),'',b),btn('列印學生卷',()=>print(false),'',b),btn('列印教師卷',()=>print(true),'',b)));
  const zyOn=zyMode()!=='none',todoZy=b?0:needsReadings(qs,cfg()),ask=zyOn&&!todoZy?unsure(qs,cfg()):0;
  if(zyOn&&!b){
    if(todoZy)out.push(h('div',{class:'bar'},btn('標注音',()=>work('準備標注音',annotate)),h('span',{class:'hint'},'目前依詞庫暫標，黃底是還不確定的破音字，可請 AI 依前後文判斷。')));
    else out.push(h('p',{class:'hint'+(ask?' warn':'')},ask?`還有 ${ask} 個破音字待確認（黃底），點字就能選讀音。`:'注音由詞庫與 AI 判斷，請老師看過；點字可以更改讀音。'));
    out.push(h('p',{class:'hint',style:'margin-bottom:14px'},'列印可直接用，也能存成 PDF。要用 Word 檔，電腦需先安裝',h('a',{href:FONT_URL,download:''},'注音字型'),'（約 17 MB）。'));
  }
  const lq=listening();if(lq.length&&!b){const made=lq.filter(clipOf).length,o=listenOpts(),sec=made===lq.length?track().length/RATE:0;
    out.push(h('div',{class:'note lis'},h('div',{class:'bar',style:'margin:0'},h('b',{},`聽力音檔 ${made}／${lq.length} 段`),made<lq.length?btn(made?'接著產生音檔':'產生音檔',()=>makeAudio()):[btn('下載完整音檔',()=>download(wav(track()),`${S.settings.grade}英語聽力_${title()}.wav`)),btn('▶ 播放完整音檔',()=>play(track()))],btn('停止播放',()=>{audio.pause();speechSynthesis?.cancel()},'text')),
      h('p',{class:'hint'},made<lq.length?`請先改好題目再產生。大約需要 ${lq.length-made+(clips.has(NUMBER_KEY)?0:1)} 次 Gemini 語音要求，付費方案會計費；免費額度較少，用完可改天接著做。`:`全長 ${clock(sec)}，每題播放 ${o.repeat} 次、留 ${o.gap} 秒作答${clips.get(NUMBER_KEY)?.failed||!clips.has(NUMBER_KEY)||lq.length>NUMBERS.length?'，每題以提示音開始':'，每題先念題號'}。考前請整份聽過一次。`)))}
  if(S.from==='split'&&vs.every(v=>v==='none')&&!b)out.push(h('div',{class:'note'},'請先確認題目拆得正確，特別是選項、答案與配分，再開始審題。'));
  if(!b&&(pending||lack))out.push(h('div',{class:'bar'},lack>0&&btn(`補齊缺少的 ${lack} ${'題'}`,()=>create(true)),pending>0&&btn(S.from==='bank'?'用 AI 審題（需要金鑰）':`審${pending===qs.length?'全部':'未完成的'}題目`,()=>work('準備審題',async(ai,p)=>{await reviewPending(ai,p);await annotate(ai,p)}),S.from==='bank'?'':'main')));
  if(!b&&!pending)out.push(h('p',{class:'hint'},bad?`審題完成，有 ${bad} 題需要你看一下。`:'審題完成，沒有發現問題。使用前仍請老師親自看過。'));
  out.push(h('input',{class:'title','aria-label':'試卷名稱',value:S.title,placeholder:title(),oninput:e=>{S.title=e.target.value;save()}}));
  let last;const numbers={};
  qs.forEach(q=>{if(q.type!==last){last=q.type;out.push(h('h2',{class:'sec'},tn(q.type)));numbers[last]=0}
    const next=()=>++numbers[q.type];
    if(S.editing===q.id)numbers[q.type]+=q.type==='group'?q.sub.length:1;
    out.push(h('article',{class:'q'},S.editing===q.id?editor(q):[q.type==='group'?[h('div',{class:'passage'},rich(q.passage,null,zhuyin(q)((x,f)=>x.passage=f(x.passage)))),figureView(q.figure),q.sub.map(s=>h('div',{class:'sub'},body(s,next())))]:body(q,next()),
      h('div',{class:'acts'},btn('修改',()=>{S.editing=q.id;drawPaper()},'text',b),btn('換一題',()=>redoOne(q),'text',b),btn('重新審題',()=>reviewOne(q),'text',b),btn('刪除',()=>remove(q),'text del',b))]))});
  el.replaceChildren(...out.filter(Boolean));
}
function drawToast(){const el=document.getElementById('toast'),t=S.toast;el.replaceChildren(...(t?[h('div',{class:'toast',role:'status'},t.msg,t.undo&&btn('復原',()=>{S.toast=null;t.undo();draw()},'text'))]:[]))}
function openSettings(msg){
  if(document.querySelector('dialog[open]'))return;
  const s=structuredClone(S.settings);let key=S.key,remember=S.remember;const d=h('dialog',{'aria-label':'基本設定'}),info=h('p',{class:'hint'+(msg?' bad':''),role:'status'},msg||'');
  const fetchModels=async()=>{if(!key.trim()){info.className='hint bad';info.textContent='請先貼上 API 金鑰。';return}info.className='hint';info.textContent='正在讀取…';
    try{const l=await listModels(key.trim());if(!l.length)throw Error('這組金鑰沒有可用的模型。');s.models=l;if(!l.includes(s.model))s.model=pickDefault(l);info.textContent=`金鑰可以使用，已選擇 ${s.model}。`}catch(e){info.className='hint bad';info.textContent=e.message}render()};
  const render=()=>d.replaceChildren(...[h('h2',{},'基本設定'),
    field('學校名稱（會印在考卷上）',h('input',{value:s.school,oninput:e=>s.school=e.target.value})),
    h('div',{class:'two'},field('教育階段',select(s.stage,Object.keys(STAGES),v=>{s.stage=v;s.grade=gradesFor(v)[0];if(!SUBJECTS[v].includes(s.subject))s.subject=SUBJECTS[v][0];render()})),field('年級',select(s.grade,gradesFor(s.stage),v=>s.grade=v)),
      field('科目',select(s.subject,SUBJECTS[s.stage],v=>s.subject=v)),field('教科書版本（選填）',h('input',{value:s.publisher,placeholder:'例如：康軒',oninput:e=>s.publisher=e.target.value.replace(/版$/,'')}))),
    h('label',{class:'f'},h('span',{},'Gemini API 金鑰'),h('div',{class:'inline'},h('input',{type:'password',autocomplete:'off',value:key,oninput:e=>key=e.target.value}),btn('測試並讀取模型',fetchModels))),
    h('p',{class:'hint',style:'margin:-8px 0 8px'},'只用「題庫抽題」可以不填。其他功能請到 ',h('a',{href:'https://aistudio.google.com/apikey',target:'_blank',rel:'noopener'},'Google AI Studio'),' 用 Google 帳號申請。'),
    h('label',{class:'check'},h('input',{type:'checkbox',checked:remember,onchange:e=>remember=e.target.checked}),'在這台電腦記住金鑰'),h('p',{class:'hint',style:'margin:0 0 14px'},'公用電腦請不要勾選；不勾選時，關閉瀏覽器分頁就會清除。'),
    s.models?.length>0&&field('模型',select(s.model,s.models,v=>s.model=v)),info,
    h('p',{class:'hint'},'教材與題目會傳送給 Google 處理。請勿上傳學生姓名等個資，並先了解免費方案的資料使用規則。'),
    h('div',{class:'bar',style:'margin:18px 0 0'},btn('儲存',async()=>{key=key.trim();if(key&&!s.model){await fetchModels();if(!s.model)return}if(s.grade!==S.settings.grade||s.subject!==S.settings.subject)delete S.config.zhuyin;S.settings=s;fitRows();S.key=key;S.remember=remember;store.saveKey(key,remember);save();d.close();S.error='';draw();loadBank()},'main'),btn('取消',()=>d.close()))].filter(Boolean));
  render();d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
}
function draw(){drawPanel();drawPaper();drawToast();document.querySelectorAll('header button').forEach(b=>b.disabled=!!S.busy)}
const opener=h('input',{type:'file',accept:'.json',hidden:true,onchange:e=>{const f=e.target.files[0];e.target.value='';if(f)openProject(f)}});
document.getElementById('app').append(h('header',{},h('h1',{},'出題與審題系統'),h('a',{class:'help',href:SITE+'guide.html',target:'_blank',rel:'noopener'},'使用說明'),btn('開啟專案檔',()=>opener.click()),btn('下載專案檔',()=>download(new Blob([toProject({settings:S.settings,config:S.config,questions:S.questions,title:S.title,mode:S.from})],{type:'application/json'}),`${title()}_專案檔.json`)),btn('基本設定',()=>openSettings()),opener),
  h('div',{class:'wrap'},h('section',{id:'panel',class:'panel','aria-label':'出題設定'}),h('main',{id:'paper',class:'paper'})),h('div',{id:'toast'}));
draw();loadClips();loadBank();if(!S.key&&!store.loadSettings().stage)openSettings();
