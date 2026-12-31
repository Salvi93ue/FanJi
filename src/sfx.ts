// 凡几 · 纸声（WebAudio 合成，不依赖音频文件）
let ac: AudioContext | null = null
let muted = localStorage.getItem('fanji.mute') === '1'
export const isMuted = () => muted
export const setMuted = (m: boolean) => { muted = m; localStorage.setItem('fanji.mute', m ? '1' : '0') }
const ctx = () => { if (!ac) ac = new (window.AudioContext || (window as any).webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac }

function noise(dur: number, freq: number, q: number, gain: number, delay = 0) {
  if (muted) return
  const a = ctx(); const t = a.currentTime + delay
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate)
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const src = a.createBufferSource(); src.buffer = buf
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q
  const g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(a.destination); src.start(t)
}
function tone(freq: number, dur: number, gain = 0.08, delay = 0, type: OscillatorType = 'sine') {
  if (muted) return
  const a = ctx(); const t = a.currentTime + delay
  const o = a.createOscillator(); o.type = type; o.frequency.value = freq
  const g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur)
}
const buzz = (ms: number | number[]) => { try { navigator.vibrate?.(ms) } catch {} }

// ---------------- 纸庭环境音：雨声、白天的鸟、夜里的虫、风 ----------------
let rainNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null
let windNode: { src: AudioBufferSourceNode; gain: GainNode; f: BiquadFilterNode } | null = null
let nextChirp = 0
const loopNoise = (filter: BiquadFilterType, freq: number, q: number) => {
  const a = ctx()
  const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
  const d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = filter === 'lowpass' ? last * 3.5 : w }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true
  const f = a.createBiquadFilter(); f.type = filter; f.frequency.value = freq; f.Q.value = q
  const g = a.createGain(); g.gain.value = 0
  src.connect(f).connect(g).connect(a.destination); src.start()
  return { src, gain: g, f }
}
/** 每半秒调一次：跟着纸庭的天气调环境音；静音或离开纸庭时全部淡出 */
export function ambient(st: { rain: number; night: boolean; wind: number; on: boolean }) {
  if (!ac && (muted || !st.on)) return
  try {
    const a = ctx()
    const now = a.currentTime
    const live = st.on && !muted
    if (!rainNode && live && st.rain > 0.05) rainNode = loopNoise('bandpass', 1800, 0.4)
    if (rainNode) rainNode.gain.gain.setTargetAtTime(live ? Math.min(0.09, st.rain * 0.12) : 0, now, 0.6)
    if (!windNode && live && st.wind > 0.9) windNode = loopNoise('lowpass', 500, 0.7)
    if (windNode) { windNode.gain.gain.setTargetAtTime(live ? Math.min(0.06, Math.max(0, st.wind - 0.7) * 0.05) : 0, now, 0.8); windNode.f.frequency.setTargetAtTime(300 + st.wind * 160, now, 0.8) }
    if (live && st.rain < 0.3 && now > nextChirp) {
      if (!st.night) { const f0 = 2600 + Math.random() * 1400; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) tone(f0 + Math.random() * 500, 0.08, 0.012, i * 0.11, 'sine') }
      else for (let i = 0; i < 3; i++) tone(4300, 0.04, 0.008, i * 0.07, 'square')
      nextChirp = now + (st.night ? 2.5 : 4) + Math.random() * 5
    }
  } catch {}
}

// ---------------- 五声八音盒（宫商角徵羽 · 任何组合都温润协和） ----------------
export const MUSIC_BOX_NOTES: { idx: number; name: string; jianpu: string; freq: number }[] = [
  { idx: 0, name: '宫', jianpu: '1', freq: 523.25 },
  { idx: 1, name: '商', jianpu: '2', freq: 587.33 },
  { idx: 2, name: '角', jianpu: '3', freq: 659.25 },
  { idx: 3, name: '徵', jianpu: '5', freq: 783.99 },
  { idx: 4, name: '羽', jianpu: '6', freq: 880.00 },
  { idx: 5, name: '高宫', jianpu: '1̇', freq: 1046.50 },
  { idx: 6, name: '高商', jianpu: '2̇', freq: 1174.66 },
  { idx: 7, name: '高角', jianpu: '3̇', freq: 1318.51 },
]

