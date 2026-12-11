// Three precut pieces keep the original poster edges at every screen size.
(() => {
  'use strict';
  const wall = document.getElementById('sticker-wall');
  const home = wall.closest('.station-home');
  const mast = home.querySelector('.station-mast');
  const launch = home.querySelector('.station-launch');
  const pieces = [...wall.querySelectorAll('img')];
  const portrait = [[.15,.16,.23],[.88,.43,.20],[.14,.80,.24]];
  const landscape = [[.12,.15,.18],[.90,.32,.16],[.12,.83,.20]];
  function layout() {
    const r = wall.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const wide = r.width > r.height;
    const top = wide ? 0 : Math.max(0, mast.getBoundingClientRect().bottom - r.top + 5);
    const bottom = wide ? r.height : launch.getBoundingClientRect().top - r.top;
    const room = Math.max(r.height * .22, bottom - top);
    const unit = wide ? Math.min(r.width, r.height * 1.65) : r.width;
    pieces.forEach((img, i) => {
      const [x,y,fraction] = (wide ? landscape : portrait)[i];
      const aspect = Number(img.getAttribute('width')) / Number(img.getAttribute('height'));
      img.style.width = Math.min(unit * fraction, room * .29 * aspect) + 'px';
      img.style.left = (r.width * x) + 'px';
      img.style.top = (top + room * y) + 'px';
    });
  }
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(layout);
    for (const element of [wall,launch,mast]) resize.observe(element);
  } else window.addEventListener('resize',layout);
  const order = [0,1,2];
  for (let i=order.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [order[i],order[j]] = [order[j],order[i]];
  }
  order.forEach((i,slot) => {
    pieces[i].style.setProperty('--delay',slot*390+'ms');
    pieces[i].style.setProperty('--angle',i%2?'3deg':'-3deg');
  });
  Promise.allSettled(pieces.map(img=>img.decode())).then(() => {
    layout();
    let motion = true;
    try { motion = JSON.parse(localStorage.getItem('kgrun.settings'))?.motion !== false; } catch {}
    if (motion && !document.hidden && !home.hidden && !home.inert && !document.getElementById('play').disabled) {
      wall.setAttribute('data-intro','');
      setTimeout(()=>wall.removeAttribute('data-intro'),1100);
    }
    wall.setAttribute('data-ready','');
  });
})();
