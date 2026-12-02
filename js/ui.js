(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const audio = window.KGAudio;
  const fmt = new Intl.NumberFormat('ru-RU');
  const scripts = ['assets/vendor/three.min.js','assets/art/facade-data.js','assets/art/street-data.js',
    'assets/art/metro-data.js','assets/art/entrance-data.js','assets/art/square-data.js','assets/art/station-data.js','assets/art/street-surfaces.js','assets/art/venues-data.js','assets/art/landscape-data.js',
    'assets/actors/police-data.js','assets/actors/bus-data.js','assets/actors/pickup-data.js','assets/audio/dinastiya-data.js','assets/audio/short-cues.js',
    'assets/actors/shopper-data.js','assets/actors/metro-catcher-data.js','js/sedan.js','js/actors.js','js/metro-catcher.js','js/shopper.js','assets/actors/runner-data.js','assets/actors/slider-data.js','js/runner.js','js/street-life.js','js/venues.js','js/office.js','js/entrance.js','js/station-square.js','assets/art/wayout-banner.js','assets/art/ticket-office-data.js','js/world.js','js/film.js','js/traffic.js','js/run.js'];
  const defaults = {sound:true,volume:.65,quality:'auto',skin:1,density:.58,npcs:.65,events:.60};
  function read(key,fallback) {
    try { return JSON.parse(localStorage.getItem('kgrun.'+key)) ?? fallback; }
    catch { return fallback; }
  }
  function save(key,value) {
    try { localStorage.setItem('kgrun.'+key,JSON.stringify(value)); } catch {}
  }
  const settings = {...defaults,...read('settings',{})};
  const stored = read('runs',[]);
  let records = Array.isArray(stored) ? stored.filter(x=>x && Number.isFinite(x.score)).slice(0,10) : [];
  let engine, loading, panel = '', mode = 'menu', lastButton, toastTimer, previousBest = 0, lastSaved = false;
  let hintSeen = Boolean(read('hintSeen',false)), hintThisRun = false;
  const buffTips = {
    magnet:'Моггнит притягивает Sound Coins',
    hooves:'В копытах можно перепрыгнуть машину',
    double:'Монеты и очки удваиваются'
  };
  const shownBuffTips = new Set();
  const buffChips = Object.keys(buffTips).map(type=>({type,node:el('buff-'+type),time:el('time-'+type)}));
  const best = () => records[0]?.score || 0;
  function setText(id,value) {
    const node=el(id), text=String(value);
    if(node.textContent!==text) node.textContent=text;
  }
  function syncOptions() {
    audio.configure(settings); engine?.setSettings(settings);
    const mute=el('mute');
    mute.querySelector('use').setAttribute('href',settings.sound?'#i-sound':'#i-mute');
    mute.setAttribute('aria-label',settings.sound?'Выключить звук':'Включить звук');
    mute.title=settings.sound?'Выключить звук':'Включить звук';
    setText('best',fmt.format(best()));
  }
  function loadScripts() {
    if(loading) return loading;
    loading = Promise.all(scripts.map(src=>new Promise((resolve,reject)=>{
      const sc=document.createElement('script');
      sc.async=false; sc.onload=resolve; sc.onerror=()=>reject(new Error('Файл игры не открылся — '+src));
      sc.src=src; document.head.appendChild(sc);
    })));
    return loading;
  }
  function hidePanel() {
    el('veil').hidden=true; panel='';
    if(mode==='menu') lastButton?.focus({preventScroll:true});
  }
  function openPanel(id,title,content,close=true) {
    if(!panel) lastButton=document.activeElement;
    panel=id; setText('panel-title',title);
    el('panel-body').replaceChildren(content);
    el('close').hidden=!close; el('veil').hidden=false;
    el('panel').scrollTop=0; el('panel').focus({preventScroll:true});
  }
  function node(tag,className,text) {
    const n=document.createElement(tag); if(className) n.className=className;
    if(text!==undefined) n.textContent=text;
    return n;
  }
  function button(label,style,fn) {
    const b=node('button',style,label); b.type='button'; b.addEventListener('click',fn); return b;
  }
  function buttons(primaryLabel,primaryAction,secondaryLabel,secondaryAction) {
    const row=node('div','result-buttons');
    row.append(button(primaryLabel,'primary',primaryAction),button(secondaryLabel,'secondary',secondaryAction));
    return row;
  }
  function recordScreen() {
    const body=node('div');
    if(!records.length) body.append(node('p','','Завершите первый забег, чтобы здесь появился результат.'));
    records.forEach((r,i)=>{
      const row=node('div','record-row');
      row.append(node('span','',String(i+1).padStart(2,'0')),node('small','',fmt.format(r.distance)+' м'),node('strong','',fmt.format(r.score)));
      body.append(row);
    });
    openPanel('records','Рекорды',body);
  }
  function settingsScreen() {
    const body=node('div');
    function field(key,label,type,choices) {
      const row=node('label','settings-row'); row.append(node('span','',label));
      let control;
      if(type==='select') {
        control=node('select');
        choices.forEach(([value,text])=>{const o=node('option','',text);o.value=value;control.append(o);});
        control.value=String(settings[key]);
      } else {
        control=node('input'); control.type=type;
        if(type==='range') {control.min='0';control.max='100';control.value=Math.round(settings[key]*100);}
        else control.checked=settings[key];
      }
      control.addEventListener('input',()=>{
        let value=control.value;
        if(type==='checkbox') value=control.checked;
        if(type==='range') value=Number(value)/100;
        if(key==='skin') value=Number(value);
        settings[key]=value; audio.unlock(); syncOptions(); save('settings',settings);
      });
      row.append(control); body.append(row);
    }
    field('sound','Звук','checkbox');
    field('volume','Громкость','range');
    field('quality','Графика','select',[['auto','Авто'],['low','Экономная'],['high','Высокая']]);
    field('density','Препятствия','range'); field('npcs','Прохожие','range'); field('events','События на улице','range');
    openPanel('settings','Настройки',body);
  }
  function pauseScreen() {
    const body=buttons('Продолжить',()=>engine.resume(),'В главное меню',()=>engine.menu());
    openPanel('pause','Пауза',body);
  }
  function results(stats) {
    if(!lastSaved){
      records.push({score:Math.floor(stats.score),distance:Math.floor(stats.distance)});
      records.sort((a,b)=>b.score-a.score || b.distance-a.distance); records=records.slice(0,10);
      save('runs',records); lastSaved=true; setText('best',fmt.format(best()));
    }
    const body=node('div'); body.append(node('strong','result-score',fmt.format(stats.score)),node('p','',stats.score>previousBest?'Новый личный рекорд':'Очки за забег'));
    for (const [label,value] of [['Дистанция',fmt.format(Math.floor(stats.distance))+' м'],['Sound Coins',fmt.format(stats.coins)],['Энергетики',stats.energy],['Личный рекорд',fmt.format(best())]]) {
      const row=node('div','result-row'); row.append(node('span','',label),node('strong','',value)); body.append(row);
    }
    body.append(buttons('Бежать ещё',start,'В главное меню',()=>engine.menu()));
    openPanel('results','Задержан!',body,false);
  }
  function progress(stats) {
    if(!stats) return;
    setText('score',fmt.format(Math.floor(stats.score))); setText('multi','×'+stats.multiplier);
    setText('coins',fmt.format(stats.coins));setText('energy',stats.energy);
    for(const chip of buffChips){
      const seconds=Math.ceil(stats.buffs?.[chip.type]||0);
      if(chip.node.hidden!==(seconds<=0))chip.node.hidden=seconds<=0;
      if(seconds>0){
        const label=seconds+' с';
        if(chip.time.textContent!==label)chip.time.textContent=label;
      }
    }
    setText('zone',stats.zone);setText('distance',fmt.format(Math.floor(stats.distance))+' м');
    audio.setClub(stats.clubGain);
    el('tip').hidden=mode!=='running'||!hintThisRun||stats.distance>48;
  }
  function changeState(next,stats) {
    mode=next; el('stage').dataset.mode=mode; audio.mode(mode);
    el('home').hidden=mode!=='menu';
    el('hud').hidden=!['running','paused','arrest'].includes(mode);
    if(mode==='paused') pauseScreen();
    else if(mode==='results') results(stats);
    else hidePanel();
    if(mode==='menu') {el('toast').hidden=true;el('tip').hidden=true;}
    progress(stats);
  }
  function toast(message,duration=1700) {
    clearTimeout(toastTimer); setText('toast',message); el('toast').hidden=false;
    toastTimer=setTimeout(()=>{el('toast').hidden=true;},duration);
  }
  function gameEvent(name,data={}) {
    audio.event(name,data);
    if(name==='million') toast('ПЕРВЫЙ МИЛЛИОН!',2800);
    if(name==='resident' && (data.text || typeof data==='string')) toast('«'+(data.text||data)+'»',2100);
    if(name==='hit') toast('Погоня близко',1200);
    if(name==='buff' && buffTips[data.type] && !shownBuffTips.has(data.type)){
      shownBuffTips.add(data.type);
      toast(buffTips[data.type],2000);
    }
    if(name==='smoke') toast('Машины в дыму!',1400);
  }
  async function start() {
    if(el('play').disabled) return;
    el('play').disabled=true;el('settings').disabled=true;el('records').disabled=true;
    setText('play-label','Загрузка моделей…');el('error').hidden=true;
    audio.unlock();
    try {
      await loadScripts();
      await Promise.all([window.KGActors.ready,window.KGActors.runnerReady,window.KGActors.shopperReady,window.KGActors.metroReady,window.KGActors.busReady,window.KGSedan.ready,window.KGWorld.prepareSky(),audio.prepareCues()]);
      if(!engine) {
        setText('play-label','Подготовка карты…');
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        engine=window.KGRun.create(el('game'),{onState:changeState,onStats:progress,onEvent:gameEvent,onBusSound:audio.busSound},settings);
        window.kg=engine;
      }
      await engine.prepare(fraction=>setText('play-label','Карта · '+Math.floor(fraction*100)+'%'));
      audio.mode('menu');
      previousBest=best();lastSaved=false;hintThisRun=!hintSeen;
      el('toast').hidden=true; engine.start(); hintSeen=true; save('hintSeen',true);
    } catch (error) {
      console.error(error);
      if(engine && mode!=='menu') engine.menu();
      const missing=error.message?.startsWith('Файл игры');
      setText('error',missing?error.message+'. Распакуйте всю папку игры.':'Не удалось запустить 3D. Проверьте аппаратное ускорение в браузере и откройте игру снова.');
      el('error').hidden=false;
    } finally {
      el('play').disabled=false;el('settings').disabled=false;el('records').disabled=false;
      setText('play-label','Начать забег');
    }
  }
  function closePanel() { if(panel==='pause') engine.resume(); else if(panel!=='results') hidePanel(); }
  el('records').onclick=recordScreen; el('settings').onclick=settingsScreen;
  el('play').onclick=start; el('pause').onclick=()=>engine?.pause();el('close').onclick=closePanel;
  el('veil').addEventListener('click',e=>{if(e.target===el('veil')) closePanel();});
  el('mute').onclick=()=>{settings.sound=!settings.sound;audio.unlock();syncOptions();save('settings',settings);};
  document.addEventListener('keydown',e=>{
    if (e.key==='Tab' && panel) {
      const targets=[...el('panel').querySelectorAll('button:not([hidden]),input,select')];
      const first=targets[0],last=targets[targets.length-1];
      if(e.shiftKey && [first,el('panel')].includes(document.activeElement)){e.preventDefault();last?.focus();}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
    }
    if(e.repeat) return;
    if(e.key==='Escape' && mode==='menu' && panel) closePanel();
    if(e.key==='Enter' && !panel && mode==='menu' && !['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)) start();
  });
  syncOptions();
})();
