// WM_INPUT 只投递给本进程自己的窗口。仅在检测播放时订阅需要的设备类型。
const WM_INPUT = 0xff
const RID_INPUT = 0x10000003
const RIDEV_INPUTSINK = 0x100
const RIDEV_REMOVE = 1
const MOUSE = 2
const KEYBOARD = 6
const buttons = [1, 2, 4, 5, 6]
// 数字小键盘在不同 Num Lock 状态下可能上报导航键。独立导航键带 E0 前缀。
const padCodes = new Map([0x52,0x4f,0x50,0x51,0x4b,0x4c,0x4d,0x47,0x48,0x49]
  .map((scan,n)=>[scan,96+n]))

// RAWINPUTHEADER 后是 RAWMOUSE 或 RAWKEYBOARD。忽略位移、滚轮和非排轴键。
function decodeInput(packet, size, header, keys, change) {
  if (size < header+8 || size > packet.length) return
  const type = packet.readUInt32LE(0)
  if (type === 0) {
    const flags = packet.readUInt16LE(header+4)
    if (!(flags & 0x3ff)) return
    for (let i=0; i<buttons.length; i++) {
      const vk = buttons[i]
      if (!keys.has(vk)) continue
      if (flags & (1 << (i*2))) change(vk,true)
      if (flags & (2 << (i*2))) change(vk,false)
    }
  } else if (type === 1) {
    let vk = packet.readUInt16LE(header+6)
    const flags = packet.readUInt16LE(header+2)
    const make = packet.readUInt16LE(header)
    if (vk>=0xff || make===0xff) return
    if (!(flags & 6)) {
      const scan = make & 0x7f
      const digit = scan>=2 && scan<=11 ? 48+(scan-1)%10 : padCodes.get(scan)
      if (digit && keys.has(digit)) vk = digit
    }
    // 左右 Shift、Ctrl、Alt 与技能绑定共用一个修饰键编号。
    if (vk>=160 && vk<=165) vk = 16+Math.floor((vk-160)/2)
    if (keys.has(vk)) change(vk,!(flags & 1))
  }
}

// 事件订阅成功也可能漏掉单次数字键。两条路径共用按住集合，避免重复命中。
function digitMonitor(keys, held, read) {
  const digits = [...keys].filter(vk=>(vk>=48 && vk<=57) || (vk>=96 && vk<=105))
  if (!digits.length) return null
  const observed = new Set(digits.filter(vk=>held.has(vk)))
  const released = new Set()
  return {
    event(vk, pressed) {
      if (!digits.includes(vk)) return
      if (pressed) released.delete(vk)
      else {
        observed.delete(vk)
        // 松开消息可能早于系统状态更新。先等状态复位，下一次真实按下仍立即响应。
        released.add(vk)
      }
    },
    sample() {
      for (const vk of digits) {
        if (!read(vk)) {
          released.delete(vk)
          // 仅凭事件按下的键，在系统状态不可读时仍需等待松开事件。
          if (observed.delete(vk)) held.delete(vk)
        } else if (!released.has(vk)) {
          observed.add(vk)
          held.add(vk)
        }
      }
    },
  }
}

let user32
function api() {
  if (!user32) {
    const lib = require('koffi').load('user32.dll')
    user32 = {
      register:lib.func('int __stdcall RegisterRawInputDevices(const void *devices, uint32_t count, uint32_t size)'),
      query:lib.func('uint32_t __stdcall GetRegisteredRawInputDevices(void *devices, _Inout_ uint32_t *count, uint32_t size)'),
      read:lib.func('uint32_t __stdcall GetRawInputData(uintptr_t handle, uint32_t command, void *data, _Inout_ uint32_t *size, uint32_t header)'),
    }
  }
  return user32
}

function devicesFor(keys) {
  const devices = new Set()
  for (const key of keys) devices.add(buttons.includes(key) ? MOUSE : KEYBOARD)
  return [...devices]
}

function watchSkillKeys(win, keys, change, failed) {
  if (!keys.size || win.isWindowMessageHooked(WM_INPUT)) return null
  const hwnd = win.getNativeWindowHandle()
  const stride = 8 + hwnd.length
  const header = 8 + hwnd.length*2
  const usages = devicesFor(keys)
  const {register,query,read} = api()
  // Windows 每个进程对同一设备类型只有一个接收窗口，不覆盖其他组件的注册。
  const count = [0]
  if (query(null,count,stride)!==0) return null
  if (count[0]) {
    const existing = Buffer.alloc(count[0]*stride)
    const n = query(existing,count,stride)
    if (n>existing.length/stride) return null
    for (let i=0; i<n; i++) {
      if (existing.readUInt16LE(i*stride)===1 && usages.includes(existing.readUInt16LE(i*stride+2))) return null
    }
  }
  function configure(enable) {
    const devices = Buffer.alloc(stride*usages.length)
    usages.forEach((usage,i)=>{
      const offset = i*stride
      devices.writeUInt16LE(1,offset)
      devices.writeUInt16LE(usage,offset+2)
      devices.writeUInt32LE(enable ? RIDEV_INPUTSINK : RIDEV_REMOVE,offset+4)
      if (enable) hwnd.copy(devices,offset+8)
    })
    return register(devices,usages.length,stride)
  }
  const packet = Buffer.alloc(header+24)
  const size = [packet.length]
  let active = true
  win.hookWindowMessage(WM_INPUT,(_,param)=>{
    if (!active) return
    try {
      const handle = hwnd.length===8 ? param.readBigUInt64LE() : param.readUInt32LE()
      size[0] = packet.length
      const bytes = read(handle,RID_INPUT,packet,size,header)
      if (bytes===0xffffffff) return failed()
      decodeInput(packet,bytes,header,keys,change)
    } catch {
      failed()
    } finally {
      packet.fill(0)
    }
  })
  let registered = false
  try {
    registered = configure(true)
    if (!registered) return null
  } finally {
    if (!registered) win.unhookWindowMessage(WM_INPUT)
  }
  return () => {
    if (!active) return
    active = false
    if (!win.isDestroyed()) win.unhookWindowMessage(WM_INPUT)
    configure(false)
  }
}
module.exports = { watchSkillKeys, decodeInput, digitMonitor }
