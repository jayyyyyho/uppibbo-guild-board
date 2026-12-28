// 같은 브라우저의 다른 GitHub Pages 사이트와 미리보기 설정을 분리한다.
const storageKey = key => Uppi.preview ? 'uppibbo-demo-' + key : key;
function run(D, role){
var st={g:'all',s:'r',q:'',j:''};
function $(i){return document.getElementById(i)}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function tag(g){var c=D.colors[g]||{};return '<span class="g" style="background:'+c.tint+';color:'+c.text+'">'+esc(g)+'</span>'}
function ch(v,p){if(!v||!p)return '';var d=p-v;return d>0?'<span class="ch up">▲'+d+'</span>':d<0?'<span class="ch dn">▼'+(-d)+'</span>':''}
$('app').hidden=false;$('msg').hidden=true;$('families').textContent=D.guilds.join('  ·  ');
if (role === 'member') $('vRank').querySelector('.sub').textContent='토벌전과 대항전은 주간 점수표의 소속을 기준으로 집계해요. 개인별 비교는 운영진 로그인 후 볼 수 있어요.';
const period=(D.when||'').match(/^(.+?) +([(].+[)])$/);
if(period) {
  const dates=document.createElement('span');
  dates.textContent=period[2].slice(1,-1);
  $('sub').append(period[1]+' ',dates);
} else $('sub').textContent=D.when||'';
$('foot').textContent=D.updated ? D.updated+' 기준 · '+(Uppi.preview?'공개 자료 미리보기':'이 컴퓨터에 저장된 기록') : '우삐뽀 · 우화 · 삐약단 · 보라';
$('asOf').textContent=D.updated ? D.updated+' 수집' : '';
$('gsel').innerHTML=['all'].concat(D.guilds).map(function(g){return '<button data-g="'+esc(g)+'">'+(g==='all'?'전체 길드':esc(g))+'</button>'}).join('');
// 길드가 같은 순위를 기록해도 각 수치는 그래프 위에서 별도로 확인할 수 있다.
const selectedWeek = {};
function chart(key, title) {
  const source = D.charts[key];
  const firstWeek = Math.max(0,source.labels.findIndex((_,i)=>D.guilds.some(g=>source.series[g]?.[i]>0)));
  const labels = source.labels.slice(firstWeek);
  const series = Object.fromEntries(D.guilds.map(g=>[g,(source.series[g]||[]).slice(firstWeek)]));
  const guilds = D.guilds.filter(g => st.g==='all' || g===st.g);
  const card = document.createElement('section');
  card.className = 'trend';
  card.innerHTML = '<div class="chart-meta"><div class="reading" aria-live="polite"></div><select aria-label="'+title+' 순위 주차"></select></div>';
  const select = card.querySelector('select');
  const ranks = guilds.flatMap(g=>series[g]).filter(v=>v>0);
  if (!ranks.length) {
    select.remove();
    card.insertAdjacentHTML('beforeend','<p class="sub">순위 기록이 없어요.</p>');
    return card;
  }
  labels.forEach((label,i)=>select.add(new Option(label,i)));
  const width=Math.max(290,$('charts').clientWidth), height=206;
  const left=42, right=width-24, top=17, bottom=height-43;
  const low=Math.min(...ranks), high=Math.max(...ranks);
  const step=[1,2,5,10,20,25,50,100].find(n=>4*n>=high-low)||Math.ceil((high-low)/4);
  const first=Math.max(1,low-Math.floor((step*4-(high-low))/2));
  const x=i=>labels.length===1?(right+left)/2:left+(right-left)*i/(labels.length-1);
  const y=v=>top+(bottom-top)*(v-first)/(step*4);
  let svg='<svg role="img" aria-label="'+title+' 주차별 순위" viewBox="0 0 '+width+' '+height+'" >';
  for(let j=0;j<=4;j++){
    const rank=first===1 && step>=5 && j>0 ? step*j : first+step*j, at=y(rank);
    svg+='<path class="gl" d="M'+left+' '+at+'H'+right+'" stroke-dasharray="3 4"/>'+
      '<text class="ax" x="'+(left-7)+'" y="'+(at+4)+'" text-anchor="end">'+rank+'위</text>';
  }
  svg+='<rect class="cursor" y="3" width="26" height="171" rx="6"/>';
  const stride=Math.max(1,Math.ceil((labels.length-1)/Math.max(2,Math.floor((right-left)/40))));
  labels.forEach((label,i)=>{
    if (i!==labels.length-1 && (i%stride || labels.length-1-i<stride)) return;
    const parts=label.split(' ');
    svg+='<text class="ax" x="'+x(i)+'" y="'+(height-21)+'"  text-anchor="middle">'+esc(parts[0])+
      '<tspan x="'+x(i)+'" dy="13">'+esc(parts.slice(1).join(' '))+'</tspan></text>';
  });
  const points=[];
  for (const g of guilds) {
    let d='', pen='M';
    series[g].forEach((v,i)=>{
      if(!v){pen='M';return;}
      d+=pen+x(i)+' '+y(v);
      pen='L';
      const tied=guilds.filter(other=>series[other][i]===v);
      const radius=3.5+2*(tied.length-tied.indexOf(g)-1);
      points.push('<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+radius+'" data-g="'+esc(g)+'" fill="var(--dot)" stroke="var(--card)" stroke-width="1.2"><title>'+esc(labels[i]+' · '+g+' '+v+'위')+'</title></circle>');
    });
    svg+='<path d="'+d+'" data-g="'+esc(g)+'" stroke="var(--dot)" stroke-width="2.6" fill="none" stroke-linejoin="round"/>';
  }
  card.insertAdjacentHTML('beforeend',svg+points.join('')+'</svg>');
  const plot=card.querySelector('svg'), marker=plot.querySelector('.cursor');
  const reading=card.querySelector('.reading');
  function selectWeek(i) {
    selectedWeek[key]=i;
    select.value=String(i);
    marker.setAttribute('x',x(i)-13);
    reading.innerHTML=guilds.map(g=>{
      const value=series[g][i];
      return '<div data-g="'+esc(g)+'"><span>'+esc(g)+'</span><b>'+(value ? value+'위' : '기록 없음')+'</b></div>';
    }).join('');
  }
  select.onchange=()=>selectWeek(Number(select.value));
  plot.onclick=e=>{
    const bounds=plot.getBoundingClientRect();
    const pos=(e.clientX-bounds.left)*width/bounds.width;
    selectWeek(Math.round(Math.max(0,Math.min(1,(pos-left)/(right-left)))*(labels.length-1)));
  };
  selectWeek(selectedWeek[key]??labels.length-1);
  return card;
}
let chartKey='raid';
function drawCharts(){
  for (const button of $('leagueEvent').children) {
    button.hidden=!D.charts[button.dataset.chart]?.labels.length;
    button.setAttribute('aria-pressed',String(button.dataset.chart===chartKey));
  }
  const label=$('leagueEvent').querySelector('[aria-pressed=true]').textContent;
  $('charts').replaceChildren(chart(chartKey,label));
}
$('leagueEvent').onclick=e=>{
  if(!e.target.dataset.chart) return;
  chartKey=e.target.dataset.chart;
  drawCharts();
};
let plotWidth=0;
function updateChartWidth(){
  if(view==='home' && plotWidth!==$('charts').clientWidth) {
    plotWidth=$('charts').clientWidth;
    drawCharts();
  }
}
if(window.ResizeObserver) new ResizeObserver(updateChartWidth).observe($('charts'));
else window.addEventListener('resize',updateChartWidth);
function drawLeaders(){
  const k=$('leaderEvent').value;
  const list=D.rows.filter(r=>(st.g==='all'||r.g===st.g)&&r[k]!=null).sort((a,b)=>b[k]-a[k]).slice(0,5);
  $('leaderList').innerHTML=list.map((r,i)=>{
    const name=r.h && D.hw ? '<button class="nmb" data-i="'+D.rows.indexOf(r)+'">'+esc(r.n)+'</button>' : '<b>'+esc(r.n)+'</b>';
    return '<li><span class="place">'+(i+1)+'</span><span class="leader-name">'+name+'</span>'+
      '<span class="guild-label" data-g="'+esc(r.g)+'">'+esc(r.g)+'</span><strong>'+fS(r[k])+'</strong></li>';
  }).join('') || '<li class="sub">기록이 없어요.</li>';
}
$('leaderList').onclick=e=>{
  const b=e.target.closest('button[data-i]');
  if(b) openM(D.rows[Number(b.dataset.i)]);
};
$('leaderEvent').onchange=drawLeaders;
$('allLeaders').onclick=()=>seeRank(st.g,$('leaderEvent').value);
{const ci=['cAtkA','cStatA','cAmpA','cAtkB','cStatB','cAmpB','cKStat','cKAmp'],CK=storageKey('atk-calc'),E=i=>document.getElementById(i);
  const map={cAtkA:'atkA',cStatA:'statA',cAmpA:'ampA',cAtkB:'atkB',cStatB:'statB',cAmpB:'ampB',cKStat:'kStat',cKAmp:'kAmp'};
  const nv=i=>{const n=Number(E(i).value.replace(/[,%\s]/g,''));return Number.isFinite(n)?n:null},cf=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:2});
  const calc=()=>{const k={Atk:1,Stat:nv('cKStat'),Amp:nv('cKAmp')},t={};let bad=false;
    for(const s2 of['A','B']){t[s2]=0;for(const x of['Atk','Stat','Amp']){const v=nv('c'+x+s2),ok=v!==null&&k[x]!==null,o=E('c'+x+s2+'r');
      if(!ok){bad=true;o.textContent='숫자만 입력해 주세요';continue}t[s2]+=v*k[x];o.textContent=x==='Atk'||!v?'':`= ${cf(v*k[x])}`}E('cSum'+s2).textContent=cf(t[s2])}
    const dd=(el,a,b)=>{if(a==null||b==null){el.textContent='';el.className='cd';return}const d=Math.round((a-b)*100)/100;el.textContent=d?(d>0?'+':'−')+cf(Math.abs(d)):'0';el.className='cd '+(d>0?'pa':d<0?'pb':'')};
    for(const x of['Atk','Stat','Amp']){const a=nv('c'+x+'A'),b=nv('c'+x+'B');dd(E('c'+x+'D'),a!=null&&k[x]!=null?a*k[x]:null,b!=null&&k[x]!=null?b*k[x]:null)}
    dd(E('cSumD'),t.A,t.B);
    const d=Math.round((t.A-t.B)*100)/100;
    E('cVerdict').textContent=bad?'숫자가 아닌 칸이 있어요.':!t.A&&!t.B?'수치를 넣으면 공격력으로 합산해요.':!t.A||!t.B?'다른 쪽도 채우면 둘을 비교해요.':d?`${d>0?'A':'B'} 장비가 공격력 ${cf(Math.abs(d))}만큼 더 높아요.`:'A와 B 장비가 같아요.'};
  const save=()=>{try{localStorage.setItem(CK,JSON.stringify(Object.fromEntries(ci.map(i=>[map[i],E(i).value]))))}catch{}};
  try{const o=JSON.parse(localStorage.getItem(CK))||{};for(const i of ci)if(typeof o[map[i]]==='string')E(i).value=o[map[i]]}catch{}
  E('vCalc').addEventListener('input',()=>{calc();save()});
  E('cReset').onclick=()=>{ci.slice(0,6).forEach(i=>E(i).value='');calc();save()};calc()}
{const $b=i=>document.getElementById(i),T={i:'주스탯(INT)',p:'INT %',d:'데미지 증폭 %',a:'공격력'};
  const D={bSi:'76158',bSp:'338.1',bSf:'1690234',bSs:'3338.4',bSd:'124.4'},K=storageKey('bishop-scroll-calc'),S=Object.keys(D),O=['baA','biA','bdA','baB','biB','bdB'],ids=[...O,...S];
  const MAP={baA:'aA',biA:'iA',bdA:'dA',baB:'aB',biB:'iB',bdB:'dB',bSi:'si',bSp:'sp',bSf:'sf',bSs:'ss',bSd:'sd'};
  const LL=[['i',1000],['i',900],['i',500],['d',3],['d',2],['d',1],['a',5000],['a',2500],['a',1000]];
  const n=i=>$b(i).value===''?NaN:+$b(i).value,f=(x,d=0)=>x.toLocaleString('ko-KR',{maximumFractionDigits:d});
  const gain=(t,v)=>{if(t==='d')return v/(100+n('bSd'));if(t==='a')return v/n('bSf');const x=t==='i'?v*(1+n('bSp')/100):n('bSi')*v/100;return(1+x/n('bSf'))*(1+x/100/(100+n('bSs')))-1};
  const comb=(a,i,d)=>{const x=i*(1+n('bSp')/100);return(1+(a+x)/n('bSf'))*(1+x/100/(100+n('bSs')))*(1+d/(100+n('bSd')))-1};
  const toInt=g=>{const a=1/n('bSf'),b=1/(100*(100+n('bSs'))),p=a+b;return(-p+Math.sqrt(p*p+4*a*b*g))/(2*a*b)/(1+n('bSp')/100)};
  const name=(t,v)=>t==='i'?`주스탯 +${f(v,2)}`:t==='a'?`공격력 +${f(v,2)}`:t==='p'?`주스탯 +${f(v,2)}%`:`데미지 증폭 +${f(v,2)}%`,pc=g=>'+'+(g*100).toFixed(3)+'%';
  const draw=()=>{const ok=S.every(i=>n(i)>=0)&&n('bSf')>0;$b('bEr').textContent=ok?'':'내 스탯 칸을 모두 채워 주세요. 공격력은 0보다 커야 해요.';
    const ov=i=>$b(i).validity.badInput?NaN:$b(i).value===''?0:+$b(i).value,V={A:{},B:{}};let good=true;
    for(const x of'AB')for(const t of'aid'){const v=ov('b'+t+x);V[x][t]=v;if(!(v>=0))good=false;$b('b'+t+x+'r').textContent=!(v>=0)?'0 이상 숫자':ok&&v?pc(gain(t,v)):''}
    const df=(el,d)=>{const z=d==null||Math.abs(d)<5e-6;el.textContent=d==null?'':z?'0':(d>0?'+':'−')+(Math.abs(d)*100).toFixed(3)+'%p';el.className='cd '+(z?'':d>0?'pa':'pb')};
    const any=x=>V[x].a+V[x].i+V[x].d>0,go=ok&&good;
    for(const t of'aid')df($b('b'+t+'D'),go&&(V.A[t]||V.B[t])?gain(t,V.A[t])-gain(t,V.B[t]):null);
    if(go){const a=comb(V.A.a,V.A.i,V.A.d),b=comb(V.B.a,V.B.i,V.B.d),both=any('A')&&any('B');$b('bOa').textContent=any('A')?pc(a):'–';$b('bOb').textContent=any('B')?pc(b):'–';df($b('bOd'),both?a-b:null);
      if(both){const r=Math.max(a,b)/Math.min(a,b);$b('bSay').textContent=r<1.0005?'두 주문서의 효율이 같아요':`${a>b?'A':'B'} 주문서가 ${f((r-1)*100,1)}% 더 효율적이에요`;$b('bEq').textContent=`주스탯으로 바꾸면 A는 약 ${f(toInt(a))}, B는 약 ${f(toInt(b))}이에요.`}
      else{$b('bSay').textContent=any('A')||any('B')?'다른 주문서도 채우면 비교해요':'A·B 주문서의 수치를 넣어 주세요';$b('bEq').textContent=''}}
    else{$b('bOa').textContent=$b('bOb').textContent='–';df($b('bOd'),null);$b('bSay').textContent=ok?'주문서 수치를 확인해 주세요':'아래 내 스탯을 확인해 주세요';$b('bEq').textContent=''}
    if(ok){const q=LL.map(([t,v])=>[name(t,v),gain(t,v)]).sort((x,y)=>y[1]-x[1]);$b('bRank').innerHTML=q.map(([m,g])=>`<li><div><span>${m}</span><b>${pc(g)}</b></div><u><i style="width:${g/q[0][1]*100}%"></i></u></li>`).join('')}else $b('bRank').innerHTML=''};
  const put=o=>{for(const i of ids)if(typeof o?.[MAP[i]]==='string')$b(i).value=o[MAP[i]]};
  const save=()=>{try{localStorage.setItem(K,JSON.stringify(Object.fromEntries(ids.map(i=>[MAP[i],$b(i).value]))))}catch{}};
  for(const i of ids)$b(i).addEventListener('input',()=>{draw();save()});
  $b('bRe').onclick=()=>{for(const i of S)$b(i).value=D[i];draw();save()};
  $b('bClr').onclick=()=>{for(const i of O)$b(i).value='';draw();save()};
  for(const i of S)$b(i).value=D[i];try{put(JSON.parse(localStorage.getItem(K)))}catch{};draw();
  let cv='bish';try{cv=localStorage.getItem(storageKey('calc-view'))==='atk'?'atk':'bish'}catch{}
  const show=v=>{cv=v;$b('cBish').hidden=v!=='bish';$b('cAtk').hidden=v!=='atk';document.querySelectorAll('.cseg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.c===v)));try{localStorage.setItem(storageKey('calc-view'),v)}catch{}};
  document.querySelectorAll('.cseg button').forEach(b=>b.onclick=()=>show(b.dataset.c));show(cv)}
function fS(n){if(n==null||!isFinite(n))return '–';var U=[[1e16,'경'],[1e12,'조'],[1e8,'억'],[1e4,'만']];for(var k=0;k<U.length;k++)if(Math.abs(n)>=U[k][0]){var x=n/U[k][0];return (+x.toFixed(x>=100?0:x>=10?1:2)).toLocaleString('ko-KR')+U[k][1]}return String(Math.round(n))}
let chosenGroup=null, chosenJob=null, shownGuild=null;
function homeExtra(){var ms=(D.mem||[]).filter(function(m){return st.g==='all'||m.g===st.g}),pw=ms.map(function(m){return m.p}).filter(function(v){return v>0}),lv=ms.map(function(m){return m.lv}).filter(function(v){return v>0});
  if(!D.mem){[].forEach.call(document.querySelectorAll('#hStats,.hgrid,.jobs-grid'),function(e){e.hidden=true});return}
  function avg(a){return a.length?a.reduce(function(x,y){return x+y},0)/a.length:null}
  const stats=[
    ['길드원',ms.length+'명','M16 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4a3.5 3.5 0 0 1 0 7 M18 14q4 1 4 6'],
    ['평균 전투력',pw.length?fS(avg(pw)):'–','M4 18v-5h3v5z M10.5 18V9h3v9z M17 18V4h3v14z M2 21h20'],
    ['최고 전투력',pw.length?fS(Math.max(...pw)):'–','M6 4h12v5a6 6 0 0 1-12 0z M6 6H2q0 6 5 6 M18 6h4q0 6-5 6 M12 15v5 M7 21h10'],
    ['평균 레벨',lv.length?avg(lv).toFixed(1):'–','M12 2l3.2 6.5 7.2 1-5.2 5.1 1.2 7.1-6.4-3.4-6.4 3.4 1.2-7.1-5.2-5.1 7.2-1z']
  ];
  $('hStats').innerHTML=stats.map(([title,value,path])=>
    '<div><svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'+
    '<span>'+title+'</span><b>'+esc(value)+'</b></div>').join('');
  GuildStats.render(D.tp,D.guilds,st.g,ms,fS);
  showJobs(ms);
}

// 직업군과 직업은 같은 명단에서 계산한다. 주간 참여 인원은 포함 기준으로 쓰지 않는다.
function showJobs(members) {
  const icons = new Map([['마법사','magic'],['도적','dagger'],['해적','anchor'],['전사','sword'],['궁수','bow']]);
  const groupOf = person => person.gr || '기타';
  const jobOf = person => person.j || '미입력';
  const totals = new Map();
  for (const member of members) {
    const group = groupOf(member);
    totals.set(group,(totals.get(group)||0)+1);
  }
  const bySize = (a,b) => b[1]-a[1] || a[0].localeCompare(b[0],'ko');
  const groups = [...totals].sort(bySize);
  const total = members.length;
  if(shownGuild!==st.g || !totals.has(chosenGroup)) {
    chosenGroup=chosenJob=null;
    shownGuild=st.g;
  }
  const percent = (count,base=total) => (100*count/base).toLocaleString('ko-KR',{maximumFractionDigits:1})+'%';
  const ring=$('groupRing'), key=$('groupKey'), bars=$('jobBars');
  $('groupScope').textContent=(st.g==='all'?'전체 길드':st.g)+' · '+groups.length+'개 직업군';
  let offset=0;
  // pathLength를 100으로 맞춰 조각 길이가 백분율에 비례하도록 한다.
  ring.innerHTML=groups.map(([group,count])=>{
    const length=100*count/total;
    const gap=groups.length===1?0:Math.min(.65,length*.22);
    const segment='<circle data-group="'+esc(group)+'" cx="100" cy="100" r="86" pathLength="100" '+
      'stroke-dasharray="'+(length-gap)+' 100" stroke-dashoffset="'+(-offset-gap/2)+'">'+
      '<title>'+esc(group)+' '+count+'명 · '+percent(count)+'</title></circle>';
    offset+=length;
    return segment;
  }).join('');
  key.innerHTML=groups.map(([group,count])=>
    '<button type="button" data-group="'+esc(group)+'" aria-controls="jobPanel">'+
    '<i>'+Uppi.icon(icons.get(group)||'person')+'</i><span>'+esc(group)+'</span>'+
    '<strong>'+count+'명</strong><small>'+percent(count)+'</small>'+Uppi.icon('right')+'</button>'
  ).join('');
  function drawList(){
    const filtered=members.filter(m=>!chosenGroup||groupOf(m)===chosenGroup);
    for (const item of key.children) item.setAttribute('aria-pressed',String(item.dataset.group===chosenGroup));
    for (const segment of ring.children) {
      segment.classList.toggle('dim',!!chosenGroup && segment.dataset.group!==chosenGroup);
    }
    $('groupTotal').innerHTML='<span>'+esc(chosenGroup||'전체 길드원')+'</span><b>'+filtered.length+'<small>명</small></b>';
    const jobs=new Map();
    for (const m of filtered) {
      const job=jobOf(m);
      if(!jobs.has(job)) jobs.set(job,{group:groupOf(m),count:0});
      jobs.get(job).count++;
    }
    const entries=[...jobs].sort(([j1,a],[j2,b])=>bySize([j1,a.count],[j2,b.count]));
    const max=entries[0]?.[1].count||1;
    $('jobTitle').textContent='직업 분포'+(chosenGroup?' · '+chosenGroup+' '+filtered.length+'명':'');
    $('jobCount').textContent=jobs.size+'개 직업 · 인원순';
    $('jobCount').hidden=!!chosenGroup;
    $('clearJob').hidden=!chosenGroup;
    bars.innerHTML=entries.map(([job,{count,group}])=>
      '<button type="button" data-group="'+esc(group)+'" data-job="'+esc(job)+'" aria-pressed="'+(chosenJob===job)+'" aria-controls="jobPeople">'+
      '<span>'+esc(job)+'</span><i><i style="width:'+100*count/max+'%"></i></i>'+
      '<strong>'+count+'명</strong><small>'+percent(count,filtered.length)+'</small></button>'
    ).join('') || '<p class="sub">직업 정보가 없어요.</p>';
    $('jobPeople').hidden=!chosenGroup;
    if (!chosenGroup) {
      $('jobRoster').replaceChildren();
      return;
    }
    const people=filtered.filter(m=>!chosenJob||jobOf(m)===chosenJob).sort((a,b)=>(b.p||0)-(a.p||0));
    $('jobCaption').textContent=(chosenJob||chosenGroup)+' 길드원 '+people.length+'명';
    $('jobRoster').innerHTML=people.map(person=>
      '<li><b>'+esc(person.n)+'</b><span class="guild-label" data-g="'+esc(person.g)+'">'+esc(person.g)+'</span>'+
      '<span>'+esc(jobOf(person))+'</span><strong>'+(person.p?fS(person.p):'–')+'</strong></li>'
    ).join('');
    $('jobRoster').scrollTop=0;
  }
  function pick(e) {
    const target=e.target.closest('[data-group]');
    if(!target) return;
    const {group,job}=target.dataset;
    if(job) {
      chosenJob=chosenJob===job?null:job;
      chosenGroup=group;
    } else {
      chosenGroup=chosenGroup===group?null:group;
      chosenJob=null;
    }
    drawList();
    if(job) Array.from(bars.children).find(b=>b.dataset.job===job)?.focus({preventScroll:true});
    if(chosenGroup && matchMedia('(max-width:780px)').matches) {
      $('jobPanel').scrollIntoView({block:'nearest'});
    }
  }
  $('clearJob').onclick=()=>{
    const previous=chosenGroup;
    chosenGroup=chosenJob=null;
    drawList();
    Array.from(key.children).find(b=>b.dataset.group===previous)?.focus({preventScroll:true});
  };
  ring.onclick=key.onclick=bars.onclick=pick;
  drawList();
}
const updateShell=Uppi.shell(role);
const pages = new Map([...document.querySelectorAll('.destinations a')].map(a => [a.hash.slice(1), a]));
const growth = Uppi.preview || role === 'officer' || role === 'admin' ? setupGrowth(D, openM) : null;
let view;
const scenery = $('scenery');
function showScenery(active) {
  document.body.classList.toggle('scenery-only', active);
  scenery.setAttribute('aria-pressed', String(active));
  scenery.title = active ? '메뉴 보기' : '배경만 보기';
  scenery.setAttribute('aria-label', scenery.title);
}
scenery.onclick = () => showScenery(scenery.getAttribute('aria-pressed') !== 'true');
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && view === 'portal') showScenery(false);
});
function setView() {
  const hash = location.hash.slice(1);
  view = pages.has(hash) ? hash : 'portal';
  if (Uppi.gate(view, role)) return;
  showScenery(false);
  if (!$('dlg').hidden) closeM();
  if ($('statDetails').open) $('statDetails').close();
  document.body.dataset.page = view;
  updateShell();
  document.querySelector('main').hidden = view === 'portal';
  for (const [key,link] of pages) {
    const active = key === view;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    $('v'+key[0].toUpperCase()+key.slice(1)).hidden = !active;
  }
  $('boardFilters').hidden = view === 'calc';
  $('ttl').textContent = pages.get(view)?.querySelector('strong').textContent || '';
  document.title = (Uppi.preview ? '우삐뽀 미리보기 · ' : '우삐뽀 · ') + ($('ttl').textContent || D.guilds.join(' · '));
  if (role) render();
  if (view !== 'portal') $('ttl').focus({preventScroll:true});
  window.scrollTo(0,0);
}
window.addEventListener('hashchange', setView);
const topButton=$('toTop');
window.addEventListener('scroll',()=>{topButton.hidden=window.scrollY<440;},{passive:true});
topButton.onclick=()=>{window.scrollTo(0,0);$('ttl').focus({preventScroll:true});};
function populateJobs(){
  const select=$('jsel');
  if(select.dataset.guild===st.g) return;
  select.dataset.guild=st.g;
  const counts=new Map();
  for(const {j,g} of D.rows) {
    if(j && (st.g==='all' || st.g===g)) counts.set(j,(counts.get(j)||0)+1);
  }
  if(!counts.has(st.j)) st.j='';
  select.replaceChildren(new Option('전체 직업',''));
  for(const job of [...counts.keys()].sort((a,b)=>a.localeCompare(b,'ko'))) {
    select.add(new Option(job+' ('+counts.get(job)+'명)',job));
  }
  select.value=st.j;
  select.classList.toggle('on',!!st.j);
}
function render(){
  [].forEach.call($('gsel').children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-g')===st.g)});
  if(view==='home') return renderHome();
  if(view==='growth') return growth(st.g);
  if(view==='rank') renderRank();
}
function renderHome(){
  var gs=D.gsum.filter(function(r){return st.g==='all'||r.g===st.g});
  function summaryRow(group, key, label, score, sort) {
    const rank=group.rk[key], prev=group.pv[key];
    const heading='<small>'+label+'</small>';
    if (!rank && score==null) return '<div class="gb no-result">'+heading+'<span>기록 없음</span></div>';
    const detail='<strong>'+(rank ? rank+'위' : '–')+ch(rank,prev)+'</strong><em>'+esc(score)+'</em>';
    if (!sort) return '<div class="gb">'+heading+detail+'</div>';
    return '<button class="gb" type="button" data-sort="'+sort+'" data-team="'+esc(group.g)+'" title="'+
      esc(group.g)+' '+label+' 개인 순위 보기">'+heading+detail+'</button>';
  }
  $('gsum').style.gridTemplateColumns='repeat('+gs.length+',minmax(0,1fr))';
  $('gsum').classList.toggle('single',gs.length===1);
  $('gsum').innerHTML=gs.map(r=>{
    const mascot={'우화':'bunny','삐약단':'chick','보라':'cat'}[r.g];
    return '<div class="gcol" data-g="'+esc(r.g)+'"><div class="gt"><div><b>'+esc(r.g)+'</b>'+
      '<span>참여 '+r.p+'명<i> · </i><span>현원 '+r.n+'명</span></span></div>'+
      '<svg class="mascot" aria-hidden="true"><use href="assets/menu.svg#'+mascot+'"/></svg></div>'+
      summaryRow(r,'raid','토벌전',r.raidS,'r')+summaryRow(r,'war','대항전',r.warS,'w')+
      summaryRow(r,'train','수련장',null,null)+'</div>';
  }).join('');
  var f=D.flow,inG=function(x){return st.g==='all'||x.g===st.g||x.from===st.g||x.to===st.g};
  function line(lbl,col,arr,fmt){arr=arr.filter(inG);return '<p><b style="--flow-color:'+col+'">'+lbl+' '+arr.length+'명</b>'+(arr.length?arr.map(fmt).join(', '):'<span class="sub">없음</span>')+'</p>'}
  $('flow').innerHTML='<div class="ph"><h2>수집 기준 길드원 변동</h2><span class="sub" style="font-size:12px;margin-top:4px">'+esc(f.range||'')+'</span></div>'+line('신규 가입','#2f8f5b',f.joined,function(x){return esc(x.n)+'('+esc(x.g)+')'})+line('탈퇴','#c2473a',f.left,function(x){return esc(x.n)+'('+esc(x.g)+')'})+line('길드 이동','#5c7d93',f.moved,function(x){return esc(x.n)+' '+esc(x.from)+'→'+esc(x.to)});
  drawCharts();
  drawLeaders();
  homeExtra();
}
function renderRank(){
  populateJobs();
  for(const button of $('ssel').children) button.setAttribute('aria-pressed',button.dataset.s===st.s);
  var k=st.s,q=st.q.trim().toLowerCase(),base=D.rows.filter(function(r){return(st.g==='all'||r.g===st.g)&&(!st.j||r.j===st.j)}),qf=function(r){return !q||r.n.toLowerCase().indexOf(q)>=0},list=base.filter(qf);
  $('rankCount').textContent=list.length+'명 표시 · '+(st.g==='all'?'전체 길드':st.g);
  var rkAll=base.filter(function(r){return r[k]!=null}).sort(function(a,b){return b[k]-a[k]}),rk=rkAll.filter(qf),out=list.filter(function(r){return r[k]==null});
  var PR=null,hn=D.hw?D.hw.length:0;if(k!=='p'&&hn>1){var pi=hn-2;PR=new Map();base.filter(function(r){return r.h&&r.h[k][pi]!=null}).sort(function(a,b){return b.h[k][pi]-a.h[k][pi]}).forEach(function(r,i){PR.set(r,i+1)})}
  function dl(r,cur){if(!PR)return '';var p=PR.get(r);if(p==null){var a=r.h?r.h[k]:[],had=a.slice(0,a.length-1).some(function(x){return x!=null});return had?'':'<small class="dr nw">NEW</small>'}var d=p-cur;return d>0?'<small class="dr up">▲'+d+'</small>':d<0?'<small class="dr dn">▼'+(-d)+'</small>':'<small class="dr eq">–</small>'}
  function cf(n){if(n==null||isNaN(n))return '–';var U=[[1e16,'경'],[1e12,'조'],[1e8,'억'],[1e4,'만']];for(var k=0;k<U.length;k++){if(n>=U[k][0]){var x=n/U[k][0],d=x<10?2:x<100?1:0;return (+x.toFixed(d)).toLocaleString('ko-KR',{maximumFractionDigits:d})+U[k][1]}}return Math.round(n).toLocaleString('ko-KR')}
  function v(val,txt,on){return '<span class="mv'+(on?' on':'')+'"'+(val!=null&&txt?' title="'+esc(txt)+'"':'')+'>'+(val==null?'<i class="na">미참여</i>':cf(val))+'</span>'}
  function row(r,i,isOut){var c=D.colors[r.g]||{};if(!isOut)i=rkAll.indexOf(r);return '<div class="mr'+(isOut?' out':'')+'" style="--gb:'+c.bar+'"><span class="rkc"><span class="rk'+(!isOut&&i<3?' t'+(i+1):'')+'">'+(isOut?'–':i+1)+'</span>'+(isOut?'':dl(r,i+1))+'</span><span class="mn'+(r.n.length>7?' l2':r.n.length>5?' l1':'')+'">'+(r.h&&D.hw?'<button type="button" class="nmb" data-i="'+D.rows.indexOf(r)+'">'+esc(r.n)+'</button>':'<b>'+esc(r.n)+'</b>')+'<small>'+esc(r.g)+(r.j?' · '+esc(r.j):'')+'</small></span>'+(r.p==null?'<span class="mv">–</span>':v(r.p,r.pS,k==='p'))+v(r.r,r.rS,k==='r')+v(r.w,r.wS,k==='w')+'</div>'}
  [].forEach.call($('mhead').querySelectorAll('[data-k]'),function(e){e.className=e.getAttribute('data-k')===k?'on':''});
  $('rows').innerHTML=rk.map(function(r,i){return row(r,i,false)}).join('')+(out.length?'<div class="msep">순위 외 · 미참여 '+out.length+'명</div>'+out.map(function(r){return row(r,0,true)}).join(''):'')+(list.length?'':'<p class="sub" style="padding:10px;margin:0">해당하는 길드원이 없어요.</p>'+(st.q.trim()?'<p style="padding:0 10px 12px;margin:0">'+mkkA(st.q.trim(),'‘'+st.q.trim()+'’ mkk.gg에서 찾기 ↗')+'</p>':''));fitRankValues()}
$('gsum').onclick=e=>{
  const button=e.target.closest('button[data-sort]');
  if (!button) return;
  seeRank(button.dataset.team,button.dataset.sort);
};
function seeRank(team,sort){
  st.g=team;
  st.s=sort;
  st.q=$('q').value='';
  st.j=$('jsel').value='';
  $('jsel').classList.remove('on');
  location.hash='rank';
}
$('gsel').onclick=function(e){var b=e.target.closest('button');if(b){st.g=b.getAttribute('data-g');render()}};
$('ssel').onclick=function(e){var b=e.target.closest('button');if(b){st.s=b.getAttribute('data-s');render()}};
function pct(c,p){if(c==null||p==null||!p)return null;return (c-p)/p*100}
function pf(v){if(v==null)return '';return (v>0?'+':'')+(Math.abs(v)>=100?Math.round(v):v.toFixed(1))+'%'}
function pcl(v){return v==null||Math.abs(v)<0.05?'':v>0?'up':'dn'}
function prevIdx(a,i){for(var j=i-1;j>=0;j--)if(a[j]!=null)return j;return -1}
var CA='#c9733d',CB='#4f86c6';
function mini(ttl,a,col,b,bn,an){var W=320,H=150,L=12,R2=12,T=22,B=34,n=a.length,v=a.concat(b||[]).filter(function(x){return x!=null});
  if(!v.length)return '<div class="mini"><h4>'+ttl+'</h4><p class="sub">기록이 없어요.</p></div>';
  var lo=Math.min.apply(0,v),hi=Math.max.apply(0,v),pd=(hi-lo)*.15||hi*.1||1,y0=lo-pd,y1=hi+pd;
  function X(i){return n<2?W/2:L+14+i/(n-1)*(W-L-R2-28)}function Y(x){return T+(y1-x)/((y1-y0)||1)*(H-T-B)}
  var s='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+ttl+' 주차별 점수">';
  s+='<line class="gl" x1="'+L+'" x2="'+(W-R2)+'" y1="'+(H-B)+'" y2="'+(H-B)+'" stroke="#e2d6c2"/>';
  D.hw.forEach(function(l,i){var p=l.split(' ');if(n>8&&i%2&&i!==n-1)return;s+='<text class="ax" x="'+X(i)+'" y="'+(H-20)+'" font-size="9" text-anchor="middle" fill="#76685a">'+esc(p[0])+'</text><text class="ax" x="'+X(i)+'" y="'+(H-8)+'" font-size="9" text-anchor="middle" fill="#76685a">'+esc(p[1]||'')+'</text>'});
  function line(arr,c,dash,lab){var pts=arr.map(function(x,i){return x==null?null:[X(i),Y(x)]}).filter(Boolean);
    if(pts.length>1)s+='<polyline points="'+pts.map(function(q){return q.join(',')}).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="2.4"'+(dash?' stroke-dasharray="6 4"':'')+'/>';
    arr.forEach(function(x,i){if(x==null)return;s+='<circle cx="'+X(i)+'" cy="'+Y(x)+'" r="3.8" fill="'+c+'"/>';if(!lab)return;var j=prevIdx(arr,i);if(j<0)return;var g=pct(x,arr[j]);if(g==null)return;
      s+='<text class="'+pcl(g)+'" x="'+X(i)+'" y="'+(Y(x)-8)+'" font-size="9.5" font-weight="700" text-anchor="middle" fill="#76685a">'+pf(g)+'</text>'})}
  line(a,col,false,!b);if(b)line(b,CB,true,false);
  var lg=b?'<div class="lg" style="margin-top:2px"><span><i style="background:'+col+'"></i>'+esc(an)+'</span><span><i style="background:'+CB+'"></i>'+esc(bn)+' (점선)</span></div>':'';
  return '<div class="mini"><h4>'+ttl+'</h4>'+s+'</svg>'+lg+'</div>'}
function kpi(lbl,a,sa){var i=a.length-1;while(i>=0&&a[i]==null)i--;if(i<0)return '<div><small>'+lbl+'</small><strong>–</strong></div>';
  var j=prevIdx(a,i),f=0;while(f<a.length&&a[f]==null)f++;var g1=j>=0?pct(a[i],a[j]):null,g2=f<i?pct(a[i],a[f]):null;
  return '<div><small>'+lbl+' · '+esc(D.hw[i])+'</small><strong>'+esc(sa[i])+'</strong><em>직전 참여 대비 <span class="pt '+pcl(g1)+'">'+(g1==null?'–':pf(g1))+'</span></em><em>첫 기록('+esc(D.hw[f])+') 대비 <span class="pt '+pcl(g2)+'">'+(g2==null?'–':pf(g2))+'</span></em></div>'}
function cellH(a,sa,i){if(a[i]==null)return '<span class="sub">–</span>';var j=prevIdx(a,i),g=j>=0?pct(a[i],a[j]):null;return esc(sa[i])+(g==null?'':'<small class="pt '+pcl(g)+'">'+pf(g)+'</small>')}
function last(a){for(var i=a.length-1;i>=0;i--)if(a[i]!=null)return i;return -1}
function avgG(a){var gs=[];a.forEach(function(x,i){var j=prevIdx(a,i);if(x!=null&&j>=0){var g=pct(x,a[j]);if(g!=null)gs.push(g)}});return gs.length?gs.reduce(function(p,c){return p+c},0)/gs.length:null}
function cmpRow(lbl,A,Bm,k,sk){var ia=last(A.h[k]),ib=last(Bm.h[k]),va=ia>=0?A.h[k][ia]:null,vb=ib>=0?Bm.h[k][ib]:null;
  var win=va!=null&&vb!=null?(va>vb?'a':vb>va?'b':''):'',ga=avgG(A.h[k]),gb=avgG(Bm.h[k]);
  function c(v,s2,w,g){return '<td class="num'+(w?' win':'')+'">'+(v==null?'–':esc(s2))+'<small style="display:block">평균 상승 <span class="pt '+pcl(g)+'">'+(g==null?'–':pf(g))+'</span></small></td>'}
  var diff=va!=null&&vb!=null&&Math.min(va,vb)>0?Math.round(Math.max(va,vb)/Math.min(va,vb)*100-100):null;
  return '<tr><th>'+lbl+'<small style="display:block;font-weight:400">'+(diff==null?'':'차이 '+diff+'%')+'</small></th>'+c(va,ia>=0?A.h[k+'s'][ia]:'',win==='a',ga)+c(vb,ib>=0?Bm.h[k+'s'][ib]:'',win==='b',gb)+'</tr>'}
function mkkA(n,t){return '<a class="mkk" href="'+esc('https://mkk.gg/char/scania1/'+encodeURIComponent(n))+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>'}
function openM(r,cmp){var h=r.h;$('dT').innerHTML=esc(r.n)+tag(r.g);var B2=cmp!=null?D.rows[cmp]:null;
  var opts='<option value="">다른 길드원과 비교하기…</option>'+D.rows.map(function(x,i){return x!==r&&x.h?'<option value="'+i+'"'+(i===cmp?' selected':'')+'>'+esc(x.n)+' ('+esc(x.g)+')</option>':''}).join('');
  var sel='<label class="cmpsel"><span>비교</span><select id="cmpS" aria-label="비교할 길드원">'+opts+'</select></label>';
  var out;
  if(B2){var hb=B2.h;
    var rows=function(k){var t='';for(var i=D.hw.length-1;i>=0;i--){if(h[k][i]==null&&hb[k][i]==null)continue;t+='<tr><td>'+esc(D.hw[i])+'</td><td class="num">'+cellH(h[k],h[k+'s'],i)+'</td><td class="num">'+cellH(hb[k],hb[k+'s'],i)+'</td></tr>'}return t};
    var th='<thead><tr><th>주차</th><th class="num" style="color:'+CA+'">'+esc(r.n)+'</th><th class="num" style="color:'+CB+'">'+esc(B2.n)+'</th></tr></thead>';
    out='<table class="ht cmpt"><thead><tr><th></th><th class="num" style="color:'+CA+'">'+esc(r.n)+'</th><th class="num" style="color:'+CB+'">'+esc(B2.n)+'</th></tr></thead><tbody>'
      +'<tr><th>전투력</th><td class="num">'+esc(r.pS)+'</td><td class="num">'+esc(B2.pS)+'</td></tr>'+cmpRow('토벌전',r,B2,'r')+cmpRow('대항전',r,B2,'w')+'</tbody></table>'
      +mini('토벌전 점수',h.r,CA,hb.r,B2.n,r.n)+mini('대항전 점수',h.w,CA,hb.w,B2.n,r.n)
      +'<h4 style="margin:6px 0 2px;font-size:14px">토벌전 주차별</h4><table class="ht">'+th+'<tbody>'+rows('r')+'</tbody></table>'
      +'<h4 style="margin:14px 0 2px;font-size:14px">대항전 주차별</h4><table class="ht">'+th+'<tbody>'+rows('w')+'</tbody></table>'
      +'<p class="sub" style="margin-top:8px;font-size:12px">최근 점수 기준으로 더 높은 쪽을 굵게 표시해요. 평균 상승은 주마다 직전 참여 주 대비 상승률을 평균낸 값이에요.</p>';
  }else{
    var rows1='';for(var i=D.hw.length-1;i>=0;i--){if(h.r[i]==null&&h.w[i]==null)continue;rows1+='<tr><td>'+esc(D.hw[i])+'</td><td class="num">'+cellH(h.r,h.rs,i)+'</td><td class="num">'+cellH(h.w,h.ws,i)+'</td></tr>'}
    out='<div class="kp">'+kpi('토벌전',h.r,h.rs)+kpi('대항전',h.w,h.ws)+'</div>'+mini('토벌전 점수',h.r,CA)+mini('대항전 점수',h.w,'#5c7d93')
      +'<table class="ht"><thead><tr><th>주차</th><th class="num">토벌전</th><th class="num">대항전</th></tr></thead><tbody>'+rows1+'</tbody></table><p class="sub" style="margin-top:8px;font-size:12px">상승률은 바로 전에 참여한 주와 비교한 값이에요. 최근 '+D.hw.length+'주까지 보여요.</p>';
  }
  $('dB').innerHTML='<p style="margin:0 0 12px">'+mkkA(r.n,'mkk.gg에서 보기 ↗')+'</p>'+sel+out;
  $('cmpS').onchange=function(e){openM(r,e.target.value===''?null:+e.target.value)};
  if($('dlg').hidden){$('dlg').hidden=false;document.body.style.overflow='hidden';$('dX').focus()}}
function closeM(){$('dlg').hidden=true;document.body.style.overflow=''}
$('rows').onclick=function(e){var b=e.target.closest('.nmb');if(b)openM(D.rows[+b.getAttribute('data-i')])};
$('dX').onclick=closeM;$('dlg').onclick=function(e){if(e.target===$('dlg'))closeM()};document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('dlg').hidden)closeM()});
$('q').oninput=function(e){st.q=e.target.value;render()};
function fitRankValues(){if (view!=='rank') return;var box=$('rows').parentNode;box.style.removeProperty('--vf');
  function fit(sel,prop){var els=[].slice.call(box.querySelectorAll(sel));if(!els.length)return;var f=parseFloat(getComputedStyle(els[0]).fontSize);
    while(f>9&&els.some(function(el){return el.scrollWidth>el.clientWidth+1})){f-=.5;box.style.setProperty(prop,f+'px')}}
  fit('.mv','--vf')}
window.addEventListener('resize',fitRankValues);
$('jsel').onchange=e=>{
  st.j=e.target.value;
  e.target.classList.toggle('on',!!st.j);
  renderRank();
};
setView()}
(function(){var Rt=document.documentElement,bs=[].slice.call(document.querySelectorAll('.thmset button'));function paint(){bs.forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-t')===Rt.dataset.theme))})}paint();
function swapT(R,t,btn,done){if(R.dataset.theme===t)return;var go=function(){R.dataset.theme=t;try{localStorage.setItem(storageKey('theme'),t)}catch(e){}done()};var rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(rm){go();return}R.classList.add('thx');go();setTimeout(function(){R.classList.remove('thx')},750)}
bs.forEach(function(b){b.onclick=function(){swapT(Rt,b.getAttribute('data-t'),b,paint)}})})();
Uppi.start(run);
