import {build} from 'esbuild';import fs from 'node:fs';
const r=await build({entryPoints:['src/app.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2022',charset:'utf8',legalComments:'eof',outdir:'out',loader:{'.woff2':'dataurl'},define:{global:'globalThis','process.env.NODE_ENV':'"production"'}});
const file=e=>r.outputFiles.find(f=>f.path.endsWith(e)).text;
const js=file('.js').replace(/<\/script/gi,'<\\/script'),css=file('.css')+fs.readFileSync('src/style.css','utf8');
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/index.html',`<!DOCTYPE html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>出題與審題系統</title><style>${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`);
fs.copyFileSync('dist/index.html','index.html'); // GitHub Pages 由根目錄發布
console.log('dist/index.html',Math.round(fs.statSync('dist/index.html').size/1024)+' KB');