export const MUSIC_BOX_PRESETS: { name: string; notes: number[] }[] = [
  { name: '晚风', notes: [0, 2, 3, 4, 3, 2, 1, 0] },
  { name: '星愿', notes: [3, 4, 5, 6, 5, 4, 3, 5] },
  { name: '想念', notes: [4, 3, 2, 3, 4, 5, 4, 2] },
  { name: '晴昼', notes: [0, 1, 2, 3, 5, 4, 3, 5] },
]

/** 当前正在播放的八音盒音符节点集合（重播或退出拆信页时立即停止，彻底防止叠音） */
const activeMelodyNodes = new Set<AudioScheduledSourceNode>()

function stopMelodyNodes() {
  for (const node of activeMelodyNodes) {
    try { node.stop() } catch {}
    try { node.disconnect() } catch {}
  }
  activeMelodyNodes.clear()
}

/** 弹响单颗八音盒梳齿音（带泛音与轻微金属拨片质感） */
function musicTine(idx: number, delay = 0, track = false) {
  if (muted) return
  const item = MUSIC_BOX_NOTES[idx]
  if (!item) return
  try {
    const a = ctx()
    const t = a.currentTime + delay
    // 基音（温润圆润）
    const o1 = a.createOscillator()
    o1.type = 'sine'
    o1.frequency.value = item.freq
    const g1 = a.createGain()
    g1.gain.setValueAtTime(0.0001, t)
    g1.gain.linearRampToValueAtTime(0.085, t + 0.008)
    g1.gain.exponentialRampToValueAtTime(0.0008, t + 1.35)
    o1.connect(g1).connect(a.destination)
    if (track) {
      activeMelodyNodes.add(o1)
      o1.onended = () => activeMelodyNodes.delete(o1)
    }
    o1.start(t); o1.stop(t + 1.38)
    // 二倍频泛音（清透八音盒金属余韵）
    const o2 = a.createOscillator()
    o2.type = 'triangle'
    o2.frequency.value = item.freq * 2
    const g2 = a.createGain()
    g2.gain.setValueAtTime(0.0001, t)
    g2.gain.linearRampToValueAtTime(0.022, t + 0.005)
    g2.gain.exponentialRampToValueAtTime(0.0005, t + 0.42)
    o2.connect(g2).connect(a.destination)
    if (track) {
      activeMelodyNodes.add(o2)
      o2.onended = () => activeMelodyNodes.delete(o2)
    }
    o2.start(t); o2.stop(t + 0.45)
    // 极轻纸带拨齿声
    noise(0.022, 4200, 3.2, 0.035, delay)
  } catch {}
}

export const sfx = {
  fold() { for (let i = 0; i < 6; i++) noise(0.09, 2200 + Math.random() * 1800, 1.2, 0.18, i * 0.22 + Math.random() * 0.05); buzz([8, 200, 8, 200, 8]) },
  crease() { noise(0.05, 5000, 2, 0.2); tone(1320, 0.4, 0.04, 0.02) },
  unfold() { noise(0.5, 1600, 0.6, 0.22); noise(0.3, 3800, 1, 0.12, 0.25); buzz(15) },
  seal() { noise(0.12, 900, 1, 0.25); tone(523, 0.6, 0.05, 0.1); tone(784, 0.8, 0.05, 0.25) },
  pop() { tone(880, 0.12, 0.06, 0, 'triangle'); noise(0.06, 3000, 1, 0.1) },
  chime() { [659, 880, 1175].forEach((f, i) => tone(f, 1.2, 0.04, i * 0.09)) },
  chain(n: number) { tone(440 * Math.pow(1.122, Math.min(n, 12)), 0.35, 0.035, 0, 'triangle') },
  tap() { noise(0.04, 2600, 2, 0.08) },
  musicNote(idx: number) { musicTine(idx, 0, false); buzz(6) },
  stopMelody() { stopMelodyNodes() },
  playMelody(notes?: number[], stepSec = 0.27) {
    stopMelodyNodes()
    if (!notes || !notes.length || muted) return
    notes.slice(0, 12).forEach((idx, i) => musicTine(idx, i * stepSec, true))
  },
}

