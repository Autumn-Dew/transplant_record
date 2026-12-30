import test from 'node:test'
import assert from 'node:assert/strict'
import {
  newWorkspace, example, resolveSteps, lengthOf, place, formatTime,
  positionAt, cuesAt, rollingAt, stepAt, stepFeedback, advanceStep, exportPlan, importPlan,
} from '../src/domain/rotation.js'
import { createSkillCheck, skillBinding } from '../electron/rotation-input.mjs'
import { decodeInput, digitMonitor } from '../electron/rotation-raw-input.cjs'
import { snapDistance, position, resized } from '../electron/rotation-position.cjs'
import { actions, pageActions, captureShortcut, defaults, readShortcuts, shortcutProblem } from '../electron/rotation-shortcuts.mjs'

test('保留旧绑定，默认不占用新增全局键，页面按键冲突时让出给原全局键', () => {
  const keys = readShortcuts({toggle:'Ctrl+Z',visibility:'F8',reset:'',lock:'Ctrl+Alt+L'})
  assert.equal(keys.toggle,'Ctrl+Z')
  assert.equal(keys.undo,'')
  assert.equal(keys.visibility,'F8')
  assert.equal(keys.reset,'')
  assert.equal(keys.restart,'')
  assert.equal(keys.later,'Right')
  assert.equal(shortcutProblem(keys),'')
  assert.equal(actions.filter(n=>defaults[n]).length,4)
  assert.equal(actions.length,14)
  assert.equal(pageActions.length,15)
  assert.equal(actions.some(n=>pageActions.includes(n)),false)
  assert.match(shortcutProblem({...keys,restart:'Ctrl+Y'}),/重做/)
  assert.deepEqual(readShortcuts(keys),keys)
})

test('仅排轴页可录入单个常用键，全局组合键支持标点和独立数字小键盘', () => {
  assert.equal(captureShortcut({code:'KeyJ'},true),'J')
  assert.equal(captureShortcut({code:'ArrowRight',shiftKey:true},true),'Shift+Right')
  assert.equal(captureShortcut({code:'Numpad2',ctrlKey:true}),'Ctrl+num2')
  assert.equal(captureShortcut({code:'NumpadAdd',altKey:true}),'Alt+numadd')
  assert.equal(captureShortcut({code:'Slash',ctrlKey:true}),'Ctrl+/')
  assert.equal(captureShortcut({code:'BracketLeft',ctrlKey:true}),'Ctrl+[')
  assert.throws(()=>captureShortcut({code:'Enter'}))
  assert.throws(()=>captureShortcut({code:'Tab'},true))
  assert.throws(()=>captureShortcut({code:'KeyX',metaKey:true},true))
  assert.equal(shortcutProblem({...defaults,play:'',duplicate:'J',restart:'F6'}),'')
})

test('按键推进跳过空档，只确认同刻动作，过时、错键、部分命中均不推进', () => {
  const rows = [
    {id:'a',at:1,end:3,key:'E',order:0}, {id:'b',at:1,end:2,key:'Q',order:1},
    {id:'c',at:2,end:2.5,key:'Q',order:2}, {id:'d',at:5,end:6,key:'R',order:0},
  ]
  const clock = {input:'step',playing:true,at:1,stamp:100,rate:2,loop:false}
  assert.equal(positionAt(clock,6,100000),1)
  assert.equal(stepAt(rows,0),1)
  assert.equal(stepAt(rows,2.3),2)
  assert.equal(stepAt(rows,4),5)
  assert.equal(advanceStep(rows,clock,{a:false,b:true},6),null)
  assert.equal(advanceStep(rows,clock,{a:true},6),null)
  assert.deepEqual(advanceStep(rows,clock,{a:true,b:true},6),{at:2,playing:true})
  assert.deepEqual(advanceStep(rows,{...clock,at:2},{c:true},6),{at:5,playing:true})
  assert.equal(rollingAt(rows,2,6,false,1,5,true).length,1)
  assert.deepEqual(advanceStep(rows,{...clock,at:5},{d:true},6),{at:6,playing:false})
  assert.deepEqual(advanceStep(rows,{...clock,at:5,loop:true},{d:true},6),{at:1,playing:true})
})

