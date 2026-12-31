// 凡几 · 两地天光日弧、免定位城市坐标距离、Open-Meteo 公开天气与二十四节气暖笺
import { db, save, uid, type PactRec } from './store'

export interface CityInfo {
  name: string
  lat: number
  lon: number
  tz: string
}

export const CITIES: CityInfo[] = [
  { name: '宁波', lat: 29.87, lon: 121.55, tz: 'Asia/Shanghai' },
  { name: '杭州', lat: 30.27, lon: 120.15, tz: 'Asia/Shanghai' },
  { name: '上海', lat: 31.23, lon: 121.47, tz: 'Asia/Shanghai' },
  { name: '北京', lat: 39.90, lon: 116.41, tz: 'Asia/Shanghai' },
  { name: '深圳', lat: 22.54, lon: 114.06, tz: 'Asia/Shanghai' },
  { name: '广州', lat: 23.13, lon: 113.26, tz: 'Asia/Shanghai' },
  { name: '成都', lat: 30.57, lon: 104.07, tz: 'Asia/Shanghai' },
  { name: '武汉', lat: 30.59, lon: 114.31, tz: 'Asia/Shanghai' },
  { name: '南京', lat: 32.06, lon: 118.80, tz: 'Asia/Shanghai' },
  { name: '西安', lat: 34.34, lon: 108.94, tz: 'Asia/Shanghai' },
  { name: '重庆', lat: 29.56, lon: 106.55, tz: 'Asia/Shanghai' },
  { name: '厦门', lat: 24.48, lon: 118.09, tz: 'Asia/Shanghai' },
  { name: '青岛', lat: 36.07, lon: 120.38, tz: 'Asia/Shanghai' },
  { name: '香港', lat: 22.32, lon: 114.17, tz: 'Asia/Hong_Kong' },
  { name: '台北', lat: 25.03, lon: 121.57, tz: 'Asia/Taipei' },
  { name: '东京', lat: 35.68, lon: 139.65, tz: 'Asia/Tokyo' },
  { name: '首尔', lat: 37.57, lon: 126.98, tz: 'Asia/Seoul' },
  { name: '新加坡', lat: 1.35, lon: 103.82, tz: 'Asia/Singapore' },
  { name: '悉尼', lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' },
  { name: '伦敦', lat: 51.51, lon: -0.13, tz: 'Europe/London' },
  { name: '巴黎', lat: 48.86, lon: 2.35, tz: 'Europe/Paris' },
  { name: '纽约', lat: 40.71, lon: -74.01, tz: 'America/New_York' },
  { name: '洛杉矶', lat: 34.05, lon: -118.24, tz: 'America/Los_Angeles' },
  { name: '温哥华', lat: 49.28, lon: -123.12, tz: 'America/Vancouver' },
  { name: '多伦多', lat: 43.65, lon: -79.38, tz: 'America/Toronto' },
]

export const findCity = (name?: string) => CITIES.find(c => c.name === name)

export function cityDistanceKm(a?: string, b?: string): number | null {
  const ca = findCity(a), cb = findCity(b)
  if (!ca || !cb) return null
  if (ca.name === cb.name) return 0
  const R = 6371
  const dLat = (cb.lat - ca.lat) * Math.PI / 180
  const dLon = (cb.lon - ca.lon) * Math.PI / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(ca.lat * Math.PI / 180) * Math.cos(cb.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)))
}

export function cityClock(cityName?: string, now = new Date()): { hour: number; min: number; label: string; awake: boolean; tz: string } {
  const tz = findCity(cityName)?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now)
    const hour = Number(parts.find(x => x.type === 'hour')?.value || 12) % 24
    const min = Number(parts.find(x => x.type === 'minute')?.value || 0)
    const label = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    return { hour, min, label, awake: hour >= 8 && hour < 23, tz }
  } catch {
    const hour = now.getHours(), min = now.getMinutes()
    return { hour, min, label: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`, awake: hour >= 8 && hour < 23, tz }
  }
}

const wxCache = new Map<string, { at: number; temp: number; desc: string }>()
const WMO_DESC = (code: number) => {
  if (code === 0) return '☀ 晴'
  if (code <= 3) return '⛅ 多云'
  if (code <= 48) return '🌫 有雾'
  if (code <= 67) return '🌧 小雨'
  if (code <= 77) return '❄ 飘雪'
  if (code <= 82) return '🌦 阵雨'
  return '⛈ 雷雨'
}

/** 免费免密钥 Open-Meteo 实时天气（15 分钟缓存，失败静默返回 null） */
export async function fetchCityWeather(cityName?: string): Promise<{ temp: number; desc: string } | null> {
  const c = findCity(cityName)
  if (!c) return null
  const hit = wxCache.get(c.name)
  if (hit && Date.now() - hit.at < 15 * 60e3) return { temp: hit.temp, desc: hit.desc }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code`
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) })
    if (!r.ok) return null
    const d = await r.json()
    const temp = Math.round(Number(d?.current?.temperature_2m))
    const code = Number(d?.current?.weather_code)
    if (!Number.isFinite(temp)) return null
    const out = { temp, desc: WMO_DESC(Number.isFinite(code) ? code : 0) }
    wxCache.set(c.name, { at: Date.now(), ...out })
    return out
  } catch {
    return null
  }
}

