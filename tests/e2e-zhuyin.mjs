// 國小注音：自動標音、點字更改、修改保留、Word 與列印
import {createRequire} from 'node:module';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const out=process.env.OUT||'dist/check';fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch(),ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true}),p=await ctx.newPage();p.setDefaultTimeout(5000);
await p.addInitScript(()=>{window.print=()=>{window.printed=(window.printed||0)+1}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/relative paths to specify|^Array|at file:/.test(m.text())&&errs.push(m.text()));
const base={explanation:'文章裡有寫。',focus:'閱讀理解',bloom:'理解',difficulty:'易',figure:{kind:'none'}};
const R={長:'ㄓㄤˇ',和:'ㄏㄢˋ',得:'˙ㄉㄜ',行:'ㄒㄧㄥˊ',樂:'ㄌㄜˋ'};let zy=0;
const Q={single:[{...base,stem:'小樹長得很高，誰最快樂？',options:['小鳥','弟弟和妹妹','太陽','一隻小狗'],answer:'B'},{...base,stem:'「銀行」的「行」要怎麼念？',options:['ㄏㄤˊ','ㄒㄧㄥˊ','ㄏㄤˋ','ㄒㄧㄥˋ'],answer:'A'},{...base,stem:'下面哪一個詞和「快樂」的意思一樣？',options:['高興','生氣','難過','害怕'],answer:'A'}],
 group:[{passage:'星期天，爸爸帶我們去公園玩。樹上有三隻小鳥在唱歌，弟弟不要回家，他說：「我還想再玩一會兒。」',sub:[{...base,type:'single',stem:'他們去哪裡玩？',options:['公園','學校','銀行','海邊'],answer:'A'},{...base,type:'single',stem:'誰不想回家？',options:['爸爸','弟弟','小鳥','媽媽'],answer:'B'}]}]};
await ctx.route('**/generativelanguage.googleapis.com/**',async r=>{const q=r.request(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*'};if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});if(q.method()==='GET')return r.fulfill({headers:h,json:{models:[{name:'models/gemini-flash-latest',supportedGenerationMethods:['generateContent']}]}});
 const s=q.postDataJSON().generationConfig.responseSchema.properties,t=q.postDataJSON().contents[0].parts.map(x=>x.text||'').join('\n');assert.ok(!/[\u{E01E0}-\u{E01EF}]/u.test(t));
 const blocks=t.split(/〈(?=Q\d+〉)/).slice(1).map(x=>[x.match(/^Q\d+/)[0],x]),all=[...Q.single,...Q.group[0].sub],key=x=>all.find(q=>x.includes(q.stem))?.answer||'A',i=s.questions?.items.properties;
 let a;if(i?.readings){zy++;a={questions:blocks.map(([id,x])=>({id,readings:[...x.matchAll(/^(\d+)\. .*【(.)】.*：(.*)$/gm)].map(m=>({n:+m[1],reading:R[m[2]]||m[3].split('｜')[0]})),hide:x.includes('怎麼念')?['行']:[],hard:['樂']}))}}
 else a=s.answers?{answers:blocks.map(([id,x])=>({id,answer:key(x)}))}:s.reviews?{reviews:blocks.map(([id])=>({id,answerCorrect:'yes',multipleCorrect:false,outOfScope:false,sameMeaning:true,issues:[],suggestion:''}))}:{questions:i.passage?Q.group:Q.single};
 await r.fulfill({headers:h,json:{candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(a)}]}}]}})});
await p.goto(process.env.SITE||'file://'+path.resolve('dist/index.html'));
await p.getByLabel('學校名稱').fill('示範國小');await p.getByLabel('教育階段').selectOption('國小');await p.getByLabel('年級').selectOption('一年級');await p.getByLabel('科目',{exact:true}).selectOption('國語文');await p.getByLabel('Gemini API 金鑰').fill('K');await p.getByRole('button',{name:'儲存',exact:true}).click();
assert.equal(await p.getByLabel('注音',{exact:true}).inputValue(),'all');
await p.getByLabel('單元名稱').fill('公園裡');await p.getByLabel('單選題題數').fill('3');await p.getByLabel('題組組數').fill('1');await p.getByLabel('題組每組小題').fill('2');
await p.getByRole('button',{name:'開始出題並審題'}).click();await p.getByText('注音由詞庫與 AI 判斷').waitFor();assert.ok(zy>0);
const q1=p.locator('article').first(),ch=(l,c)=>l.locator('.zc',{hasText:c}).first();
const say=async l=>(await l.getAttribute('aria-label'))||'';
assert.match(await say(ch(q1,'長')),/ㄓㄤˇ/);assert.equal(await p.locator('.zc.u').count(),0);
assert.equal(await p.locator('article').nth(1).locator('.stem .zc',{hasText:'行'}).locator('.zb').count(),0,'考讀音的字不可標');
await p.screenshot({path:path.join(out,'z1-paper.png'),fullPage:true});
// 點字更改讀音，審題結果不變
await ch(q1,'長').click();await p.screenshot({path:path.join(out,'z2-pick.png')});await p.getByRole('button',{name:'ㄔㄤˊ',exact:true}).click();assert.match(await say(ch(q1,'長')),/ㄔㄤˊ/);assert.equal(await q1.locator('.stamp.pass').count(),1);
await ch(q1,'長').click();await p.getByRole('button',{name:'本題不標這個字'}).click();assert.equal(await ch(q1,'長').locator('.zb').count(),0);
await ch(q1,'長').click();await p.getByRole('button',{name:'ㄓㄤˇ',exact:true}).click();assert.match(await say(ch(q1,'長')),/ㄓㄤˇ/);
// 編輯框沒有隱藏字元；改文字後保留已選讀音
await q1.getByRole('button',{name:'修改',exact:true}).click();const box=p.getByLabel('題目',{exact:true});assert.equal(await box.inputValue(),'小樹長得很高，誰最快樂？');await box.fill('公園的小樹長得很高，誰最快樂？');await p.getByRole('button',{name:'儲存修改'}).click();assert.match(await say(ch(q1,'長')),/ㄓㄤˇ/);await p.getByRole('button',{name:'標注音',exact:true}).waitFor();
const get=async(n,f)=>{const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:n}).click()]);await d.saveAs(path.join(out,f))};await get('下載學生卷','z-student.docx');await get('下載教師卷','z-teacher.docx');
for(const[n,f]of[['列印學生卷','z-student.pdf'],['列印教師卷','z-teacher.pdf']]){await p.getByRole('button',{name:n}).click();await p.waitForFunction(()=>window.printed);await p.evaluate(()=>window.printed=0);await p.emulateMedia({media:'print'});assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#print .zc.u')].every(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')),'列印不可有黃底');await p.emulateMedia({media:null});await p.pdf({path:path.join(out,f),preferCSSPageSize:true})}
// 只標難字、不加注音、重新整理後保留
await p.getByLabel('注音',{exact:true}).selectOption('hard');const n=await p.locator('#paper .zb').count();assert.ok(n>0&&n<8,'難字 '+n);
await p.reload();assert.equal(await p.locator('#paper .zb').count(),n);await p.getByLabel('注音',{exact:true}).selectOption('none');assert.equal(await p.locator('#paper .zb').count(),0);
await p.setViewportSize({width:390,height:844});await p.getByLabel('注音',{exact:true}).selectOption('all');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(errs,[]);console.log('zhuyin e2e ok');await b.close();