test('按键推进兼容旧版检测器，单次完成信号只累计一次，错键和同刻操作保留进度', () => {
  const rows = [
    {id:'a',key:'左键',presses:3,at:0,end:1,order:0},
    {id:'b',key:'R',presses:2,at:0,end:1,order:1},
    {id:'c',key:'Q',presses:1,at:1,end:2,order:0},
  ]
  const clock = {at:0,input:'step'}
  let feedback = {}
  function receive(incoming, rearm) {
    const update = stepFeedback(rows,clock,feedback,incoming)
    assert.equal(update.rearm,rearm)
    feedback = update.results
    return advanceStep(rows,clock,feedback,2)
  }
  assert.equal(receive({a:true},true),null)
  assert.deepEqual(feedback.a,{hits:1,miss:false})
  assert.equal(receive({a:false},false),null)
  assert.deepEqual(feedback.a,{hits:1,miss:true})
  assert.equal(receive({b:true},true),null)
  assert.equal(feedback.a.hits,1)
  assert.equal(receive({a:true},true),null)
  assert.equal(feedback.a.hits,2)
  assert.equal(feedback.b.hits,1)
  assert.equal(receive({a:true},false),null)
  assert.deepEqual(receive({a:true,b:true},false),{at:1,playing:true})
})

test('按键推进直接使用新版检测器的累计次数，不重复计数或重启监听', () => {
  const rows = [{id:'a',key:'左键',presses:3,at:0,end:1}]
  const clock = {at:0,input:'step',loop:true}
  let feedback = {}
  for (const a of [{hits:1,miss:false},{hits:1,miss:true},{hits:2,miss:false},true]) {
    const update = stepFeedback(rows,clock,feedback,{a})
    assert.equal(update.rearm,false)
    assert.deepEqual(update.results,{a})
    feedback = update.results
    assert.deepEqual(advanceStep(rows,clock,feedback,1),a===true ? {at:0,playing:true} : null)
  }
})

test('按键推进在暂停后保留已确认动作，按住不会重复触发下一步', () => {
  const rows=[{id:'a',at:0,end:3,key:'E'},{id:'b',at:0,end:1,key:'E'},{id:'c',at:1,end:2,key:'E'}]
  const state={rows,total:3,clock:{input:'step',playing:true,at:0,stamp:0,rate:1}}
  const result=[]
  let pressed=true
  const poll = createSkillCheck({...state,completed:['a']},[],v=>v===69 && pressed,r=>result.push(r))
  assert.equal(poll(9000),true)
  assert.deepEqual(result,[])
  pressed=false
  poll(9100)
  pressed=true
  poll(9200)
  assert.deepEqual(result,[{a:true,b:true}])
  const next = createSkillCheck({...state,clock:{...state.clock,at:1}},[],v=>v===69 && pressed,r=>result.push(r))
  next(9300)
  assert.equal(result.length,1)
  pressed=false
  next(9500)
  pressed=true
  next(9600)
  assert.deepEqual(result.at(-1),{c:true})
})

test('屏幕中线独立吸附，副屏负坐标，关闭与边界值，增减行数保持居中', () => {
  const bounds = {x:-1920,y:-300,width:1920,height:1080}
  const display = {bounds,workArea:{...bounds,height:1040}}
  const start = {x:-1180,y:233,width:416,height:40}
  assert.equal(snapDistance(''),12)
  assert.equal(snapDistance(null),12)
  assert.equal(snapDistance(-3),0)
  assert.equal(snapDistance(72),64)
  assert.equal(snapDistance('5.6'),6)
  assert.deepEqual(position(start,bounds,12),{x:-1168,y:233,snapX:true,snapY:false,offsetX:-12,offsetY:13})
  assert.equal(position(start,bounds,0).x,-1180)
  const {x,y}=position(start,bounds,13)
  const centered={...start,x,y}
  const three = resized(centered,display,668,122)
  assert.equal(three.y,179)
  const two = resized(three,display,216,81)
  assert.equal(two.y,200)
  assert.deepEqual(resized(two,display,416,40),centered)
  assert.equal(resized({...start,y:700},display,416,122).y,618)
})

