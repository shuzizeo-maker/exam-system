// 產生使用說明的截圖：npm run build && node tools/guide-shots.mjs（使用示範題目，不連線到 AI）
import {createRequire} from 'node:module';import path from 'node:path';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const b=await pw.chromium.launch(),shot=async(l,n)=>l.screenshot({path:`guide/${n}.png`});
const ok={verdict:'pass',reasons:[],suggestion:'',blind:'A',notes:[]};
const open=async(settings,config,questions)=>{const p=await(await b.newContext({viewport:{width:1240,height:900},deviceScaleFactor:2,locale:'zh-TW'})).newPage();p.setDefaultTimeout(5000);
  await p.addInitScript(([s,d])=>{if(s){localStorage.setItem('exam-key','demo');localStorage.setItem('exam-settings',JSON.stringify(s));localStorage.setItem('exam-draft',JSON.stringify(d))}},[settings&&{school:'示範國小',publisher:'',model:'gemini-flash-latest',models:['gemini-flash-latest'],...settings},{config:{purpose:'小考',difficulty:'適中',extra:'',files:[],missingFiles:[],material:'',...config},questions,title:'',mode:'create',from:'create'}]);
  await p.goto('file://'+path.resolve('dist/index.html'));await p.waitForTimeout(300);return p};
let p=await open(null,{},[]);await shot(p.locator('dialog'),'1-settings');
const base={type:'single',points:5,explanation:'課文提到荷蘭人在大員建立貿易據點。',focus:'荷蘭時期的貿易',bloom:'理解',difficulty:'中'};
p=await open({stage:'國中',grade:'七年級',subject:'社會',school:'示範國中'},{unit:'大航海時代的臺灣',material:'十七世紀，荷蘭人在大員建立貿易據點……',rows:[{type:'single',count:10,points:5},{type:'group',count:2,subCount:5,points:5}]},[
 {...base,id:'a',stem:'荷蘭人到臺灣後，主要以哪裡作為貿易據點？',options:['大員','雞籠','滬尾','打狗'],answer:'A',review:ok},
 {...base,id:'b',stem:'下列何者是荷蘭人來臺灣的原因？',options:['發展貿易','傳播宗教','躲避戰亂','尋找煤礦'],answer:'A',review:{...ok,verdict:'revise',reasons:['選項：荷蘭人也曾在臺灣傳教，選項 B 可能引起爭議。'],suggestion:'題幹改為「最主要的原因」。'}}]);
await shot(p.locator('#panel'),'2-panel');await p.locator('.bar').first().scrollIntoViewIfNeeded();await shot(p.locator('article').nth(1),'3-review');await shot(p.locator('.bar').first(),'4-output');
const v=await open({stage:'國小',grade:'三年級',subject:'數學'},{unit:'分數',rows:[{type:'single',count:1,points:5},{type:'vertical',count:2,points:5,style:'digits'}]},[
 {...base,id:'a',stem:'數線上的點「甲」代表哪一個分數？',options:['$\\frac{3}{4}$','$\\frac{1}{4}$','$\\frac{2}{3}$','$\\frac{4}{5}$'],answer:'A',explanation:'把 0 到 1 平分成 4 份，甲在第 3 份。',focus:'分數與數線',figure:{kind:'numberline',min:0,max:2,step:.25,marks:[{x:.75,label:'甲'}]},review:ok}]);
await v.getByLabel('注音',{exact:true}).selectOption('none');await shot(v.locator('article').first(),'5-math');
p=await open({stage:'國小',grade:'五年級',subject:'數學'},{unit:'小數',rows:[{type:'vertical',count:1,points:5}]},[{type:'vertical',id:'v',points:5,answer:'1.75',stem:'用直式計算：7 ÷ 4（除到沒有餘數）',options:[],explanation:'7 ÷ 4 = 1.75',figure:{kind:'vertical',a:7,b:4,op:'÷',places:2,style:'work',hide:[]},review:ok}]);await shot(p.locator('article').first(),'9-vertical');
p=await open({stage:'國小',grade:'一年級',subject:'國語文'},{unit:'小樹',rows:[{type:'single',count:1,points:5}]},[{...base,id:'a',stem:'小樹長高了，誰最快樂？',options:['小鳥','小狗','太陽','白雲'],answer:'A',explanation:'小鳥可以在樹上唱歌。',focus:'閱讀理解',review:ok}]);
await p.locator('.zc',{hasText:'長'}).first().click();await p.waitForTimeout(200);const d=await p.locator('.zd').boundingBox(),q=await p.locator('article .stem').first().boundingBox();
await p.evaluate(y=>{const e=document.querySelector('.zd');e.style.position='absolute';e.style.margin='0';e.style.left='560px';e.style.top=y+'px'},q.y+q.height+16);
await p.screenshot({path:'guide/6-zhuyin.png',clip:{x:q.x-20,y:q.y-12,width:700,height:q.height+d.height+44}});
p=await open({stage:'國中',grade:'七年級',subject:'英語',school:'示範國中'},{unit:'Unit 3',rows:[{type:'listen',count:1,points:5}]},[{...base,type:'listen',id:'a',script:[{speaker:'M',text:'Mom, where is my school bag?'},{speaker:'W',text:'It is on the chair, next to the door.'}],stem:'Where is the school bag?',options:['On the chair.','Under the desk.','In the car.'],answer:'A',explanation:'女士說書包在椅子上。',focus:'聽懂地點',review:ok}]);
const n=await p.locator('.lis').boundingBox(),a=await p.locator('article .opts').boundingBox();await p.screenshot({path:'guide/7-listen.png',clip:{x:n.x-10,y:n.y-10,width:n.width+20,height:a.y+a.height-n.y+20}});
p=await open({stage:'國小',grade:'五年級',subject:'數學'},{unit:'總複習',rows:[]},[]);await p.getByRole('button',{name:'題庫抽題'}).click();
const {makeXlsx}=await import('../src/bank.js'),H=['題型','題目','選項A','選項B','選項C','答案','單元','變數'];await p.getByLabel(/上傳題庫/).setInputFiles({name:'題庫.xlsx',mimeType:'application/octet-stream',buffer:await makeXlsx([{name:'題庫',rows:[H,...Array.from({length:12},(_,i)=>['單選題',`第 ${i+1} 題：{a}-{b}=？`,'{a-b}','{a+b}','{a-b+10}','A',i<6?'減法':'混合計算','a=200~500；b=50~150']),['直式題','{a} × {b}','','','','','小數乘法','a=1.1~9.9；b=1.1~3.9']]}],'nodebuffer')});
await p.getByText('題庫共').waitFor();await shot(p.locator('#panel'),'8-bank');
await b.close();
