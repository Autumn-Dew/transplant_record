import { shallowRef } from 'vue'
import { KEYS, readJSON, writeJSON } from './storage.js'
import { readShortcuts } from '../../electron/rotation-shortcuts.mjs'

function validWorkspace(item) {
  if (!item || typeof item.gameId!=='string' || !Array.isArray(item.actors) ||
      !Array.isArray(item.plans) || !item.plans.some(p=>p?.id===item.active)) return false
  const skills = new Set()
  for (const actor of item.actors) {
    if (!actor?.id || typeof actor.name!=='string' || !Array.isArray(actor.skills)) return false
    for (const skill of actor.skills) {
      if (!skill?.id || typeof skill.name!=='string' || typeof skill.key!=='string' || !Number.isFinite(skill.duration)) return false
      skills.add(skill.id)
    }
  }
  return item.plans.every(p=>p?.id && typeof p.name==='string' && Array.isArray(p.steps) &&
    p.steps.every(s=>s?.id && skills.has(s.skillId) && Number.isFinite(s.at) && s.at>=0 &&
      Number.isFinite(s.duration) && s.duration>=.1 && s.at+s.duration<=3600.0001))
}

function read() {
  const data = readJSON(KEYS.ROTATIONS, {}) || {}
  const docs = Array.isArray(data.docs) ? data.docs.filter(validWorkspace) : []
  const mode = ['compact', 'single', 'detail'].includes(data.mode) ? data.mode : 'compact'
  const opacity = Number.isFinite(data.opacity) ? Math.min(100,Math.max(30,data.opacity)) : 85
  const scale = Number.isFinite(data.scale) ? Math.min(200,Math.max(60,data.scale)) : 108
  const snap = Number.isFinite(data.snap) ? Math.max(0,Math.min(64,Math.round(data.snap))) : 12
  return { docs, gameId: data.gameId, opacity, mode, scale, snap, locked: data.locked === true,
    compactSkills:data.compactSkills===true, keys: readShortcuts(data.keys) }
}

export const rotations = shallowRef(read())
export const rotationReset = shallowRef(0)
export function reloadRotations() {
  rotations.value = read()
  rotationReset.value++
}
export function saveRotations(patch) {
  const next = { ...rotations.value, ...patch }
  if (!writeJSON(KEYS.ROTATIONS, next)) throw new Error('排轴保存失败，请检查本地存储空间')
  rotations.value = next
}
export function workspaceFor(id) {
  return rotations.value.docs.find(doc => doc.gameId === id)
}
export function saveWorkspace(doc) {
  const docs = rotations.value.docs.filter(d => d.gameId !== doc.gameId)
  docs.push(doc)
  saveRotations({ docs, gameId: doc.gameId })
}
