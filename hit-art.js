// 우화의 꽃토끼, 삐약단의 병아리, 보라의 별고양이. 좌표 원점은 발밑이다.
const HitArt = (() => {
  const tau = Math.PI * 2;
  const ink = '#563945';
  const paint = (c, path, fill, edge, width=3) => {
    if(fill) {c.fillStyle=fill; c.fill(path);}
    if(edge) {c.strokeStyle=edge; c.lineWidth=width; c.stroke(path);}
  };
  function brushes(c) {
    c.lineCap='round'; c.lineJoin='round';
    function oval(x,y,w,h,fill,edge,width,tilt=0) {
      const p=new Path2D(); p.ellipse(x,y,w,h,tilt,0,tau);
      paint(c,p,fill,edge,width);
    }
    const path=(d,...args)=>paint(c,new Path2D(d),...args);
    function gradient(top,bottom,...colors) {
      const g=c.createLinearGradient(0,top,0,bottom);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function star(x,y,r,fill,edge,points=5) {
      const p=new Path2D();
      for(let i=0;i<points*2;i++) {
        const a=i*Math.PI/points, radius=(i%2?.51:1)*r;
        p.lineTo(x+radius*Math.sin(a),y-radius*Math.cos(a));
      }
      p.closePath(); paint(c,p,fill,edge,r*.13);
    }
    function flower(x,y,r,color) {
      for(let i=0;i<5;i++){
        const a=tau*i/5;
        oval(x+Math.sin(a)*r*.6,y-Math.cos(a)*r*.6,r*.42,r*.57,color,undefined,0,a);
      }
      oval(x,y,r*.36,r*.36,'#ffbc35');
      oval(x-r*.1,y-r*.1,r*.17,r*.13,'#fff3a4');
    }
    return {path, oval, gradient, star, flower};
  }

  function fighter(c, type, time=0, pose='idle', punch=0) {
    c.save();
    const {path:p,oval:o,gradient:g,star,flower}=brushes(c);
    const bunny=type===0, duck=type===1, cat=type===2;
    const fur=bunny?['#f2fb9a','#b5e668','#7abd5d']:duck?['#fff894','#ffdc4f','#ffac32']:['#eed9ff','#c6a2f6','#9668d9'];
    const trim=bunny?'#317656':duck?'#bc4822':'#69439c';
    const cape=bunny?['#82db46','#0c9e64','#168266']:duck?['#ff9451','#f13641','#b32040']:['#c791ff','#7b4ad4','#513084'];
    const air=pose==='fly', charge=pose==='ready', hurt=pose==='hurt';
    const wave=Math.sin(time*3.6+type*1.2);
    const cream='#fff9de', coat=g(-88,-3,...fur), face=g(-167,-54,...fur);
    const shadow='#66315125';
    if(cat) {
      p('M-29 -17 C-88 0 -108 -35 -95 -63 C-83 -89 -42 -71 -64 -47 C-86 -26 -45 -39 -35 -49Z',coat,ink,4);
      p('M-96 -56 Q-90 -85 -65 -66 Q-80 -67 -88 -51Z','#f6e6ff');
      p('M-72 -23 Q-81 -35 -80 -40 M-58 -22 Q-64 -30 -64 -36',null,fur[2],6);
    } else if(bunny) o(-50,-27,17,16,cream,ink,3.5);
    for(const s of [-1,1]){
      const x=s*27;
      o(x,-12+(air?s*7:0),duck?18:19,11.5,duck?'#ff9c31':cream,ink,3.6,-.14*s);
      o(x,-8+(air?s*7:0),12,4,shadow);
    }
    c.translate(punch*9,air?0:wave*2-2);
    if(!duck){
      c.save(); c.translate(-29,-61); c.rotate(air?.88:wave*.07);
      p('M4 -9 Q-36 -25 -58 9 Q-49 8 -51 22 Q-26 48 28 44Z',g(-14,31,...cape),ink,3.6);
      p('M-54 8 Q-37 -18 -8 -8 M-47 20 Q-25 38 -4 35',null,'#ffe681',3);
      star(-34,7,9,'#ffed8d');star(-18,15,4,'#fff799');
      c.restore();
    }
    o(0,-44,50,38,coat,ink,4);
    o(6,-35,33,25,cream);
    o(4,-57,44,17,shadow);
    for(const s of [-1,1]) {
      c.save(); c.translate(s*43,-52);
      c.rotate(s*(air?-1.94:duck?-.4+wave*.16:charge?-1.6:-.42));
      o(0,9,13,21,duck?coat:cream,ink,3.4);
      o(-3,11,8,11,'#fffef568');
      c.restore();
    }
    c.save();
    c.translate(punch*3,0); c.rotate(wave*.026+(charge?.055:0));
    if(bunny){
      for(const s of [-1,1]) {
        c.save();c.translate(s*22,-145); c.rotate((s===-1?-.95:-.31)+wave*.07);
        o(0,-32,20,44,g(-73,7,...fur),ink,4);
        o(1,-29,11.5,32,g(-58,-9,'#ec8d83','#ffceab'),'#c68c61',2);
        p('M-14 -50 Q-11 -69 0 -70',null,'#ffffd5',4);
        c.restore();
      }
    } else if(cat) {
      for(const s of [-1,1]){
        c.save();c.scale(s,1);
        p('M19 -146 Q34 -168 60 -176 Q71 -177 63 -114Z',face,ink,4);
        p('M34 -145 Q43 -158 57 -164 L57 -129Z','#ffada4','#bd7191',2);
        p('M22 -149 Q42 -169 57 -171',null,'#f8eeff',3);
        c.restore();
      }
    } else {
      p('M-10 -150 C-5 -178 -42 -163 -31 -181 C-23 -194 -3 -183 -1 -172 Q2 -201 16 -190 Q23 -185 13 -172 C32 -190 42 -168 25 -166 Q10 -164 8 -147Z',g(-189,-157,...fur),ink,3.6);
    }
    const head='M-64 -111 C-59 -145 -33 -161 0 -161 C33 -161 57 -143 63 -112 Q87 -59 6 -57 Q-82 -55 -64 -111Z';
    p(head,face,ink,4);
    if(!duck) {
      p('M-63 -97 Q-52 -113 -29 -110 Q-12 -113 4 -102 Q18 -115 42 -111 Q55 -110 63 -99 C74 -49 -70 -46 -63 -97Z',g(-110,-59,'#fffced','#fff1db','#f4dcbf'));
      if(cat) {
        for(const x of [-16,0,16]) p('M'+(x-5)+' -156 q6 36 12 0',fur[2]);
        for(const s of [-1,1]){c.save();c.scale(s,1);p('M59 -124 l-13 5 16 4 M63 -111 l-13 5 15 3',fur[2]); c.restore();}
      }
    } else {
      o(4,-78,47,18,'#ffe970');
    }
    p(head,null,ink,4);
    p('M-49 -135 Q-35 -154 -9 -154',null,'#fffde5bb',5);
    o(22,-150,7,3,'#fffff3ac',undefined,0,.23);
    for(const x of [-36,46]) {
      o(x,-90,13,7,'#ff887a8c');
      for(const f of [-5,0,5]) p('M'+(x+f)+' -92 l-2 4',null,'#fc6e7585',1.8);
    }
    const blinking=time>0&&(time+type*.72)%4.6<.115;
    for(const x of [-22,33]) {
      c.save();c.translate(x,-109);
      if(blinking||hurt) {
        c.scale(x<0?1:-1,1);
        p(hurt?'M-9 -7 L7 0 -9 6':'M-8 1 Q-1 -5 8 1',null,ink,4);
      } else {
        o(0,0,11.8,15,'#fffee7',ink,2.8);
        o(1,0,10.5,14,g(-12,12,'#301827','#503040',cat?'#9869ec':'#ca701e'));
        o(1,-3,7.5,9,'#351d34');
        o(-2,-6,4.6,5,'white');o(6,3,2.4,2.3,'#fff9d4');
        o(-3,10,3.5,1.6,'#ffda8c');
        if(charge){c.scale(x<0?1:-1,1);p('M-12 -21 l19 7',null,ink,4);}
      }
      c.restore();
    }
    if(air||hurt) o(6,-85,9,12,'#923543',ink,2.6);
    else if(duck) {
      p('M-8 -93 Q6 -111 19 -93 Q8 -74 -8 -93Z','#ff8a21','#964321',2.7);
      p('M-7 -93 Q7 -89 18 -93',null,'#a33819',2);
      p('M1 -97 l5 -1',null,'#ffef98',2.6);
    } else {
      p('M-2 -92 Q7 -65 15 -93Z','#fa5e64',ink,2.6);
      p('M-7 -96 Q-1 -87 6 -96 Q13 -87 19 -96',null,ink,2.7);
      p('M2 -101 q4 -3 8 0 q-4 7 -8 0','#a85760');
    }
    if(bunny) {
      o(-45,-143,18,16,'#90524a7a');
      flower(-45,-145,16,'#fffef0');
    }
    if(cat) for(const s of [-1,1]) {
      c.save();c.scale(s,1);p('M54 -88 l19 -2 M52 -83 l16 5',null,ink,2.4);c.restore();
    }
    c.restore();
    p('M-39 -58 Q-4 -46 38 -58 L34 -46 Q0 -31 -39 -48Z',g(-58,-41,...cape),trim,3);
    if(duck) p('M0 -47 L-14 -28 L-6 -29 L-3 -24 L8 -43 L19 -28 L22 -34 L30 -34 L12 -48Z','#fa3e36',ink,2);
    star(6,-46,13,'#ffdc48','#95511e');star(4,-49,5,'#fff9a2');
    c.restore();
  }

  function glove(c,reach) {
    const {path:p,oval:o,gradient:g,star}=brushes(c);
    c.save();
    if(reach>0){
      const spring=new Path2D();
      for(let i=0;i<=144;i++)spring.lineTo(i/144*reach+Math.sin(i*Math.PI/8)*5,Math.cos(i*Math.PI/8)*11);
      c.lineWidth=6; c.strokeStyle='#443149'; c.stroke(spring);
      c.lineWidth=2.8;c.strokeStyle='#f9ecff';c.stroke(spring);
    }
    c.translate(reach,0);
    c.rotate(-.22);
    p('M0 -19 C5 -42 46 -42 52 -16 C62 20 33 31 15 23 L-7 13Z',g(-35,28,'#ff9c6c','#ff424c','#b61741'),ink,4);
    p('M7 0 C22 -13 33 3 24 12 Q28 24 15 24 L-1 19',g(-7,25,'#ff6667','#cb113b'),ink,3);
    p('M11 -24 Q20 -32 31 -29',null,'#fff4c7',5);
    o(39,-25,3.7,2.8,'#fff3c8');
    p('M-15 -19 Q-16 -24 -10 -24 H2 Q8 -24 8 -19 V20 Q8 24 2 24 H-10 Q-15 24 -15 19Z',g(-24,24,'#fff','#fff1cd','#ecb56e'),ink,3.4);
    star(-3,0,9,'#ffb724','#ba552b');
    c.restore();
  }
  return {fighter, glove, brushes};
})();
