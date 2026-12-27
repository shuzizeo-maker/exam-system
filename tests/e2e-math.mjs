// 數學與自然：公式、直式、圖形、編輯與 Word
import {createRequire} from 'node:module';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const out=process.env.OUT||'dist/check';fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch(),ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true}),p=await ctx.newPage();p.setDefaultTimeout(5000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/relative paths to specify|^Array|at file:/.test(m.text())&&errs.push(m.text()));
const base={explanation:'$\\frac{3}{4}+1\\frac{2}{5}=\\frac{43}{20}$',focus:'異分母分數',bloom:'應用',difficulty:'中',calc:''},ans={};
const Q={
 single:[{...base,stem:'計算 $\\frac{3}{4}+1\\frac{2}{5}$ 的值。',options:['$2\\frac{3}{20}$','$1\\frac{5}{9}$','$2\\frac{1}{20}$','$1\\frac{3}{20}$'],answer:'A',figure:{kind:'none'}},
  {...base,stem:'右圖是各班回收的寶特瓶數量，哪一班最多？',options:['甲班','乙班','丙班','丁班'],answer:'B',figure:{kind:'bar',title:'各班回收數量',categories:['甲班','乙班','丙班','丁班'],values:[30,45,20,35],yLabel:'個',xLabel:'班級'}},
  {...base,stem:'數線上的點「甲」代表哪一個數？',options:['$\\frac{3}{4}$','$\\frac{3}{5}$','$1\\frac{1}{4}$','$\\frac{1}{3}$'],answer:'A',figure:{kind:'numberline',min:0,max:2,step:.25,marks:[{x:.75,label:'甲'}]}}],
 short:[{...base,explanation:'$6\\times 4\\div 2=12$',stem:'求直角三角形 ABC 的面積是多少平方公分？',answer:'12 平方公分',calc:'6*4/2',rubric:[{points:5,desc:'列式與答案正確'}],figure:{kind:'geometry',points:[{name:'A',x:0,y:4},{name:'B',x:0,y:0},{name:'C',x:6,y:0}],segments:['AB','BC','CA'],lengths:[{segment:'AB',text:'4 公分'},{segment:'BC',text:'6 公分'}],angles:[{name:'ABC',text:'90°'}]}},
  {...base,stem:'圖中 ∠B 是幾度？',answer:'60 度',figure:{kind:'geometry',points:[{name:'A',x:0,y:4},{name:'B',x:0,y:0},{name:'C',x:6,y:0}],segments:['AB','BC','CA'],angles:[{name:'ABC',text:'60°'}]}}],
 vertical:[{a:936,b:4,op:'÷'},{a:47,b:36,op:'×'},{a:3.6,b:2.4,op:'×',places:0},{a:7.5,b:0.25,op:'÷',places:0}]};
await ctx.route('**/generativelanguage.googleapis.com/**',async r=>{const q=r.request(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(q.method()==='GET')return r.fulfill({headers:h,json:{models:[{name:'models/gemini-flash-latest',supportedGenerationMethods:['generateContent']}]}});
 const s=q.postDataJSON().generationConfig.responseSchema.properties,t=q.postDataJSON().contents[0].parts.map(x=>x.text||'').join('\n'),ids=[...new Set([...t.matchAll(/〈(Q\d+)〉/g)].map(m=>m[1]))];
 const key=id=>{const k=t.split(`〈${id}〉`)[1].split('〈Q')[0];return[...Q.single,...Q.short].find(x=>k.includes(x.stem.slice(0,8)))?.answer||'A'};
 const i=s.questions?.items.properties;const a=s.answers?{answers:ids.map(id=>({id,answer:key(id)}))}:s.reviews?{reviews:ids.map(id=>({id,answerCorrect:'yes',multipleCorrect:false,outOfScope:false,sameMeaning:true,issues:[],suggestion:''}))}:{questions:i.a?Q.vertical:i.options?Q.single:Q.short};
 await r.fulfill({headers:h,json:{candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(a)}]}}]}})});
