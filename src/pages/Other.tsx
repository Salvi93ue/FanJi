import { useEffect, useMemo, useState } from 'react'
import { db } from '../store'
import { fetchBox, claimBox, acceptBox, joinPact } from '../sync'
import { FoldCanvas } from '../ui/FoldCanvas'
import { GardenView, capSandbox } from '../ui/GardenView'
import { AuthCard } from '../ui/AuthModal'
import { World } from '../engine/world'
import { go, toast } from '../App'

/** 迎新认证门：用用户名注册或原账号登录后收匣/结约 */
function AuthGate({
  children,
  hint,
  subtitle,
  actionLabel,
  onReady,
}: {
  children: React.ReactNode
  hint: string
  subtitle: string
  actionLabel: string
  onReady?: () => void | Promise<void>
}) {
  if (db.profile) return <>{children}</>
  return (
    <div style={{ maxWidth: 480, margin: '1rem auto' }}>
      <AuthCard
        defaultTab="register"
        title={hint}
        subtitle={subtitle}
        submitLabel={actionLabel}
        allowGuest
        guestLabel="暂不注册账号，先留个名字收下 →"
        onSuccess={async () => {
          if (onReady) await onReady()
        }}
      />
    </div>
  )
}

export function Join({ id, k, peer, seed, sceneId }: { id: string; k: string; peer: string; seed: number; sceneId?: string }) {
  const [, f] = useState(0)
  const peerName = decodeURIComponent(peer)
  const acceptJoin = async () => {
    const p = await joinPact(id, k, peerName, seed, sceneId)
    toast(`已与 ${peerName} 结成纸约，随时可以互寄折物啦`)
    go(`/p/${p.id}/write`)
    f(1)
  }
  return (
    <div className="page">
      <div className="center" style={{ textAlign: 'center' }}><FoldCanvas phrase="千纸鹤" mode="fold" style={{ width: 200, height: 200 }} />
        <div className="title" style={{ fontSize: '1.4rem' }}>{peerName} 想和你结一个纸约</div>
        <p className="muted">你们各有一只橱柜，共用一座纸庭。</p></div>
      <AuthGate
        hint={`注册 / 登录，接住 ${peerName} 的纸约`}
        subtitle="新朋友可用用户名注册，已有账号可直接登录，随后就能接受纸约、互寄纸匣与纸飞机。"
        actionLabel="注册并接受纸约"
        onReady={acceptJoin}
      >
        <div className="center"><button className="btn zhu" onClick={() => void acceptJoin()}>接受纸约</button></div>
      </AuthGate>
    </div>
  )
}