test('先后错开的角色仍按编辑器轨道顺序显示，预告不增加悬浮窗高度', () => {
  const rows = [
    { actorId:'C', order:2, at:0, end:3 },
    { actorId:'B', order:1, at:1, end:2 },
    { actorId:'A', order:0, at:1.5, end:4 },
    { actorId:'C', order:2, at:5, end:6 },
    { actorId:'B', order:1, at:5, end:6 },
  ]
  const now = time => rollingAt(rows,time,6,false,1,6).map(lane=>lane.find(c=>c.start<=time && c.end>time)?.row.actorId)
  assert.deepEqual(now(0),['C'])
  assert.deepEqual(now(1),['B','C'])
  assert.deepEqual(now(1.5),['A','B','C'])
  assert.deepEqual(now(2),['A','C'])
  assert.deepEqual(now(3),['A'])
  assert.deepEqual(now(4),[undefined])
  assert.deepEqual(now(5),['B','C'])
  const preview = rollingAt(rows,4,6,false,1,3)
  assert.equal(preview.length,1)
  assert.equal(preview[0].at(-1).extra,1)
})

test('循环末端滚动预告下一轮，动作间隔和长度按原时长保留', () => {
  const rows = [{actorId:'A',order:0,at:0,end:.5},{actorId:'A',order:0,at:.8,end:1.5}]
  const [lane] = rollingAt(rows,1.3,1.5,true,1,1.4)
  assert.deepEqual(lane.map(c=>[c.start,c.end]),[[0,.5],[.8,1.5],[1.5,2],[2.3,3]])
  assert.deepEqual(rollingAt([],0,0,true,1,3),[[]])
})

test('组合键录入、清除、恢复、冲突校验，普通单键不能注册为系统快捷键', () => {
  assert.equal(captureShortcut({code:'KeyG',ctrlKey:true,shiftKey:true}),'Ctrl+Shift+G')
  assert.equal(captureShortcut({code:'F9'}),'F9')
  assert.throws(()=>captureShortcut({code:'KeyE'}))
  assert.equal(captureShortcut({code:'ShiftLeft',shiftKey:true}),null)
  assert.equal(readShortcuts({reset:'',toggle:'F99'}).reset,'')
  assert.equal(readShortcuts({toggle:'F99'}).toggle,defaults.toggle)
  assert.match(shortcutProblem({...defaults,lock:defaults.reset}),/另一项/)
  assert.match(shortcutProblem({...defaults,reset:'Alt+P'}),/主窗口/)
  assert.equal(shortcutProblem(defaults),'')
})

test('数字技能接受主键盘和小键盘，按住不连计，组合键及保留快捷键仍按实际键区区分', () => {
  for (let n=0; n<=9; n++) {
    const down=new Set(), updates=[]
    const rows=[{id:'digit',key:String(n),at:0,end:1,presses:2}]
    const poll=createSkillCheck({rows,total:1,clock:{at:0,input:'step'}},[],
      vk=>down.has(vk),r=>updates.push(r))
    for (const vk of [48+n,96+n]) {
      down.add(vk); poll(0); poll(0)
      down.clear(); poll(0)
    }
    assert.deepEqual(updates,[{digit:{hits:1,miss:false}},{digit:true}])
  }
  for (const name of ['Num2','Numpad2','小键盘2']) {
    assert.deepEqual(skillBinding('Ctrl+'+name+'×3'),{vk:98,mask:1,presses:3})
  }
  const held=new Set([17]), updates=[]
  const rows=[{id:'digit',key:'Ctrl+２',at:0,end:1}]
  const poll=createSkillCheck({rows,total:1,clock:{at:0,stamp:0,rate:1}},['Ctrl+num2'],
    vk=>held.has(vk),r=>updates.push(r))
  held.add(98); poll(10)
  assert.deepEqual(updates,[])
  held.delete(98); poll(20)
  held.add(50); poll(30)
  assert.deepEqual(updates,[{digit:true}])
})

