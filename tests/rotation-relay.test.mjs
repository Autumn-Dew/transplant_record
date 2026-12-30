import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceStep, cuesAt, positionAt, rollingAt } from '../src/domain/rotation.js'
import { buildRelay, relayDraft, relayPosition } from '../src/domain/rotationRelay.js'
import { createSkillCheck } from '../electron/rotation-input.mjs'

function example() {
  return {
    active:'a', actors:[{id:'actor',name:'先锋',skills:[
      {id:'e',name:'启动',key:'E'}, {id:'r',name:'输出',key:'左键×2'},
    ]}],
    plans:[
      {id:'a',name:'启动轴',steps:[{id:'a1',skillId:'e',at:0,duration:1}]},
      {id:'b',name:'循环轴',steps:[{id:'b1',skillId:'r',at:0,duration:1.5}]},
    ],
  }
}
const items = [{planId:'a',count:1},{planId:'b',count:2}]
const clock = {at:0,stamp:0,rate:1,playing:true,loop:true}

test('接力按指定次数衔接，完整播放一趟后回到启动轴，不改写原排轴',()=>{
  const doc = example()
  const relay = buildRelay(doc,{items,loopTo:0})
  assert.deepEqual(doc,example())
  assert.equal(relay.total,4)
  assert.deepEqual(relay.rows.map(r=>[r.key,r.at,r.presses]),[['E',0,1],['左键',1,2],['左键',2.5,2]])
  assert.equal(new Set(relay.rows.map(r=>r.id)).size,3)
  const at = ms=>relayPosition(relay,positionAt(clock,relay.total,ms))
  assert.equal(at(999).stage.planId,'a')
  assert.equal(at(1000).stage.planId,'b')
  assert.equal(at(2499).round,1)
  assert.equal(at(2500).round,2)
  assert.equal(at(2500).time,0)
  assert.equal(at(4000).stage.planId,'a')
  assert.equal(at(4000*1000+2750).time,0.25)
  assert.equal(relayPosition(relay,4).round,2)
  assert.equal(relayPosition(relay,4).time,1.5)
})

test('按键推进等到末步完成，再按配置回到第一段、第二段或停止',()=>{
  for (const [loopTo,target] of [[0,0],[1,1],[null,4]]) {
    const {rows,total,loopFrom} = buildRelay(example(),{items,loopTo})
    const c = {...clock,input:'step',loop:loopTo!==null,loopFrom}
    for (const [i,row] of rows.entries()) {
      const current = {...c,at:row.at}
      assert.equal(advanceStep(rows,current,{[row.id]:{hits:1}},total),null)
      if (i===2) assert.equal(advanceStep(rows,current,{[rows[1].id]:true},total),null)
      assert.deepEqual(advanceStep(rows,current,{[row.id]:true},total),
        {at:rows[i+1]?.at ?? target,playing:i<2 || loopTo!==null})
    }
  }
})

test('持续循环第二段时，计时、后台按键反馈和滚动预告都跳过启动段',()=>{
  const doc = example()
  const {rows,total,loopFrom} = buildRelay(doc,relayDraft(doc))
  const c = {...clock,loopFrom,input:'feedback'}
  assert.equal(positionAt(c,total,2500),1)
  assert.equal(positionAt(c,total,4250),1.25)
  assert.equal(positionAt({...c,rate:2},total,2125),1.25)
  assert.equal(positionAt({...c,at:1.25,playing:false},total,9000),1.25)
  const [first] = rollingAt(rows,0.8,total,true,0.4,2,false,loopFrom)
  assert.deepEqual(first.map(r=>r.row.key),['E','左键','左键'])
  const [again] = rollingAt(rows,1.1,total,true,1,4,false,loopFrom,true)
  assert.deepEqual(again.map(r=>r.start),[-0.5,1,2.5,4])
  assert.ok(again.every(r=>r.row.key==='左键'))
  const hits = []
  let pressed = false
  const check = createSkillCheck({rows,clock:c,total},[],vk=>pressed && vk===1,r=>hits.push(r))
  for (const ms of [1400,2500,4010]) {
    pressed = true
    check(ms)
    pressed = false
    check(ms+50)
  }
  assert.deepEqual(hits,Array(3).fill({[rows[1].id]:{hits:1,miss:false}}))
})

test('同轴重复、前置空白和小数边界不会漏掉下一段的同刻动作',()=>{
  const doc = example()
  const [a,b] = doc.plans
  a.steps[0].duration = .1
  b.steps[0].at = .2
  b.steps[0].duration = .1
  doc.actors.push({id:'friend',skills:[{id:'q',name:'协同',key:'Q'}]})
  b.steps.push({id:'b2',skillId:'q',at:.2,duration:.1})
  const relay = buildRelay(doc,{items:[{planId:'a',count:3},...items.slice(1),items[0]],loopTo:1})
  assert.equal(relay.total,1)
  assert.equal(relayPosition(relay,.3).time,0)
  assert.equal(relayPosition(relay,.6).round,2)
  assert.equal(cuesAt(relay.rows,.5,true).current.length,2)
  const c = {...clock,at:.9,input:'step',loopFrom:relay.loopFrom}
  assert.deepEqual(advanceStep(relay.rows,c,{[relay.rows.at(-1).id]:true},1),{at:.5,playing:true})
  assert.equal(positionAt({...clock,loopFrom:.3},1,1700),.3)
})

test('接力配置按排轴 ID 恢复，移除段后重算回跳位置，丢失目标时停止',()=>{
  const doc = example()
  doc.relay = {items,loopTo:1}
  doc.plans[1].name = '新名字'
  assert.equal(buildRelay(doc,relayDraft(doc)).stages[1].name,'新名字')
  doc.plans[0].steps = []
  assert.deepEqual(relayDraft(doc),{items:[items[1]],loopTo:0})
  assert.throws(()=>buildRelay(doc,doc.relay),/缺少/)
  const other = example()
  other.relay = {items,loopTo:1}
  other.plans.pop()
  assert.deepEqual(relayDraft(other),{items:[items[0]],loopTo:null})
  for (const count of [0,1.5,100]) {
    assert.throws(()=>buildRelay(other,{items:[{planId:'a',count}],loopTo:0}),/播放次数/)
  }
})
