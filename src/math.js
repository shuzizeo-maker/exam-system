import temml from 'temml';import {braces} from './calc.js';
const MATH=/\$(?=\S)([^$\n]*?\S)\$(?!\d)/g;
export const hasMath=s=>String(s||'').search(MATH)>=0;
export function splitMath(s){
  const out=[];let at=0;s=String(s??'');
  for(const m of s.matchAll(MATH)){if(m.index>at)out.push({text:s.slice(at,m.index)});out.push({tex:m[1]});at=m.index+m[0].length}
  if(at<s.length||!out.length)out.push({text:s.slice(at)});return out;
}
export const normalizeMath=s=>braces(String(s)).replace(/\\\(\s*([\s\S]+?)\s*\\\)|\\\[\s*([\s\S]+?)\s*\\\]|\$\$\s*([\s\S]+?)\s*\$\$/g,(_,a,b,c)=>`$${(a||b||c).replace(/\n/g,' ')}$`);
export const toMathML=tex=>temml.renderToString(tex,{throwOnError:true});
export const badFormulas=s=>splitMath(s).filter(p=>p.tex!=null).map(p=>p.tex).filter(t=>{try{toMathML(t);return false}catch{return true}});
export const plainMath=s=>splitMath(s).map(p=>p.tex==null?p.text:p.tex.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,'$1/$2').replace(/\\times/g,'×').replace(/\\div/g,'÷').replace(/\^\{?\\circ\}?/g,'°').replace(/\\(sqrt)/g,'√').replace(/\\pi/g,'π').replace(/\\[a-zA-Z]+/g,'').replace(/[{}\\]/g,'')).join('');

// ── MathML → Word 方程式（OMML）
const un=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&nbsp;/g,'\u00a0').replace(/&amp;/g,'&');
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function parse(x){const root={tag:'',kids:[],a:{}},st=[root];
  for(const m of x.matchAll(/<(\/?)([a-z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)){
    if(m[5]!=null)st.at(-1).text=(st.at(-1).text||'')+un(m[5]);
    else if(m[1])st.pop();
    else{const n={tag:m[2],kids:[],a:Object.fromEntries([...m[3].matchAll(/([\w:-]+)="([^"]*)"/g)].map(q=>[q[1],q[2]]))};st.at(-1).kids.push(n);if(!m[4])st.push(n)}}
  return root}
export function toOmml(tex,size=24){
  const w=`<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math" w:eastAsia="標楷體"/><w:sz w:val="${size}"/></w:rPr>`,ctl=`<m:ctrlPr>${w}</m:ctrlPr>`;
  const r=(t,style)=>t?`<m:r>${style==='text'?'<m:rPr><m:nor/></m:rPr>':style==='up'?'<m:rPr><m:sty m:val="p"/></m:rPr>':''}${w}<m:t xml:space="preserve">${esc(t)}</m:t></m:r>`:'';
  const all=k=>k.map(go).join('');const wrap=(t,n)=>`<m:${t}>${n?go(n):''}</m:${t}>`;
  const fence=n=>n?.tag==='mo'&&n.a.fence==='true';
  function row(k){
    if(k.length>2&&fence(k[0])&&fence(k.at(-1)))return`<m:d><m:dPr><m:begChr m:val="${esc(k[0].text||'')}"/><m:endChr m:val="${esc(k.at(-1).text||'')}"/>${ctl}</m:dPr><m:e>${all(k.slice(1,-1))}</m:e></m:d>`;
    return all(k)}
  function go(n){const k=n.kids,t=n.text||'';
    switch(n.tag){
      case'mn':case'mo':return r(t);
      case'mi':return r(t,n.a.mathvariant==='normal'||[...t].length>1?'up':'');
      case'mtext':return r(t,'text');case'mspace':return'';
      case'mfrac':return`<m:f><m:fPr>${n.a.linethickness==='0px'||n.a.linethickness==='0'?'<m:type m:val="noBar"/>':''}${ctl}</m:fPr>${wrap('num',k[0])}${wrap('den',k[1])}</m:f>`;
      case'msqrt':return`<m:rad><m:radPr><m:degHide m:val="1"/>${ctl}</m:radPr><m:deg/><m:e>${all(k)}</m:e></m:rad>`;
      case'mroot':return`<m:rad><m:radPr>${ctl}</m:radPr>${wrap('deg',k[1])}${wrap('e',k[0])}</m:rad>`;
      case'msup':return`<m:sSup><m:sSupPr>${ctl}</m:sSupPr>${wrap('e',k[0])}${wrap('sup',k[1])}</m:sSup>`;
      case'msub':return`<m:sSub><m:sSubPr>${ctl}</m:sSubPr>${wrap('e',k[0])}${wrap('sub',k[1])}</m:sSub>`;
      case'msubsup':return`<m:sSubSup><m:sSubSupPr>${ctl}</m:sSubSupPr>${wrap('e',k[0])}${wrap('sub',k[1])}${wrap('sup',k[2])}</m:sSubSup>`;
      case'mover':{const c=(k[1].text||'').trim();if(/^[‾¯―]$/.test(c))return`<m:bar><m:barPr><m:pos m:val="top"/>${ctl}</m:barPr>${wrap('e',k[0])}</m:bar>`;
        if(k[1].tag==='mo'&&c)return`<m:acc><m:accPr><m:chr m:val="${esc({'→':'\u20d7','^':'\u0302','ˆ':'\u0302','⏜':'\u0311','˙':'\u0307'}[c]||c)}"/>${ctl}</m:accPr>${wrap('e',k[0])}</m:acc>`;
        return`<m:limUpp><m:limUppPr>${ctl}</m:limUppPr>${wrap('e',k[0])}${wrap('lim',k[1])}</m:limUpp>`}
      case'munder':return`<m:limLow><m:limLowPr>${ctl}</m:limLowPr>${wrap('e',k[0])}${wrap('lim',k[1])}</m:limLow>`;
      case'munderover':return`<m:limUpp><m:limUppPr>${ctl}</m:limUppPr><m:e><m:limLow><m:limLowPr>${ctl}</m:limLowPr>${wrap('e',k[0])}${wrap('lim',k[1])}</m:limLow></m:e>${wrap('lim',k[2])}</m:limUpp>`;
      case'mtable':{const c=Math.max(...k.map(x=>x.kids.length));return`<m:m><m:mPr><m:plcHide m:val="1"/><m:mcs><m:mc><m:mcPr><m:count m:val="${c}"/><m:mcJc m:val="left"/></m:mcPr></m:mc></m:mcs>${ctl}</m:mPr>${k.map(x=>`<m:mr>${Array.from({length:c},(_,i)=>`<m:e>${x.kids[i]?all(x.kids[i].kids):''}</m:e>`).join('')}</m:mr>`).join('')}</m:m>`}
      default:return row(k)}}
  return`<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${go(parse(toMathML(tex)))}</m:oMath>`;
}