test('自动换步接收紧接着的数字命中，按住不重复计数，手动定位丢弃提前命中', () => {
  const rows=[{id:'a',key:'Q',at:0,end:1},{id:'b',key:'1',at:1,end:2,presses:2}]
  const held=new Set(), results=[]
  const start=(at,advancedFrom,pending)=>createSkillCheck({
    rows,total:2,clock:{input:'step',at,stamp:20+at,advancedFrom},pending,
  },[],vk=>held.has(vk),r=>results.push(r))
  const first=start(0)
  held.add(81); first(20)
  held.add(97); first(21); first(22)
  assert.deepEqual(results,[{a:true}])
  const manual=start(1,null,first.pending)
  manual(23)
  assert.equal(results.length,1)
  const next=start(1,20,first.pending)
  next(24); next(25)
  assert.deepEqual(results,[{a:true},{b:{hits:1,miss:false}}])
  held.clear(); next(26)
  held.add(49); next(27)
  assert.deepEqual(results.at(-1),{b:true})
})

test('数字补检只查询配置的键，过滤松开后的滞后状态，不清除仅有事件的按住键', () => {
  const held=new Set([49]), sys=new Set(), read=new Set()
  const monitor=digitMonitor(new Set([49,97,69,1]),held,vk=>{ read.add(vk); return sys.has(vk) })
  monitor.sample()
  assert.deepEqual(read,new Set([49,97]))
  assert.equal(held.size,0)
  monitor.event(49,true); held.add(49)
  monitor.sample()
  assert(held.has(49))
  sys.add(49); monitor.sample()
  monitor.event(49,false); held.delete(49)
  monitor.sample(); monitor.sample()
  assert.equal(held.size,0)
  sys.clear(); monitor.sample()
  sys.add(49); monitor.sample()
  assert(held.has(49))
  assert.equal(digitMonitor(new Set([1,69]),held,()=>false),null)
})

test('后台数字按物理键位兜底，不把独立导航键当作小键盘', () => {
  const header=24, packet=Buffer.alloc(header+24)
  packet.writeUInt32LE(1)
  const events=[]
  function press(vk,scan,flags=0) {
    packet.writeUInt16LE(vk,header+6)
    packet.writeUInt16LE(scan,header)
    for (const up of [0,1]) {
      packet.writeUInt16LE(flags|up,header+2)
      decodeInput(packet,packet.length,header,new Set([48,49,96,97,104]),(k,on)=>events.push([k,on]))
    }
  }
  press(49,2)
  press(0,11)
  press(35,79,2) // 独立 End
  press(38,72,2) // 独立 ↑
  press(35,79)
  press(45,82)
  press(38,72)
  press(0,2,4)
  press(0xff,2)
  assert.deepEqual(events,[49,48,97,96,104].flatMap(k=>[[k,true],[k,false]]))
})

test('检测只读技能键和修饰键，按错、补按、按住、预按、并发同键与结束', () => {
  const rows = [
    {id:'a',at:0,end:1,key:'E'}, {id:'b',at:0,end:1,key:'E'}, {id:'c',at:1,end:2,key:'Shift + Q'},
  ]
  const down = new Set([69])
  const calls = new Set()
  const result = []
  const tick = createSkillCheck({rows,total:2,clock:{at:0,stamp:0,rate:1,loop:false}},
    ['Ctrl+Alt+Q'], k=>{calls.add(k);return down.has(k)}, v=>result.push(v))
  const check = (t,...keys) => { down.clear(); keys.forEach(k=>down.add(k)); return tick(t) }
  check(1,69)
  check(100,17,18,81)
  assert.equal(result.length,0)
  check(200)
  check(300,81)
  assert.deepEqual(result.at(-1),{a:false})
  check(400,69)
  check(500,69)
  assert.deepEqual(result.at(-1),{a:true})
  check(600)
  check(700,69)
  assert.deepEqual(result.at(-1),{a:true,b:true})
  check(1000,69)
  assert.deepEqual(result.at(-1),{})
  check(1200,81)
  assert.deepEqual(result.at(-1),{c:false})
  check(1300,16)
  check(1500,16,81)
  assert.deepEqual(result.at(-1),{c:true})
  assert.equal(check(2000),false)
  assert.deepEqual(result.at(-1),{})
  assert.deepEqual([...calls].sort(),[16,17,18,69,81])
})