export function Receive({ secret, refStr }: { secret: string; refStr: string }) {
  const [enc, setEnc] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [code, setCode] = useState('')
  const [data, setData] = useState<Awaited<ReturnType<typeof claimBox>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [, f] = useState(0)
  useEffect(() => { fetchBox(refStr).then(setEnc).catch(e => setErr(e.message)) }, [refStr])
  const tryCode = async () => {
    if (!enc || code.length !== 6) return
    setBusy(true); setErr('')
    try { setData(await claimBox(enc, secret, code)) } catch { setErr('口令不对。再看看对方发给你的 6 位数字。') }
    setBusy(false)
  }
  const doAccept = async () => {
    if (!data) return
    try {
      const p = await acceptBox(data)
      toast(`已收进你的橱柜，并与 ${data.pact.from} 自动结成纸约！`)
      go(`/p/${p.id}/cabinet`)
      f(1)
    } catch (e: any) {
      setErr(e.message || '收件失败')
    }
  }
  return (
    <div className="page" style={{ maxWidth: 640 }}>
      {!data ? (
        <div className="paper" style={{ padding: '1.6rem', textAlign: 'center' }}>
          <FoldCanvas phrase="礼物" mode="loop" style={{ width: 180, height: 180 }} />
          <h3 className="title">有人给你封了一个纸匣</h3>
          {!enc && !err && <p className="muted"><span className="spin">✦</span> 正在取……</p>}
          {enc && (
            <form onSubmit={e => { e.preventDefault(); tryCode() }}>
              <p className="muted">输入 TA 给你的 6 位取件口令</p>
              <input className="input code" style={{ textAlign: 'center', maxWidth: 260 }} inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
              <div style={{ marginTop: '1rem' }}><button className="btn zhu" disabled={code.length !== 6 || busy}>{busy ? '解开中…' : '解开红绳'}</button></div>
            </form>
          )}
          {err && <p style={{ color: 'var(--zhu)' }}>{err}</p>}
        </div>
      ) : (
        <div className="paper" style={{ padding: '1.4rem' }}>
          <h3 className="title">{data.pact.from} 给你折了 {data.box.notes.length} 只</h3>
          <div className="shelf" style={{ margin: '.8rem 0' }}>{data.box.notes.map(n => {
            const locked = !!(n.unlockAt && n.unlockAt > Date.now())
            return (
              <div key={n.id} className={'paper item' + (locked ? ' in-transit' : '')}>
                <FoldCanvas phrase={locked ? '信封' : n.phrase} paper={locked ? 'plain' : n.paper} mode="fold" />
                <div className="nm">{locked ? '慢递信封' : n.phrase}</div>
                <div className="cover">{n.cover || (locked ? '🕊️ 到点解封' : '')}</div>
              </div>
            )
          })}</div>
          <AuthGate
            hint={`注册 / 登录，收下 ${data.pact.from} 的这一匣`}
            subtitle="从未玩过也没关系！用用户名注册后，就能把来信收进橱柜，并与对方结成纸约。"
            actionLabel="注册登录并收进橱柜"
            onReady={doAccept}
          >
            <div className="row" style={{ justifyContent: 'center' }}><button className="btn zhu" onClick={() => void doAccept()}>收进我的橱柜</button></div>
          </AuthGate>
          {err && <p style={{ color: 'var(--zhu)' }}>{err}</p>}
        </div>
      )}
    </div>
  )
}

import { aiCraftOrigami, getAiConfig, loadAiGallery, removeAiGalleryItem, type AiGalleryItem } from '../ai'
import { compose as createConcept } from '../engine/compose'

