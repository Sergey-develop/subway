(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const audio = window.KGAudio;
  const fmt = new Intl.NumberFormat('ru-RU');
  const sharedAssets=['assets/vendor/three.min.js','assets/actors/runner-data.js'];
  const modelSource='js/model-source.js';
  const shopScripts=[...sharedAssets,modelSource,'js/shop-preview.js?v=character-lod-v2'];
  const runScripts = [...sharedAssets,'assets/art/facade-data.js','assets/art/street-data.js',
    'assets/art/metro-data.js','assets/art/metro-poster-atlas.js','assets/art/entrance-data.js','assets/art/square-data.js','assets/art/station-data.js','assets/art/heritage-stone-data.js','assets/art/road-block-data.js','assets/art/street-obstacle-data.js','assets/art/street-surfaces.js','assets/art/city-masonry.js','assets/art/venues-data.js','assets/art/club-room-data.js','assets/art/landscape-data.js',
    'assets/actors/police-data.js','assets/actors/bus-data.js','assets/actors/pickup-data.js','assets/audio/dinastiya-data.js','assets/audio/short-cues.js?v=pages-audio2','assets/audio/chase-loop.js?v=pages-audio2',
    'assets/actors/shopper-data.js','assets/actors/metro-catcher-data.js',modelSource,'js/comic-ink.js','js/sedan.js','js/actors.js?v=double-case','js/metro-catcher.js','js/shopper.js?v=retarget-street-walk','assets/actors/slider-data.js','js/runner.js?v=character-lod-v2','js/street-life.js','js/venues.js?v=club-strobes','js/office.js','js/entrance.js','js/station-square.js','assets/art/wayout-banner.js','assets/art/ticket-office-data.js','assets/art/market-shelves.js','js/market.js','js/street-reflections.js?v=soft-glints','js/world.js?v=metro-frame','js/film.js?v=clean-aura','js/traffic.js?v=clean-aura','js/run.js?v=pickup-hud'];
  const defaults = {sound:true,volume:.65,quality:'auto',skin:1,density:.58,npcs:.65,events:.60};
  function read(key,fallback) {
    try { return JSON.parse(localStorage.getItem('kgrun.'+key)) ?? fallback; }
    catch { return fallback; }
  }
  function save(key,value) {
    try { localStorage.setItem('kgrun.'+key,JSON.stringify(value)); } catch {}
  }
  const characters=[
    {skin:1,name:'Грязнулька',chosen:'выбрана',description:'Знает все короткие пути Китай-города.',art:'shop-runner.webp'},
    {skin:2,name:'Гопник',chosen:'выбран',description:'Свой в каждом дворе.',art:'shop-gopnik.webp',unlock:'gopnik',price:15000},
    {skin:3,name:'Мэдкид',chosen:'выбран',description:'На своей волне даже в погоне.',art:'shop-madkid.webp',unlock:'madkid',price:20000},
    {skin:4,name:'Анимешник',chosen:'выбран',description:'Спешит на следующий фестиваль.',art:'shop-anime.webp',unlock:'anime',price:10000}
  ];
  const emptyWallet={coins:0,gopnik:false,madkid:false,anime:false,skin:1};
  function readWallet(){
    const saved=read('wallet',emptyWallet);
    const coins=Number.isSafeInteger(saved.coins)&&saved.coins>=0?saved.coins:0;
    const owned={gopnik:saved.gopnik===true,madkid:saved.madkid===true,anime:saved.anime===true};
    const skin=characters.find(item=>item.skin===saved.skin&&(!item.unlock||owned[item.unlock]))?.skin??1;
    return {coins,...owned,skin};
  }
  let wallet=readWallet(), coinsCredited=0, pendingCoins=0, walletTimer;
  function commitWallet(next){
    localStorage.setItem('kgrun.wallet',JSON.stringify(next));
    wallet=next;
    pendingCoins=0;
  }
  function flushCoins(){
    clearTimeout(walletTimer);
    walletTimer=undefined;
    if(!pendingCoins)return;
    const latest=readWallet();
    try{commitWallet({...latest,coins:latest.coins+pendingCoins});}catch(error){
      console.warn('Не удалось сохранить монеты.',error);
    }
  }
  function creditCoins(runTotal){
    if(!Number.isSafeInteger(runTotal)||runTotal<=coinsCredited)return;
    pendingCoins+=runTotal-coinsCredited;
    coinsCredited=runTotal;
    if(walletTimer===undefined)walletTimer=setTimeout(flushCoins,220);
  }
  window.addEventListener('pagehide',flushCoins);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flushCoins();});
  const settings = {...defaults,...read('settings',{}),skin:wallet.skin};
  const stored = read('runs',[]);
  let records = Array.isArray(stored) ? stored.filter(x=>x && Number.isFinite(x.score)).slice(0,10) : [];
  let engine, panel = '', mode = 'menu', lastButton, toastTimer, lastSaved = false;
  let hintSeen = Boolean(read('hintSeen',false)), hintThisRun = false;
  const buffTips = {
    magnet:'Моггнит притягивает WAY Coins',
    hooves:'В копытах можно перепрыгнуть машину',
    double:'Монеты и очки удваиваются',
    energy:'Энергетик ускоряет бег на 6,5 секунды'
  };
  const shownBuffTips = new Set();
  const buffChips = Object.keys(buffTips).map(type=>{
    const node=el('buff-'+type);
    return {type,node,time:el('time-'+type),fill:node.querySelector('.buff-track i')};
  });
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const touchGame=window.matchMedia('(pointer: coarse)').matches;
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
  const onlineResult=()=>records.find(run=>Number.isSafeInteger(run.score)&&run.score>0&&Number.isSafeInteger(run.distance)&&run.distance>=0);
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
  const scriptCache=new Map();
  function loadScript(src) {
    if(!scriptCache.has(src)){
      const sc=document.createElement('script');
      // Fetch concurrently, but execute the data files in their declared order.
      // The chase loop extends the cue table created by the preceding script.
      sc.async=false;
      const task=deadline(new Promise((resolve,reject)=>{
        sc.onload=resolve;
        sc.onerror=()=>reject(new Error('Файл игры не открылся — '+src+'.'));
        sc.src=src; document.head.appendChild(sc);
      }),90000,'Файл игры не ответил — '+src+'.').catch(error=>{
        scriptCache.delete(src);sc.remove();throw error;
      });
      scriptCache.set(src,task);
    }
    return scriptCache.get(src);
  }
  async function loadScripts(scripts,progress=()=>{}) {
    let count=0;
    const done=()=>progress(++count/scripts.length);
    const data=scripts.filter(src=>!src.startsWith('js/'));
    const modules=scripts.filter(src=>src.startsWith('js/'));
    // Fetch module sources alongside the data, then evaluate in dependency order.
    const hints=modules.filter(src=>!scriptCache.has(src)).map(src=>{
      const link=document.createElement('link');
      link.rel='preload';link.as='script';link.href=src;document.head.appendChild(link);
      return link;
    });
    try {
      await Promise.all(data.map(src=>loadScript(src).then(done)));
      for(const src of modules){await loadScript(src);done();}
    } finally {for(const link of hints)link.remove();}
  }
  let hudArt;
  function warmHud() {
    if(hudArt)return hudArt;
    const names=['bar','buff','hooves-word','loot','multi','pause','score','zone','zone-gates'];
    const images=names.map(name=>{
      const image=new Image();
      image.src='assets/art/hud-'+name+'.webp';
      return image.decode().catch(()=>{});
    });
    const labels=['Стоять!','Добегался',...Object.values(buffTips)].join(' ');
    hudArt=Promise.all([...images,document.fonts?.load('16px "Run Marker"',labels).catch(()=>{})]);
    return hudArt;
    document.fonts?.load('16px "Run Marker"').catch(()=>{});
  }
  const menuScreens=new Map([['shop',shopScreen],['records',recordScreen],['settings',settingsScreen]]);
  let disposeShopPreview,refreshShopWallet,returningHome=false;
  function hidePanel() {
    if(history.state?.runnerMenu){
      const state={...history.state};
      delete state.runnerMenu;
      history.replaceState(state,'');
    }
    disposeShopPreview?.();
    disposeShopPreview=refreshShopWallet=null;
    el('veil').hidden=true; panel='';
    el('home').inert=false;
    if(mode==='menu'&&lastButton){
      const target=el('home').contains(lastButton)&&!lastButton.disabled?lastButton:el('play');
      target.focus({preventScroll:true});
    }
  }
  function openPanel(id,title,content,close=true) {
    if(menuScreens.has(id)&&history.state?.runnerMenu!==id){
      history.pushState({...history.state,runnerMenu:id},'');
    }
    if(panel==='shop'&&id!=='shop'){
      disposeShopPreview?.();
      disposeShopPreview=refreshShopWallet=null;
    }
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
  function runsTable(runs,shared=false){
    const table=node('table','records-table');
    table.setAttribute('aria-labelledby','panel-title');
    const heading=table.createTHead().insertRow();
    const columns=shared?['Место','Игрок','Очки','Метры']:['Место','Очки','Дистанция'];
    for(const label of columns){
      const cell=node('th','',label);
      cell.scope='col';heading.append(cell);
    }
    const list=table.createTBody();
    runs.forEach((run,index)=>{
      const row=list.insertRow();row.className='record-row';
      row.dataset.rank=String(run.rank??index+1);
      if(run.you)row.classList.add('record-you');
      const position=node('th');position.scope='row';
      position.append(node('span','record-place',row.dataset.rank));
      row.append(position);
      if(shared)row.append(node('td','record-player',run.player+(run.you?' · вы':'')));
      const distance=Number.isFinite(run.distance)?fmt.format(run.distance)+(shared?'':' м'):'—';
      row.append(node('td','record-points',fmt.format(run.score)),node('td','record-distance',distance));
    });
    return table;
  }
  function nicknameForm(onSaved){
    const form=node('form','nickname-form');
    const label=node('label','settings-row','Ник в общем рейтинге');
    const input=node('input','nickname-input');
    input.type='text';input.maxLength=24;input.required=true;
    input.autocomplete='nickname';input.placeholder='Введите ник';
    try{input.value=localStorage.getItem('kgrun.nickname')||'';}catch{}
    label.append(input);
    const feedback=node('p','nickname-status');
    feedback.setAttribute('role','status');
    const saveName=node('button','primary','Сохранить ник');
    saveName.type='submit';
    form.append(label,saveName,feedback);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(saveName.disabled)return;
      const nickname=input.value.trim();
      if(!nickname){
        feedback.textContent='Введите ник от 1 до 24 символов.';
        input.focus();
        return;
      }
      saveName.disabled=true;feedback.textContent='Сохранение…';
      try{
        await window.KGLeaderboard.setNickname(nickname);
        input.value=nickname;
        feedback.textContent='Ник сохранён';
        onSaved?.(nickname);
      }catch{
        feedback.textContent='Не удалось сохранить ник. Попробуйте ещё раз.';
      }finally{saveName.disabled=false;}
    });
    return form;
  }
  function recordScreen(){
    const body=node('div','records-board');
    const tabs=node('div','ranking-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Вид рейтинга');
    const status=node('p','ranking-status');
    status.setAttribute('role','status');
    const header=node('div','ranking-header');
    const profile=node('details','ranking-profile');
    const profileTitle=node('summary','','Задать ник');
    let sharedOffset=0;
    const profileForm=nicknameForm(nickname=>{
      profileTitle.textContent='Изменить ник · '+nickname;
      if(body.isConnected&&selected)showShared(sharedOffset);
    });
    const savedNickname=profileForm.querySelector('input').value;
    profile.open=!savedNickname;
    if(savedNickname)profileTitle.textContent='Изменить ник · '+savedNickname;
    profile.append(profileTitle,profileForm);
    header.append(profile,status);
    const viewport=node('div','ranking-viewport');
    const content=node('div','ranking-content');
    content.tabIndex=0;
    content.setAttribute('role','region');
    content.setAttribute('aria-label','Результаты забегов');
    let revision=0, selected, incoming, outgoing;
    const sharedTab=button('Общий рейтинг','ranking-button',()=>showShared(0));
    const personalTab=button('Мои забеги','ranking-button',showPersonal);
    tabs.append(sharedTab,personalTab);viewport.append(content);body.append(tabs,header,viewport);
    function replaceResults(direction,...children){
      incoming?.cancel();
      if(content.firstChild || !direction || reducedMotion.matches){
        outgoing?.remove();
        outgoing=null;
      }
      if(direction && !reducedMotion.matches && content.animate){
        if(content.firstChild){
          const previous=content.cloneNode(true);
          previous.classList.add('ranking-outgoing');
          previous.setAttribute('aria-hidden','true');
          previous.inert=true;
          viewport.append(previous);
          previous.scrollTop=content.scrollTop;
          outgoing=previous;
          previous.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:`translateX(${-14*direction}px)`}],
            {duration:160,easing:'cubic-bezier(.4,0,.7,1)'}).onfinish=()=>previous.remove();
        }
        if(children.length)incoming=content.animate(
          [{opacity:0,transform:`translateX(${14*direction}px)`},{opacity:1,transform:'translateX(0)'}],
          {duration:220,easing:'cubic-bezier(.23,1,.32,1)'});
      }
      content.replaceChildren(...children);
      content.scrollTop=0;
    }
    function select(shared){
      const direction=selected===undefined||selected===shared?0:shared?-1:1;
      selected=shared;
      profile.hidden=!shared;
      tabs.dataset.selected=shared?'shared':'personal';
      sharedTab.setAttribute('aria-pressed',String(shared));
      personalTab.setAttribute('aria-pressed',String(!shared));
      return direction;
    }
    function emptyBoard(message){
      const empty=node('div','records-empty');
      empty.append(node('p','',message),button('Начать забег','record-start',()=>{hidePanel();start();}));
      return empty;
    }
    function showPersonal(){
      revision++;
      const direction=select(false);
      status.textContent='Сохранено забегов: '+fmt.format(records.length);
      replaceResults(direction,records.length?runsTable(records):emptyBoard('Забегов пока нет'));
    }
    function unavailable(message,offset,direction){
      status.textContent='Рейтинг недоступен';
      const empty=node('div','records-empty');
      empty.append(node('p','',message),button('Обновить','ranking-button',()=>showShared(offset)));
      replaceResults(direction,empty);
    }
    async function showShared(offset){
      sharedOffset=offset;
      const request=++revision,direction=select(true);
      status.textContent='Загружаем рейтинг…';
      replaceResults(direction);
      try{
        const page=await window.KGLeaderboard.load(offset,onlineResult());
        if(request!==revision||!body.isConnected)return;
        if(!page.available){
          unavailable('Общий рейтинг появится после подключения сервера. Мои забеги доступны.',offset,direction);
          return;
        }
        const note=page.me?'Ваше место: '+fmt.format(page.me.rank)+' из '+fmt.format(page.total)
          :page.total?'Игроков: '+fmt.format(page.total):'В рейтинге пока нет результатов.';
        status.textContent=note;
        if(!page.entries.length&&!page.total){
          replaceResults(direction,emptyBoard('Завершите забег, чтобы попасть в рейтинг.'));
          return;
        }
        replaceResults(direction,runsTable(page.entries,true));
        const pagination=node('div','ranking-pages');
        const previous=button('← Назад','ranking-button',()=>showShared(page.offset-page.pageSize));
        const next=button('Далее →','ranking-button',()=>showShared(page.offset+page.pageSize));
        previous.disabled=page.offset===0;
        next.disabled=page.offset+page.pageSize>=page.total;
        if(!previous.disabled||!next.disabled){
          const range=node('span','ranking-range',(page.offset+1)+'–'+(page.offset+page.entries.length)+' из '+fmt.format(page.total));
          pagination.append(previous,range,next);content.append(pagination);
        }
      }catch{
        if(request===revision&&body.isConnected)unavailable('Сейчас рейтинг недоступен. Результаты отправятся при следующем подключении.',offset,direction);
      }
    }
    openPanel('records','Рекорды',body);
    showShared(0);
  }
  function shopScreen(){
    flushCoins();
    wallet=readWallet();
    let index=wallet.skin===1&&!wallet.gopnik?1:characters.findIndex(item=>item.skin===wallet.skin);
    let preview,revision=0,swipe;
    const body=node('div','shop-board');
    const balance=node('div','shop-balance');
    const balanceLabel=node('span','shop-balance-label','Баланс');
    const balanceValue=node('strong','shop-balance-value');
    balance.append(balanceLabel,balanceValue);
    const status=node('p','shop-status');
    status.id='shop-feedback';
    status.setAttribute('role','status');
    const stage=node('div','shop-stage');
    const ownership=node('span','shop-ownership');
    const position=node('span','shop-position');
    position.setAttribute('aria-hidden','true');
    const picture=node('div','shop-loading','Загрузка персонажа…');picture.setAttribute('role','status');
    const canvas=node('canvas','shop-canvas');canvas.hidden=true;canvas.setAttribute('aria-hidden','true');
    const title=node('h3','shop-name');
    const description=node('p','shop-description');
    const details=node('div','shop-details');
    const checkout=node('div','shop-checkout');
    const action=button('','primary shop-action',selectSkin);
    const previous=button('‹','shop-arrow shop-arrow-prev',()=>browse(-1));
    const next=button('›','shop-arrow shop-arrow-next',()=>browse(1));
    previous.setAttribute('aria-label','Предыдущий персонаж');
    next.setAttribute('aria-label','Следующий персонаж');
    const selectors=node('div','shop-selectors');
    selectors.setAttribute('role','group');selectors.setAttribute('aria-label','Персонажи');
    const tabs=characters.map((character,slot)=>{
      const tab=button('','shop-tab',()=>{
        if(index!==slot){index=slot;displayCharacter();}
      });
      const portrait=node('span','shop-portrait');
      portrait.setAttribute('aria-hidden','true');
      portrait.style.backgroundImage='url("assets/art/'+character.art+'")';
      tab.append(portrait,node('span','shop-tab-name',character.name));
      selectors.append(tab);
      return tab;
    });
    stage.append(picture,canvas,ownership,position,previous,next);
    checkout.append(balance,action,status);
    details.append(title,description,checkout);
    body.append(stage,selectors,details);

    function refresh(){
      wallet=readWallet();
      const available=wallet.coins+pendingCoins;
      balanceValue.textContent=fmt.format(available)+' WAY Coins';
      const {skin,chosen,unlock,price}=characters[index];
      const selected=wallet.skin===skin,locked=unlock&&!wallet[unlock];
      ownership.textContent=selected?'В забеге':locked?'Закрыт':'В коллекции';
      ownership.dataset.state=selected?'equipped':locked?'locked':'owned';
      position.textContent=(index+1)+' / '+characters.length;
      action.textContent=selected?chosen[0].toUpperCase()+chosen.slice(1):locked?'Купить · '+fmt.format(price)+' WAY Coins':'Выбрать';
      action.disabled=selected||Boolean(locked&&available<price);
      status.textContent=locked&&available<price?'Не хватает '+fmt.format(price-available)+' WAY Coins.':'';
      if(status.textContent)action.setAttribute('aria-describedby',status.id);
      else action.removeAttribute('aria-describedby');
      tabs.forEach((tab,slot)=>{
        const character=characters[slot],equipped=wallet.skin===character.skin;
        const state=equipped?'в забеге':character.unlock&&!wallet[character.unlock]?'закрыт':'в коллекции';
        tab.setAttribute('aria-label',character.name+', '+state);
        tab.setAttribute('aria-pressed',String(index===slot));
        tab.classList.toggle('is-equipped',equipped);
      });
    }
    function selectSkin(){
      const {skin,name,chosen,unlock,price}=characters[index];
      const latest=readWallet();
      latest.coins+=pendingCoins;
      if(unlock&&!latest[unlock]){
        if(latest.coins<price){
          refresh();
          return;
        }
        latest.coins-=price;
        latest[unlock]=true;
      }
      try{commitWallet({...latest,skin});}catch{
        status.textContent='Не удалось сохранить выбор персонажа. Попробуйте ещё раз.';
        return;
      }
      settings.skin=wallet.skin;
      engine?.setSettings(settings);
      refresh();
      status.textContent=name+' '+chosen+' для следующего забега.';
    }
    function browse(direction){
      index=(index+direction+characters.length)%characters.length;
      displayCharacter();
    }
    async function displayCharacter(){
      const {skin,name,description:blurb,art}=characters[index];
      stage.dataset.skin=String(skin);
      const request=++revision;
      title.textContent=name;description.textContent=blurb;status.textContent='';
      picture.textContent='Загрузка персонажа…';picture.hidden=false;canvas.hidden=true;
      refresh();
      try{
        await loadScripts(shopScripts);
        if(request!==revision||!stage.isConnected)return;
        preview??=window.KGShopPreview.create(canvas);
        const shown=await preview.show(skin);
        if(shown&&request===revision)picture.hidden=true;
      }catch(error){
        if(request===revision){picture.textContent='Не удалось загрузить персонажа. Выберите его ещё раз.';console.warn('Не удалось показать 3D-превью персонажа.',error);}
      }
    }
    stage.addEventListener('pointerdown',event=>{
      if(event.target.closest('button'))return;
      swipe={id:event.pointerId,x:event.clientX,y:event.clientY};
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener('pointerup',event=>{
      if(swipe?.id!==event.pointerId)return;
      const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
      if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))browse(dx<0?1:-1);
      swipe=null;
    });
    stage.addEventListener('pointercancel',()=>{swipe=null;});
    openPanel('shop','Магазин',body);
    refreshShopWallet=refresh;
    disposeShopPreview=()=>{revision++;preview?.dispose();};
    displayCharacter();
  }
  function settingsScreen() {
    const body=node('div','mix-board');
    function group(title){
      const section=node('fieldset','settings-group');
      section.append(node('legend','',title));
      body.append(section);
      return section;
    }
    function field(section,key,label,type,choices) {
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
      readout(); section.append(row);
    }
    const profile=group('Игрок');
    profile.append(nicknameForm());
    const sound=group('Аудио');

    field(sound,'sound','Звук','checkbox');
    field(sound,'volume','Громкость','range');
    const course=group('Забег');
    field(course,'quality','Качество графики','select',[['auto','Авто'],['low','Экономное'],['high','Высокое']]);
    field(course,'density','Препятствия','range');
    field(course,'npcs','Прохожие','range');
    field(course,'events','События на улице','range');
    openPanel('settings','Настройки',body);
  }
  function pauseScreen(stats) {
    const body=node('div','pause-summary');
    const location=node('p','pause-location',stats.zone+' · '+fmt.format(Math.floor(stats.distance))+' м');
    body.append(location,buttons('Продолжить',()=>engine.resume(),'В главное меню',()=>engine.menu()));
    openPanel('pause','Пауза',body,false);
  }
  function results(stats) {
    if(!lastSaved){
      records.push({score:Math.floor(stats.score),distance:Math.floor(stats.distance)});
      records.sort((a,b)=>b.score-a.score || b.distance-a.distance); records=records.slice(0,10);
      save('runs',records); lastSaved=true; setText('best',fmt.format(best()));
      window.KGLeaderboard.sync(onlineResult());
    }
    const body=node('div','finish-summary');
    const metrics=node('dl','finish-metrics');
    const addMetric=(label,value,icon)=>{
      const metric=node('div'), term=node('dt','',label), amount=node('dd','',value);
      if(icon){
        const img=node('img'); img.src='assets/art/hud-'+icon+(icon==='coin'?'.svg':'.webp'); img.alt='';
        amount.prepend(img);
      }
      metric.append(term,amount);metrics.append(metric);
    };
    addMetric('WAY Coins',fmt.format(stats.coins),'coin');
    addMetric('Дистанция',fmt.format(Math.floor(stats.distance))+' м');
    addMetric('Очки за забег',fmt.format(Math.floor(stats.score))+' очк.');
    body.append(metrics,buttons('Бежать ещё',start,'В главное меню',()=>engine.menu()));
    openPanel('results','Забег окончен',body,false);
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
    setText('coins',fmt.format(stats.coins));
    for(const chip of buffChips){
      const remaining=stats.buffs[chip.type];
      const hidden=remaining<=0 || (mode!=='running'&&mode!=='paused');
      if(chip.node.hidden!==hidden)chip.node.hidden=hidden;
      if(!chip.node.hidden){
        const duration=stats.buffDurations[chip.type];
        if(chip.time.max!==duration)chip.time.max=duration;
        chip.time.value=remaining;
        chip.fill.style.transform='scaleX('+remaining/duration+')';
      }
    }
    const zoneLabel=stats.zone==='Китайгородская стена'?'Китай\u00adгородская стена':stats.zone;
    const zoneChanged=setText('zone','');
    el('zone').hidden=true;
    if(zoneChanged) el('zone').classList.toggle('zone-gates',stats.zone==='Турникетный зал');
    const metres=Math.floor(stats.distance), hundredMetres=Math.floor(metres/100);
    setText('distance',fmt.format(metres)+' м');
    if(mode==='running' && zoneChanged)
      popHud(el('zone').parentElement,zoneChanged?1.13:1.09);
    lastHundredMetres=hundredMetres;
    el('tip').hidden=mode!=='running'||!hintThisRun||stats.distance>48;
  }
  function changeState(next,stats) {
    if(next==='menu'||next==='results')flushCoins();
    if(next==='running'&&mode!=='paused')coinsCredited=0;
    mode=next; el('stage').dataset.mode=mode; audio.mode(mode);
    if(mode==='menu'||mode==='arrest'||mode==='results')el('million-sticker').hidden=true;
    el('home').hidden=mode!=='menu';
    el('hud').hidden=!['running','paused','arrest'].includes(mode);
    if(mode!=='countdown'&&mode!=='running')el('countdown').hidden=true;
    if(mode==='paused') pauseScreen(stats);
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
    if(name==='coin')creditCoins(data.count);
    audio.event(name,data);
    if(name==='chaseStart') toast('«Стоять!»',1100);
    if(name==='arrest') toast('«Добегался»',1450);
    if(name==='million')el('million-sticker').hidden=false;
    if(name==='resident' && (data.text || typeof data==='string')) toast('«'+(data.text||data)+'»',Math.max(2100, audio.residentDuration(data.text||data)*1000));
    if(name==='hit') toast('Погоня близко',1200);
    if(name==='coin'&&!touchGame){
      const icon=el('coins').previousElementSibling;
      inkFeedback(icon,[{transform:'scale(1.16) rotate(-8deg)'},{transform:'none'}],145);
    }
    const pickup=name==='energy'?'energy':name==='buff'?data.type:null;
    if(pickup && buffTips[pickup]){
      if(!touchGame)inkFeedback(el('buff-'+pickup),[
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
  let preparingGame,starting=false;
  const yieldFrame=()=>new Promise(resolve=>{
    if(document.hidden){setTimeout(resolve,0);return;}
    // Let the browser paint the loading screen before starting the next batch.
    const timer=setTimeout(()=>{cancelAnimationFrame(frame);resolve();},40);
    const frame=requestAnimationFrame(()=>{clearTimeout(timer);setTimeout(resolve,0);});
  });
  function deadline(promise,limit,message){
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),limit);})]).finally(()=>clearTimeout(timer));
  }
  function loadingStage(label,fraction){
    const percent=Math.round(Math.max(0,Math.min(1,fraction))*100)+'%';
    const text=label+' · '+percent;
    if(starting){
      setText('play-label','Загрузка · '+percent);
      el('play').style.setProperty('--load-progress',percent);
    }
    if(mode==='paused'||mode==='results'){
      const current=el('panel-body').querySelector('.primary');
      if(current){current.textContent=text;current.setAttribute('aria-busy','true');}
    }
  }
  function showLoadError(error){
    console.error(error);
    setText('error','Не удалось подготовить забег. '+(error.message||'Проверьте поддержку WebGL.')+' Нажмите «Начать забег», чтобы повторить.');
    el('error').hidden=false;
  }
  async function buildGame(){
    if(!engine){
      await Promise.all([warmHud(),loadScripts(runScripts,n=>loadingStage('Файлы игры',.16*n))]);
      const assets=[['Полиция',window.KGActors.ready],['Персонаж',window.KGActors.runnerReady],['Прохожие',window.KGActors.shopperReady],['Метро',window.KGActors.metroReady],['Автобус',window.KGActors.busReady],['Автомобиль',window.KGSedan.ready],['Панорама',window.KGWorld.prepareSky()],['Звук',audio.prepareCues()]];
      let decoded=0;
      await Promise.all(assets.map(([name,task])=>deadline(Promise.resolve(task),90000,'Не завершилась загрузка: '+name+'.').then(()=>loadingStage('Модели и звук',.16+.14*++decoded/assets.length))));
      await yieldFrame();
      const preparedMap=await window.KGWorld.prepareMap(n=>loadingStage('Сборка карты',.30+.24*n),yieldFrame);
      await yieldFrame();
      engine=window.KGRun.create(el('game'),{preparedMap,onState:changeState,onStats:progress,onEvent:gameEvent,onBusSound:audio.busSound,onListen:audio.listenAt,
        onPrepareYield:yieldFrame,onPrepare:(n,label)=>loadingStage(label,n),onPrepareError:error=>{engine.menu();showLoadError(error);}},settings);
      window.kg=engine;
    }
    await engine.prepare((fraction,label)=>loadingStage(label||'Графика',.54+.46*fraction));
  }
  function prepareGame(){
    if(!preparingGame){
      el('error').hidden=true;
      preparingGame=buildGame().then(()=>{if(!starting)setText('play-label','Начать забег');})
        .finally(()=>{preparingGame=null;});
    }
    return preparingGame;
  }
  async function startCountdown(){
    const counter=el('countdown');
    // Keep the loading prompt visible while the first real frame is rendered.
    engine.start(undefined,true);
    await engine.prepareCountdown();
    counter.textContent='3';
    counter.hidden=false;
    let last=performance.now();
    let remaining=3000;
    while(remaining>0 && engine.state==='countdown'){
      const now=await new Promise(resolve=>requestAnimationFrame(resolve));
      // Keep every digit visible, even if a driver stalls or a tab is hidden.
      if(!document.hidden)remaining-=Math.min(100,Math.max(0,now-last));
      last=now;
      if(remaining>0)setText('countdown',Math.ceil(remaining/1000));
    }
    if(engine.state!=='countdown'){counter.hidden=true;return;}
    counter.textContent='GO!';
    engine.launch();
    setTimeout(()=>{if(counter.textContent==='GO!')counter.hidden=true;},500);
  }
  async function start() {
    if(starting)return;
    starting=true;
    setText('play-label','Подготовка забега…');
    el('play').setAttribute('aria-busy','true');
    el('play').disabled=true;el('settings').disabled=true;el('records').disabled=true;el('shop').disabled=true;
    audio.unlock();
    try {
      wallet=readWallet();settings.skin=wallet.skin;engine?.setSettings(settings);
      await prepareGame();
      await deadline(Promise.resolve(audio.prepareCues()),90000,'Не завершилась подготовка звука.');
      audio.mode('menu');
      lastSaved=false;hintThisRun=!hintSeen;
      el('toast').hidden=true;await startCountdown();hintSeen=true;save('hintSeen',true);
    } catch (error) {
      if(engine && mode!=='menu')engine.menu();
      showLoadError(error);
    } finally {
      starting=false;el('play').disabled=false;el('settings').disabled=false;el('records').disabled=false;el('shop').disabled=false;
      el('play').removeAttribute('aria-busy');
      el('play').style.removeProperty('--load-progress');
      setText('play-label','Начать забег');
    }
  }
  function closePanel() {
    if(panel==='pause')return engine.resume();
    if(panel==='results')return;
    if(history.state?.runnerMenu===panel&&menuScreens.has(panel)){
      if(!returningHome){returningHome=true;history.back();}
    }else hidePanel();
  }
  window.addEventListener('popstate',event=>{
    returningHome=false;
    if(mode!=='menu'||starting)return;
    const destination=event.state?.runnerMenu;
    if(menuScreens.has(destination))menuScreens.get(destination)();
    else if(menuScreens.has(panel))hidePanel();
  });
  el('records').onclick=recordScreen; el('settings').onclick=settingsScreen;
  el('shop').onclick=shopScreen;
  for (const button of document.querySelectorAll('.station-menu button')) {
    button.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.pointerType !== 'mouse' && event.button === 0 && !button.disabled)
        button.classList.add('sticker-pressed');
    });
    for (const endEvent of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(endEvent, event => {
        if (event.isPrimary) button.classList.remove('sticker-pressed');
      });
    }
  }
  window.addEventListener('storage',event=>{
    if(event.key!=='kgrun.wallet')return;
    wallet=readWallet();
    if(mode==='menu'){
      settings.skin=wallet.skin;
      engine?.setSettings(settings);
      if(panel==='shop')refreshShopWallet?.();
    }
  });
  el('million-sticker').onanimationend=e=>{
    if(e.target===e.currentTarget)el('million-sticker').hidden=true;
  };
  el('play').onclick=start; el('pause').onclick=()=>engine?.pause();el('close').onclick=closePanel;
  el('veil').addEventListener('click',e=>{if(e.target===el('veil')) closePanel();});
  el('mute').onclick=()=>{settings.sound=!settings.sound;audio.unlock();syncOptions();save('settings',settings);};
  document.addEventListener('keydown',e=>{
    if (e.key==='Tab' && panel) {
      const targets=[...el('panel').querySelectorAll('button:not([hidden]):not(:disabled),input,select,[tabindex="0"]')];
      const first=targets[0],last=targets[targets.length-1];
      if(e.shiftKey && [first,el('panel')].includes(document.activeElement)){e.preventDefault();last?.focus();}
      else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
    }
    if(e.repeat) return;
    if(e.key==='Escape' && mode==='menu' && panel) closePanel();
    if(e.key==='Enter' && !panel && mode==='menu' && !['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)) start();
  });
  syncOptions();
  if(menuScreens.has(history.state?.runnerMenu))menuScreens.get(history.state.runnerMenu)();
  window.addEventListener('online',()=>window.KGLeaderboard.sync(onlineResult()));
  setTimeout(()=>window.KGLeaderboard.sync(onlineResult()),0);
})();
