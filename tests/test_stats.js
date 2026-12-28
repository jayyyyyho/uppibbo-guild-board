const test = require('node:test');
const assert = require('node:assert/strict');
const {recentWeeks,change,distributions} = require('../stats.js');

test('주간 기록은 마지막 세 주만 선택하고 선택한 길드만 합산한다',()=>{
  const tp={labels:['가','나','다','라'],s:{A:[1,15,20,30],B:[1,30,20,20]},n:{A:[1,1,2,2],B:[1,2,2,3]}};
  const all=recentWeeks(tp,['A','B']);
  assert.deepEqual(all.map(w=>[w.label,w.value,w.count]),[['나',45,3],['다',40,4],['라',50,5]]);
  assert.equal(change(all[1],all[2]),25);
  assert.equal(recentWeeks(tp,['A']).at(-1).value,30);
  assert.equal(change(all[2],all[1]),-20);
});

test('빈 주차, 일부 길드 누락, 0인 전주 기록은 증감률을 만들지 않는다',()=>{
  const tp={labels:['가','나','다'],s:{A:[null,15,30],B:[null,null,20]},n:{A:[0,1,2],B:[0,0,3]}};
  const all=recentWeeks(tp,['A','B']);
  assert.equal(all[0].value,null);
  assert.equal(all[1].value,15);
  assert.equal(all[1].complete,false);
  assert.equal(change(all[1],all[2]),null);
  assert.equal(change({value:0,complete:true},all[2]),null);
  assert.deepEqual(recentWeeks(null,['A']),[]);
});

test('전투력 구간 경계는 상위 구간에 한 번만 반영하고 미입력은 제외한다',()=>{
  const people=[1,5e15,1e16,5e16,1e17,1.5e17,2e17,0,null].map(p=>({p}));
  const {powers,levels}=distributions(people);
  assert.deepEqual(powers.map(x=>x.people.length),[1,1,1,1,1,1,1]);
  assert.deepEqual(powers.flatMap(x=>x.people),people.slice(0,7));
  assert.deepEqual(levels,[]);
});

test('레벨 사이의 빈 구간은 유지하고 비정상적으로 넓은 범위는 실제 레벨만 표시한다',()=>{
  const {levels}=distributions([111,113,113,0,null].map(lv=>({lv})));
  assert.deepEqual(levels.map(x=>[x.label,x.people.length]),[['111',1],['112',0],['113',2]]);
  assert.deepEqual(distributions([{lv:1},{lv:999}]).levels.map(x=>x.label),['1','999']);
  assert.equal(distributions([]).powers.flatMap(x=>x.people).length,0);
});