const IDEAS = ['乌云', '小狗', '雨伞', '奶茶', '锦鲤', '咖啡', '火锅', '熊猫', '纸箱', '孔明灯', '冰糖葫芦', '种子', '蜜蜂', '小熊', '蜂蜜', '鸡蛋', '蜡烛', '蛋糕', '烟花', '风筝', '雪人', '冰淇淋', '会飞的鲸鱼', '月亮船', '生气的雷雨云', '难过的小猫', '彩虹糖', '火凤凰', '闹钟', '吉他', '火箭', '独角兽']
export function Play() {
  const w = useMemo(() => {
    const raw = localStorage.getItem('fanji.play')
    try { if (raw) return World.restore(JSON.parse(raw)) } catch {}
    const w = World.fresh(77); w.gentle = false
    return w
  }, [])
  const [craftWord, setCraftWord] = useState('')
  const [crafting, setCrafting] = useState(false)
  const [craftTip, setCraftTip] = useState('')
  const [gallery, setGallery] = useState<AiGalleryItem[]>(() => loadAiGallery())
  const save = () => localStorage.setItem('fanji.play', JSON.stringify(w.serialize()))
  useEffect(() => { const t = setInterval(save, 5000); return () => { clearInterval(t); save() } }, [])
  const spawnConcept = (c: ReturnType<typeof createConcept>) => {
    const e = w.spawn(c, 200 + Math.random() * 2000, undefined, { fold: 0 })
    e.note = { id: 'sb:' + e.id, author: c.look.customPolys ? '✦灵思' : '试', mine: true }
    capSandbox(w)
    e.falling = e.c.move !== 'float' && e.c.move !== 'fly'
    if (e.falling) e.y = 60
  }
  const add = (p: string) => spawnConcept(createConcept(p))
  const doCraft = async (e: React.FormEvent) => {
    e.preventDefault()
    const word = craftWord.trim()
    if (!word || crafting) return
    if (!getAiConfig().enabled) {
      setCraftTip('请先点右上角「⚙ 设置 → 灵思 AI」填入 API 网站与密钥并启用。')
      return
    }
    setCrafting(true); setCraftTip('正在让大模型设计专属多边形折面…')
    const r = await aiCraftOrigami(word)
    setCrafting(false)
    if (r.fromAi) {
      spawnConcept(r.concept)
      setGallery(loadAiGallery())
      setCraftWord('')
      setCraftTip(`✦ 已折出专属新造型「${r.concept.name}」${r.reason ? `：${r.reason}` : ''}（已收录下方 AI 造物图鉴）`)
      toast(`✦ 灵思造出新折纸：${r.concept.name}`)
    } else {
      spawnConcept(r.concept)
      setCraftTip(r.error || '未能生成自定义折面，已用本地纸性引擎折出。')
    }
  }
  return (
    <div className="page" style={{ maxWidth: 1400, paddingTop: 0 }}>
      <div className="row" style={{ marginBottom: '.5rem', flexWrap: 'wrap', gap: '.4rem' }}>
        <div className="title">试纸台</div><span className="faint">写任何一个词都能折出来（词典没有的字按部首推断）。拖着一只放到另一只身上，就能撮合它们。</span>
        <button className="btn sm ghost" style={{ marginLeft: 'auto' }} onClick={() => { if (confirm('清空试纸台？')) { localStorage.removeItem('fanji.play'); location.reload() } }}>清场</button>
      </div>
      <form className="row" onSubmit={doCraft} style={{ marginBottom: '.5rem', gap: '.45rem', flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ flex: '1 1 240px', maxWidth: 360 }}
          value={craftWord}
          maxLength={18}
          disabled={crafting}
          onChange={e => setCraftWord(e.target.value)}
          placeholder="✦ AI 造纸工坊：如「戴草帽的卡皮巴拉」「发光赛博纸灯」"
        />
        <button type="submit" className="btn zhu sm" disabled={crafting || !craftWord.trim()}>
          {crafting ? '正在构思折面…' : '✦ 灵思造新折'}
        </button>
        {craftTip && <span className="faint" style={{ fontSize: '.84rem' }}>{craftTip}</span>}
      </form>
      <div className="row" style={{ marginBottom: '.5rem', gap: '.3rem', flexWrap: 'wrap' }}>{IDEAS.map(i => <button key={i} className="tag" style={{ cursor: 'pointer', border: 0 }} onClick={() => add(i)}>＋{i}</button>)}</div>
      <GardenView world={w} mode="sandbox" full onSave={save} />
      {gallery.length > 0 && (
        <section className="paper crease" style={{ marginTop: '.9rem', padding: '.8rem 1rem' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.45rem' }}>
            <b>✦ 我的 AI 造物图鉴（{gallery.length}）</b>
            <span className="faint" style={{ fontSize: '.8rem' }}>点击任意折物可再次投入试纸台</span>
          </div>
          <div className="row" style={{ gap: '.6rem', flexWrap: 'wrap' }}>
            {gallery.map(item => (
              <div key={item.word} className="paper" style={{ padding: '.45rem .6rem', display: 'flex', alignItems: 'center', gap: '.45rem' }}>
                <button type="button" className="link-btn" onClick={() => spawnConcept(item.concept)} title={item.reason || '放进试纸台'}>
                  <FoldCanvas concept={item.concept} mode="loop" style={{ width: 54, height: 54 }} />
                </button>
                <div>
                  <div style={{ fontSize: '.88rem', fontWeight: 600 }}>{item.concept.name}</div>
                  {item.reason && <div className="faint" style={{ fontSize: '.74rem', maxWidth: 140 }}>{item.reason}</div>}
                </div>
                <button type="button" className="btn ghost sm" aria-label="删除" onClick={() => { removeAiGalleryItem(item.word); setGallery(loadAiGallery()) }}>×</button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
