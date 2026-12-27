import test from 'node:test';import assert from 'node:assert/strict';import JSZip from 'jszip';
import {makeWord} from '../src/word.js';import {normalizeQuestion} from '../src/model.js';
import {toProject,fromProject,createStore} from '../src/storage.js';import {readFile} from '../src/files.js';
const text=async b=>(await (await JSZip.loadAsync(b)).file('word/document.xml').async('string')).replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const qs=[{type:'single',stem:'荷蘭人在哪裡 <築城> & 貿易？',options:['大員','雞籠','滬尾','諸羅'],answer:'A',explanation:'祕密詳解',focus:'祕密重點',points:5},
{type:'short',stem:'說明原因',answer:'祕密答案',points:10,rubric:[{points:10,desc:'祕密規準'}]},
{type:'match',stem:'配對',left:['荷蘭','西班牙'],options:['大員','雞籠'],answer:'1-A；2-B',points:4},
{type:'group',passage:'閱讀文章',sub:[{type:'single',stem:'小題一',options:['一','二'],answer:'B',points:3}]}].map(q=>normalizeQuestion(q));
const meta={school:'測試國中',title:'第一次段考',stage:'國中',grade:'七年級',subject:'社會'};
test('學生卷有題目、卷頭與配分，沒有答案',async()=>{const t=await text(await makeWord({questions:qs,meta,teacher:false,type:'nodebuffer'}));for(const s of['測試國中','第一次段考','<築城> &','(A)','閱讀文章','姓名','共 22 分'])assert.ok(t.includes(s),s);assert.ok(!t.includes('祕密'));assert.ok(!t.includes('答案'));assert.ok(!t.includes('1-A'))});
test('教師卷有答案、詳解、規準',async()=>{const t=await text(await makeWord({questions:qs,meta,teacher:true,type:'nodebuffer'}));for(const s of['祕密詳解','祕密答案','祕密規準','祕密重點','1-A'])assert.ok(t.includes(s),s)});
test('同題型配分不同時逐題標示',async()=>{const t=await text(await makeWord({questions:[{...qs[0],points:2},{...qs[0],points:3}],meta,teacher:false,type:'nodebuffer'}));assert.ok(t.includes('（2 分）')&&t.includes('（3 分）'))});
const mem=()=>{const m=new Map;return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),m}};
test('專案檔不含金鑰與附件內容，且能還原',()=>{const s=toProject({key:'SECRET',settings:{school:'校',key:'SECRET'},config:{unit:'u',files:[{name:'a.pdf',part:{inlineData:{data:'BIG'}}}]},questions:qs});assert.ok(!s.includes('SECRET')&&!s.includes('BIG'));const p=fromProject(s);assert.equal(p.questions.length,4);assert.equal(p.config.unit,'u');assert.deepEqual(p.config.missingFiles,['a.pdf'])});
test('開錯檔案時說明',()=>{assert.throws(()=>fromProject('{}'),/專案檔/);assert.throws(()=>fromProject('xx'),/專案檔/)});
test('不記住金鑰時只放在暫時空間',()=>{const l=mem(),s=mem(),st=createStore(l,s);st.saveKey('K',true);assert.equal(st.loadKey().key,'K');st.saveKey('K',false);assert.ok(![...l.m.values()].join().includes('K'));assert.deepEqual(st.loadKey(),{key:'K',remember:false})});
test('空間不足時回報而不中斷',()=>{const l=mem();l.setItem=()=>{throw Error('quota')};assert.equal(createStore(l,mem()).saveDraft({}),false)});
test('讀取 Word 文字',async()=>{const b=await makeWord({questions:qs,meta,teacher:false,type:'nodebuffer'});const r=await readFile(new File([b],'a.docx'));assert.ok(r.part.text.includes('荷蘭人在哪裡 <築城> & 貿易'))});
test('舊版 doc 與過大檔案會說明',async()=>{await assert.rejects(readFile(new File(['x'],'a.doc')),/docx/);await assert.rejects(readFile(new File([new Uint8Array(15*1024*1024+1)],'a.pdf')),/15/)});
test('PDF 轉成附件',async()=>{const r=await readFile(new File(['abc'],'a.pdf'));assert.deepEqual(r.part,{inlineData:{mimeType:'application/pdf',data:'YWJj'}})});
test('簡答題的作答線不會被合併成一條',async()=>{const x=await (await JSZip.loadAsync(await makeWord({questions:[qs[1]],meta,teacher:false,type:'nodebuffer'}))).file('word/document.xml').async('string');assert.equal((x.match(/<w:between /g)||[]).length,4)});
