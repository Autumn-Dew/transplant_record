// 只读指定虚拟键的当前状态，不注册游戏按键为系统快捷键。
let keyState
function readSkillKey(vk) {
  if (!keyState) {
    const user32 = require('koffi').load('user32.dll')
    keyState = user32.func('short __stdcall GetAsyncKeyState(int vKey)')
  }
  return keyState(vk) < 0
}
module.exports = { readSkillKey }
