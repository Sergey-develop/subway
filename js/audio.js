// Optional custom cues. The first million uses the bundled song by default.
window.KGAudioFiles = {million: '', arrest: ''};

window.KGAudio = (() => {
  let context, master, musicMix, background, music, fx, duckTimer, primed=false;
  let bass,roomReturn,lastRoom=-1;
  const musicGain = .5;
  const chaseGain = .22;
  const targets = new WeakMap();
  const speechSources=new Set();
  const ears={x:0,y:0,s:0,slope:0};
  let clubSource=null,clubLevel,clubRoom=0,clubStopTimer,clubLoading;
  let nextClubCheck=0;
  let clubOffset=20,clubStarted=0; 
  let playing = false, clip = null, clipGain = 1, duckUntil = 0, clipSerial = 0, residentVoice = null;
  let options = {sound:true, volume:0.65};
  const fadeIn=2, fadeOut=4, pauseFade=.15, resumeFade=.24, stopFade=1.2;
  let song=null;
  const cueBuffers = {};
  let cueLoading, sirenVoice, impactVoice, sirenPosition, sirenFilter, sirenDistance;
  let lastSirenAt = -Infinity;
  let chaseSource = null, chaseStarted = 0, chaseOffset = 0, lastShout = -Infinity;
  function gain(node, volume) {
    if (node && targets.get(node)!==volume) {
      node.gain.setTargetAtTime(volume,context.currentTime,.065);
      targets.set(node,volume);
    }
  }
  function volumes() {
    if (!context) return;
    gain(master,options.sound ? Math.max(0,Math.min(1,options.volume)) : 0);
    const level = playing ? (performance.now() < duckUntil ? .32 : 1) : 0;
    gain(music,chaseGain*level*(1-.85*clubRoom));
    clearTimeout(duckTimer);
    const remaining = duckUntil - performance.now();
    if (playing && Number.isFinite(remaining) && remaining > 0) {
      duckTimer = setTimeout(volumes, Math.ceil(remaining));
    }
    if (clip) clip.volume = options.sound ? options.volume * clipGain : 0;
  }
  function tone(dest,frequency,duration,at,level,wave='sine',endFrequency=frequency) {
    if (!context) return;
    const oscillator = context.createOscillator(), envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency,at);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(15,endFrequency),at+duration);
    envelope.gain.setValueAtTime(.0001,at);
    envelope.gain.exponentialRampToValueAtTime(level,at+Math.min(.014,duration*.15));
    envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
    oscillator.connect(envelope).connect(dest);
    oscillator.start(at); oscillator.stop(at+duration+.01);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }
  function unlock() {
    try {
      if (primed && context?.state === 'running') return;
      if (!context) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // Use the media audio session on Safari, including in Silent Mode.
        try {
          if (navigator.audioSession) navigator.audioSession.type = 'playback';
        } catch { /* Older browsers use their default audio session. */ }
        context = new AC(); master = context.createGain(); music = context.createGain();
        fx = context.createGain(); background=context.createGain();
        musicMix=context.createGain();
        musicMix.gain.value=musicGain;
        master.connect(context.destination); background.connect(musicMix).connect(master);
        // The same song follows the runner through the doorway. Only its room response changes.
        bass=context.createBiquadFilter(); bass.type='lowshelf'; bass.frequency.value=185;
        music.connect(bass).connect(background);
        const reflection=context.createDelay(.1),damping=context.createBiquadFilter();
        reflection.delayTime.value=.047; damping.type='lowpass'; damping.frequency.value=2700;
        roomReturn=context.createGain();roomReturn.gain.value=0;
        bass.connect(reflection).connect(damping).connect(roomReturn).connect(background);
        fx.connect(master);
        clubLevel=context.createGain();clubLevel.gain.value=0;clubLevel.connect(master);
        volumes();
      }
      if (context.state !== 'running' && context.state !== 'closed') {
        context.resume().catch(()=>{});
      }
      // Start a silent buffer inside the gesture, before asynchronous asset loading.
      const source=context.createBufferSource();
      source.buffer=context.createBuffer(1,1,context.sampleRate);
      source.connect(context.destination);
      source.onended=()=>source.disconnect();
      source.start();
      primed=true;
    } catch { /* Audio availability is independent of the run. */ }
  }
  // A tap's click carries user activation in Safari. A touch pointerdown can arrive before it.
  for (const name of ['click','keydown']) {
    document.addEventListener(name,unlock,{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && context) unlock();
  });
  window.addEventListener('pageshow',()=>{if(context)unlock();});
  async function decodeCue(base64,decoder) {
    if(base64.startsWith('assets/')){
      const response=await fetch(base64);
      if(!response.ok)throw new Error('Не открылся звук: '+base64);
      return decoder.decodeAudioData(await response.arrayBuffer());
    }
    const bytes=typeof Uint8Array.fromBase64==='function'
      ? Uint8Array.fromBase64(base64)
      : Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return decoder.decodeAudioData(bytes.buffer);
  }
  const customClips=new Map();
  function prepareCustomClips(){
    const urls=new Set(['million','arrest'].map(k=>window.KGAudioFiles?.[k]).filter(Boolean));
    for(const url of urls){
      if(customClips.has(url))continue;
      const media=new Audio(),item={media,ready:false,loading:null};
      customClips.set(url,item);
      item.loading=new Promise(resolve=>{
        const finish=()=>{
          clearTimeout(timer);
          for(const event of ['canplaythrough','error'])media.removeEventListener(event,finish);
          item.ready=media.readyState>=3&&!media.error;resolve();
        };
        const timer=setTimeout(finish,12000);
        for(const event of ['canplaythrough','error'])media.addEventListener(event,finish);
        media.preload='auto';media.src=url;media.load();
      });
    }
    return Promise.all([...urls].map(url=>customClips.get(url).loading));
  }
  function prepareCues() {
    if(!options.sound)return Promise.resolve();
    const specials=prepareCustomClips();
    if (!window.KGShortCues) return specials;
    if (!cueLoading) {
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      const decoder=context||(Offline?new Offline(1,1,44100):null);
      if(!decoder)return specials;
      const cues={...window.KGShortCues,...window.KGResidentLines};
      const million=window.KGDinastiya;
      if (million) cues.million=million.startsWith('data:')?million.slice(million.indexOf(',')+1):million;
      cueLoading=Promise.all(Object.entries(cues).map(async ([name,base64])=>{
        try { cueBuffers[name]=await decodeCue(base64,decoder); } catch (error) { console.warn('Audio cue could not be decoded:',name,error); }
      })).then(syncChase);
    }
    return Promise.all([cueLoading,specials]);
  }
  function playCue(buffer, output, level, attack, fade, limit=buffer.duration) {
    const source=context.createBufferSource(), envelope=context.createGain();
    const start=context.currentTime, duration=Math.min(limit,buffer.duration);
    const end=start+duration, peak=start+Math.min(attack,duration/2);
    const release=end-Math.min(fade,duration/2);
    source.buffer=buffer;
    source.connect(envelope).connect(output);
    envelope.gain.setValueAtTime(0,start);
    envelope.gain.linearRampToValueAtTime(level,peak);
    envelope.gain.setValueAtTime(level,release);
    envelope.gain.linearRampToValueAtTime(0,end);
    source.onended=()=>{source.disconnect();envelope.disconnect();};
    source.start(start,0,duration);
    return {source,envelope,start,peak,release,end,level};
  }
  function releaseCue(voice) {
    if (!voice || !context || context.currentTime>=voice.end) return;
    const now=context.currentTime, param=voice.envelope.gain;
    const level=voice.level*Math.min(1,(now-voice.start)/(voice.peak-voice.start),(voice.end-now)/(voice.end-voice.release));
    const end=Math.min(now+.14,voice.end);
    param.cancelScheduledValues(now);
    param.setValueAtTime(level,now);
    param.linearRampToValueAtTime(0,end);
    voice.source.stop(end);
  }
  function placeSpeech(sound,initial){
    const dx=sound.anchor.x-ears.x, dz=ears.s-sound.anchor.s;
    const basis=Math.hypot(1,ears.slope);
    const x=(dx+dz*ears.slope)/basis, y=sound.anchor.y-ears.y, z=(dz-dx*ears.slope)/basis;
    const distance=Math.hypot(x,y,z), behind=Math.min(1,Math.max(0,z/24));
    const now=context.currentTime;
    const set=(param,value)=>initial?param.setValueAtTime(value,now):param.setTargetAtTime(value,now,.035);
    const p=sound.panner;
    if(p.positionX){set(p.positionX,x);set(p.positionY,y);set(p.positionZ,z);}
    else p.setPosition(x,y,z);
    // At sprint speed one second of speech spans almost thirty metres.
    set(sound.level.gain,(1-.12*behind)/(1+(distance/30)**2));
    set(sound.filter.frequency,(8400-1650*behind)/(1+distance/92));
  }
  function listenAt(x,y,s,slope,room=0,audibility=room){
    clubRoom=audibility;
    if(playing && options.sound && context && !cueBuffers.club && !clubLoading && context.currentTime>=nextClubCheck){
      nextClubCheck=context.currentTime+.5;
      // Start decoding just before the club comes within earshot.
      if(audibility>0 || window.KGWorld?.clubGain(s+40)>0){
        clubLoading=decodeCue('assets/media/club-user-song.mp3?v=club-v2',context)
          .then(buffer=>{if(playing || clubRoom>0)cueBuffers.club=buffer;})
          .catch(()=>{nextClubCheck=context.currentTime+10;})
          .finally(()=>{clubLoading=null;});
      }
    }
    if(playing && options.sound && audibility>.001 && cueBuffers.club && context){
      clearTimeout(clubStopTimer);clubStopTimer=null;
      if(!clubSource){
        clubSource=context.createBufferSource();clubSource.buffer=cueBuffers.club;
        clubSource.loop=true;clubSource.loopStart=Math.min(20,cueBuffers.club.duration*.5);
        clubSource.connect(clubLevel);
        clubOffset=Math.min(clubOffset,cueBuffers.club.duration-.01);
        clubStarted=context.currentTime;clubSource.start(0,clubOffset);
      }
    }else if(clubSource && !clubStopTimer){
      clubStopTimer=setTimeout(()=>{
        if(clubSource){
          const start=clubSource.loopStart,length=cueBuffers.club.duration-start;
          clubOffset=start+((clubOffset-start+context.currentTime-clubStarted)%length);
          clubSource.stop();clubSource.disconnect();clubSource=null;
        }
        clubStopTimer=null;
      },450);
    }
    gain(music,chaseGain*(playing?1:0)*(1-.85*(clubSource?audibility:0)));
    gain(clubLevel,playing?.48*audibility:0);
    if(bass && room!==lastRoom){
      bass.gain.setTargetAtTime(3.2*room,context.currentTime,.11);
      gain(roomReturn,.14*room);
      lastRoom=room;
    }
    ears.x=x;ears.y=y;ears.s=s;ears.slope=slope;
    for(const sound of speechSources)placeSpeech(sound,false);
  }
  function speak(buffer,anchor,level,attack,fade,panningModel='HRTF'){
    const panner=context.createPanner(),filter=context.createBiquadFilter(),distance=context.createGain();
    panner.panningModel=panningModel;
    panner.rolloffFactor=0;
    filter.type='lowpass';filter.Q.value=.5;
    const sound={anchor,panner,filter,level:distance};
    placeSpeech(sound,true);
    panner.connect(filter).connect(distance).connect(fx);
    const voice=playCue(buffer,panner,level,attack,fade);
    speechSources.add(sound);
    voice.source.addEventListener('ended',()=>{
      speechSources.delete(sound);panner.disconnect();filter.disconnect();distance.disconnect();
    },{once:true});
    return voice;
  }
  function busSound(bus,x,y,z,speed) {
    if (!playing || !context || context.state!=='running' || !options.sound || !cueBuffers.siren) return;
    const now=context.currentTime, active=sirenVoice && now<sirenVoice.end;
    if (active && bus!==sirenVoice.bus) {
      releaseCue(sirenVoice);
      sirenVoice=null;
      return;
    }
    const wallTime=performance.now();
    if (!active && (!bus || z < -Math.max(3,speed*.38) || z > .75 || wallTime-lastSirenAt<60000)) return;
    if (!sirenPosition) {
      sirenPosition=context.createPanner();
      sirenPosition.panningModel='HRTF';
      sirenPosition.rolloffFactor=0;
      sirenFilter=context.createBiquadFilter();
      sirenFilter.type='lowpass';
      sirenFilter.Q.value=.35;
      sirenDistance=context.createGain();
      sirenPosition.connect(sirenFilter).connect(sirenDistance).connect(fx);
    }
    const behind=Math.min(1,Math.max(0,z/8));
    const distance=Math.hypot(x,y,z);
    const level=(1-.30*behind)/(1+(distance/9)**2);
    const cutoff=5800-3610*behind-Math.min(900,distance*24);
    if (sirenPosition.positionX) {
      for (const [param,value] of [[sirenPosition.positionX,x],[sirenPosition.positionY,y],[sirenPosition.positionZ,z]]) {
        if (active) param.setTargetAtTime(value,now,.025);
        else param.setValueAtTime(value,now);
      }
    } else sirenPosition.setPosition(x,y,z);
    if (active) {
      sirenFilter.frequency.setTargetAtTime(cutoff,now,.06);
      sirenDistance.gain.setTargetAtTime(level,now,.055);
    } else {
      sirenFilter.frequency.setValueAtTime(cutoff,now);
      sirenDistance.gain.setValueAtTime(level,now);
      sirenVoice=playCue(cueBuffers.siren,sirenPosition,.30,.15,.68,2);
      sirenVoice.bus=bus;
      lastSirenAt=wallTime;
    }
  }
  function stopClip() {
    clipSerial++;
    if (clip) { clip.pause(); clip.onended = null; clip.onerror = null; clip = null; }
    duckUntil = 0;
  }
  function stopResident() {
    releaseCue(residentVoice);
    residentVoice=null;
  }
  function fallback(name) {
    if (!context) return;
    const now = context.currentTime;
    const pitches = name==='million' ? [392,494,587,784] : [196,147,98];
    const output = name==='million' ? musicMix : fx;
    pitches.forEach((f,i)=>tone(output,f,.35,now+i*.14,.16,'triangle'));
  }
  // Both gains follow the audio clock, including when a browser frame is late.
  function songLevel(voice, now) {
    const points=voice.points;
    for(let i=1;i<points.length;i++){
      const [end,b]=points[i], [start,a]=points[i-1];
      if(now<=end)return a+(b-a)*Math.max(0,(now-start)/(end-start));
    }
    return 0;
  }
  function releaseVoice(track, seconds) {
    const v=track.voice;
    if(!v)return;
    const now=context.currentTime, level=songLevel(v,now);
    const tail=Math.min(seconds,Math.max(0,v.end-now));
    track.offset=v.offset+Math.max(0,now-v.start);
    track.pausedAt=now;track.pauseTail=tail;track.voice=null;
    for(const [param,from,to] of [[v.envelope.gain,level,0],[background.gain,1-.86*level,1]]){
      param.cancelScheduledValues(now);
      param.setValueAtTime(from,now);
      param.linearRampToValueAtTime(to,now+tail);
    }
    v.source.stop(now+tail);
  }
  function stopSong() {
    if(!song)return;
    releaseVoice(song,stopFade);
    song=null;
  }
  function playSong(track) {
    if(track!==song||!playing||!track.buffer||track.voice)return;
    const start=context.currentTime, duration=track.buffer.duration;
    const resuming=track.pausedAt!==null;
    const offset=track.offset+(resuming?Math.min(track.pauseTail,start-track.pausedAt):0);
    if(offset>=duration){song=null;return;}
    const rise=Math.min(fadeIn,duration/2), fall=Math.min(fadeOut,duration/2);
    const markers=[rise,duration-fall,duration];
    if(resuming)markers.push(offset+Math.min(resumeFade,(duration-offset)/2));
    const points=[[start,0]];
    for(const at of [...new Set(markers)].filter(at=>at>offset).sort((a,b)=>a-b)){
      const level=Math.min(1,at/rise,(duration-at)/fall);
      points.push([start+(at-offset),level]);
    }
    const source=context.createBufferSource(), envelope=context.createGain();
    const voice={source,envelope,points,offset,start,end:start+(duration-offset)};
    track.voice=voice;
    source.buffer=track.buffer;source.connect(envelope).connect(musicMix);
    envelope.gain.setValueAtTime(0,start);
    // On a very quick resume the previous voice can still be fading out.
    const bedStart=background.gain.value;
    background.gain.cancelScheduledValues(start);
    background.gain.setValueAtTime(bedStart,start);
    for(const [at,level] of points.slice(1)){
      envelope.gain.linearRampToValueAtTime(level,at);
      background.gain.linearRampToValueAtTime(1-.86*level,at);
    }
    source.onended=()=>{
      source.disconnect();envelope.disconnect();
      if(song===track&&track.voice===voice){track.voice=null;song=null;}
    };
    source.start(start,offset);
  }
  function startSong() {
    if(song)return;
    stopClip();volumes();
    song={buffer:cueBuffers.million,voice:null,offset:0,pausedAt:null,pauseTail:0};
    playSong(song);
  }
  function special(name) {
    if(name==='million' && !window.KGAudioFiles.million && cueBuffers.million){
      startSong();return;
    }
    stopClip();
    const url = window.KGAudioFiles[name], serial = clipSerial;
    duckUntil = performance.now() + 1350; volumes();
    const prepared=customClips.get(url);
    if(!prepared?.ready){fallback(name);return;}
    clip=prepared.media;
    clip.currentTime=0;
    clipGain = name==='million' ? musicGain : 1;
    duckUntil = Infinity; volumes();
    clip.onended = () => { if (serial===clipSerial) { stopClip(); volumes(); } };
    const failed = () => { if (serial===clipSerial) { stopClip(); fallback(name); volumes(); } };
    clip.onerror = failed;
    clip.play().catch(failed);
  }
  function event(name,data={}) {
    if (!context || !options.sound) return;
    if (name==='smoke') {
      duckUntil=Math.max(duckUntil,performance.now()+700);
      tone(fx,210,.23,context.currentTime,.12,'triangle',330);
      volumes();
    }
    if (name==='chaseStart' || name==='arrest' || (name==='hit' && performance.now()-lastShout>16000)) {
      const buffer=name==='arrest'?cueBuffers.caught:cueBuffers.stand;
      if(buffer && data.speaker){
        stopResident();
        releaseCue(impactVoice);
        // The close opening shout needs stereo position, but no HRTF setup
        // on the same frame the phone starts moving the scene.
        impactVoice=speak(buffer,data.speaker,.96,.006,.02,name==='chaseStart'?'equalpower':'HRTF');
        lastShout=performance.now();
        duckUntil=Math.max(duckUntil,lastShout+buffer.duration*1000+120);
        volumes();
      }
    }
    if (name==='million'||(name==='arrest' && window.KGAudioFiles.arrest)) { special(name); return; }
    const now = context.currentTime;
    if (name==='coin'&&cueBuffers.coin)playCue(cueBuffers.coin,fx,.40,.001,.02);
    if (name==='buff') [523,784,1047].forEach((f,i)=>tone(fx,f,.15,now+i*.055,.065,'sine'));
    if (name==='energy'&&cueBuffers.energy)playCue(cueBuffers.energy,fx,.58,.001,.04);
    if (name==='jump') tone(fx,120,.12,now,.085,'triangle',270);
    if (name==='slide') tone(fx,226,.13,now,.052,'triangle',73);
    if (name==='hit') tone(fx,105,.24,now,.21,'triangle',38);
    if (name==='resident' && playing) {
      const line=typeof data==='string'?data:data.text;
      const buffer=cueBuffers[line];
      if (buffer && data.speaker && (!impactVoice || impactVoice.end<=now)) {
        stopResident();
        residentVoice=speak(buffer,data.speaker,.88,.008,.024);
        duckUntil=Math.max(duckUntil,performance.now()+buffer.duration*1000);
        volumes();
      }
    }
  }
  function mode(name) {
    const wasPlaying = playing;
    playing = name==='running';
    if(!playing && clubSource){
      const start=clubSource.loopStart,length=cueBuffers.club.duration-start;
      clubOffset=start+((clubOffset-start+context.currentTime-clubStarted)%length);
      clubSource.stop();clubSource.disconnect();clubSource=null;
    }
    gain(clubLevel,playing?.48*clubRoom:0);
    if(name==='menu'||name==='results'||name==='arrest'){
      clearTimeout(clubStopTimer);clubStopTimer=null;
      if(clubSource){
          const start=clubSource.loopStart,length=cueBuffers.club.duration-start;
          clubOffset=start+((clubOffset-start+context.currentTime-clubStarted)%length);
          clubSource.stop();clubSource.disconnect();clubSource=null;
        }
      clubRoom=0;
      if(name==='menu')delete cueBuffers.club;
    }
    syncChase();
    if(name==='menu')chaseOffset=0;
    if(name==='paused'&&song)releaseVoice(song,pauseFade);
    if(name==='menu'||name==='arrest'||name==='results')stopSong();
    if(playing&&song)playSong(song);
    if (playing && !wasPlaying && clip?.paused) clip.play().catch(()=>{});
    if (name==='menu') stopClip();
    if (name==='menu' || name==='paused') { releaseCue(impactVoice); impactVoice=null; }
    if (name==='paused' && clip) clip.pause();
    if (!playing) { releaseCue(sirenVoice); sirenVoice=null; stopResident(); }
    volumes();
  }
  function syncChase(){
    if(playing && options.sound && context && !chaseSource && cueBuffers.chase){
      chaseSource=context.createBufferSource();
      chaseSource.buffer=cueBuffers.chase;
      chaseSource.loop=true;
      // Loop inside the encoded buffer so codec boundary padding never reaches playback.
      chaseSource.loopStart=window.KGChaseLoop.start;
      chaseSource.loopEnd=window.KGChaseLoop.end;
      chaseSource.connect(music);
      chaseStarted=context.currentTime;
      chaseSource.start(chaseStarted,chaseSource.loopStart+chaseOffset);
    }else if((!playing || !options.sound) && chaseSource){
      chaseOffset=(chaseOffset+context.currentTime-chaseStarted)%(chaseSource.loopEnd-chaseSource.loopStart);
      chaseSource.stop();
      chaseSource.disconnect();
      chaseSource=null;
    }
  }
  function configure(settings) {
    const wasMuted=!options.sound;
    options={...options,...settings};
    if (!options.sound) stopResident();
    if (wasMuted && options.sound && playing)prepareCues();
    syncChase();
    volumes();
  }
  function residentDuration(line) { return cueBuffers[line]?.duration || 0; }
  return {unlock,prepareCues,busSound,listenAt,event,mode,configure,residentDuration};
})();
