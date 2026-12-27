// 以真實瀏覽器走完整流程；Gemini 由此處模擬
import {createRequire} from 'node:module';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const out=process.env.OUT||'dist/check';fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch(),ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true}),p=await ctx.newPage();
p.setDefaultTimeout(5000);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/status of|relative paths to specify|^Array|at file:/.test(m.text())&&errs.push(m.text()));
let n=0,failTF=true,slow=false;const calls=[];
const bank=[['一六二四年，荷蘭人在臺灣的哪個地方建立主要據點？',['大員','雞籠','滬尾','諸羅'],'A'],['下列何者是荷蘭人在臺灣發展貿易的主要原因？',['開採金礦作為軍費','作為東亞貿易的轉運站','建立農業移民社會並推廣稻作與茶葉','躲避明朝軍隊'],'B'],['荷蘭人與原住民族交易的主要商品是什麼？',['鹿皮','茶葉','樟腦','香蕉'],'A']];
const mk=([stem,options,answer])=>({stem,options,answer,explanation:'教材提到荷蘭人以此地作為貿易據點。',focus:'荷治時期的貿易',bloom:'理解',difficulty:'中'});
await ctx.route('**/generativelanguage.googleapis.com/**',async r=>{const q=r.request();const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
  if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  if(q.method()==='GET')return r.fulfill({headers:cors,json:{models:['gemini-flash-latest','gemini-pro-latest'].map(x=>({name:'models/'+x,supportedGenerationMethods:['generateContent']}))}});
  const d=q.postDataJSON(),s=d.generationConfig.responseSchema.properties,t=d.contents[0].parts.map(x=>x.text||'').join('\n');calls.push(t);
  if(slow)await new Promise(f=>setTimeout(f,4000));
  const ids=[...new Set([...t.matchAll(/〈(Q\d+)〉/g)].map(m=>m[1]))];let a;
  if(s.answers)a={answers:ids.map(id=>{const k=t.split(`〈${id}〉`)[1].split('〈Q')[0];const hit=bank.find(x=>k.includes(x[0]));return{id,answer:hit?(hit===bank[2]?'A,C':hit[2]):/是非/.test(k)?'○':/簡答/.test(k)?'為了貿易':'A'}})};
  else if(s.reviews)a={reviews:ids.map(id=>{const two=t.split(`〈${id}〉`)[1].split('〈Q')[0].includes(bank[2][0]);const lng=t.split(`〈${id}〉`)[1].split('〈Q')[0].includes(bank[1][0]);return{id,answerCorrect:'yes',multipleCorrect:two,outOfScope:false,sameMeaning:true,issues:lng?[{category:'選項',message:'(C) 明顯比其他選項長，容易引起注意。'}]:[],suggestion:lng?'把 (C) 縮短為「建立農業移民社會」。':two?'題幹加上「荷治時期輸往日本」。':''}})};
  else if(s.questions.items.properties.passage&&s.questions.items.properties.type)a={questions:[{type:'single',stem:'1+1=?',options:['1','2'],answer:'',points:5}]};
  else if(s.questions.items.properties.sub)a={questions:Array.from({length:+(t.match(/請出 (\d+)/)[1])},()=>({passage:'【改寫】熱蘭遮城的商人在日誌中寫道：今日有三艘船自日本抵達，載來白銀；另有兩艘滿載鹿皮與糖，準備出航。',sub:[{type:'single',...mk(['根據日誌，由臺灣輸出的商品是什麼？',['白銀','鹿皮與糖','絲綢','香料'],'B'])},{type:'short',stem:'從日誌可看出臺灣在貿易上扮演什麼角色？',answer:'貿易轉運站',explanation:'商品在此進出。',focus:'史料判讀',bloom:'分析',difficulty:'難',rubric:[{points:5,desc:'說明轉運角色並舉例'},{points:2,desc:'只舉出商品'}]}]}))};
  else if(!s.questions.items.properties.options){if(failTF){failTF=false;return r.fulfill({status:429,headers:cors,json:{error:{message:'quota'}}})}a={questions:[{stem:'荷蘭人曾在大員建立熱蘭遮城。',answer:'○',explanation:'城堡位於大員。',focus:'地點',bloom:'記憶',difficulty:'易'}]}}
  else{const c=+t.match(/請出 (\d+)/)[1];a={questions:Array.from({length:c},()=>mk(bank[n++%3]))}}
  await r.fulfill({headers:cors,json:{candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(a)}]}}]}}).catch(()=>{});
});
const shot=x=>p.screenshot({path:path.join(out,x+'.png'),fullPage:true});
await p.goto('file://'+path.resolve('dist/index.html'));
await p.getByLabel('學校名稱').fill('示範國中');await p.getByLabel('科目',{exact:true}).selectOption('社會');await p.getByLabel('Gemini API 金鑰').fill('TESTKEY123');
await p.getByRole('button',{name:'測試並讀取模型'}).click();await p.getByText('已選擇 gemini-flash-latest').waitFor();await shot('1-settings');await p.getByRole('button',{name:'儲存',exact:true}).click();
await p.getByLabel('單元名稱').fill('大航海時代的臺灣');await p.getByLabel('教材內容').fill('荷蘭人於 1624 年在大員建立熱蘭遮城，作為貿易轉運站，輸出鹿皮與糖。');
await p.getByLabel('單選題題數').fill('3');await p.getByLabel('題組組數').fill('1');await p.getByLabel('題組每組小題').fill('2');
await p.getByRole('button',{name:'＋ 新增題型'}).click();await p.getByLabel('是非題題數').fill('1');
// 是非題第一次遇到額度用完：前面的題目要保留
await p.getByRole('button',{name:'開始出題並審題'}).click();await p.getByText('已達到用量或額度上限').waitFor();
assert.equal(await p.locator('article').count(),4);await shot('2-partial');
await p.getByRole('button',{name:/補齊缺少的 1/}).click();await p.getByText('審題完成').waitFor();
assert.equal(await p.locator('article').count(),5);assert.ok(await p.locator('.stamp.redo').count()===1&&await p.locator('.stamp.pass').count()>=2);await shot('3-reviewed');
const get=async(name,f)=>{const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name}).click()]);await d.saveAs(path.join(out,f));return d.suggestedFilename()};
console.log(await get('下載學生卷','student.docx'),await get('下載教師卷','teacher.docx'));
await get('下載專案檔','project.json');assert.ok(!fs.readFileSync(path.join(out,'project.json'),'utf8').includes('TESTKEY'));
// 修改後審題結果過期
const second=p.locator('article').nth(1);await second.getByRole('button',{name:'修改'}).click();await p.getByLabel('選項（一行一個').fill('開採金礦\n貿易轉運站\n建立移民社會\n躲避軍隊');await shot('4-edit');await p.getByRole('button',{name:'儲存修改'}).click();await second.getByText('需重新審題').waitFor();
// 刪除與復原
await second.getByRole('button',{name:'刪除'}).click();assert.equal(await p.locator('article').count(),4);await p.getByRole('button',{name:'復原'}).click();assert.equal(await p.locator('article').count(),5);
await p.locator('article').nth(2).getByRole('button',{name:'換一題'}).click();await p.getByText('已換成新題目').waitFor();await p.locator('.busy').waitFor({state:'detached'});assert.equal(await p.locator('article').count(),5);
// 重新整理後草稿還在，金鑰在同一分頁仍可用但不在 localStorage
await p.reload();assert.equal(await p.locator('article').count(),5);assert.ok(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes('TESTKEY'));
// 停止後仍保留
slow=true;await p.locator('article').first().getByRole('button',{name:'重新審題'}).click();await p.getByRole('button',{name:'停止'}).click();await p.getByText('已停止').waitFor();slow=false;assert.equal(await p.locator('article').count(),5);
// 重新出一份：立刻復原
await p.getByRole('button',{name:'重新出一份'}).click();await p.locator('.busy').waitFor({state:'detached'});await p.getByRole('button',{name:'復原'}).click();await p.waitForTimeout(100);assert.ok((await p.locator('article').nth(1).innerText()).includes('躲避軍隊'),'復原舊卷');
// 審現成考題
await p.getByRole('button',{name:'審現成考題'}).click();await p.getByLabel('考題內容').fill('1. 1+1=? (1)1 (2)2');await p.getByRole('button',{name:'拆解考題'}).click();await p.getByText('請先確認題目拆得正確').waitFor();await p.getByRole('button',{name:'審全部題目'}).click();await p.getByText('原題沒有附答案').waitFor();await shot('5-split');
// 開啟專案檔
await p.locator('input[accept=".json"]').setInputFiles(path.join(out,'project.json'));await p.getByText('已開啟專案檔').waitFor();assert.equal(await p.locator('article').count(),5);
await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'手機不可橫向捲動');await shot('6-mobile');
assert.deepEqual(errs,[]);console.log('e2e ok',calls.length,'AI calls');await b.close();
