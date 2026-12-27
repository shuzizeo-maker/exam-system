// 題庫抽題：沒有金鑰、不連線，從上傳到輸出
import {createRequire} from 'node:module';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {makeXlsx} from '../src/bank.js';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire('/opt/')('playwright')}
const out=process.env.OUT||'dist/check';fs.mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch(),ctx=await b.newContext({viewport:{width:1360,height:900},acceptDownloads:true}),p=await ctx.newPage();p.setDefaultTimeout(5000);
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/relative paths to specify|^Array|at file:/.test(m.text())&&errs.push(m.text()));
let ai=0;await ctx.route('**/generativelanguage.googleapis.com/**',r=>{ai++;return r.abort()});
const H=['題型','題目','選項A','選項B','選項C','選項D','答案','詳解','單元','難度','題組','文章','變數','條件'],row=o=>H.map(h=>o[h]??'');
const rows=[...Array.from({length:8},(_,i)=>({題型:'單選題',題目:`小華有 {a} 元，買第 ${i+1} 種文具花了 {b} 元，還剩幾元？`,選項A:'{a-b} 元',選項B:'{a+b} 元',選項C:'{a-b+10} 元',選項D:'{a-b-10} 元',答案:'A',單元:i<5?'減法':'應用',變數:'a=200~500；b=50~150'})),{題型:'直式題',題目:'{a} × {b}',單元:'小數乘法',變數:'a=1.1~9.9；b=1.1~3.9'},{題型:'填充題',題目:'$\\frac{1}{2}+\\frac{1}{4}=$ ________',答案:'$\\frac{3}{4}$',單元:'分數'},{題型:'單選題',題目:'壞掉的題目',選項A:'1',選項B:'2',答案:'D'}];
fs.writeFileSync(path.join(out,'bank.xlsx'),await makeXlsx([{name:'題庫',rows:[H,...rows.map(row)]}],'nodebuffer'));
await p.goto(process.env.SITE||'file://'+path.resolve('dist/index.html'));
await p.getByLabel('學校名稱').fill('示範國小');await p.getByLabel('教育階段').selectOption('國小');await p.getByLabel('年級').selectOption('五年級');await p.getByLabel('科目',{exact:true}).selectOption('數學');await p.getByRole('button',{name:'儲存',exact:true}).click();
await p.getByRole('button',{name:'題庫抽題'}).click();
for(const[n,f]of[['Excel 範本','template.xlsx'],['Word 範本','template.docx']]){const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:n}).click()]);await d.saveAs(path.join(out,f))}
const up=p.getByLabel(/上傳題庫/);await up.setInputFiles(path.join(out,'template.xlsx'));await p.getByText('裡沒有題目').waitFor();
await up.setInputFiles(path.join(out,'bank.xlsx'));await p.getByText('題庫共 10 題').waitFor();await p.getByText(/第 12 列：答案不在選項中/).waitFor();assert.equal(await p.getByText('裡沒有題目').count(),0);
await up.setInputFiles(path.join(out,'bank.xlsx'));await p.getByText('題庫共 10 題').waitFor();
await p.getByLabel('單選題題數').fill('4');await p.getByLabel('單元名稱').fill('總複習');if(await p.getByRole('button',{name:'＋ 新增題型'}).count())await p.getByRole('button',{name:'＋ 新增題型'}).click();
await p.getByRole('button',{name:'開始抽題'}).click();await p.getByText('已抽出 10 題').waitFor();assert.equal(await p.locator('article').count(),10);
const check=async()=>{for(const a of await p.locator('article').all()){const t=(await a.locator('.stem').innerText());const m=t.match(/有 (\d+) 元.*花了 (\d+) 元/);if(m)assert.match(await a.locator('.opts .on').innerText(),new RegExp(`\\) ${m[1]-m[2]} 元`))}};await check();
await p.screenshot({path:path.join(out,'b1-paper.png'),fullPage:true});
const q=p.locator('article').first(),before=await q.locator('.stem').innerText();await q.getByRole('button',{name:'換一題'}).click();assert.notEqual(await q.locator('.stem').innerText(),before);await check();
await p.evaluate(()=>window.print=()=>{});await p.getByRole('button',{name:'列印學生卷'}).click();assert.equal(await p.locator('#print .pq').count(),10);
const[d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'下載教師卷'}).click()]);await d.saveAs(path.join(out,'bank.docx'));
// 重新整理：不跳設定、題庫還在；依單元抽題；不足時說明；換科目用另一份題庫
await p.reload();await p.getByText('題庫共 10 題').waitFor();assert.equal(await p.locator('dialog[open]').count(),0);assert.equal(await p.locator('article').count(),10);
await p.locator('.units summary').click();await p.getByLabel('應用',{exact:true}).check();await p.getByText('填充題只有 0 題可抽').waitFor();await p.getByRole('button',{name:'重新抽一份'}).click();await p.getByText('填充題少 1 題').waitFor();
await p.getByRole('button',{name:'基本設定'}).click();await p.getByLabel('科目',{exact:true}).selectOption('社會');await p.getByRole('button',{name:'儲存',exact:true}).click();await p.waitForTimeout(150);assert.equal(await p.getByText('題庫共').count(),0);
assert.equal(ai,0,'不可連線到 AI');await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.deepEqual(errs,[]);console.log('bank e2e ok');await b.close();
