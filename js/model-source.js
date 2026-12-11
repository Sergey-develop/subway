// Shared by the shop and the run so either can open first.
(() => {
  'use strict';
  const T = window.THREE;
  // Reuse decoded image requests without changing texture sampling or resolution.
  T.Cache.enabled=true;

  let inflateFallback;
  function base64Bytes(text){
    if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(text);
    const raw=atob(text),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    return bytes;
  }
  async function inflateModel(bytes){
    if(typeof DecompressionStream==='function'){
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if(!inflateFallback){
      inflateFallback=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.onload=()=>resolve(window.pako);
        script.onerror=()=>reject(new Error('Не удалось загрузить распаковщик моделей'));
        script.src='assets/vendor/pako_inflate.min.js';
        document.head.appendChild(script);
      });
    }
    return (await inflateFallback).ungzip(bytes);
  }
  // The slide rig shares mesh and texture byte ranges with the running rig.
  // Its own skeleton, animations and binary headers are kept in the patch.
  window.KGModelBytes=async function modelBytes(key,base){
    const asset=window[key];
    if(typeof asset==='string')return base64Bytes(asset);
    const packed=asset.gzipUrl?await fetch(asset.gzipUrl).then(response=>{if(!response.ok)throw new Error('Не открылась модель: '+asset.gzipUrl);return response.arrayBuffer();}).then(data=>new Uint8Array(data)):base64Bytes(asset.gzip);
    const literal=await inflateModel(packed);
    if(!asset.copies)return literal;
    const source=await base, output=new Uint8Array(asset.length);
    let dest=0,read=0;
    for(const [to,from,length] of asset.copies){
      const count=to-dest;
      output.set(literal.subarray(read,read+count),dest);
      output.set(source.subarray(from,from+length),to);
      read+=count;dest=to+length;
    }
    output.set(literal.subarray(read),dest);
    return output;
  };

  const alternateUrls=new Map([
    [2,'assets/media/9fe0aaf77eac7bf394cee384.glb?v=character-lod-v2'],
    [3,'assets/media/074fafde4186ebc04c2f21f0.glb?v=character-lod-v2'],
    [4,'assets/media/anime-runner.glb?v=character-lod-v2']
  ]);
  const alternateAssets=new Map();
  function loadAlternateAsset(skin){
    if(!alternateAssets.has(skin)){
      const task=new T.GLTFLoader().loadAsync(alternateUrls.get(skin))
        .catch(error=>{alternateAssets.delete(skin);throw error;});
      alternateAssets.set(skin,task);
    }
    return alternateAssets.get(skin);
  }

  let runnerBytes, runnerModel;
  function getRunnerBytes() {
    runnerBytes ??= window.KGModelBytes('KGRunnerGLB').catch(error=>{runnerBytes=null;throw error;});
    return runnerBytes;
  }
  function getRunnerModel() {
    runnerModel ??= getRunnerBytes().then(bytes=>new T.GLTFLoader().parseAsync(bytes.buffer,''))
      .catch(error=>{runnerModel=null;throw error;});
    return runnerModel;
  }
  async function loadRunnerModels() {
    const slide = window.KGModelBytes('KGSliderGLB',getRunnerBytes())
      .then(bytes=>new T.GLTFLoader().parseAsync(bytes.buffer,''));
    const models = await Promise.all([getRunnerModel(),slide]);
    runnerBytes = null;
    return models;
  }
  async function shopModel(skin=1) {
    if(skin===1)return {source:(await getRunnerModel()).scene};
    const asset=await loadAlternateAsset(skin);
    const bounds=new T.Box3().setFromObject(asset.scene,true);
    return {source:asset.scene,animations:asset.animations,height:bounds.max.y-bounds.min.y,ground:bounds.min.y};
  }
  const runnerSkin = variant=>alternateUrls.has(Number(variant))?Number(variant):1;
  window.KGCharacterSource = {loadAlternateAsset,loadRunnerModels,shopModel,runnerSkin};
})();