await p.goto(process.env.SITE||'file://'+path.resolve('dist/index.html'));
await p.getByLabel('學校名稱').fill('示範國小');await p.getByLabel('教育階段').selectOption('國小');await p.getByLabel('年級').selectOption('四年級');await p.getByLabel('科目',{exact:true}).selectOption('數學');await p.getByLabel('Gemini API 金鑰').fill('K');await p.getByRole('button',{name:'儲存',exact:true}).click();
await p.getByLabel('單元名稱').fill('分數與除法');await p.getByLabel('單選題題數').fill('3');await p.getByRole('button',{name:'移除題組'}).click();
await p.getByRole('button',{name:'＋ 新增題型'}).click();await p.getByLabel('題型').nth(1).selectOption('vertical');await p.getByLabel('直式題題數').fill('4');await p.getByLabel('直式形式').selectOption('digits');
await p.getByRole('button',{name:'＋ 新增題型'}).click();await p.getByLabel('題型').nth(2).selectOption('short');await p.getByLabel('計算與應用題題數').fill('2');
await p.getByRole('button',{name:'開始出題並審題'}).click();await p.getByText('審題完成').waitFor();
assert.equal(await p.locator('article').count(),9);assert.equal(await p.locator('.fig svg').count(),4);assert.equal(await p.locator('.vt').count(),4);
assert.equal(await p.locator('.stamp.revise').count(),1,'角度標錯的那題要被挑出來');assert.ok(await p.locator('.paper').innerText().then(t=>!t.includes('$')&&!t.includes('\\frac')),'老師不應看到 LaTeX');
await p.screenshot({path:path.join(out,'m1-paper.png'),fullPage:true});
const get=async(n,f)=>{const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:n}).click()]);await d.saveAs(path.join(out,f))};await get('下載學生卷','m-student.docx');await get('下載教師卷','m-teacher.docx');
// 點公式直接修改
const q1=p.locator('article').first();await q1.locator('.stem .fx').click();await p.locator('dialog math-field').waitFor();await p.waitForTimeout(150);await p.getByRole('button',{name:'完整鍵盤'}).click();await p.waitForTimeout(400);await p.screenshot({path:path.join(out,'m2-formula.png')});
await p.getByText('貼上 LaTeX').click();await p.getByLabel('LaTeX',{exact:true}).fill('$\\frac{1}{2}+\\frac{1}{4}$');await p.getByRole('button',{name:'完成'}).click();await q1.getByText('需重新審題').waitFor();assert.match(await q1.locator('.stem').innerHTML(),/<mn>1<\/mn>\s*<mn>2<\/mn>/);
// 程式驗算會抓到答案已不對
await q1.getByRole('button',{name:'重新審題'}).click();await q1.getByText('程式重算為 0.75').waitFor();
// 完整編輯：打字、換行、插入公式
await q1.getByRole('button',{name:'修改',exact:true}).click();const box=p.getByRole('textbox',{name:'題目',exact:true});await box.click();await p.keyboard.press('Control+End');await p.keyboard.type('請化成小數');await p.keyboard.press('Enter');await p.keyboard.type('第二行');
await p.getByRole('button',{name:'＋ 插入公式'}).first().click();await p.getByText('貼上 LaTeX').click();await p.getByLabel('LaTeX',{exact:true}).fill('\\sqrt{9}');await p.getByRole('button',{name:'完成'}).click();
assert.match(await p.locator('article').nth(1).locator('.stem').innerText(),/^2\./);await p.getByLabel('圖表種類').selectOption('geometry');await p.locator('.fe svg').waitFor();await p.getByLabel('長度標示').fill('AB 3 公分');await p.screenshot({path:path.join(out,'m3-edit.png'),fullPage:true});await p.getByRole('button',{name:'儲存修改'}).click();
const st=await q1.locator('.stem').innerText();assert.match(st,/請化成小數\n第二行/);assert.match(await q1.locator('.stem').innerHTML(),/<msqrt>/);assert.ok((await q1.locator('.fig').innerHTML()).includes('3 公分'));
// 上傳圖片
await q1.getByRole('button',{name:'修改',exact:true}).click();await p.getByLabel('圖表種類').selectOption('image');await p.getByLabel('上傳圖片',{exact:true}).setInputFiles(path.join(out,'m2-formula.png'));await p.locator('.fe img').waitFor();await p.getByRole('button',{name:'儲存修改'}).click();assert.equal(await q1.locator('img').count(),1);
await p.reload();assert.equal(await p.locator('article').first().locator('img').count(),1);await get('下載學生卷','m-image.docx');
await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(errs,[]);console.log('math e2e ok');await b.close();
