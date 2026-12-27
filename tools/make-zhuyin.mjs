// 由 https://github.com/ButTaiwan/bpmfvs 產生 src/zhuyin-data.js：node tools/make-zhuyin.mjs <bpmfvs 資料夾>
import fs from 'node:fs';const dir=process.argv[2],read=f=>fs.readFileSync(`${dir}/${f}`,'utf8').split(/\r?\n/);
const R={},out=[];
for(const l of read('phonetic/phonic_table_Z.txt')){const[c,u,g,...r]=l.split('\t');if(!r.length)continue;const n=parseInt(u,16);if(n!==0x3007&&(n<0x4e00||n>0x9fff))continue;R[c]=r;out.push(c+r.join(','))}
const P={};
for(const l of read('ime/poyin_db.txt')){const m=l.match(/^\[(.)([\]}])\s+(\S+)\s+(\S+)/u);if(!m||!R[m[1]])continue;const i=R[m[1]].indexOf(m[3]);if(i<0)continue;
  const e=P[m[1]]??={f:0,p:{}};if(m[2]==='}')e.f=1;for(const v of m[4].replaceAll('、','/').split('/').filter(Boolean)){const w=v.includes('*')?v:v.replaceAll(m[1],'*');/* * 是這個字的位置 */if([...w].length>1&&w.includes('*'))(e.p[i]??=[]).push(w)}}
const ph=Object.entries(P).filter(([,e])=>Object.keys(e.p).length).map(([c,e])=>c+(e.f?'~':'')+Object.entries(e.p).map(([i,w])=>i+w.join('/')).join(';'));
fs.writeFileSync('src/zhuyin-data.js',`// 由 tools/make-zhuyin.mjs 產生。資料來源：ButTaiwan/bpmfvs（Apache License 2.0），見 NOTICE.md\nexport const READINGS=${JSON.stringify(out.join(' '))};\nexport const PHRASES=${JSON.stringify(ph.join(' '))};\n`);
console.log(out.length,'字',ph.length,'個破音字詞庫');
