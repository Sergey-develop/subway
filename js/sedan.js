// Hyundai Solaris. Z points towards the front bumper, all measurements in metres.
(function(global){
  'use strict';
  const T=global.THREE,white='#ffffff',ink='#242529',glassEdge='#24272a';
  const sizeX=1024,sizeY=1024, swatch=[1012,1092],halfTrack=.755,axles=[-1.28,1.27],radius=.315;
  const atlas=new T.Texture();
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
  const image=new Image();
  const ready=new Promise((resolve,reject)=>{
    image.onload=()=>{atlas.image=image;atlas.needsUpdate=true;resolve();};
    image.onerror=()=>reject(new Error('Не удалось декодировать фактуру Solaris'));
  });
  image.src='assets/media/9706f1e69b32c7ae272fe68d.webp';
  const materials={
    body:new T.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.46,metalness:.10}),
    glass:new T.MeshStandardMaterial({map:atlas,vertexColors:true,transparent:true,opacity:.79,
      roughness:.14,metalness:.14,depthWrite:false,forceSinglePass:true}),
    wheel:new T.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.74,metalness:.12})
  };
  const lerp=(a,b,t)=>a+(b-a)*t;
  const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const steps=n=>Array.from({length:n+1},(_,i)=>i/n);
  const unique=a=>[...new Set(a.map(v=>+v.toFixed(5)))].sort((a,b)=>a-b);
  function at(rows,t){
    if(t<=rows[0][0])return rows[0].slice(1);
    for(let i=1;i<rows.length;i++)if(t<=rows[i][0]){
      return mix(rows[i-1].slice(1),rows[i].slice(1),(t-rows[i-1][0])/(rows[i][0]-rows[i-1][0]));
    }
    return rows[rows.length-1].slice(1);
  }
  const point=(p,uv=swatch,c=white)=>({p,uv,c});
  const palette=new Map();
  function batch(distant=false){
    const position=[],color=[],tex=[],indices=[];
    function vertex(v){
      position.push(...v.p);tex.push((v.uv[0]+.5)/sizeX,1-(v.uv[1]-410+.5)/sizeY);
      if(!palette.has(v.c))palette.set(v.c,new T.Color(v.c));
      const c=palette.get(v.c);color.push(c.r,c.g,c.b);
    }
    function grid(us,vs,fn,out){
      if(distant){
        if(us.length>12)us=us.filter((_,i)=>!(i%2)||i===us.length-1);
        if(vs.length>9)vs=vs.filter((_,i)=>!(i%2)||i===vs.length-1);
      }
      const base=position.length/3,cols=us.length;
      for(const v of vs)for(const u of us)vertex(fn(u,v));
      for(let j=0;j<vs.length-1;j++)for(let i=0;i<cols-1;i++){
        const a=base+j*cols+i,b=a+1,c=a+cols,d=c+1;
        if(out)indices.push(a,c,b,b,c,d);else indices.push(a,b,c,b,d,c);
      }
    }
    function geo(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(position,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
      g.setAttribute('color',new T.Float32BufferAttribute(color,3));
      g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
    }
    function quad(a,b,c,d,tint){
      grid([0,1],[0,1],(u,v)=>point(mix(mix(a,b,u),mix(c,d,u),v),swatch,tint));
    }
    function ellipsoid(center,scale,c){
      grid(steps(14),steps(8),(u,v)=>{
        const angle=u*2*Math.PI,lat=(v-.5)*Math.PI,C=Math.cos(lat);
        return point([center[0]+scale[0]*C*Math.sin(angle),center[1]+scale[1]*Math.sin(lat),
          center[2]+scale[2]*C*Math.cos(angle)],swatch,c);
      });
    }
    return {grid,geo,quad,ellipsoid,distant};
  }
  // Longitudinal sections of the pressed body. Alongside the photometric
  // samples each station stores the silhouette at the sill and shoulder.
  const flank=[
    // z, half width, belt height, photo shoulder x/y, photo sill x/y
    [-1.94,.770,.892,42,625,27,837],[-1.73,.838,.930,69,614,41,860],
    [-1.54,.864,.959,97,604,55,871],[-1.28,.881,.976,119,606,88,877],
    [-.94,.881,.968,151,616,119,887],[-.60,.877,.950,185,625,158,897],
    [-.27,.875,.938,218,632,199,903],[0,.875,.934,251,640,235,910],
    [.36,.877,.937,300,651,289,922],[.71,.878,.950,367,670,347,936],
    [.97,.884,.930,395,681,385,947],[1.27,.879,.906,429,695,437,961],
    [1.54,.869,.902,457,705,474,978],[1.82,.825,.900,478,710,514,985]
  ];
  function arches(z){
    const d=Math.min(...axles.map(a=>Math.abs(a-z)));
    if(d>.377)return .188;
    if(d>.359)return lerp(.307,.188,(d-.359)/.018);
    return .307+.358*Math.sqrt(Math.max(0,1-(d/.359)**2));
  }
  function outer(z,h){
    const [w,belt]=at(flank,z),v=Math.min(1,Math.max(0,(h-.188)/(belt-.188)));
    return w-.049*(1-v)**3+.009*Math.sin(v*Math.PI)-.016*Math.exp(-((v-.33)**2)/.019)
      +.015*Math.exp(-((v-.80)**2)/.003);
  }
  function sideUV(z,y){
    const row=at(flank,z);
    const height=Math.max(0,Math.min(1,(y-.188)/(row[1]-.188)));
    return [lerp(2,1021,(z+1.94)/3.76),lerp(1403,1122,height)];
  }
  const uvals=[-1,-.90,-.76,-.60,-.48,-.31,0,.31,.48,.60,.76,.90,1];
  // Corresponding points across the curved nose. The grille, badge, plate,
  // clear headlamp covers and dusty lower apertures retain the reference finish.
  const noseUV=[
    [-1,478,710,514,985],[-.90,514,728,550,994],[-.76,572,744,602,998],
    [-.60,632,755,664,997],[-.48,684,752,706,994],[-.31,738,750,762,990],
    [0,826,746,845,981],[.31,890,741,905,973],[.48,924,737,936,967],
    [.60,941,727,955,963],[.76,952,717,976,958],[.90,959,709,991,950],[1,962,705,999,944]
  ];
  function front(u,v){
    const e=Math.abs(u),y=lerp(.188,.831+.069*e**2,v);
    const w=outer(1.82,y);
    return [u*w,y,1.82+(1-e**2.5)*(.246+.067*Math.sin(v*Math.PI))];
  }
  function rear(u,v){
    const e=Math.abs(u),y=lerp(.188,.90-.008*e*e,v);
    return [u*outer(-1.94,y),y,-1.94-(1-e*e)*(.139+.051*Math.sin(v*Math.PI))];
  }
  function hull(b){
    const zAll=unique([...flank.map(r=>r[0]),...axles.flatMap(z=>[z-.377,z+.377,
      ...steps(22).map(t=>z+.359*Math.cos(t*Math.PI))])]);
    for(const k of [-1,1]){
      b.grid(zAll,[0,.09,.28,.46,.69,.76,.81,.88,.94,1],(z,v)=>{
        const top=at(flank,z)[1],y=lerp(arches(z),top,v);
        return point([k*outer(z,y),y,z],sideUV(z,y));
      },k>0);
      // The folded lip follows the wheel opening into a deep, dark liner.
      for(const axle of axles){
        b.grid(steps(34),[0,1],(t,r)=>{
          const ang=t*Math.PI*2;
          return point([k*.626,Math.max(.177,.311+.372*r*Math.sin(ang)),axle+.376*r*Math.cos(ang)],swatch,'#252526');
        },k<0);
        b.grid(steps(24),[0,.13,.28,1],(t,v)=>{
          const ang=t*Math.PI,z=axle+(.359+.015*(1-v))*Math.cos(ang);
          const y=.307+(.359+.015*(1-v))*Math.sin(ang);
          return point([k*(outer(z,y)-.182*v),y,z],v<.14?sideUV(z,y):swatch,
            v<.14?white:'#292726');
        },k>0);
      }
    }
    b.grid(uvals,[0,.08,.19,.32,.50,.66,.82,.95,1],(u,v)=>{
      const uv=at(noseUV,-Math.abs(u)),p=front(u,v);
      // The upper mouth tapers into the number plate recess.
      const e=Math.abs(u),inGrille=Math.max(0,1-(e/.62)**8)*Math.sin(Math.PI*Math.min(1,Math.max(0,(v-.16)/.68)));
      p[2]-=.025*inGrille;
      return point(p,mix(uv.slice(2),uv.slice(0,2),v));
    });
    b.grid(uvals,steps(8),(u,v)=>{
      const e=Math.abs(u),p=front(u,1),z=lerp(.71+.070*(1-e*e),p[2],v);
      const outerZ=lerp(.71,1.82,v),[w,belt]=at(flank,outerZ);
      const h=lerp(.950+.023*(1-e*e),p[1],v)+.020*Math.sin(v*Math.PI)*(1-e*e)
        +e*e*(belt-lerp(.950,.900,v));
      const ridge=.013*Math.exp(-((e-.67)**2)/.013)*Math.sin(v*Math.PI);
      return point([w*u,h+ridge,z],
        mix(mix([487,674],[745,666],(u+1)/2),mix([602,735],[828,725],(u+1)/2),v));
    },true);
    b.grid(uvals,[0,.36,.78,1],(u,v)=>{
      const end=rear(u,1),e=Math.abs(u);
      return point([lerp(end[0],.865*u,v),lerp(end[1],.960-.001*e,v),
        lerp(end[2],-1.54-.055*(1-e*e),v)],mix([472+u*52,699],[608+u*69,706],v));
    },true);
    b.grid(uvals,[0,.08,.25,.48,.72,.90,1],(u,v)=>{
      const p=rear(u,v);
      return point(p,[506+u*132,lerp(1394,1146,v)],v<.05?'#9c9b96':'#f4f4f5');
    },true);
    b.quad([-.73,.20,1.81],[.73,.20,1.81],[-.73,.20,-1.95],[.73,.20,-1.95],'#322f2c');
  }
  // Upper and lower side-window outlines. Roof and glass share these stations
  // so the narrow A pillars stay flush at the base of the windscreen.
  const cab=[
    // z, roof-edge Y/X, source upper side, lower side, opposite roof edge
    [-1.54,.959,.864,93,605,98,605,361,604],[-1.40,1.055,.806,111,574,110,605,389,569],
    [-1.18,1.228,.737,147,534,135,611,423,521],[-.94,1.367,.668,186,502,164,617,452,489],
    [-.72,1.406,.635,211,488,186,625,485,477],[-.45,1.423,.624,242,480,215,632,526,473],
    [-.18,1.426,.625,278,479,253,641,570,473],[.012,1.409,.635,344,491,290,649,634,493],
    [.10,1.375,.657,352,508,305,651,648,506],[.30,1.261,.727,370,551,330,656,700,535],
    [.51,1.117,.790,391,601,354,663,755,590],[.71,.950,.878,403,660,367,670,817,645]
  ];
  function cap(u,z){
    const r=at(cab,z),e=Math.abs(u),c=1-e*e;
    return [u*r[1],r[0]+c*(.021+.019*Math.cos(z*2.7)),z+c*lerp(-.055,.070,(z+1.54)/2.25)];
  }
  function sidePane(k,z,v){
    const r=at(cab,z),f=at(flank,z),p=cap(k,z);
    return [lerp(k*f[0],p[0],v)+k*.010*Math.sin(Math.PI*v),lerp(f[1],p[1],v),z];
  }
  function rail(b,points,width,c){
    const paths=points.map(p=>new T.Vector3(...p)),a=new T.Vector3(),forward=new T.Vector3();
    const fixed=Math.abs(paths[paths.length-1].clone().sub(paths[0]).normalize().x)>.92?
      new T.Vector3(0,1,0):new T.Vector3(1,0,0);
    const tangent=paths.map((p,i)=>{
      forward.copy(paths[Math.min(paths.length-1,i+1)]).sub(paths[Math.max(0,i-1)]).normalize();
      const axis=a.crossVectors(forward,fixed).normalize().clone();
      return [axis,new T.Vector3().crossVectors(forward,axis).normalize()];
    });
    b.grid(steps(6),points.map((_,i)=>i),(u,i)=>{
      const cs=Math.cos(u*Math.PI*2)*width,sn=Math.sin(u*Math.PI*2)*width;
      return point(paths[i].clone().addScaledVector(tangent[i][0],cs).addScaledVector(tangent[i][1],sn).toArray(),swatch,c);
    });
  }
  function cabin(b,g){
    const zs=(lo,hi)=>unique([lo,...cab.map(r=>r[0]).filter(v=>v>lo&&v<hi),hi]);
    function overhead(lo,hi,umin,umax,material,kind){
      material.grid(steps(12).map(v=>lerp(umin,umax,v)),zs(lo,hi),(u,z)=>{
        const row=at(cab,z),p=cap(u,z);
        const xy=mix(row.slice(2,4),row.slice(6,8),(u+1)/2);
        if(kind==='paint'){
          const v=(z+1.54)/2.25;
          return point(p,[lerp(379,615,(u+1)/2),lerp(481,491,v)]);
        }
        if(kind==='rearGlass'||kind==='windshield'){
          const t=kind==='rearGlass'?(z+1.46)/.51:(z-.10)/.56;
          return point(p,[lerp(399,451,(u+1)/2),lerp(524,539,t)],kind==='rearGlass'?'#b0b6b9':'#d0d5d9');
        }
        return point(p,swatch,'#27292b');
      },true);
    }
    overhead(-.94,.047,-1,1,b,'paint');
    for(const [a,d,kind] of [[.047,.063,'edge'],[.063,.693,'windshield'],[.693,.71,'edge'],
      [-1.54,-1.45,'paint'],[-1.45,-.985,'rearGlass'],[-.985,-.94,'edge']]){
      for(const [u,v] of [[-1,-.94],[.94,1]])overhead(a,d,u,v,b,'paint');
      overhead(a,d,-.94,.94,kind==='windshield'||kind==='rearGlass'?g:b,kind);
    }
    for(const k of [-1,1]){
      const panes=[[-1.54,-1.405,'paint'],[-1.405,-.35,'glass'],[-.35,-.273,'post'],
        [-.273,.523,'glass'],[.523,.71,'paint']];
      for(const [lo,hi,kind] of panes){
        for(const [v0,v1,bar] of [[0,.057,'sill'],[.057,.88,kind],[.88,.925,'rubber'],[.925,1,'paint']]){
          const target=bar==='glass'?g:b;
          target.grid(zs(lo,hi),[v0,v1],(z,v)=>{
            const r=at(cab,z),p=sidePane(k,z,v);
            if(bar==='paint')return point(p,[381+(z+1)*32,484+v*5]);
            if(bar==='post'||bar==='rubber'||bar==='sill')return point(p,swatch,bar==='sill'?'#383836':glassEdge);
            const xy=mix(r.slice(4,6),r.slice(2,4),v);
            // Lower half of the source's forward side light is behind the
            // actual mirror housing; borrow adjacent glazing for that section.
            if(z>-.18&&v<.48)xy[1]-=22*(1-v/.48);
            return point(p,xy,'#d7dcde');
          },k>0);
        }
      }
      // Door shuts follow the actual outer skin, turning into the rocker.
      for(const [z,dz] of [[-1.11,.20],[-.32,-.035],[.59,.07]]){
        const top=at(flank,z)[1],bottom=arches(z+dz)+.023;
        const path=steps(9).map(t=>{
          const zz=z+dz*t,y=lerp(top-.013,bottom,t);
          return [k*(outer(zz,y)+.001),y,zz];
        });rail(b,path,.0035,'#655f59');
      }
      for(const z of [-.99,-.13]){
        const y=at(flank,z)[1]-.098,x=k*(outer(z,y)+.005);
        b.ellipsoid([x,y,z],[.010,.025,.089],'#aaa49e');
        b.ellipsoid([x+k*.017,y+.003,z],[.022,.017,.081],'#555553');
      }
      // Mirrors are black on the supplied trim; a separate, silver-grey
      // rear face is visible when a roadside car is passed from behind.
      rail(b,[[k*.822,.989,.475],[k*.891,1.017,.459],[k*.934,1.023,.445]],.026,'#373739');
      b.ellipsoid([k*.937,1.043,.444],[.095,.067,.109],'#393a3b');
      b.ellipsoid([k*.939,1.046,.394],[.081,.051,.041],'#6c777b');
    }
    // Visible in parallax under the translucent glazing.
    b.ellipsoid([0,.859,.47],[.74,.080,.203],'#373b3b');
    b.ellipsoid([0,.802,-1.08],[.68,.084,.25],'#434343');
    for(const k of [-1,1]){
      for(const z of b.distant?[-.06]:[-.06,-.88]){
        b.ellipsoid([k*.355,.838,z],[.200,.215,.106],'#403f40');
        b.ellipsoid([k*.355,1.070,z-.034],[.119,.10,.079],'#3b3d3f');
      }
    }
    if(!b.distant)rail(b,steps(20).map(u=>[-.33+.143*Math.cos(u*2*Math.PI),.944+.113*Math.sin(u*2*Math.PI),
      .354-.065*Math.sin(u*2*Math.PI)]),.014,'#28292b');
    for(const k of [-1,1]){
      rail(b,[[k*.055,.981,.699],[k*.30,.982,.695],[k*.56,.981,.679]],.008,'#333439');
    }
    const aerial=cap(0,-.82);
    rail(b,[aerial,[0,aerial[1]+.163,aerial[2]-.09]],.005,'#414143');
  }
  function numberPlate(b,dir,cy,cz){
    const shape=(u,v,w,h,z)=>[dir*u*w,cy+(v-.5)*h,cz+dir*z];
    b.grid([-1,-.97,.97,1],[0,.03,.97,1],(u,v)=>point(shape(u,v,.278,.148,.002),swatch,'#282929'));
    b.grid([-1,1],[0,1],(u,v)=>point(shape(u,v,.264,.122,.009),[lerp(1,209,(u+1)/2),lerp(1110,1075,v)]));
  }
  function tail(b){
    // Sculpted trunk aperture, black lower valance, inset number plate and
    // split tail lights wrapping from the boot lid onto the rear quarter.
    b.grid(uvals,[0,.23,.74,1],(u,v)=>{
      const p=rear(u,.035+.14*v);p[2]-=.007*(1-u*u);
      return point(p,swatch,v<.24?'#393a39':'#505252');
    },true);
    const p0=rear(0,.63);
    numberPlate(b,-1,.590,p0[2]-.012);
    for(const k of [-1,1]){
      // The outside portion turns the corner of the rear fender.
      const prof=[
        [0,.374,-2.066,.795,.039],[.21,.548,-2.041,.817,.063],
        [.48,.721,-1.993,.857,.097],[.65,.788,-1.918,.877,.101],
        [.81,.846,-1.795,.893,.081],[1,.859,-1.635,.909,.019]
      ];
      const lens=(t,v)=>{
        const [x,z,y,h]=at(prof,t);
        return [k*(x+.011*Math.sin(v*Math.PI)*t),y-h+v*h,z-.009*Math.sin(v*Math.PI)*(1-t)];
      };
      b.grid(prof.map(p=>p[0]),[0,.13,.39,.56,.73,.85,1],(t,v)=>{
        const color=v<.08||v>.98?'#5e282b':v<.38?'#a02e37':v<.55&&t>.14&&t<.62?'#c5b4ac':
          v<.73?'#a33539':v<.85?'#d65152':'#a82734';
        return point(lens(t,v),swatch,color);
      },k>0);
      const seam=[[.39,.88],[.40,.81],[.52,.72],[.59,.66],[.61,.48],[.55,.40],[0,.39]];
      rail(b,seam.map(([u,v])=>{
        const p=rear(Math.abs(u)*k,v);p[2]-=.002;return p;
      }),.004,'#706d69');
      // Narrow bumper reflectors, almost flush with the lower corners.
      b.grid([0,1],[0,1],(t,v)=>{
        const p=rear(k*lerp(.60,.84,t),.20+.024*v);p[2]-=.008;return point(p,swatch,'#a3363b');
      },k>0);
    }
    // The elliptical badge stands proud of the boot and carries the inclined H.
    rail(b,steps(24).map(t=>[.071*Math.cos(t*2*Math.PI),.784+.034*Math.sin(t*2*Math.PI),-2.124]),.005,'#babfbf');
    for(const k of [-1,1])rail(b,[[k*.038-.011,.763,-2.127],[k*.038+.011,.804,-2.127]],.005,'#cacaca');
    rail(b,[[-.032,.776,-2.127],[.032,.790,-2.127]],.005,'#c7c9c8');
    // A black gasket beneath the windscreens seals the edge against the paint.
    rail(b,uvals.map(u=>cap(u*.94,-1.45)),.007,'#393b3c');
    const p=front(0,.47);numberPlate(b,1,p[1],p[2]+.004);
    b.grid([-1,1],[0,1],(u,v)=>point([.103*u,lerp(.625,.711,v),2.134],[lerp(227,301,(u+1)/2),lerp(1108,1075,v)]));
  }
  function wheels(b) {
    const circle=steps(28),innerCircle=steps(18),tau=2*Math.PI,degree=Math.PI/180;
    // The projected circular face of the near wheel in the reference photograph.
    // U follows the length of the car; the vertical axis leans in perspective.
    function photo(y,z) {
      return [422+(38*z-3.8*y)/.216,940-87*y/.216];
    }
    const openings=[
      [5,.092,.201,24],[55,.086,.196,24],[101,.087,.194,26],
      [155,.085,.179,25],[213,.079,.173,26],[264,.077,.180,28],[316,.083,.177,23]
    ];
    for(const side of [-1,1]){
      function polar(angle,r,x,uv=swatch,color=white) {
        const y=r*Math.cos(angle),z=r*Math.sin(angle);
        return point([side*x,y,z],uv===null?photo(y,z):uv,color);
      }
      function profile(rows,texture=false,turn=false,segments=circle) {
        b.grid(segments,rows.map((_,i)=>i),(u,i)=>{
          const [x,r,c]=rows[i];
          return polar(u*tau,r,x,texture?null:swatch,c);
        },side<0?!turn:turn);
      }
      // Rolled shoulders and the narrow channels between the road-contact ribs.
      profile([
        [.673,.203,'#27282a'],[.666,.245,'#2d2e31'],[.676,.292,'#303034'],
        [.700,.312,'#292a2b'],[.728,.313,'#343536'],[.732,.307,'#191a1c'],
        [.736,.313,'#303132'],[.766,.313,'#353637'],[.771,.307,'#1b1b1d'],
        [.775,.313,'#313233'],[.806,.312,'#333435'],[.824,.303,'#2c2c2d']
      ]);
      profile([
        [.824,.303,'#cac9c7'],[.838,.284,white],[.844,.259,white],
        [.846,.242,white],[.842,.226,white],[.834,.214,'#cbc7c0']
      ],true);
      // Directional grooves cut from the shoulder to the centre. The lips stand
      // proud of the recessed floor, and stagger across the tyre centreline.
      for(let repeat=0;repeat<24;repeat++)for(const outer of [-1,1]){
        b.grid([0,.30,1],[0,.56,1],(w,v)=>{
          const x=halfTrack+outer*(.014+.055*v);
          const offset=(outer>0?.43:0)+.40*v+.11*v*v;
          const angle=(repeat+offset+.15*w)*tau/24;
          const crown=.3132-.004*Math.pow(v,3);
          const radius=crown+(w===.30?.0018:w===1?.0003:.0001);
          return polar(angle,radius,x,swatch,w===0?'#1f2021':w===.30?'#444447':'#2e2f30');
        },(side<0)!==(outer<0));
      }
      // Machined brake rotor inside the openings. The hub and rotor rotate together.
      profile([[.724,.037,'#2c2b2c'],[.727,.181,'#373438'],[.725,.207,'#373436']],
        false,true,innerCircle);
      profile([
        [.768,.029,'#333133'],[.773,.095,'#383638'],[.780,.112,'#524e4e'],
        [.780,.148,'#474444'],[.779,.171,'#514c4b'],[.775,.177,'#3e3a39']
      ],false,true,innerCircle);
      profile([[.775,.177,'#514c4c'],[.765,.177,'#333133'],[.763,.165,'#454141']],false,true,innerCircle);
      profile([[.767,.207,'#28272a'],[.830,.207,'#6a6563']],false,true,innerCircle);
      // The seven shaped holes have different apparent lengths on this pressed cover.
      // Their outlines follow the photograph; their returns open onto the actual rotor.
      const distribution=[0,0,.62,.94,1,1,.74,0,0];
      function boundary(h,j,edge) {
        const [axis,inner,outer,span]=h;
        const r=[.054,inner,inner+.006,inner+.021,(inner+outer)/2,
          outer-.007,outer-.0025,outer,.209][j];
        const bend=1.8-3.1*(r-.08)/.12;
        const a=(axis+bend+edge*span*.5*distribution[j])*degree;
        return [r,a];
      }
      const faceX=r=>.814+.022*Math.sin(Math.min(1,Math.max(0,(r-.049)/.151))*Math.PI*.78);
      for(let i=0;i<openings.length;i++){
        const left=openings[i],right=openings[(i+1)%openings.length];
        b.grid([0,.5,1],[0,1,2,3,4,5,6,7,8],(u,j)=>{
          const [r0,a0]=boundary(left,j,1),[r1,a1]=boundary(right,j,-1);
          const angle=lerp(a0,a1+(i===openings.length-1?tau:0),u);
          const r=lerp(r0,r1,u);
          return polar(angle,r,faceX(r)+.0023*Math.sin(u*Math.PI)*distribution[j],null);
        },side>0);
        for(const edge of [-1,1]){
          b.grid([0,.22,1],[1,2,3,5,6,7],(depth,j)=>{
            const [r,angle]=boundary(left,j,edge);
            return polar(angle-edge*depth*.045,r,faceX(r)-depth*.026,
              depth===0?null:swatch,depth===0?white:depth<.3?'#837d79':'#3e3c3e');
          },(side<0)!==(edge<0));
        }
      }
      profile([[.824,.209,white],[.834,.210,white],[.837,.214,'#dedbd6'],
        [.837,.216,'#c7c3bd'],[.834,.219,'#8e8a84']],true,true);
      profile([[.825,.001,white],[.828,.027,white],[.824,.033,white],
        [.814,.039,white],[.814,.054,white]],true,true,innerCircle);
      // Metal inserts in the lug seats, with a separate dark recess and hex head.
      for(const [a,dist] of [[22,.057],[94,.064],[173,.049],[270,.043],[329,.050]]){
        const y=dist*Math.cos(a*degree),z=dist*Math.sin(a*degree);
        const rings=[[.818,.0035,'#b1aaa4'],[.819,.008,'#a5a09a'],
          [.815,.009,'#484648'],[.815,.012,'#656161'],[.818,.014,'#9b9590']];
        b.grid(steps(6),rings.map((_,i)=>i),(t,i)=>{
          const [x,r,c]=rings[i],ang=t*tau;
          return point([side*x,y+r*Math.cos(ang),z+r*Math.sin(ang)],swatch,c);
        },side>0);
      }
    }
  }

  function roadWheels(b){
    // At traffic distance the tyre profile and photographed alloy face read
    // at a few pixels. The detailed ventilated hubs are used on approach.
    const shape=[[.666,.251],[.681,.302],[.714,.315],[.805,.315],[.831,.298],
      [.844,.247],[.846,.215],[.846,.145],[.838,.070],[.835,.001]];
    for(const k of [-1,1]){
      b.grid(steps(24),shape.map((_,i)=>i),(u,i)=>{
        const [x,r]=shape[i],y=r*Math.cos(u*2*Math.PI),z=r*Math.sin(u*2*Math.PI);
        return point([k*x,y,z],i<4?swatch:[422+(38*z-3.8*y)/.216,940-87*y/.216],i<4?'#313132':white);
      },k<0);
    }
  }
  function detailLevel(distant){
    const group=new T.Group(),body=batch(distant),glass=batch(distant),axle=batch(distant);
    hull(body);cabin(body,glass);tail(body);
    if(distant)roadWheels(axle);else wheels(axle);
    const shell=new T.Mesh(body.geo(),materials.body);shell.name='Solaris body';group.add(shell);
    const glazing=new T.Mesh(glass.geo(),materials.glass);glazing.name='Solaris glass';group.add(glazing);
    const mesh=axle.geo();
    for(const z of axles){
      const pair=new T.Mesh(mesh,materials.wheel);
      pair.name=z>0?'Solaris front axle':'Solaris rear axle';
      pair.position.set(0,radius,z);group.add(pair);
    }
    return group;
  }
  let template;
  const wheelPairs=new WeakMap();
  function create(){
    if(!template){
      template=new T.Group();template.name='Hyundai Solaris';
      const lod=new T.LOD();template.add(lod);
      lod.addLevel(detailLevel(false),0);lod.addLevel(detailLevel(true),24,.10);
    }
    return template.clone(true);
  }
  function spin(root,radians){
    let pairs=wheelPairs.get(root);
    if(!pairs){
      pairs=[];root.traverse(p=>{if(p.name==='Solaris front axle'||p.name==='Solaris rear axle')pairs.push(p);});
      wheelPairs.set(root,pairs);
    }
    for(const p of pairs)if(p)p.rotation.x=radians;
  }
  global.KGSedan={create,ready,spin,wheelRadius:radius};
})(window);
