// One controller for keyboard + mouse (pointer lock) + touch. Produces the Player input object each frame (consume()).
import { emptyInput } from '../player/Player.js'

export const DEFAULT_KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', crouch: 'KeyC', reload: 'KeyR', interact: 'KeyE',
  flashlight: 'KeyF', medkit: 'KeyH', armor: 'KeyG', melee: 'KeyV', inventory: 'KeyI', pause: 'Escape',
}
export const KEY_LABELS = {
  forward: 'Move forward', back: 'Move backward', left: 'Move left', right: 'Move right', jump: 'Jump', sprint: 'Sprint', crouch: 'Crouch (hold)', reload: 'Reload', interact: 'Interact / collect',
  flashlight: 'Flashlight', medkit: 'Use medkit', armor: 'Use armour pack', melee: 'Shock baton', inventory: 'Inventory', pause: 'Pause',
}
export function keyName(code) {
  if (!code) return '—'
  return code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Shift(Left|Right)$/, 'Shift').replace(/^Control(Left|Right)$/, 'Ctrl').replace(/^Alt(Left|Right)$/, 'Alt').replace('Escape', 'Esc').replace(/^Arrow/, '')
}

export class InputController {
  constructor(getSettings) {
    this.getSettings = getSettings
    this.down = new Set()
    this.once = new Set()
    this.dx = 0; this.dy = 0
    this.mouse = { fire: false, aim: false }
    this.fireEdge = false
    this.wheel = 0
    this.slotPress = 0
    this.touch = { mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, aim: false, sprint: false, crouch: false, interactHeld: false, once: new Set(), slot: 0, cycle: 0 }
    this.handlers = {}
    this.el = null
    this.enabled = true
    this.onAction = null // (name) => void for pause / inventory
    this.locked = false
  }

  bindings() { return { ...DEFAULT_KEYS, ...(this.getSettings().keys || {}) } }

  attach(el) {
    this.el = el
    const h = this.handlers
    h.kd = (e) => {
      if (!this.enabled) return
      const b = this.bindings()
      if (e.code.startsWith('Digit') && e.code.length === 6 && +e.code[5] >= 1 && +e.code[5] <= 5) { this.slotPress = +e.code[5]; return }
      for (const [act, code] of Object.entries(b)) {
        if (code !== e.code) continue
        if (act === 'pause' || act === 'inventory') { if (!e.repeat) this.onAction?.(act) }
        else if (!e.repeat) this.once.add(act)
        this.down.add(act)
        if (e.code === 'Space' || e.code === 'Tab') e.preventDefault()
      }
    }
    h.ku = (e) => { const b = this.bindings(); for (const [act, code] of Object.entries(b)) if (code === e.code) this.down.delete(act) }
    h.mm = (e) => { if (this.locked && this.enabled) { this.dx += e.movementX; this.dy += e.movementY } }
    h.md = (e) => {
      if (!this.enabled) return
      if (!this.locked && e.pointerType !== 'touch' && el.requestPointerLock && e.target === el.querySelector('canvas')) { el.querySelector('canvas').requestPointerLock?.(); return }
      if (!this.locked) return
      if (e.button === 0) { this.mouse.fire = true; this.fireEdge = true } else if (e.button === 2) this.mouse.aim = true
    }
    h.mu = (e) => { if (e.button === 0) this.mouse.fire = false; else if (e.button === 2) this.mouse.aim = false }
    h.wh = (e) => { if (this.locked && this.enabled) this.wheel += Math.sign(e.deltaY) }
    h.ctx = (e) => e.preventDefault()
    h.pl = () => {
      const was = this.locked
      this.locked = document.pointerLockElement === el.querySelector('canvas')
      if (was && !this.locked) { this.mouse.fire = this.mouse.aim = false; this.down.clear(); this.onAction?.('pauseLost') }
    }
    h.blur = () => { this.down.clear(); this.mouse.fire = this.mouse.aim = false }
    window.addEventListener('keydown', h.kd); window.addEventListener('keyup', h.ku)
    window.addEventListener('mousemove', h.mm); window.addEventListener('mousedown', h.md); window.addEventListener('mouseup', h.mu)
    window.addEventListener('wheel', h.wh, { passive: true }); el.addEventListener('contextmenu', h.ctx)
    document.addEventListener('pointerlockchange', h.pl); window.addEventListener('blur', h.blur)
  }

  detach() {
    const h = this.handlers
    window.removeEventListener('keydown', h.kd); window.removeEventListener('keyup', h.ku)
    window.removeEventListener('mousemove', h.mm); window.removeEventListener('mousedown', h.md); window.removeEventListener('mouseup', h.mu)
    window.removeEventListener('wheel', h.wh); this.el?.removeEventListener('contextmenu', h.ctx)
    document.removeEventListener('pointerlockchange', h.pl); window.removeEventListener('blur', h.blur)
    if (document.pointerLockElement) document.exitPointerLock?.()
  }

  lock() { this.el?.querySelector('canvas')?.requestPointerLock?.() }
  unlock() { if (document.pointerLockElement) document.exitPointerLock?.() }
  clear() { this.once.clear(); this.dx = this.dy = 0; this.wheel = 0; this.fireEdge = false; this.slotPress = 0; this.touch.lookX = this.touch.lookY = 0; this.touch.once.clear(); this.touch.cycle = 0; this.touch.slot = 0 }

  /** Build this frame's Player input and reset one-shots. `fovScale` slows the mouse while zoomed. */
  consume(fovScale = 1) {
    const s = this.getSettings()
    const i = emptyInput()
    const d = this.down, t = this.touch, o = this.once
    const clampv = (v) => (v > 1 ? 1 : v < -1 ? -1 : v)
    i.mz = clampv((d.has('forward') ? 1 : 0) - (d.has('back') ? 1 : 0) + t.mz)
    i.mx = clampv((d.has('right') ? 1 : 0) - (d.has('left') ? 1 : 0) + t.mx)
    const k = 0.0022 * (s.sensitivity ?? 1) * fovScale
    i.lookX = this.dx * k + t.lookX * (s.touchSens ?? 1)
    i.lookY = (this.dy * k) * (s.invertY ? -1 : 1) + t.lookY * (s.touchSens ?? 1) * (s.invertY ? -1 : 1)
    i.fire = this.mouse.fire || t.fire
    i.firePressed = this.fireEdge || t.once.has('fire')
    i.aim = this.mouse.aim || t.aim
    i.sprint = d.has('sprint') || t.sprint
    i.crouch = d.has('crouch') || t.crouch
    i.interactHeld = d.has('interact') || t.interactHeld
    i.interact = o.has('interact') || t.once.has('interact')
    i.reload = o.has('reload') || t.once.has('reload')
    i.jump = o.has('jump') || t.once.has('jump')
    i.flashlight = o.has('flashlight') || t.once.has('flashlight')
    i.medkit = o.has('medkit') || t.once.has('medkit')
    i.armor = o.has('armor') || t.once.has('armor')
    i.melee = o.has('melee') || t.once.has('melee')
    i.slot = this.slotPress || t.slot
    i.cycle = this.wheel ? Math.sign(this.wheel) : t.cycle
    this.clear()
    return i
  }
}
