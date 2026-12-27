import test from 'node:test';import assert from 'node:assert/strict';
import {createAI,listModels,pickDefault} from '../src/gemini.js';
const res=(status,body)=>async()=>new Response(JSON.stringify(body),{status});
const ok=t=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'想一想',thought:true},{text:t}]}}]});
const ai=f=>createAI({key:'k',model:'gemini-x',fetch:f,wait:async()=>{}});
test('解析 JSON，忽略思考內容與程式碼框',async()=>assert.deepEqual(await ai(res(200,ok('```json\n{"a":1}\n```')))({parts:[]}),{a:1}));
test('金鑰放在標頭而不是網址',async()=>{let u,o;await ai(async(a,b)=>{u=a;o=b;return new Response(JSON.stringify(ok('{}')))})({parts:[{text:'x'}]});assert.ok(!u.includes('key='));assert.equal(o.headers['x-goog-api-key'],'k')});
test('中文錯誤訊息',async()=>{
 await assert.rejects(ai(res(400,{error:{message:'API key not valid',details:[{reason:'API_KEY_INVALID'}]}}))({parts:[]}),/金鑰/);
 await assert.rejects(ai(res(429,{error:{message:'q'}}))({parts:[]}),/額度/);
 await assert.rejects(ai(res(404,{error:{message:'q'}}))({parts:[]}),/模型/);
 await assert.rejects(ai(async()=>{throw new TypeError('Failed to fetch')})({parts:[]}),/網路/);
 await assert.rejects(ai(res(200,{promptFeedback:{blockReason:'SAFETY'}}))({parts:[]}),/安全/);
 await assert.rejects(ai(res(200,{candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:'{"a'}]}}]}))({parts:[]}),/太長/);
 await assert.rejects(ai(res(200,ok('不是 JSON')))({parts:[]}),/格式/)});
test('服務忙碌時重試',async()=>{let n=0;assert.deepEqual(await ai(async()=>++n<3?new Response('{}',{status:503}):new Response(JSON.stringify(ok('{"a":2}'))))({parts:[]}),{a:2});assert.equal(n,3)});
test('按停止時不改成網路錯誤',async()=>{await assert.rejects(ai(async()=>{throw new DOMException('x','AbortError')})({parts:[]}),{name:'AbortError'})});
test('模型清單只留能出題的，並選預設',async()=>{const m=['gemini-3-pro','gemini-3-flash-lite','gemini-3-flash','gemini-3-flash-tts','gemini-3-flash-image','gemini-embedding'].map(n=>({name:'models/'+n,supportedGenerationMethods:[n.includes('embed')?'embedContent':'generateContent']}));
 const l=await listModels('k',res(200,{models:m}));assert.deepEqual(l,['gemini-3-pro','gemini-3-flash-lite','gemini-3-flash']);assert.equal(pickDefault(l),'gemini-3-flash');assert.equal(pickDefault([...l,'gemini-flash-latest']),'gemini-flash-latest')});