test('未绑定的提示文本跳过检测，循环不继承上一轮命中状态', () => {
  assert.equal(skillBinding('长按 E'),null)
  assert.deepEqual(skillBinding('鼠标左键'),{vk:1,mask:0})
  assert.deepEqual(skillBinding(' Ctrl + Shift + E '),{vk:69,mask:5})
  let pressed = false
  const result = []
  const tick = createSkillCheck({rows:[{id:'x',at:0,end:1,key:'Q'}],total:1,
    clock:{at:0,stamp:0,rate:2,loop:true}},[],v=>pressed && v===81,r=>result.push(r))
  pressed=true
  tick(120)
  assert.deepEqual(result.at(-1),{x:true})
  tick(500)
  assert.deepEqual(result.at(-1),{})
})

test('后台输入区分按下与松开，只处理配置的按钮、键和修饰键', () => {
  for (const header of [16,24]) {
    const packet=Buffer.alloc(header+24)
    const keys=new Set([1,2,4,5,6,16,81])
    const events=[]
    const read=(size=packet.length)=>decodeInput(packet,size,header,keys,(vk,down)=>events.push([vk,down]))
    for (let i=0;i<10;i++) {
      packet.writeUInt16LE(1<<i,header+4)
      read()
    }
    assert.deepEqual(events,[1,2,4,5,6].flatMap(k=>[[k,true],[k,false]]))
    events.length=0
    packet.writeUInt16LE(0x400,header+4)
    read()
    packet.writeUInt32LE(1)
    packet.writeUInt16LE(69,header+6)
    read()
    for (const key of [161,81]) {
      packet.writeUInt16LE(key,header+6)
      packet.writeUInt16LE(0,header+2)
      read(header+5)
      read(0xffffffff)
      read()
      packet.writeUInt16LE(1,header+2)
      read()
    }
    assert.deepEqual(events,[[16,true],[16,false],[81,true],[81,false]])
  }
})

test('鼠标含侧键、组合键和连按写法，非按键的文本继续只作提示', () => {
  for (const [vk,names] of [[1,['左键','LMB','Mouse1']],[2,['右键','RMB','Mouse2']],
    [4,['中键','鼠标中键','MMB']],[5,['侧键1','鼠标侧键1','XButton1','Mouse4']],
    [6,['侧键2','鼠标侧键2','XButton2','Mouse5']]]) {
    for (const name of names) assert.deepEqual(skillBinding(name),{vk,mask:0})
  }
  assert.deepEqual(skillBinding('Shift + 侧键2 × 3'),{vk:6,mask:4,presses:3})
  for (const key of ['Ax3','A*3','A 3次','A3下']) assert.deepEqual(skillBinding(key),{vk:65,mask:0,presses:3})
  for (const key of ['左键×0','Q×100','左键×1.5','长按 Q×3','连点3下']) assert.equal(skillBinding(key),null)
})

test('左键三次独立按下才推进，忽略控件点击，按错与暂停都不丢进度', () => {
  const rows = [{id:'a',key:'左键',presses:3,at:0,end:1},{id:'b',key:'Q',at:1,end:2}]
  const state={rows,total:2,clock:{at:0,input:'step',playing:true}}
  let result = {}, ui = true
  const down = new Set()
  const start=progress=>createSkillCheck({...state,progress},[],v=>down.has(v),r=>{result=r},()=>ui)
  let poll = start()
  function press(vk) { down.clear(); poll(0); down.add(vk); poll(0); poll(0) }
  press(1)
  ui=false
  poll(0)
  assert.deepEqual(result,{})
  press(1)
  assert.deepEqual(result.a,{hits:1,miss:false})
  press(81)
  assert.deepEqual(result.a,{hits:1,miss:true})
  poll=start({a:1})
  press(1)
  assert.equal(result.a.hits,2)
  assert.equal(advanceStep(rows,state.clock,result,2),null)
  press(1)
  assert.deepEqual(advanceStep(rows,state.clock,result,2),{at:1,playing:true})
})

