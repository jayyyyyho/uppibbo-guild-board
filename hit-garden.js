// 두 겹으로 그린 정원. 멀리 있는 성과 가까운 풀밭은 비행 속도에 맞춰 따로 움직인다.
function hitGarden(width, height, night) {
  const w=width, h=height, ground=.713*h;
  const ratio=Math.min(window.devicePixelRatio||1, 2, 2700/w, 2250/h);
  const layer=()=>{
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(w*ratio); canvas.height=Math.ceil(h*ratio);
    const ctx=canvas.getContext('2d');
    ctx.scale(ratio,ratio);
    return ctx;
  };
  let seed=314;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const pick=colors=>colors[Math.floor(rand()*colors.length)];
  const sky=layer(), field=layer(), canopy=layer();
  const c=sky, {gradient:g,oval:o,path:p,star,flower}=HitArt.brushes(c);
  const s=Math.min(w/850,h/690);
  const skyColors=night?['#222968','#494fa9','#a577d4','#feb7e0']:['#40acfa','#80d9ff','#c4f3ff','#fff3c5'];
  c.fillStyle=g(0,h*.72,...skyColors);c.fillRect(0,0,w,h);
  if(night) {
    for(let i=0;i<120;i++)star(rand()*w,rand()*ground,1+rand()*3,'#fff9c5',null,4);
    o(w*.79,h*.164,s*52,s*52,'#fffad439');
    o(w*.79,h*.164,s*44,s*44,'#fff5ba');
  } else {
    const halo=c.createRadialGradient(w*.67,0,0,w*.67,0,h*.64);
    halo.addColorStop(0,'#ffffc760');halo.addColorStop(1,'#ffffff00');
    c.fillStyle=halo;c.fillRect(0,0,w,ground);
  }
  function cloud(x,y,z){
    c.save();c.translate(x,y);c.scale(z,z);
    c.fillStyle=g(-55,15,...(night?['#b6acf0','#8981da','#6972bf']:['#ffffff','#f4ffff','#c3ecff']));
    c.fill(new Path2D('M-115 4 Q-107 -15 -83 -10 Q-76 -43 -38 -33 C-18 -87 41 -58 46 -23 Q76 -28 83 -6 Q104 -8 118 6 Q0 17 -115 4Z'));
    p('M-89 7 Q-76 -14 -58 -7 Q-46 -31 -15 -17 Q-22 -2 4 -4 Q34 -28 58 -6 Q82 -11 89 7Z',night?'#555dc149':'#bfe9ff7e');
    o(-100,16,33,3,'#fff9');o(109,9,40,3,'#fff8'); c.restore();
  }
  for(const [x,y,z] of [[.06,.28,1.6],[.22,.16,.57],[.84,.235,1.15],[.99,.355,1.8],[.15,.414,1.25],[.67,.39,.62],[.4,.34,.41]]){
    cloud(w*x,h*y,z*s);
  }
  for(let j=0;j<3;j++){
    const y=(.56+j*.04)*h;
    const fill=night?['#9a80d7','#7277c7','#5862a7'][j]:['#98d3eb','#76c9d3','#69c6ad'][j];
    for(let i=0;i<=16;i++) {
      const x=i*w/16, r=w*(.065+rand()*.08);
      o(x,y+(.06*rand())*h,r,h*(.07+rand()*.11),fill);
    }
  }
  function tree(x,y,z) {
    c.save(); c.translate(x,y); c.scale(z,z);
    p('M-4 0 L-3 -45 H4 L5 0Z','#916061');
    o(0,-51,25,39,g(-88,-14,'#d7f873','#65c962','#2a9485'));
    o(-9,-66,8,15,'#efff9673',null,0,.26);
    c.restore();
  }
  function tower(x,y,z) {
    c.save(); c.translate(x,y); c.scale(z,z);
    p('M-17 5 V-60 H17 V5Z','#ffeaba','#cc9b93',1.5);
    p('M6 -60 H17 V5 H6Z','#e7b2ac');
    p('M-19 -40 H19 M-19 -5 H19',null,'#fff8e2',4);
    p('M0 -97 V-125',null,'#ac7c77',2.2);
    p('M0 -125 L25 -118 L0 -112Z','#ff577a');
    o(0,-126,3,3,'#fff171');
    p('M-25 -55 Q-8 -79 0 -109 Q9 -77 25 -55 Q0 -50 -25 -55',g(-104,-55,'#ffb78c','#ff718a','#c65194'),'#b06f8b',1.5);
    p('M-5 -18 V-30 A5 6 0 1 1 5 -30 V-18Z',night?'#ffcf55':'#75a7ce','#fff',2);
    c.restore();
  }
  function island(x,y,z,castle) {
    c.save(); c.translate(x,y); c.scale(z,z);
    p('M-100 0 L-70 36 L-53 31 L-33 58 L-25 50 L-7 71 L9 54 L21 57 L38 28 L58 33 L94 0Z',g(2,75,'#bc88a6','#6a81b9','#a2c8ee'));
    p('M-86 5 L-57 23 L-52 12 L-30 44 L-34 12 L-1 32 L14 9Z','#ffd59799');
    o(0,1,97,19,'#5ebe86');
    o(-6,-5,92,14,'#b4e959');
    for(let i=0;i<8;i++)tree(i*21-75,0,.28+rand()*.38);
    if(castle){
      tower(0,-16,1.13);tower(36,-9,.75);tower(-36,-9,.7);
      p('M-40 0 V-35 H40 V0Z','#f6d4a6');
      p('M-45 -33 L-36 -47 L34 -47 L45 -33Z','#ed6886');
      tower(-49,-4,.5);tower(49,-4,.5);
      p('M-10 -2 V-13 A10 10 0 0 1 10 -13 V-2Z','#9881ad','#fff3c6',3);
    }
    for(let i=0;i<17;i++)o(-83+i*11,4,8+rand()*5,5+rand()*9,pick(['#98d962','#7cc963','#b9e966']));
    c.restore();
  }
  c.save();c.globalAlpha=night?.69:.94;
  island(.847*w,.453*h,1.0*s,true); island(.105*w,.362*h,.53*s,false);
  c.restore();
  // 멀리 보이는 나무와 언덕
  const m=field, b=HitArt.brushes(m);
  function lawn(y,r,top,bottom){
    m.fillStyle=b.gradient(y-r,y+r,top,bottom);
    m.fillRect(0,y,w,h-y);
    for(let i=0;i<=24;i++) b.oval(w*i/24,y,w*.08,r*(.38+.64*rand()),m.fillStyle);
  }
  lawn(h*.61,h*.071,'#beed75','#56b879');
  for (let i=0;i<34;i++) tree(rand()*w,h*(.63+rand()*.035),s*(.32+rand()*.63));
  lawn(h*.656,h*.059,'#fff390','#86cb50');
  m.fillStyle=b.gradient(h*.655,h,'#d4f478','#95d751','#4fb26a','#339a74');
  m.fillRect(0,h*.667,w,h*.36);
  for(let i=0;i<135;i++){
    const x=rand()*w,y=h*(.638+rand()*.089);
    b.oval(x,y,(rand()*11+1)*s,1.9*s,pick(['#fff8939c','#4ab67455','#ffffe285']));
  }
  b.oval(w*.5,ground,w*.404,h*.051,b.gradient(ground-h*.05,ground+h*.05,'#fff4ac','#ffe598','#d8e570'));
  for(let i=0;i<100;i++){
    const x=rand()*w, y=rand()*h*.22+h*.78;
    b.oval(x,y,rand()*28*s,rand()*5*s,'#ffff9666');
  }

  const flowers=['#fffdf0','#fffbe5','#ff93ab','#fff186','#d8bbff'];
  for(let i=0;i<275;i++) {
    const x=rand()*w,y=h*(.627+rand()*.045);
    b.flower(x,y,s*(1+rand()*3),pick(flowers));
  }
  const leaves=HitArt.brushes(canopy);
  for(let side=0;side<2;side++){
    canopy.save(); if(side){canopy.translate(w,0);canopy.scale(-1,1);}
    // 좌우의 나무와 화면 가장자리를 감싸는 잎사귀
    leaves.path('M0 0 Q-43 110 64 25 Q33 101 0 116Z','#845051');
    for(let j=0;j<3;j++)for(let i=0;i<80;i++) {
      const x=rand()*w*.23, y=rand()*h*.238*(1-x/(w*.23))**1.5 - j*h*.045;
      const r=(18+rand()*22)*s;
      leaves.oval(x,y,r*1.4,r,['#31978a','#54b96a','#99d950'][j]);
      leaves.oval(x+r*.2,y+r*.75,r*.39,r*.25,['#85cd66','#b6e94a','#e5f270'][j],null,0,rand()*2);
    }
    canopy.restore();
    m.save(); if(side){m.translate(w,0);m.scale(-1,1);}
    for(let i=0;i<85;i++){
      const x=rand()**2*w*.29,y=h*(.71+rand()*.32+x/w*.72);
      b.oval(x,y,19*s,(10+rand()*30)*s,pick(['#3dab68','#61c75e','#98db49','#d2f158']),null,0,rand()*3);
    }
    for(let i=0;i<70;i++){
      const x=rand()*w*.34,y=h*(.69+rand()*.36+x/w*.56);
      const size=(y/h-.58)*s*(8+rand()*29);
      b.flower(x,y,size,pick(flowers));
    }
    m.restore();
  }
  if(night){
    for(const [ctx,fill] of [[c,'#3b2b8e44'],[m,'#201e7999'],[canopy,'#201e7999']]){
      ctx.globalCompositeOperation='source-atop';ctx.fillStyle=fill;ctx.fillRect(0,0,w,h);
    }
  }
  // 비행 중에만 배경을 이동한다.
  function draw(ctx, distance, altitude, time) {
    function scroll(canvas, offset, y) {
      // 좌우 반전한 풍경을 이어서 나무와 구름이 경계에서 끊기지 않게 한다.
      const page=Math.floor(offset/w);
      for(let i=0;i<2;i++){
        const x=i*w-offset%w;
        if(x>=w)continue;
        ctx.save();ctx.translate(x,y);
        if((page+i)%2){ctx.translate(w,0);ctx.scale(-1,1);}
        ctx.drawImage(canvas,0,0,w+.5,h);
        ctx.restore();
      }
    }
    scroll(c.canvas,distance*.087,0);
    scroll(m.canvas,distance,altitude);
    ctx.drawImage(canopy.canvas,0,-altitude,w,h);
    const pen=HitArt.brushes(ctx);
    for(let i=0;i<25;i++){
      const x=(((i*113+time*(14+i%7)-distance*.35)%w)+w)%w;
      const y=((i*293+Math.sin(time+i)*13+time*(6+i%3))%h);
      if(i%2===0||night)pen.star(x,y,(3+Math.sin(time*2+i)*2)*s,'#fffaca',null,4);
      else pen.oval(x,y,5*s,2.8*s,'#ffcee6dd',null,0,time+i);
    }
  }
  return draw;
}
