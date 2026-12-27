import JSZip from 'jszip';
const MAX=15*1024*1024;
const mime={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
async function b64(f){const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export async function readFile(f){
  const ext=f.name.split('.').pop().toLowerCase();
  if(f.size>MAX)throw Error(`「${f.name}」超過 15 MB，請減少頁數或壓縮後再上傳。`);
  if(mime[ext])return{name:f.name,size:f.size,part:{inlineData:{mimeType:mime[ext],data:await b64(f)}}};
  if(ext==='txt'||ext==='md')return{name:f.name,size:f.size,part:{text:await f.text()}};
  if(ext==='docx'){
    let x;try{x=await(await JSZip.loadAsync(await f.arrayBuffer())).file('word/document.xml').async('string')}catch{throw Error(`「${f.name}」無法讀取，請確認檔案沒有損壞或加密。`)}
    const text=un(x.replace(/<w:tab\/>/g,'\t').replace(/<w:br[^>]*\/>/g,'\n').replace(/<\/w:p>/g,'\n').replace(/<[^>]+>/g,'')).trim();
    if(!text)throw Error(`「${f.name}」裡沒有文字，可能是掃描圖片，請改存成 PDF 上傳。`);
    return{name:f.name,size:f.size,part:{text}};
  }
  if(ext==='doc')throw Error('不支援舊版 .doc，請在 Word 另存成 .docx 或 PDF。');
  throw Error(`不支援「${f.name}」，請使用 PDF、.docx、圖片或文字檔。`);
}
export const TOTAL_LIMIT=MAX;
