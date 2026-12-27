// 算式計算：自行解析，不使用 eval。看不懂的內容一律回傳 null。
const FN={sin:Math.sin,cos:Math.cos,tan:Math.tan,log:Math.log10,ln:Math.log,abs:Math.abs,sqrt:Math.sqrt};
// \frac12、\sqrt3 等簡寫補上大括號
export const braces=s=>s.replace(/\\([dt]?frac)\s*(\d)/g,'\\$1{$2}').replace(/(\\[dt]?frac\s*\{[^{}]*\})\s*(\d)/g,'$1{$2}').replace(/\\sqrt\s*(\d)/g,'\\sqrt{$1}');
function tokenize(s){
  s=braces(String(s).normalize('NFKC')).replace(/\{,\}/g,',').replace(/(\d),(?=\d{3}(?!\d))/g,'$1').replace(/\\(left|right|displaystyle|,|;|:|!| |quad)/g,' ').replace(/\\[dt]frac/g,'\\frac').replace(/\\%/g,'%').replace(/−|–/g,'-');
  const out=[],re=/\s+|(\d+(?:\.\d+)?|\.\d+)|\\([a-zA-Z]+)|([a-zA-Z]+)|([-+×÷*/^(){}\[\]%π])/y;
  while(re.lastIndex<s.length){const m=re.exec(s);if(!m)return null;
    if(m[1])out.push({n:+m[1],int:!m[1].includes('.')});
    else if(m[2]){const c={times:'*',cdot:'*',div:'/',pi:'π',frac:'frac'}[m[2]]||(FN[m[2]]&&m[2]);if(!c)return null;out.push({k:c})}
    else if(m[3]){let w=m[3];const f=Object.keys(FN).find(k=>w===k);if(f)out.push({k:f});else if(/^x$/i.test(w))out.push({k:'x'});else return null}
    else if(m[4])out.push({k:{'×':'*','÷':'/'}[m[4]]||m[4]});
  }
  return out;
}
export function compile(src){
  const t=tokenize(String(src).replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=/i,''));if(!t?.length)return null;
  let i=0;const is=k=>t[i]?.k===k,need=k=>{if(!is(k))throw 0;i++};
  const group=(a,b)=>{need(a);const e=sum();need(b);return e};
  const arg=()=>is('{')?group('{','}'):atom();// \frac34 的單一記號
  const atom=()=>{const k=t[i];if(!k)throw 0;
    if(k.n!=null){i++;
      if(k.int&&is('frac')&&t[i+1]?.k==='{'&&t[i+2]?.int&&t[i+3]?.k==='}'&&t[i+4]?.k==='{'&&t[i+5]?.int&&t[i+6]?.k==='}'){const p=t[i+2].n/t[i+5].n;i+=7;return()=>k.n+p}
      return()=>k.n}
    if(k.k==='('){return group('(',')')}if(k.k==='{')return group('{','}');
    if(k.k==='π'){i++;return()=>Math.PI}if(k.k==='x'){i++;return x=>x}
    if(k.k==='frac'){i++;const a=arg(),b=arg();return x=>a(x)/b(x)}
    if(k.k==='sqrt'){i++;let r=()=>2;if(is('['))r=group('[',']');const a=is('(')?group('(',')'):arg();return x=>{const v=a(x),n=r(x);return v<0&&n%2===1?-Math.pow(-v,1/n):Math.pow(v,1/n)}}
    if(FN[k.k]){i++;const a=power();return x=>FN[k.k](a(x))}throw 0};
  const power=()=>{let a=atom();while(is('%')){i++;const b=a;a=x=>b(x)/100}if(is('^')){i++;const b=a,e=is('{')?group('{','}'):unary();a=x=>Math.pow(b(x),e(x))}return a};
  const unary=()=>{if(is('-')){i++;const a=unary();return x=>-a(x)}if(is('+')){i++;return unary()}return power()};
  const starts=()=>t[i]&&(['(','π','x','frac','sqrt'].includes(t[i].k)||FN[t[i].k]);
  const prod=()=>{let a=unary();for(;;){if(is('*')||is('/')){const op=t[i++].k,l=a,r=unary();a=op==='*'?x=>l(x)*r(x):x=>l(x)/r(x)}else if(starts()){const l=a,r=power();a=x=>l(x)*r(x)}else return a}};
  const sum=()=>{let a=prod();while(is('+')||is('-')){const op=t[i++].k,l=a,r=prod();a=op==='+'?x=>l(x)+r(x):x=>l(x)-r(x)}return a};
  try{const f=sum();return i===t.length?f:null}catch{return null}
}
export function evaluate(s){const f=compile(s);if(!f)return null;const v=f(NaN);return Number.isFinite(v)?v:null}
export const close=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const MATH=/\$(?=\S)([^$\n]*?\S)\$(?!\d)/g;
export function valueOf(s){
  s=String(s||'').normalize('NFKC');const m=[...s.matchAll(MATH)],rest=s.replace(MATH,'');
  if(m.length>1||/[餘又或,、;]/.test(rest))return null;
  if(m.length){if(/\d/.test(rest))return null;return evaluate(m[0][1].replace(/\\(text|mathrm|operatorname)\{[^}]*\}/g,'').split('=').at(-1))}
  const p=s.match(/^\s*(?:[a-z]\s*=\s*)?(-?[\d.,]+(?:\s*\/\s*\d+)?%?)([^\d]*)$/i);return p?evaluate(p[1]):null;
}
