// 英語聽力：出題、音檔、額度用完後續做、保存、修改、輸出
import {createRequire} from 'node:module';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const out=process.env.OUT||'dist/check';fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}),ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true}),p=await ctx.newPage();p.setDefaultTimeout(6000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/relative paths to specify|^Array|at file:|status of 429/.test(m.text())&&errs.push(m.text()));
const R=24000,tone=s=>Buffer.from(Int16Array.from({length:s*R},(_,i)=>8000*Math.sin(i/7)).buffer),quiet=s=>Buffer.alloc(s*R*2);
const base={explanation:'女生說書包在椅子上。',focus:'聽懂地點',bloom:'理解',difficulty:'易'};
const Q=[{...base,script:[{speaker:'M',text:'Mom, where is my school bag?'},{speaker:'W',text:'It is on the chair, next to the door.'}],stem:'Where is the school bag?',options:['On the chair.','Under the desk.','In the car.'],answer:'A'},
 {...base,script:[{speaker:'W',text:'How do you go to school every day?'}],stem:'',options:['By bus.','At seven.','With pleasure.'],answer:'A'},
 {...base,script:[{speaker:'W',text:'Good morning, students. The library will close at four this afternoon.'}],stem:'When will the library close?',options:['At two.','At three.','At four.'],answer:'C'}];
let speech=0,limit=2;
await ctx.route('**/generativelanguage.googleapis.com/**',async r=>{const q=r.request(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});
 if(q.method()==='GET')return r.fulfill({headers:h,json:{models:['gemini-flash-latest','gemini-2.5-flash-preview-tts'].map(n=>({name:'models/'+n,supportedGenerationMethods:['generateContent']}))}});
 const d=q.postDataJSON(),t=d.contents[0].parts.map(x=>x.text||'').join('\n');
 if(d.generationConfig.responseModalities){assert.match(q.url(),/tts/);if(speech>=limit)return r.fulfill({status:429,headers:h,json:{error:{details:[{violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}]}}});speech++;
  const pcm=t.includes('Number one')?Buffer.concat(Array.from({length:20},()=>[tone(.7),quiet(1)]).flat()):Buffer.concat([quiet(.5),tone(t.split(/\s+/).length>45?6:5),quiet(.5)]);
  return r.fulfill({headers:h,json:{candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;codec=pcm;rate=24000',data:pcm.toString('base64')}}]}}]}})}
 const s=d.generationConfig.responseSchema.properties,bl=t.split(/〈(?=Q\d+〉)/).slice(1).map(x=>[x.match(/^Q\d+/)[0],x]);
 const a=s.answers?{answers:bl.map(([id,x])=>({id,answer:Q.find(q=>x.includes(q.script[0].text)).answer}))}:s.reviews?{reviews:bl.map(([id])=>({id,answerCorrect:'yes',multipleCorrect:false,outOfScope:false,sameMeaning:true,issues:[],suggestion:''}))}:{questions:Q};
 await r.fulfill({headers:h,json:{candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(a)}]}}]}})});
await p.goto(process.env.SITE||'file://'+path.resolve('dist/index.html'));
await p.getByLabel('學校名稱').fill('示範國中');await p.getByLabel('科目',{exact:true}).selectOption('英語');await p.getByLabel('Gemini API 金鑰').fill('K');await p.getByRole('button',{name:'儲存',exact:true}).click();
await p.getByLabel('單元名稱').fill('Unit 3');await p.getByRole('button',{name:'移除題組'}).click();await p.getByLabel('題型').first().selectOption('listen');await p.getByLabel('聽力題題數').fill('3');assert.equal(await p.getByLabel('播放次數').inputValue(),'2');
await p.getByRole('button',{name:'開始出題並審題'}).click();await p.getByText('審題完成').waitFor();assert.equal(await p.locator('.stamp.pass').count(),3);assert.equal(speech,0,'沒有按下前不可用語音額度');
// 每日額度用完：保留已完成的，之後接著做
await p.getByRole('button',{name:'產生音檔',exact:true}).click();await p.getByText('今天的語音額度用完了').waitFor();await p.getByText('聽力音檔 2／3 段').waitFor();
await p.reload();await p.getByText('聽力音檔 2／3 段').waitFor();limit=99;await p.getByRole('button',{name:'接著產生音檔'}).click();await p.getByText('每題先念題號').waitFor();assert.equal(speech,4);
await p.screenshot({path:path.join(out,'l1-paper.png'),fullPage:true});
await p.locator('article').first().getByRole('button',{name:'▶ 播放'}).click();
const get=async(n,f)=>{const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:n}).click()]);await d.saveAs(path.join(out,f))};
await get('下載完整音檔','listen.wav');const sec=(fs.statSync(path.join(out,'listen.wav')).size-44)/R/2;assert.ok(sec>60&&sec<95,'長度 '+sec);
await get('下載學生卷','l-student.docx');await get('下載教師卷','l-teacher.docx');
await p.evaluate(()=>window.print=()=>{});await p.getByRole('button',{name:'列印學生卷'}).click();const st=await p.evaluate(()=>document.getElementById('print').textContent);assert.ok(!st.includes('school bag')&&st.includes('Under the desk.')&&st.includes('每題播放 2 次'));await p.pdf({path:path.join(out,'l-student.pdf'),preferCSSPageSize:true});
// 改選項不必重做；改聽力稿只重做那一題
const q1=p.locator('article').first();await q1.getByRole('button',{name:'修改',exact:true}).click();await p.getByLabel(/^選項/).fill('On the chair.\nUnder the bed.\nIn the car.');await p.getByRole('button',{name:'儲存修改'}).click();await p.getByText('聽力音檔 3／3 段').waitFor();
await q1.getByRole('button',{name:'修改',exact:true}).click();await p.getByLabel(/^聽力稿/).fill('M: Dad, where is my school bag?\nW: It is on the big chair.');await p.getByRole('button',{name:'儲存修改'}).click();await p.getByText('聽力音檔 2／3 段').waitFor();await q1.getByText('需重新審題').waitFor();
await p.getByRole('button',{name:'接著產生音檔'}).click();await p.getByText('聽力音檔 3／3 段').waitFor();assert.equal(speech,5);
await q1.getByRole('button',{name:'重做音檔'}).click();for(let i=0;i<40&&speech<6;i++)await p.waitForTimeout(50);await p.getByText('聽力音檔 3／3 段').waitFor();assert.equal(speech,6);
await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(errs,[]);console.log('listen e2e ok');await b.close();