// ---------------- 二十四节气暖笺（本地计算，每节气静默投递一次，零弹窗） ----------------
const SOLAR_TERMS: [number, number, string, string, string, string][] = [
  [1, 5, '小寒', '蜡烛', 'cream', '小寒风紧，记得添件厚衣裳，点一盏暖灯给自己。'],
  [1, 20, '大寒', '雪人', 'mist', '岁暮大寒，旧年的风雪快走完了，春天正在路上。'],
  [2, 4, '立春', '嫩芽', 'moss', '立春快乐！风里已经藏着一点青草香了。'],
  [2, 19, '雨水', '雨伞', 'sky', '雨水时节，细雨沾衣不湿，愿你的心事也能被轻轻润开。'],
  [3, 5, '惊蛰', '蝴蝶', 'peach', '惊蛰雷动，万物舒展，适合把想念折成蝴蝶放飞。'],
  [3, 20, '春分', '风筝', 'cyan', '春分昼夜平分，风正好，去放一只纸风筝吧。'],
  [4, 4, '清明', '柳树', 'moss', '清明草长莺飞，出门吹吹风，顺便把此刻记进纸庭。'],
  [4, 20, '谷雨', '茶', 'cream', '谷雨泡一盏清茶，慢慢写几行不着急寄出的话。'],
  [5, 5, '立夏', '西瓜', 'coral', '立夏到了，长日将至，愿你这个夏天轻松又明亮。'],
  [5, 21, '小满', '麦穗', 'gold', '小满未满，刚刚好——生活不必太赶，留三分余白。'],
  [6, 5, '芒种', '萤火虫', 'amber', '芒种夏夜渐长，萤火虫快出来提灯巡游了。'],
  [6, 21, '夏至', '荷花', 'pink', '夏至是一年里白昼最长的一天，够把所有思念慢慢说清。'],
  [7, 7, '小暑', '冰淇淋', 'sky', '小暑蝉鸣，记得吃点冰凉清甜的东西犒劳自己。'],
  [7, 22, '大暑', '扇子', 'cyan', '大暑炎热，在纸庭的竹溪边听一阵凉风吧。'],
  [8, 7, '立秋', '枫叶', 'warm', '立秋第一片风叶落下来，愿你收获这一季的温柔。'],
  [8, 23, '处暑', '云', 'mist', '处暑暑气渐消，抬头看看傍晚的云，像极了折纸。'],
  [9, 7, '白露', '月亮', 'lilac', '白露秋凉，夜色清透，适合早点互道一声晚安。'],
  [9, 23, '秋分', '桂花', 'gold', '秋分桂香浮暗，把这一缕甜香折进信封寄给远方。'],
  [10, 8, '寒露', '围巾', 'peach', '寒露露重，早晚添衣，愿有人惦记你的冷暖。'],
  [10, 23, '霜降', '灯笼', 'amber', '霜降叶红，点亮纸庭里的灯笼，把夜色照暖。'],
  [11, 7, '立冬', '热茶', 'warm', '立冬安康！宜煮茶、宜写信、宜早睡。'],
  [11, 22, '小雪', '雪花', 'mist', '小雪初降，如果窗外还没下雪，就在纸庭里下一场吧。'],
  [12, 7, '大雪', '松树', 'moss', '大雪压松，静谧如宣纸，适合给在意的人寄一封慢递。'],
  [12, 21, '冬至', '饺子', 'coral', '冬至福至，夜虽最长，但明天起白昼就会一天天变长了。'],
]

export function currentSolarTerm(d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate()
  let best = SOLAR_TERMS[SOLAR_TERMS.length - 1]
  for (const t of SOLAR_TERMS) {
    if (m > t[0] || (m === t[0] && day >= t[1])) best = t
  }
  return { name: best[2], phrase: best[3], paper: best[4], text: best[5], stampKey: `${d.getFullYear()}-${best[2]}` }
}

/** 每逢当前节气静默往橱柜放一封「凡几」节气暖笺（每节气只投递一次，不弹窗） */
export function ensureSolarTermNote(p: PactRec) {
  const term = currentSolarTerm()
  const key = `fanji.solar.${p.id}.${term.stampKey}`
  try {
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, '1')
  } catch { return }
  const id = 'sol_' + uid(8)
  db.notes.push({
    id,
    pact: p.id,
    from: 'peer',
    author: `凡几 · ${term.name}`,
    text: `【${term.name}暖笺】${term.text}`,
    phrase: term.phrase,
    paper: term.paper,
    cover: `${term.name} · 节气暖笺`,
    created: Date.now(),
    status: 'arrived',
    mood: 'calm',
    slowLanded: true,
  })
  save()
}
