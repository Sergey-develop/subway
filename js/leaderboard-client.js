(() => {
  'use strict';
  const configuredOrigin=window.KGLeaderboardOrigin;
  const endpoint=new URL('/api/subway/leaderboard',configuredOrigin||window.location.origin);
  const identityStorage='kgrun.leaderboardKey';
  let key,pending,sent,upload;
  function identity(){
    if(key)return key;
    try{key=localStorage.getItem(identityStorage);}catch{}
    if(/^[0-9a-f]{64}$/.test(key||''))return key;
    key=Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
    try{localStorage.setItem(identityStorage,key);}catch{}
    return key;
  }
  async function request(suffix,record){
    const headers={Authorization:'Bearer '+identity()};
    let body,method='GET';
    if(record){headers['Content-Type']='application/json';body=JSON.stringify(record);method='POST';}
    const control=new AbortController();
    const timeout=setTimeout(()=>control.abort(),5500);
    try{
      const response=await fetch(endpoint.href+suffix,{method,headers,body,credentials:'omit',signal:control.signal});
      if(!response.ok)throw Error('Рейтинг недоступен');
      return await response.json();
    }finally{clearTimeout(timeout);}
  }
  function better(a,b){return !b||a.score>b.score||(a.score===b.score&&a.distance>b.distance);}
  function sync(result,knownAvailable=false){
    if(result&&Number.isSafeInteger(result.score)&&result.score>0&&Number.isSafeInteger(result.distance)&&result.distance>=0){
      if(better(result,pending))pending={score:result.score,distance:result.distance};
    }
    if(!pending||!better(pending,sent))return Promise.resolve(false);
    if(!upload){
      upload=(async()=>{
        if(!knownAvailable && !(await request('')).available)return false;
        let uploaded=false;
        while(pending&&better(pending,sent)){
          const next=pending;
          await request('/runs',next);
          sent=next;
          uploaded=true;
        }
        return uploaded;
      })().catch(()=>false).finally(()=>{upload=null;});
    }
    return upload;
  }
  async function load(offset,best){
    const query='?offset='+offset;
    const page=await request(query);
    if(page.available && await sync(best,true))return request(query);
    return page;
  }
  async function setNickname(name){
    const nickname=name.trim();
    if(!nickname||Array.from(nickname).length>24)throw Error('Введите ник от 1 до 24 символов');
    await request('/runs',{nickname,profileOnly:true});
    try{localStorage.setItem('kgrun.nickname',nickname);}catch{}
  }
  window.KGLeaderboard={load,sync,setNickname};
})();
