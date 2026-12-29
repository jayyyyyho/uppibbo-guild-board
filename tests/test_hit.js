const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../hit-rules.js');
const row = (n, ms, at=Date.now()) => ({n, g:'우화', at, ...game.judge(4000, ms)});

test('주간 캐릭터는 한국 월요일 0시에 만료되고 연도 경계도 같은 주에 남는다',()=>{
  const first=Date.parse('2026-12-28T00:00:00+09:00');
  const reset=Date.parse('2027-01-04T00:00:00+09:00');
  assert.equal(game.monday(first),first);
  assert.equal(game.monday(reset-1),first);
  const record={n:'새싹',monday:first};
  assert.equal(game.registration(record,first),'새싹');
  assert.equal(game.registration(record,reset-1),'새싹');
  assert.equal(game.registration(record,reset),null);
  assert.equal(game.registration(null,first),null);
  assert.equal(game.registration({monday:first},first),null);
});
test('목표 시간은 3.00초부터 5.99초까지다', () => {
  assert.equal(game.target(()=>0), 3000);
  assert.equal(game.target(()=>.999999), 5990);
});
test('밀리초 오차, 방향, 거리 경계와 10초 제한', () => {
  for (const [d, m] of [[0,10000],[1,9850],[10,8500],[30,6500],[50,5000],[100,3000],[300,800],[500,200]]) {
    for (const sign of [-1,1]) assert.equal(row('새싹',4000 + d*sign).meters, m);
  }
  assert.equal(game.judge(3000,2998.6).delta, -1);
  assert.equal(game.judge(5990,11000).grade, '시간 초과!');
  for(let ms=0; ms<7000; ms++) assert.ok(game.judge(3000,3000+ms).meters >= game.judge(3000,3001+ms).meters);
});
test('자신과 직전 상대를 피하고 같은 이름은 길드로 구분한다', () => {
  const users = ['우화','삐약단','보라'].map(g=>({n:'새싹',g}));
  assert.equal(game.rival(users, users[0], game.id(users[2])), users[1]);
});
test('매주 한국 시간 월요일에 주간 기록만 초기화한다', () => {
  const monday = Date.parse('2026-12-28T00:00:00+09:00');
  const old = game.record(null, row('꽃',4010,monday-1));
  const fresh = game.load(old,monday);
  assert.equal(fresh.weekly.length,0);
  assert.equal(fresh.best.length,1);
  assert.equal(game.load({best:[null,{}, {...old.best[0],meters:20000}]},monday).best.length,0);
});
test('최고 기록 3개를 비교한 뒤 공동 순위를 매기며 최근 기록만 10개까지 보관한다', () => {
  let state;
  for(const n of ['가','나','다']) {
    for(const ms of [4100,4000,4001, n==='다'?4003:4002]) state=game.record(state,row(n,ms));
  }
  assert.deepEqual(game.standings(state.best).map(s=>s.rank), [1,1,3]);
  assert.equal(state.best.length,9);
  assert.equal(state.recent.length,10);
});

const guilds=['우화','삐약단','보라'];
const entry=(g,n,meters,at=0)=>({g,n,meters,at});
test('주간 대항전은 길드원별 최고 거리 한 번만 반영하고 미참여 길드는 순위에서 뺀다',()=>{
  const rows=[entry('우화','가',3000),entry('우화','가',8500),entry('우화','가',8500),
    entry('우화','나',800),entry('보라','다',9100),entry('','연습',10000)];
  const teams=game.guildCup(rows,guilds);
  assert.deepEqual(teams.map(t=>[t.g,t.rank,t.members.length,t.value]),
    [['우화',1,2,9300],['보라',2,1,9100],['삐약단',null,0,0]]);
  assert.ok(game.guildCup([],guilds).every(t=>t.rank===null));
});
test('0.01m 단위로 합산하고 같은 합계는 공동 순위로 처리한다',()=>{
  const rows=[entry('우화','가',120.1),entry('우화','나',45.2),entry('삐약단','다',165.3),entry('보라','라',165.29)];
  assert.deepEqual(game.guildCup(rows,guilds).map(t=>t.rank),[1,1,3]);
});
test('소속 이동 시 같은 닉네임의 최고 기록이 나온 한 길드에만 반영한다',()=>{
  const rows=[entry('삐약단','가',123.4,2),entry('우화','가',123.4,1),entry('보라','나',10)];
  assert.deepEqual(game.guildCup(rows,guilds).map(t=>t.value),[123.4,10,0]);
});
test('대항전에서는 개인 순위와 무관하게 모든 참여자의 최고 비거리를 더한다',()=>{
  const rows=[0,500,50,100,300,400].map((ms,i)=>({...row(String(i),4000+ms),g:guilds[Math.floor(i/2)]}));
  assert.deepEqual(game.guildCup(rows,guilds).map(t=>[t.g,t.value]),
    [['우화',10200],['삐약단',8000],['보라',1300]]);
});