// ---------------- 一庭一曲：情绪与场景加权的一阶马尔可夫五声生成式配乐（纯 WebAudio，零音频文件） ----------------
const MARKOV_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25] // C4-E5 温润五声音阶
// 一阶转移矩阵：相邻音级与五度跳跃概率更高，旋律自然流动不突兀
const MARKOV_NEXT: number[][] = [
  [0, 1, 2, 3, 5],
  [0, 2, 3, 4],
  [0, 1, 3, 4, 5],
  [1, 2, 4, 5, 6],
  [2, 3, 5, 6, 7],
  [2, 3, 4, 6, 7],
  [3, 4, 5, 7],
  [3, 4, 5, 6],
]

let gmTimer: number | null = null
let gmEnabled = false
let gmState = 3
let gmCtxState = { night: false, rain: 0, mood: 0, scene: 'creek' }

function pluckPentatonic(freq: number, vol: number, dur: number) {
  if (muted) return
  try {
    const a = ctx()
    const t = a.currentTime + 0.02
    const o1 = a.createOscillator()
    o1.type = 'sine'; o1.frequency.value = freq
    const o2 = a.createOscillator()
    o2.type = 'triangle'; o2.frequency.value = freq * 2
    const f = a.createBiquadFilter()
    f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(420, t + dur)
    const g = a.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur)
    const g2 = a.createGain(); g2.gain.value = 0.22
    o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(a.destination)
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05)
  } catch {}
}

function scheduleNextGardenNote() {
  if (!gmEnabled || muted) return
  const opts = MARKOV_NEXT[gmState] || MARKOV_NEXT[3]
  // 情绪偏低或夜晚时偏爱低音区；开心或白昼时偏爱中高音区
  const bias = (gmCtxState.mood * 0.6) + (gmCtxState.night ? -0.5 : 0.3) - (gmCtxState.rain * 0.35)
  const sorted = [...opts].sort((a, b) => a - b)
  const pickIdx = Math.max(0, Math.min(sorted.length - 1, Math.floor((Math.random() + Math.max(-0.35, Math.min(0.35, bias * 0.3))) * sorted.length)))
  gmState = sorted[pickIdx]
  // 25% 概率留白呼吸，不塞满耳朵
  if (Math.random() > 0.24) {
    const octaveShift = gmCtxState.night || gmCtxState.scene === 'onsen' || gmCtxState.scene === 'sea' ? 1 : 1.5
    const freq = MARKOV_SCALE[gmState] * (gmState <= 1 && octaveShift > 1 ? 1.5 : 1)
    pluckPentatonic(freq, gmCtxState.night ? 0.036 : 0.044, gmCtxState.night ? 2.6 : 2.1)
    // 偶尔叠加极轻的低音五度共鸣
    if (Math.random() < 0.28) pluckPentatonic(MARKOV_SCALE[0] * 0.5, 0.02, 3.2)
  }
  const baseMs = gmCtxState.night ? 2400 : gmCtxState.rain > 0.3 ? 2100 : 1650
  gmTimer = window.setTimeout(scheduleNextGardenNote, baseMs + Math.random() * 1400)
}

export const gardenMusic = {
  isOn: () => gmEnabled,
  set(on: boolean, st?: { night?: boolean; rain?: number; mood?: number; scene?: string }) {
    if (st) gmCtxState = { ...gmCtxState, ...st }
    gmEnabled = on
    if (gmTimer !== null) { clearTimeout(gmTimer); gmTimer = null }
    if (on && !muted) scheduleNextGardenNote()
  },
  update(st: { night: boolean; rain: number; mood: number; scene: string }) {
    gmCtxState = st
  },
}
