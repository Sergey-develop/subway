(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const audio = window.KGAudio;
  const fmt = new Intl.NumberFormat('ru-RU');
  const scripts = ['assets/vendor/three.min.js','assets/art/facade-data.js','assets/art/street-data.js',
    'assets/art/metro-data.js','assets/art/metro-poster-atlas.js','assets/art/entrance-data.js','assets/art/square-data.js','assets/art/station-data.js','assets/art/heritage-stone-data.js','assets/art/road-block-data.js','assets/art/street-surfaces.js','assets/art/city-masonry.js','assets/art/venues-data.js','assets/art/landscape-data.js',
    'assets/actors/police-data.js','assets/actors/bus-data.js','assets/actors/pickup-data.js','assets/audio/dinastiya-data.js','assets/audio/short-cues.js','assets/audio/chase-loop.js',
    'assets/actors/shopper-data.js','assets/actors/metro-catcher-data.js','js/sedan.js','js/actors.js','js/metro-catcher.js','js/shopper.js','assets/actors/runner-data.js','assets/actors/slider-data.js','js/runner.js','js/street-life.js','js/venues.js','js/office.js','js/entrance.js','js/station-square.js','assets/art/wayout-banner.js','assets/art/ticket-office-data.js','assets/art/market-shelves.js','js/market.js','js/world.js','js/film.js','js/traffic.js','js/run.js'];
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
    double:'Монеты и очки удваиваются',
    energy:'Энергетик повышает множитель очков'
  };
  const shownBuffTips = new Set();
  const buffChips = Object.keys(buffTips).map(type=>{
    const node=el('buff-'+type);
    return {type,node,time:el('time-'+type),fill:node.querySelector('.buff-track i')};
  });
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const hudAnimations=new WeakMap();
  let lastMultiplier=1, lastHundredMetres=0;
  function inkFeedback(node,frames,duration){
    hudAnimations.get(node)?.cancel();
    if(reducedMotion.matches || !node.animate) return;
    hudAnimations.set(node,node.animate(frames,{duration,easing:'cubic-bezier(.22,.85,.25,1)'}));
  }
  function popHud(node,scale){
    inkFeedback(node,[
      {transform:'scale(1)'},
      {transform:'scale('+scale+')',offset:.50},
      {transform:'scale(1)'}
    ],340);
  }
  const best = () => records[0]?.score || 0;
  function setText(id,value) {
    const node=el(id), text=String(value);
    if(node.textContent===text) return false;
    node.textContent=text; return true;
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
  // Keep the decoded interface art available across runs, including HUD states
  // that are initially hidden (boosts, underground, pause and results).
  let interfaceReady;
  const runArt=['bar','buff','can','coin','hooves-icon','hooves-word','loot','multi',
    'pause','pause-mark','score','zone','zone-gates'];
  function prepareInterface() {
    if(!interfaceReady){
      const art=runArt.map(async name=>{
        const image=new Image();
        image.src='assets/art/hud-'+name+'.webp';
        await image.decode();
        return image;
      });
      interfaceReady=Promise.all([...art,document.fonts.load('16px "Run Marker"')])
        .catch(error=>{interfaceReady=null;throw error;});
    }
    return interfaceReady;
  }
  function hidePanel() {
    el('veil').hidden=true; panel='';
    el('home').inert=false;
    if(mode==='menu') lastButton?.focus({preventScroll:true});
  }
  function openPanel(id,title,content,close=true) {
    if(!panel) lastButton=document.activeElement;
    panel=id; setText('panel-title',title);
    el('veil').classList.toggle('poster-page',id!=='pause');
    el('home').inert=true;
    el('panel').dataset.panel=id;
    el('panel-body').replaceChildren(content);
    el('close').hidden=!close; el('veil').hidden=false;
    el('panel').scrollTop=0;
    el('panel').querySelector('.panel-scroll').scrollTop=0;
    el('panel').focus({preventScroll:true});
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
    const body=node('div','records-board');
    if(records.length) {
      const table=node('table','records-table');
      table.setAttribute('aria-labelledby','panel-title');
      const heading=table.createTHead().insertRow();
      for (const label of ['Место','Очки','Дистанция']) {
        const cell=node('th','',label);
        cell.scope='col';
        heading.append(cell);
      }
      const list=table.createTBody();
      records.forEach((run,index)=>{
        const row=list.insertRow();
        row.className='record-row';
        const position=node('th');
        position.scope='row';
        position.append(node('span','record-place',String(index+1).padStart(2,'0')));
        const score=node('td','record-points',fmt.format(run.score));
        const distance=Number.isFinite(run.distance)?fmt.format(run.distance)+' м':'—';
        row.append(position,score,node('td','record-distance',distance));
      });
      body.append(table);
    } else {
      const empty=node('div','records-empty');
      empty.append(node('p','','Забегов пока нет'),button('Начать забег','record-start',()=>{
        hidePanel();
        start();
      }));
      body.append(empty);
    }
    openPanel('records','Рекорды',body);
  }
  function settingsScreen() {
    const body=node('div','mix-board');
    function field(key,label,type,choices) {
      const row=node('label','settings-row setting-'+type);
      const caption=node('span','setting-label',label);
      caption.id='setting-label-'+key;
      const control=node(type==='select'?'select':'input');
      control.id='setting-'+key;
      control.setAttribute('aria-labelledby',caption.id);
      const valueText=node('span','setting-value');
      valueText.setAttribute('aria-hidden','true');
      row.append(caption);
      if(type==='select') {
        for(const [value,text] of choices) control.add(new Option(text,value));
        control.value=String(settings[key]);
        const wrap=node('span','setting-select-box');
        wrap.append(control); row.append(wrap);
      } else {
        control.type=type;
        if(type==='range') {
          control.min='0'; control.max='100'; control.value=Math.round(settings[key]*100);
          const slider=node('span','hud-slider');
          slider.append(control,valueText); row.append(slider);
        } else {
          control.checked=settings[key];
          row.append(control,valueText);
        }
      }
      function readout() {
        if(type==='range') {
          const percent=control.value+'%';
          row.style.setProperty('--level',percent);
          control.setAttribute('aria-valuetext',percent);
          valueText.textContent=percent;
        } else if(type==='checkbox') valueText.textContent=control.checked?'Вкл.':'Выкл.';
      }
      control.addEventListener('input',()=>{
        if(type==='checkbox') settings[key]=control.checked;
        else if(type==='range') settings[key]=control.valueAsNumber/100;
        else settings[key]=control.value;
        readout(); audio.unlock(); syncOptions(); save('settings',settings);
      });
      readout(); body.append(row);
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
    const body=node('div','finish-summary');
    const points=Math.floor(stats.score);
    const score=node('strong','finish-score',fmt.format(points));
    if(points>=10000000) score.classList.add('long-score');
    const scoreLabel=node('span','finish-score-label',points>previousBest?'Очки · Новый личный рекорд':'Очки за забег');
    const metrics=node('dl','finish-metrics');
    const addMetric=(label,value,icon)=>{
      const metric=node('div'), term=node('dt','',label), amount=node('dd','',value);
      if(icon){
        const img=node('img'); img.src='assets/art/hud-'+icon+'.webp'; img.alt='';
        amount.prepend(img);
      }
      metric.append(term,amount);metrics.append(metric);
    };
    addMetric('Дистанция',fmt.format(Math.floor(stats.distance))+' м');
    addMetric('Личный рекорд',fmt.format(best()));
    addMetric('Sound Coins',fmt.format(stats.coins),'coin');
    addMetric('Энергетики',fmt.format(stats.energy),'can');
    body.append(scoreLabel,score,metrics,buttons('Бежать ещё',start,'В главное меню',()=>engine.menu()));
    openPanel('results','Задержан!',body,false);
  }
  function progress(stats) {
    if(!stats) return;
    const points=Math.floor(stats.score);
    el('hud').classList.toggle('needs-room',stats.zone.length>15 || points>=10000 || stats.multiplier>=10);
    if(setText('score',fmt.format(points))){
      const length=String(points).length;
      el('score').dataset.digits=length>6?'long':length>4?'medium':'short';
    }
    if(setText('multi','×'+stats.multiplier)){
      const badge=el('multi');
      badge.style.setProperty('--multiplier',stats.multiplier);
      if(mode==='running' && stats.multiplier>lastMultiplier) popHud(badge,1.22);
    }
    lastMultiplier=stats.multiplier;
    setText('coins',fmt.format(stats.coins));setText('energy',stats.energy);
    for(const chip of buffChips){
      const remaining=stats.buffs[chip.type];
      chip.node.hidden=remaining<=0 || !['running','paused'].includes(mode);
      if(!chip.node.hidden){
        chip.time.max=stats.buffDurations[chip.type];
        chip.time.value=remaining;
        chip.fill.style.transform='scaleX('+chip.time.position+')';
      }
    }
    const zoneLabel=stats.zone==='Китайгородская стена'?'Китай\u00adгородская стена':stats.zone;
    const zoneChanged=setText('zone',zoneLabel);
    if(zoneChanged) el('zone').classList.toggle('zone-gates',stats.zone==='Турникетный зал');
    const metres=Math.floor(stats.distance), hundredMetres=Math.floor(metres/100);
    setText('distance',fmt.format(metres)+' м');
    if(mode==='running' && (zoneChanged || hundredMetres>lastHundredMetres))
      popHud(el('zone').parentElement,zoneChanged?1.13:1.09);
    lastHundredMetres=hundredMetres;
    el('tip').hidden=mode!=='running'||!hintThisRun||stats.distance>48;
  }
  function changeState(next,stats) {
    mode=next; el('stage').dataset.mode=mode; audio.mode(mode);
    if(mode==='menu'||mode==='arrest'||mode==='results')el('million-sticker').hidden=true;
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
    if(name==='chaseStart') toast('«Стоять!»',1100);
    if(name==='arrest') toast('«Добегался»',1450);
    if(name==='million')el('million-sticker').hidden=false;
    if(name==='resident' && (data.text || typeof data==='string')) toast('«'+(data.text||data)+'»',Math.max(2100, audio.residentDuration(data.text||data)*1000));
    if(name==='hit') toast('Погоня близко',1200);
    if(name==='coin' || name==='energy'){
      const icon=el(name==='coin'?'coins':'energy').previousElementSibling;
      inkFeedback(icon,[{transform:'scale(1.16) rotate(-8deg)'},{transform:'none'}],145);
    }
    const pickup=name==='energy'?'energy':name==='buff'?data.type:null;
    if(pickup && buffTips[pickup]){
      progress(engine.stats);
      inkFeedback(el('buff-'+pickup),[
        {opacity:.55,transform:'translateX(-12px) rotate(-2deg) scale(.96)'},
        {opacity:1,transform:'translateX(1px) scale(1.02)',offset:.68},
        {opacity:1,transform:'none'}
      ],245);
      if(!shownBuffTips.has(pickup)){
        shownBuffTips.add(pickup);
        toast(buffTips[pickup],2000);
      }
    }
    if(name==='smoke') toast('Машины в дыму!',1400);
  }
  async function start() {
    if(el('play').disabled) return;
    let loadingStage='файлы и интерфейс';
    el('play').disabled=true;el('settings').disabled=true;el('records').disabled=true;
    setText('play-label','Загрузка моделей…');el('error').hidden=true;
    audio.unlock();
    try {
      await Promise.all([loadScripts(),prepareInterface()]);
      loadingStage='модели и аудио';
      await Promise.all([window.KGActors.ready,window.KGActors.runnerReady,window.KGActors.shopperReady,window.KGActors.metroReady,window.KGActors.busReady,window.KGSedan.ready,window.KGWorld.prepareSky(),audio.prepareCues()]);
      if(!engine) {
        loadingStage='создание 3D';
        setText('play-label','Подготовка карты…');
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        engine=window.KGRun.create(el('game'),{onState:changeState,onStats:progress,onEvent:gameEvent,onBusSound:audio.busSound,onListen:audio.listenAt},settings);
        window.kg=engine;
      }
      loadingStage='подготовка карты';
      await engine.prepare(fraction=>{
        loadingStage='подготовка карты · '+Math.floor(fraction*100)+'%';
        setText('play-label','Карта · '+Math.floor(fraction*100)+'%');
      });
      loadingStage='начало забега';
      audio.mode('menu');
      previousBest=best();lastSaved=false;hintThisRun=!hintSeen;
      el('toast').hidden=true; engine.start(); hintSeen=true; save('hintSeen',true);
    } catch (error) {
      console.error(error);
      if(engine && mode!=='menu') engine.menu();
      const detail=error?.message || String(error);
      setText('error','Не удалось запустить игру. Этап: '+loadingStage+'. '+detail);
      el('error').hidden=false;
    } finally {
      el('play').disabled=false;el('settings').disabled=false;el('records').disabled=false;
      setText('play-label','Начать забег');
    }
  }
  function closePanel() { if(panel==='pause') engine.resume(); else if(panel!=='results') hidePanel(); }
  el('records').onclick=recordScreen; el('settings').onclick=settingsScreen;
  el('million-sticker').onanimationend=e=>{
    if(e.target===e.currentTarget)el('million-sticker').hidden=true;
  };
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