test('连按进度在切换输入源时保留，已按住的键先松开才能再次计数', () => {
  for (const [key,vk] of [['左键',1],['R',82]]) {
    const rows=[{id:'a',key,presses:3,at:0,end:1},{id:'b',key:'Q',at:1,end:2}]
    const clock={at:0,input:'step',playing:true}
    const updates=[]
    let held=false
    const check=createSkillCheck({rows,total:2,clock},[],k=>k===vk && held,r=>updates.push(r))
    held=true
    check(10)
    held=false
    check(20)
    held=true
    check(25,true)
    check(50)
    assert.deepEqual(updates,[{a:{hits:1,miss:false}}])
    held=false
    check(60)
    held=true
    check(70)
    assert.deepEqual(updates.at(-1),{a:{hits:2,miss:false}})
    assert.equal(advanceStep(rows,clock,updates.at(-1),2),null)
    held=false
    check(80)
    held=true
    check(90)
    assert.deepEqual(advanceStep(rows,clock,updates.at(-1),2),{at:1,playing:true})
  }
})

test('计时模式下同刻同键分开累计，换轮和过期时清空计数', () => {
  const rows = [{id:'a',at:0,end:.9,key:'Shift+侧键1×2',order:1},{id:'b',at:0,end:1,key:'Shift+侧键1×2',order:2}]
  let result = {}, held=false
  const poll=createSkillCheck({rows,clock:{at:0,stamp:0,rate:1,loop:true},total:1},[],
    vk=>vk===16 || (held && vk===5),r=>{result=r})
  function tap(t) { held=true; poll(t); held=false; poll(t+20) }
  tap(30)
  assert.deepEqual(result,{a:{hits:1,miss:false}})
  tap(150)
  tap(330)
  assert.deepEqual(result,{a:true,b:{hits:1,miss:false}})
  poll(950)
  assert.deepEqual(result,{b:{hits:1,miss:false}})
  poll(1000)
  assert.deepEqual(result,{})
})

test('技能次数跟随默认值，单张卡片可独立修改、复制和导入', () => {
  const doc=example('A'), plan=doc.plans[0], skill=doc.actors[0].skills[0]
  skill.key='左键×3'
  const row=resolveSteps(doc,plan)[0]
  assert.equal(row.key,'左键')
  assert.equal(row.presses,3)
  place(doc,plan,{...row,duration:1.1})
  assert.equal(plan.steps[0].presses,undefined)
  place(doc,plan,{...row,presses:1})
  skill.key='左键×4'
  const raw=exportPlan(doc,plan)
  const copy=importPlan(newWorkspace('B'),raw)
  const presses=resolveSteps(copy,copy.plans.at(-1)).filter(s=>s.key==='左键').map(s=>s.presses)
  assert.deepEqual(presses,[1,4])
  for (const value of [0,-1,1.2,100,'3',null]) {
    assert.throws(()=>place(doc,plan,{...row,presses:value}),/次数/)
    assert.throws(()=>importPlan(doc,{...raw,steps:[{...raw.steps[0],presses:value}]}),/次数/)
  }
})

test('角色独立轨道、精确到十分之一秒，同轨冲突不修改原动作', () => {
  const doc = example('any')
  const plan = doc.plans[0]
  const first = plan.steps[0]
  assert.equal(lengthOf(plan.steps), 14)
  place(doc, plan, { ...first, at: 1.48 })
  assert.equal(plan.steps.find(s=>s.id===first.id).at, 1.5)
  const before = structuredClone(plan)
  assert.throws(()=>place(doc,plan,{ ...first,at:2 }),/重叠/)
  assert.deepEqual(plan,before)
  const rows = resolveSteps(doc,plan)
  assert.equal(cuesAt(rows,1.5).current.length,2)
  assert.equal(cuesAt(rows,3).current.length,1)
  assert.equal(cuesAt(rows,0).next.length,2)
  assert.deepEqual(cuesAt(rows,14),{current:[],next:[]})
})

