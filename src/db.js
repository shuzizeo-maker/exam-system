// 瀏覽器資料庫的簡單存取；不能使用時回傳 undefined，不影響操作
export function createDb(name,store){let db;
  const open=()=>db??=new Promise((ok,no)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore(store);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}).catch(()=>null);
  const tx=async(mode,fn)=>{const d=await open();if(!d)return;return new Promise(ok=>{try{const t=d.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>ok()}catch{ok()}})};
  return{get:k=>tx('readonly',s=>s.get(k)),put:(k,v)=>tx('readwrite',s=>s.put(v,k)),del:k=>tx('readwrite',s=>s.delete(k))}}
