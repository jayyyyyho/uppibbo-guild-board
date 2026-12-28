// 주간 기록은 수집 당시 인원, 두 분포는 현재 명단의 유효한 값으로 집계한다.
const GuildStats = (() => {
  const bands = [
    ['5천조 미만', 0], ['5천조 ~ 1경', 5e15], ['1경 ~ 5경', 1e16],
    ['5경 ~ 10경', 5e16], ['10경 ~ 15경', 1e17], ['15경 ~ 20경', 1.5e17],
    ['20경 이상', 2e17]
  ];

  function recentWeeks(tp, guilds) {
    if (!tp?.labels?.length) return [];
    const start = Math.max(0,tp.labels.length-3);
    return tp.labels.slice(start).map((label,index) => {
      const i = start+index;
      const rows = guilds.map(g => {
        const count = tp.n[g]?.[i], value = tp.s[g]?.[i];
        return {g, count, value, recorded:count>0 && Number.isFinite(value)};
      });
      const known = rows.filter(row=>row.recorded);
      const count = known.reduce((n,row)=>n+row.count,0);
      const value = known.length ? known.reduce((sum,row)=>sum+row.value,0) : null;
      return {label,rows,count,value,complete:known.length===guilds.length};
    });
  }

  function change(previous,current) {
    if (!previous?.complete || !current?.complete || !previous.value) return null;
    return (current.value-previous.value)/previous.value*100;
  }

  function distributions(members) {
    const powers = bands.map(([label])=>({label,people:[]}));
    const levels = new Map();
    for (const member of members) {
      if (member.p>0) {
        const index = bands.findLastIndex(([,low])=>member.p>=low);
        powers[index].people.push(member);
      }
      if (member.lv>0) {
        if (!levels.has(member.lv)) levels.set(member.lv,[]);
        levels.get(member.lv).push(member);
      }
    }
    const keys = [...levels.keys()].sort((a,b)=>a-b);
    // 보통 범위에서는 중간의 빈 레벨도 표시한다. 범위가 넓으면 인원이 있는 레벨만 그린다.
    const span = keys.length ? keys.at(-1)-keys[0]+1 : 0;
    const marks = span>20 ? keys : Array.from({length:span},(_,i)=>keys[0]+i);
    return {powers, levels:marks.map(level=>({label:String(level),people:levels.get(level)||[]}))};
  }

  const $ = id=>document.getElementById(id);
  function node(tag,cls,text) {
    const el=document.createElement(tag);
    if(cls) el.className=cls;
    if(text!=null) el.textContent=text;
    return el;
  }
  function detailButton(label,open) {
    const button=node('button');
    button.type='button';
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-haspopup','dialog');
    button.onclick=open;
    return button;
  }
  function team(name) {
    const tag=node('span','guild-label',name);
    tag.dataset.g=name;
    return tag;
  }

  function details(title,caption,headings,rows) {
    const dialog=$('statDetails'),table=$('statTable');
    $('statTitle').textContent=title;
    $('statCaption').textContent=caption;
    table.replaceChildren();
    const head=table.createTHead().insertRow();
    for(const label of headings) {
      const th=node('th',null,label);
      th.scope='col';
      head.append(th);
    }
    const body=table.createTBody();
    for(const values of rows) {
      const tr=body.insertRow();
      for(const value of values) tr.insertCell().append(value);
    }
    dialog.onclick=e=>{ if(e.target===dialog) dialog.close(); };
    dialog.showModal();
    table.parentElement.scrollTop=0;
  }

  function plotWeeks(weeks,format) {
    const box=$('hTrend');
    const last=weeks.at(-1), diff=change(weeks.at(-2),last);
    box.replaceChildren();
    if(!weeks.some(w=>w.value!=null)) {
      box.append(node('p','stat-empty','수집된 전투력 기록이 없어요.'));
      return;
    }
    const summary=node('div','trend-summary');
    summary.append(node('strong',null,last.value==null?'기록 없음':format(last.value)));
    if(diff!=null) {
      const pct=diff.toLocaleString('ko-KR',{maximumFractionDigits:1,signDisplay:'exceptZero'});
      const tone=diff>0?'up':diff<0?'dn':'';
      summary.append(node('b',tone,pct+'%'),node('small',null,'전주 대비'));
    } else if(last.value!=null && !last.complete) {
      summary.append(node('small',null,'일부 길드 기록만 집계'));
    }
    const plot=node('div','trend-plot');
    const max=Math.max(1,...weeks.map(w=>w.value||0));
    const positions=weeks.map((week,i)=>({
      x:(i+.5)*100/weeks.length,
      y:week.value==null?50:88-69*week.value/max
    }));
    // 그래프 선과 값은 같은 좌표를 쓴다. 빈 주차 사이에는 선을 잇지 않는다.
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('preserveAspectRatio','none');
    svg.innerHTML='<defs><linearGradient id="powerWash" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="12" y2="88">'+
      '<stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/>'+
      '</linearGradient></defs>';
    function path(d,cls) {
      const part=document.createElementNS(svg.namespaceURI,'path');
      part.setAttribute('class',cls);
      part.setAttribute('d',d);
      svg.append(part);
    }
    for(const y of [19,42,65,88]) path('M0 '+y+'H100','power-guide');
    for(let i=1;i<weeks.length;i++) {
      if(weeks[i-1].value==null || weeks[i].value==null) continue;
      const a=positions[i-1],b=positions[i];
      const d='M'+a.x+' '+a.y+'L'+b.x+' '+b.y;
      path(d+'V88H'+a.x+'Z','power-area');
      path(d,'power-line');
    }
    plot.append(svg);
    weeks.forEach((week,i)=>{
      const missing=week.value==null;
      const value=missing?'기록 없음':format(week.value);
      const count=missing?'–':week.count+'명'+(week.complete?'':' · 일부');
      const button=detailButton(week.label+' 총 전투력 '+value+' '+count,()=>{
        details(week.label+' 총 전투력','수집 당시 소속과 인원 기준',
          ['길드','집계 인원','총 전투력'],week.rows.map(r=>[
            team(r.g),r.recorded?r.count+'명':'–',r.recorded?format(r.value):'기록 없음'
          ]));
      });
      button.style.setProperty('--at',positions[i].y+'%');
      button.disabled=missing;
      const mark=node('span','power-point');
      mark.append(node('b',null,value));
      button.append(mark,node('span','week-date',week.label),node('small',null,count));
      plot.append(button);
    });
    box.append(summary,plot);
  }

  function plotDistribution(kind,groups,scope,format) {
    const power=kind==='power';
    const box=$(power?'hPow':'hLv');
    const caption=$(power?'powerScope':'levelScope');
    box.replaceChildren();
    const total=groups.reduce((sum,group)=>sum+group.people.length,0);
    const max=Math.max(0,...groups.map(group=>group.people.length));
    caption.textContent='현원 기준 · '+total+'명';
    if(!total) {
      box.append(node('p','stat-empty',power?'전투력 정보가 없어요.':'레벨 정보가 없어요.'));
      return;
    }
    if(!power) {
      const sum=groups.reduce((n,g)=>n+Number(g.label)*g.people.length,0);
      caption.textContent='평균 '+(sum/total).toFixed(1)+' · 최고 '+groups.at(-1).label+' · '+total+'명';
      box.classList.toggle('many-levels',groups.length>18);
      box.classList.toggle('split-levels',groups.length>8);
      box.style.setProperty('--rows',Math.ceil(groups.length/2));
    }
    for (const {label,people} of groups) {
      const count=people.length;
      const pct=(100*count/total).toLocaleString('ko-KR',{maximumFractionDigits:1})+'%';
      const title=power?label:label+'레벨';
      const name=title+' · '+count+'명 · '+pct;
      const button=detailButton(name,()=>{
        const ordered=[...people].sort((a,b)=>(b.p||0)-(a.p||0)||a.n.localeCompare(b.n,'ko'));
        details(title+' 길드원 '+count+'명',scope+' · '+total+'명 중 '+pct+' · 전투력순',
          ['길드원','길드','레벨','전투력'],ordered.map(m=>{
            const who=node('b',null,m.n);
            who.append(node('small',null,m.j||'직업 미입력'));
            return [who,team(m.g),m.lv?String(m.lv):'–',m.p?format(m.p):'–'];
          }));
      });
      button.title=name;
      button.disabled=!count;
      button.classList.toggle('peak',count===max);
      const track=node('i','stat-track');
      track.append(node('i'));
      button.style.setProperty('--ratio',count/max);
      button.append(node('span','stat-label',label),track,node('strong',null,count+'명'));
      if(power) button.append(node('small',null,pct));
      box.append(button);
    }
  }

  function render(tp,guilds,selected,members,format) {
    const scope=selected==='all'?'전체 길드':selected;
    $('trendScope').textContent=scope+' · 수집 기준';
    plotWeeks(recentWeeks(tp,selected==='all'?guilds:[selected]),format);
    const {powers,levels}=distributions(members);
    plotDistribution('power',powers,scope,format);
    plotDistribution('level',levels,scope,format);
  }
  return {render,recentWeeks,change,distributions};
})();
if (typeof module!=='undefined') module.exports=GuildStats;