test('时长校验、间隔、拖动、并发与播放结束', () => {
  const doc = example('other')
  const plan = doc.plans[0]
  for (const duration of [NaN,Infinity,-1,0,3601]) {
    assert.throws(()=>place(doc,plan,{ ...plan.steps[0], duration }))
  }
  assert.throws(()=>place(doc,plan,{ ...plan.steps[0], skillId:'absent' }))
  const rows = resolveSteps(doc,plan)
  assert.equal(cuesAt(rows,7).current.length,2)
  assert.equal(cuesAt(rows,10.1).next[0].at,10.5)
  assert.equal(cuesAt(rows,10).current.length,0)
  assert.equal(formatTime(61.285),'01:01.2')
})

test('切页和暂停按时间戳计算，循环跨多轮取余', () => {
  const clock = { stamp: 100, playing:true, at: 1, loop:false, rate:1.5 }
  assert.equal(positionAt(clock,14,2100),4)
  assert.equal(positionAt(clock,14,30100),14)
  assert.equal(positionAt({...clock,loop:true},14,30100),4)
  assert.equal(positionAt({...clock,playing:false},14,30100),1)
  assert.equal(positionAt(clock,0,2100),0)
})

test('导出仅带所用角色和技能，跨游戏导入独立副本，重导不会覆盖', () => {
  const from = example('A')
  from.actors.push({id:'other',name:'闲置',skills:[]})
  const data = exportPlan(from,from.plans[0])
  assert.equal(data.actors.length,3)
  const into = newWorkspace('B')
  const copy = importPlan(into, data)
  assert.equal(copy.gameId,'B')
  assert.equal(into.actors.length,0)
  assert.notEqual(from.actors[0].id,copy.actors[0].id)
  assert.equal(copy.active,copy.plans[1].id)
  assert.equal(resolveSteps(copy,copy.plans[1])[0].key,'E')
  const more = importPlan(copy,data)
  assert.equal(more.actors.length,3)
  assert.equal(more.plans.length,3)
  assert.notEqual(more.plans[1].name,more.plans[2].name)
})

test('拒绝错误或有冲突的导入文件，不污染当前游戏', () => {
  const from = example('A')
  const data = exportPlan(from,from.plans[0])
  const into = newWorkspace('B')
  const before = structuredClone(into)
  assert.throws(()=>importPlan(into,{}))
  assert.throws(()=>importPlan(into,{ ...data,steps:[{ ...data.steps[0],skillId:'bad' }] }))
  assert.throws(()=>importPlan(into,{ ...data,steps:[...data.steps, data.steps[0]] }))
  assert.deepEqual(into,before)
})

test('游戏改名、归档、备份恢复和游戏删除保护',async () => {
  const store = new Map()
  globalThis.localStorage = {
    getItem:k=>store.get(k) ?? null, setItem:(k,v)=>store.set(k,String(v)), removeItem:k=>store.delete(k),
    key:i=>[...store.keys()][i], get length(){return store.size},
  }
  const {saveWorkspace,workspaceFor} = await import('../src/data/rotations.js')
  const svc = await import('../src/services/gameService.js')
  const backup = await import('../src/services/backupService.js')
  const g = svc.addGame({name:'自定义游戏'})
  saveWorkspace(example(g.id))
  svc.updateGame(g.id,{name:'修改名称'})
  assert.equal(svc.removeGame(g.id).reason,'in-use')
  svc.archiveGame(g.id)
  assert.equal(workspaceFor(g.id).actors.length,3)
  svc.restoreGame(g.id)
  const snap = backup.exportSnapshot()
  backup.clearAllData()
  assert.equal(workspaceFor(g.id),undefined)
  assert(backup.restoreSnapshot(snap).ok)
  assert.equal(workspaceFor(g.id).plans[0].steps.length,8)
})
