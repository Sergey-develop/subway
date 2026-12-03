/* Movement, route generation and the chase share metres as their unit. */
(function (global) {
  'use strict';

  const LANES = [-2.7, 0, 2.7];
  const DRAW_AHEAD = 110;
  const COURSE_START = 548;
  const runDistance=coursePosition=>Math.max(0,coursePosition-COURSE_START);
  const START_SPEED = 9.3;
  const MAX_SPEED = 28;
  function speedAt(coursePosition) {
    return MAX_SPEED - (MAX_SPEED - START_SPEED) * Math.exp(-runDistance(coursePosition)/510);
  }
  const STEP = 1 / 90;
  const ROOF = 2.65;
  const BODY_H = 1.76;
  const BUS_LENGTH = 7.6;
  const RAMP_LENGTH = 7.2;
  const GRAVITY = 22;
  const JUMP_SPEED = 8.15, HOOF_JUMP_SPEED = 12.35;
  const carRoofProfile=[[-2.15,.72],[-1.60,.79],[-1.25,1.02],[-.83,1.32],[-.49,1.45],
    [-.10,1.46],[.40,1.46],[.76,1.41],[1.00,1.34],[1.24,1.16],[1.48,.93],[2.15,.84]];
  const BUFF_SECONDS = Object.freeze({magnet:12,hooves:16,double:14,energy:6.5});
  const BUFF_ORDER = ['magnet','double','hooves'];
  const pickupTypes = ['coin','energy',...BUFF_ORDER];
  const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
  const between = (x, a, b) => x >= a && x <= b;
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const approach = (a, b, response, dt) => mix(a, b, 1 - Math.exp(-response * dt));
  // Measured on the PAZ mesh, starting at its rear bumper. The short high
  // section in front is the police light bar on the roof centreline.
  const roofProfile=[[-3.8,2.38],[-3.64,2.40],[-3.52,2.50],[-3.28,2.566],
    [-3.23,2.608],[-3.18,2.656],[-3.05,2.635],[-2.35,2.635],[-1.95,2.615],
    [-.4,2.63],[1.8,2.617],[2.21,2.635],[2.42,2.65],
    [2.49,2.565],[2.67,2.564],[3.17,2.55],[3.45,2.494],[3.80,2.48]];
  const busDeck=Object.freeze({
    length:RAMP_LENGTH,width:1.55,height:2.584,landing:.64,overlap:.52,
    rampHeight(d){return this.height*clamp(d/(this.length-this.landing),0,1);},
    roofHeight(d,x){
      let h=roofProfile[0][1];
      for(let i=1;i<roofProfile.length;i++){
        const [s,y]=roofProfile[i],[prev,last]=roofProfile[i-1];
        h=mix(last,y,clamp((d-prev)/(s-prev),0,1));
        if(d<=s)break;
      }
      h-=.062*Math.min(1,x*x);
      if(Math.abs(x)<.71 && d>2.574 && d<2.958)
        h+=.207*Math.min(1,(d-2.574)/.06,(2.958-d)/.045,(.71-Math.abs(x))/.07);
      return h;
    }
  });
  const defaults = {quality: 'auto', density: 0.72, events: 0.65, npcs: 0.7, skin: 0};
  const METRO_DIVE_TIME=1.65;
  const METRO_AIM=.32, METRO_LAND=.89;

  // Half-width, half-length along the route, height and type of impact.
  const shapes = {
    bus: [1.175, 3.8, ROOF, 'hard'], car: [1.02, 2.15, 1.40, 'hard'],
    bin: [0.78, 0.62, 1.22, 'soft'], fence: [1.08, 0.24, 1.04, 'soft'],
    block: [1.06, 0.36, 0.86, 'soft'], dome: [0.54, 0.54, 0.50, 'soft'],
    planter: [0.95, 0.55, 0.91, 'soft'], bollard: [0.30, 0.30, 0.76, 'soft'],
    chain: [1.08, 0.22, 0.74, 'soft'], bench: [1.04, 0.42, 0.87, 'soft'],
    bar: [1.10, 0.26, 1.45, 'bar'], passenger: [0.34, 0.30, 1.68, 'soft'],
    metro: [0.36, 0.30, 1.74, 'soft'], wetFloor:[0.18,.19,.61,'soft'],serviceCart:[.34,.46,.88,'soft'],
    vending:[.68,.46,2.13,'hard'], scissorGate:[1.04,.24,1.08,'soft'],
    deliveryTrolley:[.47,.43,1.23,'soft']
  };
  const streetProps = ['fence','block','dome','bin','planter','bollard','chain','bench','car','bar'];
  const parkProps = ['bench','planter','fence','dome','chain','bar'];
  const wallProps = ['block','fence','dome','bollard','chain','bar'];

  function randomFrom(seed) {
    let value = seed >>> 0;
    return () => {
      value += 0x6d2b79f5;
      let n = Math.imul(value ^ value >>> 15, value | 1);
      n ^= n + Math.imul(n ^ n >>> 7, n | 61);
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  function makeRoute(seed) {
    return {rnd: randomFrom(seed), index: 0, safe: 1, next: COURSE_START+18, end: COURSE_START,
      nextBuff: COURSE_START+55, buffIndex: 0, nextStationFixture:COURSE_START,stationFixtures:0,
      nextInspector:COURSE_START+48, nextAction:COURSE_START+78, actionIndex:0};
  }

  const approachDistance=e=>e.behavior==='incoming'?(e.brisk?8.2:2.4):0;

  function nextRow(route, zoneAt, settings, turnstileDistance=global.KGWorld?.turnstileDistance,
    onEntryStairs=global.KGWorld?.onEntryStairs) {
    const rnd = route.rnd;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const s = route.next, n = route.index++;
    const old = route.safe;
    const zone = zoneAt(s).id;
    const density = clamp(Number(settings.density ?? defaults.density), 0, 1);
    const pressure=density*(.45+.55*clamp(runDistance(s)/500,0,1));
    const adjacent=[old-1,old+1].filter(i=>between(i,0,2));
    const safe = n === 0 ? (zone==='metro'?pick(adjacent):old) : rnd()<.27-.18*pressure ? old : pick(adjacent);
    const side = [0,1,2].filter(lane => lane !== safe);
    if (rnd() < 0.5) side.reverse();
    const objects = [];
    function add(type,lane,at,extra){objects.push(Object.assign({type,lane,s:at},extra));}
    const held = new Set();
    const crowd = clamp(Number(settings.npcs ?? defaults.npcs), 0, 1);

    // The full ramp and bus lie within this row's longitudinal reservation.
    // Reject locations near boundaries or on grades where their deck would tilt.
    const suitableStreet = ['street','shayba','club'].includes(zone) &&
      [s - 7, s + 8.15].every(d => zoneAt(d).id === zone);
    const rooftop = n > 0 && suitableStreet && (n === 1 || rnd() < 0.19);
    let pattern='gate';
    if (rooftop) {
      const lane = side[0];
      const toe=s-6.4,lip=toe+busDeck.length;
      add('ramp',lane,toe+busDeck.length/2,{joint:lip});
      add('bus',lane,lip+BUS_LENGTH/2-busDeck.overlap,{ramped:true,joint:lip});
      held.add(lane);pattern='roof';
    }
    const underground=zone==='metro';
    const flatHall=underground && (!onEntryStairs || ![-9,0,9].some(offset=>onEntryStairs(s+offset)));
    const rushSpace=flatHall && s-route.end>9+speedAt(s)*.58;
    if(flatHall && s>=route.nextStationFixture && (!turnstileDistance || turnstileDistance(s)>6)){
      const fixture=route.stationFixtures++%2===0?'scissorGate':'vending';
      const lane=fixture==='scissorGate'&&side.includes(1)?1:side.find(lane=>lane!==1);
      const sideSign=Math.sign(LANES[lane]);
      add(fixture,lane,s,fixture==='vending'?{x:LANES[lane]+sideSign*.32,yaw:-sideSign*.12}:{});
      held.add(lane);
      route.nextStationFixture=s+30+(1-density)*30+rnd()*9;
    }
    const withPeople=n>1 && rnd()<crowd*(underground?1.26:zone==='park'?.31:.16);
    if (withPeople && !rooftop) {
      const lane=side.find(lane=>!held.has(lane));
      const role = 'passenger';
      const cross = !held.size && Math.abs(side[0] - side[1]) === 1 && rnd() < 0.48;
      const behavior = cross ? 'cross' : role === 'passenger' && rnd() < (underground?.91:.55) ? 'incoming' : 'stand';
      add(role,lane,s,{to:cross?side[1]:lane,behavior,brisk:rushSpace&&behavior==='incoming',variant:n%6});
      held.add(lane);
      if (cross) held.add(side[1]);
      pattern=cross?'crossing':'pedestrians';
    }
    const props = zone === 'park' ? parkProps : zone === 'wall' ? wallProps : streetProps;
    function metroSide(lane,at,preferPerson,allowRush=true){
      if(crowd>0 && (preferPerson||lane===1) && rnd()<crowd*.89){
        const incoming=rnd()<.78;
        add('passenger',lane,at,{to:lane,behavior:incoming?'incoming':'stand',brisk:rushSpace&&incoming&&allowRush,variant:(n+2)%6});
      }else if(flatHall){
        if(density<.35 && rnd()>.48+density)return;
        add(pick(lane===1?['serviceCart','deliveryTrolley','scissorGate']:
          ['wetFloor','serviceCart','deliveryTrolley']),lane,at);
      }else if(lane!==1 && rnd()<.53){
        add(rnd()<.70?'wetFloor':'serviceCart',lane,at);
      }
    }
    for (const lane of side) {
      if (held.has(lane)) continue;
      if (held.size && (n===0 || rnd()>(flatHall?.69:.48)+density*.49)) continue;
      if(underground)metroSide(lane,s,false);
      else add(n===0?'block':pick(props),lane,s);
      held.add(lane);
    }
    // Two short gates can share an escape lane. In the metro a second person,
    // bin or low barrier reads as a group rather than another isolated row.
    const paired=n>1 && !rooftop && zoneAt(s+9).id===zone && rnd()<(underground?.74:.17)*(.48+density);
    if (paired) {
      const lane=side[1], at=s+6+rnd()*1.8;
      if(underground){
        // A second brisk passenger needs enough runway to clear the first fixture.
        const clearRunway=!objects.some(e=>e.lane===lane||e.to===lane);
        metroSide(lane,at,true,clearRunway);
      }
      else add(pick(['block','dome','bollard']),lane,at);
      pattern=underground?'metroPair':'stagger';
    }

    // Keep an ordinary escape lane open throughout the oncoming traffic sequence.
    const traffic=global.KGTraffic,period=global.KGWorld?.period;
    const clearance=Math.max(11,speedAt(s)*1.23);
    const openSection=!rooftop && zoneAt(s-clearance).id===zone && zoneAt(s+clearance).id===zone &&
      (!underground || (flatHall && (!turnstileDistance || turnstileDistance(s)>clearance+2))) &&
      !(onEntryStairs && [s-clearance,s,s+clearance].some(onEntryStairs)) &&
      !(traffic && period && [0,1,2].some(l=>traffic.reserved(s,period,clearance,l)));
    if(openSection && flatHall && crowd>0 && s>=route.nextInspector){
      // The employee has his own row: the runner can dodge to either neighbouring lane.
      objects.length=0;
      const flank=rnd()<.5?0:2;
      add('metro',flank,s,{x:LANES[flank]*.56,behavior:'intercept',variant:n%6});
      route.nextInspector=s+65+(1-crowd)*150+rnd()*40;
      pattern='inspector';
    }else if(openSection && density>.15 && s>=route.nextAction){
      objects.length=0;
      const underBar=!underground && route.actionIndex%2===1;
      for(const lane of [0,1,2]){
        const type=underBar?(lane===safe?'bar':'fence'):
          underground?(lane===safe?'scissorGate':'serviceCart'):(lane===safe?'block':pick(['chain','bench','fence']));
        add(type,lane,s);
      }
      route.actionIndex++;
      route.nextAction=s+speedAt(s)*(3.1+(1-density)*5+rnd()*1.4);
      pattern=underBar?'duckRow':'jumpRow';
    }
    if(traffic&&period){
      for(let i=objects.length-1;i>=0;i--){
        const e=objects[i],half=e.type==='ramp'?RAMP_LENGTH/2:shapes[e.type][1];
        const margin=half+3+approachDistance(e);
        if(traffic.reserved(e.s,period,margin,e.lane)||
           (e.behavior==='cross'&&traffic.reserved(e.s,period,margin,e.to)))objects.splice(i,1);
      }
      if(rooftop&&objects.some(e=>e.type==='ramp')!==objects.some(e=>e.type==='bus')){
        for(let i=objects.length-1;i>=0;i--)if(objects[i].type==='ramp'||objects[i].ramped)objects.splice(i,1);
      }
    }

    // Both open flights remain legible as a real station entrance. Keep at most
    // one pedestrian in an outside aisle, with no lane-crossing on the steps.
    const touchesFlight=(at,half,approach=0)=>onEntryStairs&&
      (onEntryStairs(at)||onEntryStairs(at-half-approach)||onEntryStairs(at+half));
    let flightWalker=false;
    for(let i=objects.length-1;i>=0;i--){
      const e=objects[i],half=e.lift!==undefined?.32:e.type==='ramp'?RAMP_LENGTH/2:shapes[e.type][1];
      if(!touchesFlight(e.s,half,approachDistance(e)))continue;
      if(!flightWalker && e.type==='passenger' && e.lane!==1 && e.lane!==safe){
        e.to=e.lane;e.behavior='incoming';e.brisk=false;flightWalker=true;
      }else objects.splice(i,1);
      pattern='entryFlight';
    }

    // Let the fixed turnstiles supply this beat of the route. An NPC crossing
    // laterally directly through the metal cabinets would be hard to read.
    if(underground && turnstileDistance){
      for(let i=objects.length-1;i>=0;i--){
        const e=objects[i];
        const extra=approachDistance(e);
        const gateOffset=global.KGWorld?.passageGateOffset?.(e.s)??Infinity;
        const jumpSpace=speedAt(e.s)*.55;
        if(e.lift===undefined && (turnstileDistance(e.s)<2+shapes[e.type][1]+extra ||
          Math.abs(gateOffset)<jumpSpace+shapes[e.type][1]+extra)){
          objects.splice(i,1);pattern='turnstiles';
        }
      }
    }

    // Calculate the actual swept longitudinal interval (including people walking
    // towards the runner). Reserve time to react and finish a lateral move even
    // when the next row begins with the long maintenance ramp.
    let front=s,end=s;
    for (const e of objects) {
      if(e.lift!==undefined)continue;
      const half=(e.type==='ramp'?RAMP_LENGTH/2:shapes[e.type][1])+.20;
      front=Math.min(front,e.s-half-approachDistance(e));
      end=Math.max(end,e.s+half);
    }
    // The safe ribbon sweeps from the previous aisle in the clear interval.
    // A second trail over a low obstacle rewards a deliberate jump.
    const low=objects.find(e=>['dome','chain','bench','block','fence','planter'].includes(e.type));
    if(n>0 && low && !rooftop && !touchesFlight(low.s,9) && rnd()<.52) {
      add('energy',low.lane,low.s,{lift:2.1});
      if(pattern==='gate')pattern='vault';
    }
    const start=Math.max(route.end+1,s-(n===0?10:15.5));
    const tail=Math.max(s+2,end-.5);
    const count=Math.max(2,Math.min(4,Math.ceil((tail-start)/8)+1));
    const energy=n%4===0 || rnd()<.25;
    for(let i=0;i<count;i++){
      const at=mix(start,tail,i/(count-1));
      if(pattern==='inspector'||(traffic&&period&&traffic.inSmoke(at,period)))continue;
      if(touchesFlight(at,.40))continue;
      // Only a single available pickup on a nearby landing, well clear of the
      // carriageway above the portal and the central pedestrian handrail.
      if(onEntryStairs && (onEntryStairs(at-8)||onEntryStairs(at+8)) && i!==count-1)continue;
      const t=smooth(clamp((at-start)/Math.max(1,front-start-2),0,1));
      let type=i===count-1 && energy?'energy':'coin';
      if(i===count-1 && at>=route.nextBuff){
        type=BUFF_ORDER[route.buffIndex++%BUFF_ORDER.length];
        route.nextBuff=at+Math.max(54,speedAt(at)*4.1);
      }
      const gateOffset=global.KGWorld?.passageGateOffset?.(at)??Infinity;
      const jumpArc=clamp(1-(gateOffset/(speedAt(at)*.36))**2,0,1);
      const hurdleArc=pattern==='jumpRow'?clamp(1-((at-s)/(speedAt(s)*.31))**2,0,1):0;
      add(type,safe,at,{lift:pattern==='duckRow'?.68:.95+1.10*hurdleArc+1.35*jumpArc,x:mix(LANES[old],LANES[safe],t)});
    }
    route.safe = safe;
    route.end=end;
    const reactionAndTravel=Math.max(14,speedAt(end+40))*(.79-.19*pressure);
    if(flatHall){
      // Leave space for an approaching passenger, then a speed-scaled window
      // to read the next opening and move one lane before the first contact.
      route.next=end+4+speedAt(end+40)*(.57+.23*(1-density))+(1-density)*3.5+rnd()*2.2;
    }else{
      route.next=end+reactionAndTravel+6.65+(1-density)*(underground?5:10)+rnd()*2.8;
    }
    return {s,safe,old,zone,objects,front,end,pattern};
  }

  function npcMotion(e, distance, clock=0) {
    if(e.behavior==='intercept'){
      const age=e.diveAt===undefined?0:Math.max(0,clock-e.diveAt);
      const travel=smooth(clamp((age-METRO_AIM)/(METRO_LAND-METRO_AIM),0,1));
      const target=e.diveX??e.x;
      return {x:mix(e.x,target,travel),s:e.s,direction:Math.sign(target-e.x),
        action:e.diveAt===undefined?'idle':age<METRO_AIM?'warn':'catch'};
    }
    const left = e.s - distance;
    if (e.behavior === 'cross') {
      // Express the warning and the crossing in seconds. A passenger walking
      // across one aisle keeps a human stride even late in a fast run.
      const speed=speedAt(distance);
      const span=speed*1.60, start=4+span;
      const progress=clamp((start-left)/span,0,1);
      return {
        x: mix(LANES[e.lane], LANES[e.to], smooth(progress)), s: e.s,
        action:left>start+speed*.85||left<=4?'idle':left>start?'warn':'walk',
        direction: Math.sign(e.to - e.lane)
      };
    }
    const walk = e.behavior === 'incoming';
    const span=e.brisk?speedAt(e.s)*2.8:32;
    const progress=clamp(1-left/span,0,1);
    const s=e.s-progress*approachDistance(e);
    return {x:LANES[e.lane],s,action:walk&&progress>0&&progress<1?'walk':'idle',direction:0};
  }

  function deckAt(e, distance, x) {
    const side=x-LANES[e.lane];
    if (Math.abs(side) > (e.type === 'ramp' ? busDeck.width/2 : e.type==='car' ? .86 : 1.04)) return -Infinity;
    const local = distance - e.s;
    if (e.type === 'ramp' && Math.abs(local) <= RAMP_LENGTH/2) return busDeck.rampHeight(local+RAMP_LENGTH/2);
    if (e.type === 'bus' && Math.abs(local) <= BUS_LENGTH/2) return busDeck.roofHeight(local,side);
    if (e.type === 'car' && Math.abs(local) <= shapes.car[1]) return carTop(local,side);
    return -Infinity;
  }
  function carTop(local,side) {
    let height=carRoofProfile[0][1];
    for(let i=1;i<carRoofProfile.length;i++){
      const [from,y0]=carRoofProfile[i-1],[to,y1]=carRoofProfile[i];
      height=mix(y0,y1,clamp((local-from)/(to-from),0,1));
      if(local<=to)break;
    }
    return height-.07*smooth(clamp((Math.abs(side)-.46)/.46,0,1));
  }

  function blocked(type, feetAbove, slide) {
    const shape = shapes[type];
    if (!shape) return false;
    if (shape[3] === 'bar') return feetAbove < shape[2] - 0.05 && feetAbove + (slide ? 0.78 : BODY_H) > 1.08;
    return feetAbove < shape[2] - 0.08 && feetAbove + (slide ? 0.78 : BODY_H) > 0.12;
  }

  function makeSpeedStreaks(T) {
    // Narrow strips at the edges of the camera leave the lanes and HUD clear.
    const corners=[], streams=[], indices=[];
    const random=i=>{const x=Math.sin(i*37.217)*43758.54;return x-Math.floor(x);};
    for(let i=0;i<24;i++){
      const start=corners.length/3,side=i%2?1:-1;
      const height=-.96+random(i+1)*1.64,offset=random(i+50),weight=random(i+97);
      for(const [w,u] of [[-1,0],[1,0],[-1,1],[1,1]]){
        corners.push(w,u,side);streams.push(height,offset,weight);
      }
      indices.push(start,start+1,start+2,start+1,start+3,start+2);
    }
    const geo=new T.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new T.Float32BufferAttribute(corners,3));
    geo.setAttribute('stream',new T.Float32BufferAttribute(streams,3));
    const material=new T.ShaderMaterial({
      uniforms:{elapsed:{value:0},strength:{value:0},aspect:{value:1}},
      transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
      vertexShader:`
        attribute vec3 stream;
        uniform float elapsed,strength,aspect;
        varying vec2 strokeUv;
        varying float opacity,hue;
        void main(){
          float p=fract(elapsed*(.68+.46*stream.z)+stream.y);
          vec2 dir=vec2(position.z,stream.x-.08);
          vec2 normal=normalize(vec2(-dir.y,dir.x*aspect));
          normal.x/=aspect;
          float radius=.69+.54*p*p;
          float lengthUV=(.045+.097*p)*(.55+stream.z*.45);
          vec2 screen=vec2(0.,.08)+dir*(radius+position.y*lengthUV);
          screen+=normal*position.x*(.0011+.0019*stream.z)*(.30+.70*position.y);
          gl_Position=vec4(screen,0.,1.);
          strokeUv=position.xy;hue=stream.z;
          opacity=strength*smoothstep(.03,.46,p)*(1.-smoothstep(.73,1.,p));
        }`,
      fragmentShader:`
        varying vec2 strokeUv;
        varying float opacity,hue;
        void main(){
          float taper=(1.-abs(strokeUv.x))*sin(3.14159*strokeUv.y);
          vec3 tint=mix(vec3(.69,.46,.54),vec3(.76,.71,.64),hue);
          gl_FragColor=vec4(tint,opacity*taper*(.17+.18*hue));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const mesh=new T.Mesh(geo,material);
    material.forceSinglePass=true;
    mesh.name='SpeedStreaks';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=10;
    return mesh;
  }

  function create(canvas, callbacks = {}, initialSettings = {}) {
    const T = global.THREE, worldModule = global.KGWorld, actors = global.KGActors;
    const cfg = Object.assign({}, defaults, initialSettings);
    function emit(name,data={}){
      if(name==='chaseStart'||name==='hit'||name==='arrest'){
        const actor=name==='arrest'&&arrestCatcher?arrestCatcher.mesh:cops[0];
        const p=actor.position;
        // Freeze the mouth position in route coordinates before the scene recentres.
        data={...data,speaker:{s:renderDistance-p.z,y:p.y+1.58,
          x:roadLine(renderDistance)+p.x-p.z*roadSlope(renderDistance)}};
      }
      callbacks.onEvent?.(name,data);
    }
    const ground = (d, x) => worldModule.ground(d, x);
    const cameraGround=worldModule.cameraGround || ground;
    const roadLine=worldModule.roadLine||(()=>0),roadSlope=worldModule.roadSlope||(()=>0);
    const zoneAt = d => worldModule.zone(d);
    const renderer = new T.WebGLRenderer({canvas, antialias: cfg.quality !== 'low', alpha: false, powerPreference: 'high-performance'});
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    const film=global.KGFilm?.create(T,renderer);
    const scene = new T.Scene();
    const sunsetFog=new T.Color(0xb6b8b5), tunnelFog=new T.Color(0x333044);
    const vaporHaze=new T.Color(0xaa9aa1);
    const sunsetSky=new T.Color(0x9aaab7), tunnelSky=new T.Color(0x292738);
    const skyLight=new T.Color(0xe5edfa), hallLight=new T.Color(0xa8adc7);
    const bounce=new T.Color(0xb7afa2), hallBounce=new T.Color(0x72657c);
    const streetSun=new T.Color(0xffedcf), hallSun=new T.Color(0xbccae4);
    const streetRim=new T.Color(0xe7edf5), hallRim=new T.Color(0xcac7ed);
    scene.background = sunsetSky.clone();
    scene.fog = new T.Fog(sunsetFog, 32, 127);
    const camera = new T.PerspectiveCamera(57, 1, 0.12, 145);
    const hemi = new T.HemisphereLight(skyLight, bounce, 1.12);
    const sun = new T.DirectionalLight(streetSun, 1.60);
    sun.position.set(-18, 28, -32);
    const rim = new T.DirectionalLight(streetRim, .90);
    rim.position.set(6, 6, 7);
    scene.add(hemi, sun, rim);
    let lastShadow=-Infinity;
    const desktopShadows=Boolean(global.matchMedia?.('(pointer: fine)').matches)
      && renderer.capabilities?.maxTextureSize>=8192;
    let autoShadows=desktopShadows;
    if(renderer.shadowMap&&sun.shadow){
      renderer.shadowMap.type=T.PCFShadowMap;
      sun.target.position.set(0,0,-13);scene.add(sun.target);
      Object.assign(sun.shadow.camera,{left:-25,right:25,bottom:-23,top:23,near:.5,far:91});
      sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
      sun.shadow.bias=-.00035;sun.shadow.normalBias=.036;sun.shadow.autoUpdate=false;
    }
    const stationLights=T.PointLight ? [-1,1].map(side=>{
      const light=new T.PointLight(side<0 ? 0xffcb9b : 0xb9d7ff,0,14,2);
      scene.add(light);return {light,side};
    }) : [];

    const city = worldModule.create(scene, {onEvent: emit});
    const parkedBusPosition=new T.Vector3();
    const traffic = global.KGTraffic.create({T,actors,world:worldModule,scene,lanes:LANES});
    for(const light of scene.children)if(light.isLight)light.layers.enable(global.KGTraffic.smokeLayer);
    const speedStreaks=makeSpeedStreaks(T);
    const comic=global.KGComicInk(T);
    scene.add(comic.sprite);
    scene.add(speedStreaks);
    const group = new T.Group();
    const live = [], free = new Map(), runners = new Map();
    scene.add(group);
    // One instanced draw grounds moving people and props without a shadow-map pass.
    let shadows, shadowTransform, shadowCount = 0;
    if (actors.shadow) {
      const source = new T.Group();
      actors.shadow(source,1,1);
      const plane = source.children[0];
      shadows = new T.InstancedMesh(plane.geometry,plane.material,128);
      shadows.frustumCulled = false;
      shadows.renderOrder = 1;
      shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
      shadowTransform = new T.Object3D();
      shadowTransform.rotation.order = 'ZXY';
      scene.add(shadows);
    }
    let pickupLights, lightTransform, lightCount = 0;
    if (T.CanvasTexture) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d'), glow = g.createRadialGradient(32,32,1,32,32,31);
      glow.addColorStop(0,'rgba(255,255,255,.34)');
      glow.addColorStop(.24,'rgba(255,255,255,.19)');
      glow.addColorStop(.55,'rgba(255,255,255,.055)');
      glow.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=glow; g.fillRect(0,0,64,64);
      const material = new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,
        depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
      pickupLights=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,96);
      pickupLights.frustumCulled=false;
      pickupLights.instanceMatrix.setUsage(T.DynamicDrawUsage);
      lightTransform=new T.Object3D();
      scene.add(pickupLights);
    }
    const pickupColors = {
      coin:new T.Color(0xebbc78),energy:new T.Color(0x5aeedb),magnet:new T.Color(0xcd8077),
      hooves:new T.Color(0xc8afa0),double:new T.Color(0xb7bdc8)
    };
    const cops = [];
    const pursuitPaths=[{},{}];
    for (let i = 0; i < 2; i++) {
      const model = actors.person('police',i);
      scene.add(model);
      cops.push(model);
    }
    let runner, mode = 'menu', stats, route, position, lane, px, py, vy, grounded, slide, clock;
    let scoreFloat, combo, heat, invincible, cameraHit, caughtTime, million,arrestCatcher;
    let supportY, cameraBase, cameraX, cameraFacing, chaseDepth, lastZone, lastStats, actionBuffer;
    let speedFov=0, cameraBank=0, landingSpeed=0, landingDepth=0, landingAt=-Infinity;
    let stride=0,renderDistance=0;
    let poseFrame=-1, poseAction='', poseTime=0, poseAmount=0;
    const previousStep={distance:0,x:0,y:0,time:0,stride:0};
    let launchSpeed=JUMP_SPEED, trafficFall=false, fallSide=1, deckSupport=null, carSlow=0;
    let grazeTime=0;

    let pixelRatio = 1, qualityBad = 0, qualityGood = 0, dtCarry = 0, lastFrame = 0, raf = 0;
    let width = 0, height = 0, narrow = 0;
    let underground = 0;
    const reducedMotion=global.matchMedia?.('(prefers-reduced-motion: reduce)');
    const motionOK = () => cfg.motion !== false && !reducedMotion?.matches;
    const pickup = e => pickupTypes.includes(e.type);
    const crowdMember = e => e.type === 'passenger' || e.type === 'metro';

    function emptyStats() {
      const zone = zoneAt(COURSE_START);
      return {score:0, distance:0, coins:0, energy:0, buffs:{magnet:0,hooves:0,double:0,energy:0}, buffDurations:BUFF_SECONDS, multiplier:1, zone:zone.name, zoneId:zone.id,
        speed:0, clubGain:0, heat:0};
    }
    stats = emptyStats();
    function change(next) {
      mode = next;
      callbacks.onState?.(next, {...stats});
    }
    function setSettings(next) {
      const previousQuality=cfg.quality;
      Object.assign(cfg,next);
      if(previousQuality!==cfg.quality){
        preparedQuality=undefined;
        if(cfg.quality==='auto')autoShadows=desktopShadows;
      }
      const autoEconomy = cfg.quality === 'auto';
      film?.setQuality(autoEconomy ? 'low' : cfg.quality);
      city.setSettings?.(cfg);
      if(renderer.shadowMap&&sun.shadow){
        renderer.shadowMap.enabled=cfg.quality==='high'||(autoEconomy&&autoShadows);sun.castShadow=renderer.shadowMap.enabled;
        lastShadow=-Infinity;sun.shadow.needsUpdate=true;
      }
      const cap = cfg.quality === 'low' ? .95 : cfg.quality === 'high' ? 1.8 : 1.45;
      pixelRatio = Math.min(global.devicePixelRatio || 1, cap);
      renderer.setPixelRatio(pixelRatio);
      resize();
    }
    function resize() {
      const w = Math.max(1, canvas.clientWidth || global.innerWidth);
      const h = Math.max(1, canvas.clientHeight || global.innerHeight);
      width = w; height = h;
      if (cfg.quality !== 'high') {
        const budget = Math.sqrt((cfg.quality==='low'?1100000:2100000) / (w * h));
        pixelRatio = Math.min(pixelRatio, budget);
        renderer.setPixelRatio(pixelRatio);
      }
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
      narrow = 1 - clamp((w/h-0.60)/0.70,0,1);
      camera.fov = 56+2*narrow;
      camera.updateProjectionMatrix();
      if(mode==='paused'||mode==='results'){poseScene(0);drawFrame();}
    }
    function recycle(index) {
      const e = live[index];
      if (e.mesh) {
        group.remove(e.mesh);
        const bucket = free.get(e.key) || [];
        bucket.push(e.mesh);
        free.set(e.key,bucket);
      }
      live.splice(index,1);
    }
    function modelFor(e) {
      if (pickup(e)) return actors.pickup(e.type);
      if (crowdMember(e)) return actors.person(e.type,e.variant%3);
      return actors.obstacle(e.type,busDeck);
    }
    function spawn(e) {
      e.key = crowdMember(e) ? e.type + '-' + (e.variant % 3) : e.type;
      const mesh = free.get(e.key)?.pop() || modelFor(e);
      e.mesh = mesh;
      e.hit = false;
      e.cleared = false;
      mesh.visible = true;
      mesh.rotation.set(0,0,0);
      if(e.type==='bus'&&e.ramped)mesh.rotation.y=Math.PI;
      if (pickup(e) && mesh.scale) mesh.scale.setScalar(1.38);
      group.add(mesh);
      live.push(e);
    }
    function fill() {
      while (route.next - position < DRAW_AHEAD) {
        const row = nextRow(route,zoneAt,cfg);
        row.objects.forEach(spawn);
      }
    }
    function pickRunner() {
      if (runner) runner.visible = false;
      const variant = Number(cfg.skin) || 0;
      if (!runners.has(variant)) {
        const model = actors.person('runner',variant);
        model.traverse(part=>part.layers.enable(global.KGTraffic.smokeLayer));
        runners.set(variant,model);
        scene.add(model);
      }
      runner = runners.get(variant);
      runner.visible = true;
      runner.rotation.set(0,0,0);
    }
    let preparedQuality, preparing;
    async function prepareRoute(onProgress){
      // Include image requests queued by constructors and their load callbacks.
      // LoadingManager's counters also cover requests already in flight.
      const manager=T.DefaultLoadingManager;
      await new Promise(resolve=>{
        const previous=manager.onLoad;
        manager.onLoad=()=>{manager.onLoad=previous;resolve();previous?.();};
        manager.itemStart('prepare-route');manager.itemEnd('prepare-route');
      });
      const nextFrame=()=>new Promise(resolve=>global.requestAnimationFrame(resolve));
      const staging=new T.Scene();
      staging.fog=scene.fog;
      const lights=scene.children.filter(node=>node.isLight);
      const probe=camera.clone();
      // Submit every mesh to WebGL without shading a screenful of distant scenery.
      probe.position.set(0,10000,0);probe.lookAt(0,10001,-1);probe.updateMatrixWorld();
      const target=film?.sceneTarget()||null,oldTarget=renderer.getRenderTarget();
      const viewport=renderer.getViewport(new T.Vector4());
      const gl=renderer.getContext();
      async function visit(root){
        const parent=root.parent,changed=[];
        staging.add(root);
        root.traverse(node=>{
          if(!node.visible||node.frustumCulled||(node.isLOD&&node.autoUpdate)){
            changed.push([node,node.visible,node.frustumCulled,node.autoUpdate]);
            node.visible=true;node.frustumCulled=false;
            if(node.isLOD)node.autoUpdate=false;
          }
        });
        try {
          if(gl.isContextLost())throw new Error('Потерян контекст WebGL');
          await renderer.compileAsync(root,probe,staging);
          if(sun.castShadow)sun.shadow.needsUpdate=true;
          renderer.render(staging,probe);
        } finally {
          for(const [node,visible,cull,auto] of changed){
            node.visible=visible;node.frustumCulled=cull;if(node.isLOD)node.autoUpdate=auto;
          }
          root.removeFromParent();if(parent)parent.add(root);
        }
        await nextFrame();
      }
      try {
        staging.add(...lights);
        renderer.setRenderTarget(target);renderer.setViewport(0,0,2,2);
        await city.prepare(async(root,fraction)=>{
          await visit(root);onProgress(.76*fraction);
        });
        const types=[...Object.keys(shapes),'ramp',...pickupTypes];
        for(const [i,type] of types.entries()){
          const samples=new T.Group();
          const crowd=crowdMember({type});
          // Among the rows in view a variant recurs at most three times.
          // The main, side and paired positions can each request a passenger.
          // Each rig owns a bone texture even though it shares the mesh buffers.
          const reserve=type==='passenger'?9:type==='metro'?3:1;
          for(const variant of crowd?[0,1,2]:[0]){
            const key=crowd?type+'-'+variant:type;
            if(!free.has(key))free.set(key,[]);
            const bucket=free.get(key);
            while(bucket.length<reserve)bucket.push(modelFor({type,variant}));
            samples.add(...bucket);
          }
          try{await visit(samples);}finally{samples.clear();}
          onProgress(.76+.18*(i+1)/types.length);
        }
        pickRunner();
        if(pickupLights&&!pickupLights.instanceColor)pickupLights.setColorAt(0,pickupColors.coin);
        for(const node of [runner,...cops,shadows,pickupLights,traffic.root,speedStreaks,comic.sprite])if(node)await visit(node);
      } finally {
        scene.add(...lights);
        renderer.setRenderTarget(oldTarget);renderer.setViewport(viewport);
      }
      // Exercise the postprocessing path too, including its render targets and shaders.
      traffic.primeSmoke(renderer,scene,camera,film);
      if(gl.fenceSync){
        const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
        if(!fence)throw new Error('Не удалось подготовить WebGL');
        gl.flush();
        try{
          let state;
          while((state=gl.clientWaitSync(fence,0,0))===gl.TIMEOUT_EXPIRED)await nextFrame();
          if(state===gl.WAIT_FAILED)throw new Error('Не удалось завершить подготовку WebGL');
        }finally{gl.deleteSync(fence);}
      }
      onProgress(1);
    }
    function prepare(onProgress=()=>{}){
      const quality=cfg.quality+(sun.castShadow?'-shadows':'');
      if(preparedQuality===quality)return Promise.resolve();
      if(!preparing){
        preparing=prepareRoute(onProgress).then(()=>{preparedQuality=quality;})
          .finally(()=>{preparing=null;});
      }
      return preparing;
    }
    function start(seed) {
      while (live.length) recycle(live.length-1);
      route = makeRoute(Number.isFinite(seed) ? seed : (Math.random() * 4294967296) >>> 0);
      position=COURSE_START;
      comic.clear();poseFrame=-1;
      px = vy = slide = clock = scoreFloat = heat = invincible = 0;
      combo = cameraHit = caughtTime = cameraX = cameraFacing = lastStats = actionBuffer = 0;
      arrestCatcher=null;
      speedFov=cameraBank=landingSpeed=landingDepth=0;landingAt=-Infinity;
      launchSpeed=JUMP_SPEED;trafficFall=false;deckSupport=null;carSlow=grazeTime=0;traffic.reset();
      chaseDepth = mix(2.6,1.8,narrow); underground = worldModule.underground?.(position)??1;
      for(const path of pursuitPaths)Object.assign(path,{bus:null,lift:0,fall:0});
      lane = 1;
      py = supportY = cameraBase = ground(position,0);
      stride=0;
      rememberPose();
      lastZone = zoneAt(position).id;
      million = false; grounded = true;
      stats = emptyStats();
      stats.speed = START_SPEED;
      pickRunner();
      runner.userData.updateSpeedTrail?.(0,0,false,true,position);
      city.reset?.();
      city.setSettings?.(cfg);
      spawn({type:'coin',lane:1,s:position+6,lift:.95});
      spawn({type:'hooves',lane:1,s:position+10.9,lift:.95});
      fill();
      resize();
      change('running');
      callbacks.onStats?.({...stats});
      poseScene(0);
      // Draw a real frame synchronously so startup failures can reach the menu.
      drawFrame();
      emit('chaseStart');
      schedule(true);
    }
    function pause() {
      if (mode !== 'running') return;
      change('paused');
      stopFrames();
      runner.userData.updateSpeedTrail?.(0,0,false,true,renderDistance);
      speedStreaks.visible=false;
      drawFrame();
    }
    function resume() {
      if (mode !== 'paused') return;
      rememberPose();
      change('running');
      schedule(true);
    }
    function menu() {
      stopFrames();
      change('menu');
    }
    function jump() {
      slide = 0;
      const boosted=stats.buffs.hooves>0&&!worldModule.onEntryStairs?.(position);
      launchSpeed=boosted?HOOF_JUMP_SPEED:JUMP_SPEED;
      vy = launchSpeed;
      grounded = false;
      deckSupport = null;
      actionBuffer = 0;
      comic.start('jump',clock);
      emit('jump');
    }
    function action(name) {
      if (mode !== 'running') return false;
      if (name === 'left' || name === 'right') {
        const next = clamp(lane + (name === 'left' ? -1 : 1),0,2);
        if (next === lane) return false;
        lane = next;
        comic.start('lane',clock,name==='left'?-1:1);
        emit('lane',{lane});
      } else if (name === 'jump') {
        if (grounded) jump(); else actionBuffer = 0.13;
      } else if (name === 'slide') {
        if (!grounded) vy = Math.min(vy,-10.3);
        if(slide<=0)comic.start('slide',clock);
        slide = 0.85;
        emit('slide');
      } else return false;
      return true;
    }
    function arrest(employee=null) {
      comic.start('hit',clock);
      arrestCatcher=employee;
      caughtTime = 0;
      vy = Math.min(0,vy);
      cameraHit = 0.85;
      stats.score = Math.floor(scoreFloat);
      stats.distance = Math.floor(runDistance(position));
      change('arrest');
      emit('arrest',{...stats});
    }
    function collide(e) {
      e.hit = true;
      if (invincible > 0) return;
      const fatal = shapes[e.type][3] === 'hard' || heat > 0.30;
      if (fatal) { arrest(e.type==='metro'?e:null); return; }
      stumble(e.type);
    }
    function stumble(type) {
      heat = 1;
      invincible = 1.25;
      combo = stats.buffs.energy = 0;
      cameraHit = 0.58;
      comic.start('hit',clock);
      emit('hit',{type});
    }
    function contactCar(car,oncoming){
      car.hit=true;
      if(invincible>0)return;
      const offset=px-LANES[car.lane];
      // The outside shoulder of the bumper counts as a glancing blow, too.
      if(Math.abs(offset)>=shapes.car[0]-.22){
        const side=Math.sign(offset);
        if(side*(lane-car.lane)<=0)lane=clamp(car.lane+side,0,2);
        grazeTime=1.2;
        stumble('car');
        return;
      }
      if(oncoming){
        trafficFall=true;fallSide=offset<0?-1:1;
        emit('hit',{type:'trafficCar'});
      }
      arrest();
    }
    function accept(e) {
      e.hit = true;
      e.mesh.visible = false;
      if(BUFF_SECONDS[e.type] && e.type!=='energy'){
        stats.buffs[e.type]=BUFF_SECONDS[e.type];
        emit('buff',{type:e.type});
        return;
      }
      combo++;
      if (e.type === 'energy') {stats.energy++;stats.buffs.energy=BUFF_SECONDS.energy;}
      else stats.coins+=stats.buffs.double>0?2:1;
      scoreFloat += (e.type === 'energy' ? 160 : 45) * stats.multiplier;
      emit(e.type,{count:e.type==='coin'?stats.coins:stats.energy,x:e.mesh.position.x,y:e.mesh.position.y});
    }
    function rememberPose() {
      previousStep.distance=position;previousStep.x=px;previousStep.y=py;
      previousStep.time=clock;previousStep.stride=stride;
    }
    function simulate(dt) {
      if (mode !== 'running') return;
      rememberPose();
      clock += dt;
      const targetSpeed=speedAt(position);
      const onCar=grounded&&deckSupport?.type==='car';
      carSlow=approach(carSlow,onCar?1:0,onCar?16:4,dt);
      grazeTime=Math.max(0,grazeTime-dt);
      const speed=mix(targetSpeed,Math.min(5.4,targetSpeed*.54),carSlow)*
        (1-.4*smooth(clamp(grazeTime/.95,0,1)));
      stats.speed = speed;
      const pace=clamp((speed-START_SPEED)/(MAX_SPEED-START_SPEED),0,1);
      stride+=dt*mix(.85,1.04,smooth(pace));
      const prev = position;
      position += speed*dt;
      if(traffic.step(dt,position,speed,onCar?deckSupport:null))emit('smoke');
      px = approach(px,LANES[lane],13,dt);
      for(const type in stats.buffs)stats.buffs[type]=Math.max(0,stats.buffs[type]-dt);
      heat = Math.max(0,heat - dt*0.075);
      invincible = Math.max(0,invincible-dt);
      cameraHit = Math.max(0,cameraHit-dt*1.6);
      slide = Math.max(0,slide-dt);
      actionBuffer = Math.max(0,actionBuffer-dt);
      const roadY = ground(position,px);
      let surface = roadY;
      let nextDeck=null;
      const checkDeck=e=>{
        const x=LANES[e.lane];
        const deck=deckAt(e,position,px)+ground(e.type==='car'?position:e.s,x);
        const allowance=grounded&&deckSupport===e ? .32 : vy<=0 ? .11 : 0;
        if(deck>surface&&py>=deck-allowance){
          surface=deck;nextDeck=e;
        }
      };
      for (const e of live) {
        if (Math.abs(position-e.s)<=4 && (e.type==='ramp'||e.type==='bus'||e.type==='car'))checkDeck(e);
      }
      for (const car of traffic.cars)if(car.active&&Math.abs(position-car.s)<=shapes.car[1])checkDeck(car);
      // Small road steps are walkable. A roof edge or raised park edge is a drop.
      if (grounded && supportY - surface > (deckSupport && nextDeck ? .34 : .20)) grounded = false;
      if (!grounded) {
        vy -= GRAVITY*dt;
        py += vy*dt;
        const headroom=(worldModule.ceiling?.(position)??Infinity)-BODY_H-.13;
        if(py>headroom){
          py=Math.max(surface,headroom);
          vy=Math.min(0,vy);
        }
      }
      if (grounded || py <= surface+(nextDeck&&vy<=0?.11:0)) {
        if(!grounded && vy < -4)comic.start('land',clock);
        grounded = true; py = surface; vy = 0;
        if(nextDeck?.type==='car'||nextDeck?.type==='bus')nextDeck.topContact=true;
      }
      deckSupport=grounded?nextDeck:null;
      supportY = surface;
      const gateOffset=worldModule.passageGateOffset(position);
      const gateHeight=worldModule.passageGateHeight(gateOffset,px);
      if(gateHeight && py-roadY<gateHeight-.05){
        arrest();
        return;
      }
      if (grounded && actionBuffer > 0) jump();
      stats.multiplier = (Math.min(5,1 + Math.floor(combo/12)) + (stats.buffs.energy>0 ? 1 : 0))*(stats.buffs.double>0?2:1);
      stats.heat = heat;
      scoreFloat += (position-prev) * 50 * stats.multiplier;

      for (let i=live.length-1;i>=0;i--) {
        const e = live[i];
        if(e.type==='coin'&&!e.hit){
          const ahead=e.s-position;
          if(!e.pull&&stats.buffs.magnet>0&&ahead>=-1.6&&ahead<=Math.max(8,speed*.65))e.pull=.001;
          if(e.pull){
            e.pull=Math.min(1,e.pull+dt/.36);
            if(e.pull===1)accept(e);
            continue;
          }
        }
        if (e.s < position-11) { recycle(i); continue; }
        if(e.type==='metro' && e.diveAt===undefined && !e.hit && !e.cleared){
          const ahead=e.s-position;
          if(ahead>=0 && ahead<=speed*1.14){
            e.diveAt=clock;
            e.diveX=LANES[lane];
          }
        }
        if (e.hit || e.cleared || Math.abs(e.s-position)>7+approachDistance(e) || e.type==='ramp') continue;
        const motion = crowdMember(e) ? npcMotion(e,position,clock) : null;
        const x = motion ? motion.x : e.x ?? LANES[e.lane], s = motion ? motion.s : e.s;
        const dz = position - s, dx = Math.abs(px - x);
        const feet = py - ground(s,x);
        if (pickup(e)) {
          if (dx < 0.78 && Math.abs(dz) < 0.73 && e.lift >= feet-0.1 && e.lift <= feet + (slide > 0 ? 1.05 : BODY_H+0.12)) accept(e);
          continue;
        }
        const shape = shapes[e.type];
        if (!shape) continue;
        const hitsCar=e.type==='car'&&feet<carTop(dz,dx)-.08&&feet+BODY_H>.12;
        // The vending cabinet is angled towards the flow of passengers. Test in
        // door-local coordinates so its visible corner matches the hitbox.
        const hitX=e.yaw?Math.abs((px-x)*Math.cos(e.yaw)+dz*Math.sin(e.yaw)):dx;
        const hitZ=e.yaw?Math.abs((px-x)*Math.sin(e.yaw)-dz*Math.cos(e.yaw)):Math.abs(dz);
        if (!e.topContact && hitX < shape[0]+0.22 && hitZ<shape[1]+0.16 && (e.type==='car'?hitsCar:blocked(e.type,feet,slide > 0))) {
          const onRoof=e.ramped && dx<=1.05 && feet>=busDeck.roofHeight(dz,dx)-.15;
          if(e.type==='car')contactCar(e,false);
          else if(!onRoof)collide(e);
          if (mode !== 'running') break;
        } else if (dz > shape[1]+0.2) {
          e.cleared = true;
          if (dx < shape[0]+0.78) {
            combo++;
            heat = Math.max(0,heat-0.12);
            scoreFloat += 90 * stats.multiplier;
            emit('nearMiss',{type:e.type});
          } else heat = Math.max(0,heat-0.035);
        }
      }
      if (mode !== 'running') return;
      for(const car of traffic.cars){
        if(!car.active||car.hit||car.topContact||Math.abs(position-car.s)>shapes.car[1]+.15)continue;
        const x=LANES[car.lane];
        const side=Math.abs(x-px);
        if(side>shapes.car[0]+.15)continue;
        const bodyTop=ground(position,x)+carTop(position-car.s,side);
        if(py>=bodyTop-.08)continue;
        contactCar(car,true);
        if(mode!=='running')return;
      }
      stats.score = Math.floor(scoreFloat);
      stats.distance = Math.floor(runDistance(position));
      const zone = zoneAt(position);
      stats.zone = zone.name; stats.zoneId = zone.id;
      stats.clubGain = city.clubGain?.(position) ?? worldModule.clubGain?.(position) ?? (zone.id === 'club' ? 0.7 : 0);
      if (zone.id !== lastZone) { lastZone = zone.id; emit('zone',zone); }
      if (!million && stats.score >= 1000000) { million = true; emit('million',{...stats}); }
      fill();
      if ((lastStats += dt) >= 1/12) { lastStats=0; callbacks.onStats?.({...stats}); }
    }

    function guidePursuer(path,d,x,dt) {
      let support=0,activeBus=null;
      for(const bus of live){
        if(!bus.ramped)continue;
        const local=d-bus.s,travel=local+BUS_LENGTH/2-busDeck.overlap+busDeck.length;
        const toExit=BUS_LENGTH/2-local;
        if(travel < -4 || toExit < -4)continue;
        activeBus=bus;
        const centre=LANES[bus.lane],offset=x-centre;
        if(path.bus!==bus){
          path.bus=bus;
          path.climbs=Math.abs(offset)<1.02;
          path.side=Math.sign(offset)||1;
        }
        // Commit before reaching the foot. A pursuer goes up between the
        // two rails, or follows the road past the outside of the body.
        const target=path.climbs?clamp(offset,-.46,.46):path.side*Math.max(1.59,path.side*offset);
        const blend=smooth(clamp((travel+4)/4,0,1))*smooth(clamp((toExit+4)/4,0,1));
        x=mix(x,centre+target,blend);
        if(path.climbs&&travel>=0&&toExit>=0){
          if(travel<=busDeck.length)support=busDeck.rampHeight(travel);
          if(local>=-BUS_LENGTH/2)support=Math.max(support,busDeck.roofHeight(local,x-centre));
        }
        break;
      }
      if(!activeBus)path.bus=null;
      if(support>=path.lift-.26){path.lift=support;path.fall=0;}
      else {path.fall+=GRAVITY*dt;path.lift=Math.max(support,path.lift-path.fall*dt);}
      return x;
    }
    // Sample between physics ticks. At 60 or 144 Hz the city and the runner
    // then move together even on frames with one more or one fewer 90 Hz step.
    function poseScene(dt,alpha=1) {
      renderDistance=mix(previousStep.distance,position,alpha);
      poseAt(dt,alpha,renderDistance,mix(previousStep.x,px,alpha),mix(previousStep.y,py,alpha),
        mix(previousStep.time,clock,alpha),mix(previousStep.stride,stride,alpha));
    }
    function poseAt(dt,alpha,position,px,py,clock,gait) {
      const arrested = mode === 'arrest' || mode === 'results';
      const road = ground(position,px);
      const origin=roadLine(position),slope=roadSlope(position);
      const drift=s=>roadLine(s)-origin-(s-position)*slope;
      callbacks.onListen?.(origin+px,py+(slide>0?.83:1.60),position,slope);
      city.update(position,dt,clock);
      traffic.pose(position,clock,alpha);
      let soundingBus=null, busPosition=null;
      if (mode==='running' && callbacks.onBusSound && city.parkedBus?.parent?.parent) {
        soundingBus=city.parkedBus;
        busPosition=soundingBus.getWorldPosition(parkedBusPosition);
      }
      shadowCount = 0;
      lightCount = 0;
      for(const car of traffic.cars){
        if(!car.active)continue;
        const p=car.model.position;
        putShadow(p.x,p.y,p.z,2.1,4.35,LANES[car.lane]);
      }
      for (const e of live) {
        if (e.hit && pickup(e)) continue;
        const m = e.mesh;
        if (crowdMember(e)) {
          const npc = npcMotion(e,position,clock);
          m.position.set(npc.x+drift(npc.s),ground(npc.s,npc.x),position-npc.s);
          m.visible = m.position.z > -60;
          const diving=e.type==='metro'&&e.diveAt!==undefined;
          const age=diving?Math.max(0,clock-e.diveAt):0;
          const diveTime=clamp((age-METRO_AIM)/(METRO_LAND-METRO_AIM),0,1);
          const turn=npc.action==='walk'&&e.behavior==='cross'?npc.direction:0;
          const facing=e.type==='metro'?npc.direction*Math.PI*.5*smooth(clamp(age/.23,0,1)):Math.PI;
          m.rotation.y=facing-Math.atan(roadSlope(npc.s)-slope)+turn;
          const gait=e.brisk&&npc.action==='walk'?1.45:1;
          const clipTime=.76+.99*diveTime+.95*clamp((age-METRO_LAND)/(METRO_DIVE_TIME-METRO_LAND),0,1);
          if(m.visible)actors.pose(m,clock*gait+e.variant,npc.action,npc.action==='catch'?clipTime:npc.direction);
          putShadow(m.position.x,m.position.y,m.position.z,0.87,0.67);
        } else {
          const x = e.x ?? LANES[e.lane], base = ground(e.s,x);
          // Both ends of the bus platform share one tangent at their joint.
          const anchor=e.joint??e.s,grade=roadSlope(anchor)-slope;
          m.position.set(x+drift(anchor)+(e.s-anchor)*grade,base,position-e.s);
          if (e.type==='bus' && (!busPosition || Math.abs(m.position.z)<Math.abs(busPosition.z))) {
            soundingBus=e;
            busPosition=m.position;
          }
          if(!pickup(e)){
            m.rotation.y=(e.ramped?Math.PI:e.yaw||0)-Math.atan(grade);
            if(e.type==='ramp'||e.type==='bus')m.scale.z=Math.hypot(1,grade);
          }
          if (pickup(e)) {
            // The distant trail reads as a sparkle. Tiny cans need full geometry
            // only once their individual silhouettes are visible on screen.
            m.visible = m.position.z > -(cfg.quality==='low' ? 32 : 46);
            const sway=Math.sin(clock*1.55+e.s*.27),isBuff=BUFF_SECONDS[e.type]!==undefined;
            m.position.y+=e.lift+Math.sin(clock*2.25+e.s*.24)*(isBuff?.036:.064);
            m.rotation.y=sway*(e.type==='coin'?.66:e.type==='energy'?.60:.29);
            m.rotation.z=(isBuff?.045:.11)+sway*.052;
            m.rotation.x=e.type==='double'?-.16:e.type==='energy'?.16:.025;
            if(isBuff && m.visible)putShadow(m.position.x,base,m.position.z,e.type==='double'?.92:.76,.57,x);
            if(e.type==='coin'&&e.pull){
              const t=smooth(e.pull);
              const target=runner.userData.magnetTarget;
              m.position.x=mix(m.position.x,px+(target?.x??0),t);
              m.position.y=mix(m.position.y,py+(target?.y??.84),t)+Math.sin(Math.PI*t)*.35;
              m.position.z=mix(m.position.z,target?.z??0,t);
              m.rotation.y+=t*3;
            }
            if (pickupLights && m.position.z>-64 && lightCount<96) {
              lightTransform.position.copy(m.position);
              lightTransform.position.z-=0.08;
              lightTransform.quaternion.copy(camera.quaternion);
              // Keep a distant glint for navigation and let the object's own
              // metal, enamel or fabric catch the scene lighting at close range.
              const radius=isBuff?mix(.38,1.24,smooth(clamp((-m.position.z-7)/28,0,1))):1.14;
              lightTransform.scale.set(radius,radius*1.13,1);
              lightTransform.updateMatrix();
              pickupLights.setMatrixAt(lightCount,lightTransform.matrix);
              pickupLights.setColorAt(lightCount++,pickupColors[e.type]);
            }
          } else if (shapes[e.type]) {
            const shape=shapes[e.type];
            putShadow(m.position.x,base,m.position.z,shape[0]*2.33,Math.max(0.82,shape[1]*2.35),x);
          }
        }
      }
      if (mode==='running' && callbacks.onBusSound) {
        if (busPosition) callbacks.onBusSound(soundingBus,busPosition.x-px,busPosition.y+2.9-py-1.6,busPosition.z,stats.speed);
        else callbacks.onBusSound(null);
      }
      const runAction = arrested ? 'caught' : !grounded ? 'jump' : slide>0 ? 'slide' : 'run';
      runner.position.set(px,py,0);
      runner.rotation.x = 0;
      if (runAction === 'slide') {
        // Follow the surface from the extended boot to the trailing shoulder.
        const supportAt = (offset, x) => {
          const at = position + offset;
          let y = ground(at,x);
          for (const e of live) {
            if (e.type !== 'ramp' && e.type !== 'bus') continue;
            const base = ground(e.s,LANES[e.lane]);
            const underRunner = base + deckAt(e,position,px);
            if (Math.abs(underRunner-supportY)<.18)
              y = Math.max(y,base+deckAt(e,at,x));
          }
          return y;
        };
        const grade = (supportAt(1.15,px)-supportAt(-.4,px))/1.55;
        runner.rotation.x = Math.atan(grade);
        let lift = 0;
        for (const offset of [-.4,0,.4,.8,1.15]) {
          const surface = Math.max(supportAt(offset,px-.22),supportAt(offset,px+.22));
          lift = Math.max(lift,surface-py-offset*grade);
        }
        runner.position.y += lift + (worldModule.onEntryStairs(position) ? .075 : .035);
      }
      const lean = clamp((LANES[lane]-px)*0.11,-0.23,0.23);
      runner.rotation.z = approach(runner.rotation.z,arrested || runAction === 'slide' ? 0 : lean,12,dt);
      runner.rotation.y = approach(runner.rotation.y,arrested ? 0 : -lean*0.76,13,dt);
      runner.userData.setHooves?.(stats.buffs.hooves>0);
      // Hold the drawing for two frames of a 24 fps animation. The runner's
      // trajectory, camera and hit detection continue at their normal rates.
      const frame=Math.floor(clock*12);
      if(!motionOK() || frame!==poseFrame || runAction!==poseAction){
        poseFrame=frame;poseAction=runAction;
        poseTime=runAction==='run'?gait:clock;
        poseAmount=arrested?clamp(caughtTime/.85,0,1):!grounded?vy/launchSpeed:slide>0?1-slide/.85:1;
      }
      actors.pose(runner,poseTime,runAction,poseAmount);
      comic.pose(clock,px,py,motionOK());
      if(arrested&&trafficFall){
        const tumble=smooth(clamp(caughtTime/.68,0,1));
        runner.rotation.z=fallSide*1.28*tumble;
        runner.rotation.x=-.65*tumble;
        runner.position.y+=.23*Math.sin(Math.PI*tumble);
        runner.position.x+=fallSide*.74*tumble;
      }
      putShadow(px,supportY,0,1.05,1.0);
      const openAir=smooth(clamp((road+2)/2,0,1));
      const dynamicCamera=motionOK();
      runner.userData.updateBuffEffects?.(stats.buffs,BUFF_SECONDS,clock,arrested,dynamicCamera,position);
      const pace=clamp((stats.speed-START_SPEED)/(MAX_SPEED-START_SPEED),0,1);
      const speedFX=dynamicCamera && mode==='running';
      runner.userData.updateSpeedTrail?.(dt,pace,speedFX&&runAction==='run',!speedFX,position);
      const streakStrength=smooth(clamp((pace-.34)/.60,0,1));
      speedStreaks.visible=speedFX&&runAction==='run'&&streakStrength>.004;
      if(speedStreaks.visible){
        const uniforms=speedStreaks.material.uniforms;
        uniforms.elapsed.value=clock;uniforms.strength.value=streakStrength;uniforms.aspect.value=camera.aspect;
      }
      const speedAngle=smooth(pace)*mix(5.4,3.8,narrow)*mix(.8,1,openAir);
      speedFov=dynamicCamera?approach(speedFov,arrested?0:speedAngle,2.4,dt):0;
      const fov=56+narrow*(2+9*openAir)+speedFov;
      if(Math.abs(camera.fov-fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
      const cameraZ = mix(5.15,3.73+.58*openAir,narrow);
      const sideFollow = mix(0.34,0.96,narrow);
      const targetDepth = arrested ? 0.57 : mix(3.43,2.65,narrow) - heat*mix(1.7,1.28,narrow) -
        Math.max(0,1-runDistance(position)/55)*0.67;
      chaseDepth = approach(chaseDepth,targetDepth,arrested ? 4.0 : 2.7,dt);
      for (let i=0;i<2;i++) {
        const c = cops[i], side = i===0 ? -1 : 1;
        const z = chaseDepth + i*mix(0.21,0.13,narrow);
        const spread = Math.min(1.65,(cameraZ-z+0.12)*Math.tan(camera.fov*Math.PI/360)*camera.aspect*0.77);
        const desiredX = px * (arrested ? 1 : sideFollow) + side*(arrested ? 0.57 : spread);
        const path=pursuitPaths[i],x=guidePursuer(path,position-z,desiredX,dt);
        c.position.set(x+drift(position-z),ground(position-z,x)+path.lift,z);
        c.rotation.y = arrested ? side*0.35 : side*-0.04;
        actors.pose(c,clock + i*0.24,arrested && caughtTime>0.43 ? 'catch' : 'run',arrested ? clamp(caughtTime,0,1) : 1);
        putShadow(c.position.x,c.position.y,z,1.11,1.06,x);
      }
      if (shadows) { shadows.count=shadowCount; shadows.instanceMatrix.needsUpdate=true; }
      if (pickupLights) {
        pickupLights.count=lightCount;
        pickupLights.instanceMatrix.needsUpdate=true;
        if (pickupLights.instanceColor) pickupLights.instanceColor.needsUpdate=true;
      }
      const stair=zoneAt(position).id==='metro' || zoneAt(position+6).id==='metro' ? 1 : 0;
      const jumpLift=Math.max(0,py-road)*(grounded ? .70 : .29);
      const rearFloor=cameraGround(position-cameraZ,px);
      const originY=mix(cameraGround(position,px),rearFloor,stair*.88)+jumpLift;
      const shake = dynamicCamera ? cameraHit*0.055 : 0;
      // Remember the actual descent; ground-following steps and uphill ramps
      // do not produce an impact. An immediately buffered second jump counts.
      if(dynamicCamera && !arrested){
        if(!grounded && vy<=0)landingSpeed=Math.max(landingSpeed,-vy);
        else{
          if(landingSpeed>3){
            landingDepth=mix(.115,.078,narrow)*clamp((landingSpeed-3)/6.2,0,1);
            landingAt=clock;
          }
          landingSpeed=0;
        }
      }else {landingSpeed=landingDepth=0;landingAt=-Infinity;}
      // A single smooth compression, peaking at 85 ms. There is no repeating bob.
      const landingAge=(clock-landingAt)/.085;
      const compression=landingAge<6?landingDepth*landingAge*landingAge*Math.exp(2-2*landingAge):0;
      const lateral=clamp((LANES[lane]-px)/2.7,-1,1);
      const bankTarget=-lateral*mix(.010,.005,narrow);
      cameraBank=dynamicCamera?approach(cameraBank,arrested?0:bankTarget,11,dt):0;
      cameraBase = approach(cameraBase,originY,6.7,dt);
      cameraX = approach(cameraX,px*sideFollow,mix(6.5,19,narrow),dt);
      // Lead the eye into a courtyard just before passing it. Keep the runner
      // and the next obstacle in view throughout the turn on a narrow phone.
      const metres=worldModule.period?position%worldModule.period:0;
      const near=(s,w)=>smooth(clamp(1-Math.abs(metres-s)/w,0,1));
      const landmark=dynamicCamera?(-near(12,21)+near(92,23)-near(227,15)+near(705,14)):0;
      cameraFacing = approach(cameraFacing,px*mix(0.20,0.84,narrow)+landmark*mix(1.43,2.77,narrow),mix(7.5,13,narrow),dt);
      const arrestMove = arrested ? smooth(clamp(caughtTime/1.3,0,1)) : 0;
      camera.position.set(cameraX + Math.sin(clock*63)*shake + arrestMove*0.52,
        cameraBase + mix(2.88,2.48,narrow) + Math.cos(clock*47)*shake-compression,
        cameraZ + arrestMove*0.55);
      const gradeLook=stair*(cameraGround(position+4.4,px)-rearFloor)*.59;
      const portalLook=(worldModule.entranceView?.(position)||0)*mix(1.84,1.30,narrow);
      camera.lookAt(cameraFacing,cameraBase + mix(0.79,-0.52,narrow) + gradeLook + portalLook - arrestMove*0.36-compression*.55,-6.8 + arrestMove*2.5);
      if(cameraBank)camera.rotateZ?.(cameraBank);
      const targetDark = worldModule.underground?.(position) ?? (stats.zoneId==='metro'?clamp((-road-1)/2.5,0,1):0);
      underground = approach(underground,targetDark,3.5,dt);
      if(scene.fog?.color){
        const haze=traffic.smoke*mix(1,.36,underground);
        scene.fog.color.copy(sunsetFog).lerp(tunnelFog,underground).lerp(vaporHaze,.51*haze);
        scene.fog.near=mix(51,23,underground)-11*haze;
        scene.fog.far=mix(127,90,underground)-35*haze;
      }
      if(scene.background?.isColor)scene.background.copy(sunsetSky).lerp(tunnelSky,underground);
      hemi.color?.copy(skyLight).lerp(hallLight,underground);
      hemi.groundColor?.copy(bounce).lerp(hallBounce,underground);
      sun.position.set(-18,mix(28,24,underground),mix(-32,-8,underground));
      sun.color?.copy(streetSun).lerp(hallSun,underground);
      rim.color?.copy(streetRim).lerp(hallRim,underground);
      sun.intensity=mix(2.05,.39,underground);
      rim.intensity=.52;
      hemi.intensity=mix(1.70,.60,underground);
      if(sun.castShadow&&sun.shadow){
        sun.shadow.intensity=.64*(1-underground);
        if(sun.shadow.intensity>.015&&(clock<lastShadow||clock-lastShadow>=(cfg.quality==='auto'?1/15:1/25))){
          sun.shadow.needsUpdate=true;lastShadow=clock;
        }
      }
      for(const {light,side} of stationLights){
        // Alternate two fixtures. Each reaches zero before its slot is reused.
        const offset=side<0?0:12,origin=Math.round((position-offset)/24)*24+offset;
        const rel=position-origin,attenuation=1-smooth(clamp((Math.abs(rel)-6)/6,0,1));
        light.position.set(side<0 ? -2.78 : 1.70,ground(origin)+3.36,rel);
        const depthAtLight=worldModule.underground?.(origin)||0;
        light.intensity=15*depthAtLight*attenuation;
      }
    }
    function putShadow(x,y,z,w,d,laneX=x) {
      if (!shadows || z < -48 || shadowCount>=128) return;
      const s=renderDistance-z, tilt=ground(s+0.3,laneX)-ground(s-0.3,laneX);
      shadowTransform.position.set(x,y+0.024,z);
      shadowTransform.scale.set(w,d,1);
      shadowTransform.rotation.set(-Math.PI/2 + Math.atan2(tilt,0.6),0,
        Math.atan2(ground(s,laneX+0.3)-ground(s,laneX-0.3),0.6),'ZXY');
      shadowTransform.updateMatrix();
      shadows.setMatrixAt(shadowCount++,shadowTransform.matrix);
    }
    function stopFrames() {
      if (raf) global.cancelAnimationFrame(raf);
      raf = 0; lastFrame=0; dtCarry=0;
    }
    function schedule(reset) {
      if (reset) { stopFrames(); lastFrame=0; dtCarry=0; }
      if (!raf) raf = global.requestAnimationFrame(frame);
    }
    function adaptTiming(elapsed) {
      if (cfg.quality !== 'auto' || elapsed<=0) return;
      elapsed = Math.min(elapsed, .25);
      qualityBad = elapsed > 0.025 ? qualityBad+elapsed : Math.max(0,qualityBad-elapsed*0.4);
      qualityGood = elapsed < 0.019 ? qualityGood+elapsed : 0;
      const cap = Math.min(1.45, global.devicePixelRatio || 1, Math.sqrt(2100000 / (width * height)));
      if(qualityBad>1.3 && autoShadows && pixelRatio<=.83 && renderer.shadowMap){
        autoShadows=false;renderer.shadowMap.enabled=false;sun.castShadow=false;
        qualityBad=qualityGood=0;
        return;
      }
      if (qualityBad>1.3 && pixelRatio>0.61) {
        pixelRatio = Math.min(pixelRatio, Math.max(0.6,pixelRatio-0.18));
        renderer.setPixelRatio(pixelRatio);
        qualityBad=qualityGood=0;
      } else if (qualityGood>8 && pixelRatio<cap) {
        pixelRatio=Math.min(cap,pixelRatio+0.12);
        renderer.setPixelRatio(pixelRatio);
        qualityBad=qualityGood=0;
      }
    }
    function drawFrame(){
      if(film)film.draw(scene,camera,underground,clock,motionOK(),traffic.drawForeground);
      else {renderer.render(scene,camera);traffic.drawForeground(renderer,scene,camera);}
    }
    function frame(stamp) {
      raf=0;
      if (mode !== 'running' && mode !== 'arrest') return;
      const elapsed = lastFrame ? (stamp-lastFrame)/1000 : 0;
      lastFrame=stamp;
      adaptTiming(elapsed);
      const dt = clamp(elapsed,0,0.25);
      if (mode === 'running') {
        dtCarry += dt;
        while (dtCarry >= STEP && mode === 'running') { simulate(STEP); dtCarry -= STEP; }
      } else {
        clock += dt; caughtTime += dt;
        if(trafficFall)traffic.step(dt,position,stats.speed);
        if (py>supportY) { vy-=GRAVITY*dt; py=Math.max(supportY,py+vy*dt); }
        if (caughtTime >= 1.48 && (!arrestCatcher || clock-arrestCatcher.diveAt>=METRO_DIVE_TIME)) {
          poseScene(dt); drawFrame(); change('results'); return;
        }
      }
      poseScene(dt,mode==='running'?clamp(dtCarry/STEP,0,1):1);
      drawFrame();
      if (mode === 'running' || mode === 'arrest') schedule(false);
    }
    const keys = {ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',
      Space:'jump',ArrowDown:'slide',KeyS:'slide'};
    global.addEventListener('keydown',ev => {
      if (!['running','paused'].includes(mode) || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if (ev.code === 'Escape' || ev.code === 'KeyP') {
        ev.preventDefault();
        if (!ev.repeat) mode === 'running' ? pause() : resume();
      } else if (mode === 'running' && keys[ev.code]) {
        ev.preventDefault();
        if (!ev.repeat) action(keys[ev.code]);
      }
    });
    let touch = null;
    canvas.style.touchAction='none';
    canvas.addEventListener('pointerdown',ev => {
      if (mode !== 'running' || !ev.isPrimary) return;
      touch={id:ev.pointerId,x:ev.clientX,y:ev.clientY};
      canvas.setPointerCapture?.(ev.pointerId);
    });
    function swipe(ev) {
      if (!touch || ev.pointerId!==touch.id || mode!=='running') return;
      const dx=ev.clientX-touch.x, dy=ev.clientY-touch.y;
      const limit=clamp(Math.min(width,height)*0.052,20,42);
      if (Math.max(Math.abs(dx),Math.abs(dy)) < limit) return;
      action(Math.abs(dx)>Math.abs(dy) ? (dx<0?'left':'right') : (dy<0?'jump':'slide'));
      touch=null;
    }
    canvas.addEventListener('pointermove',swipe);
    canvas.addEventListener('pointerup',ev => {swipe(ev);touch=null;});
    canvas.addEventListener('pointercancel',() => {touch=null;});
    global.addEventListener('resize',resize);
    global.document.addEventListener('visibilitychange',() => {if (global.document.hidden) pause();});
    setSettings(cfg);
    return {start,pause,resume,menu,setSettings,action,prepare,get state(){return mode;},get stats(){return {...stats};},
      get performance(){const perf=film?.stats||renderer.info.render;return {drawCalls:perf.calls, triangles:perf.triangles,
        active:live.length, pooled:[...free.values()].reduce((n,b)=>n+b.length,0), pixelRatio};}};
  }
  global.KGRun = {create,busDeck};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports={makeRoute,nextRow,npcMotion,deckAt,blocked,shapes,LANES,defaults,busDeck,create};
  }
})(typeof window !== 'undefined' ? window : globalThis);
