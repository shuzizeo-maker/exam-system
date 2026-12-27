const K='exam-key',SET='exam-settings',DR='exam-draft';
const slim=c=>{const{files=[],...r}=c||{};return{...r,files:[],missingFiles:[...new Set([...(r.missingFiles||[]),...files.map(f=>f.name)])]}};
const noKey=s=>{const{key,...r}=s||{};return r};
const parse=t=>{try{return JSON.parse(t)}catch{return null}};
export function createStore(local,session){
  const set=(s,k,v)=>{try{s.setItem(k,v);return true}catch{return false}};
  const get=(s,k)=>{try{return s.getItem(k)}catch{return null}};
  return{
    saveKey(key,remember){try{local.removeItem(K);session.removeItem(K)}catch{}return set(remember?local:session,K,key)},
    loadKey(){const l=get(local,K);return l?{key:l,remember:true}:{key:get(session,K)||'',remember:false}},
    saveSettings:s=>set(local,SET,JSON.stringify(noKey(s))),loadSettings:()=>parse(get(local,SET))||{},
    saveDraft:d=>set(local,DR,JSON.stringify({...d,config:slim(d.config)})),loadDraft:()=>parse(get(local,DR)),
  };
}
export const toProject=({settings,config,questions,title,mode})=>JSON.stringify({app:'exam-system',version:1,title,mode,settings:noKey(settings),config:slim(config),questions},null,1);
export function fromProject(t){const p=parse(t);if(p?.app!=='exam-system'||!Array.isArray(p.questions))throw Error('這不是本系統的專案檔。');return p}
