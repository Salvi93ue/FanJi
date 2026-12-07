import { useEffect, useMemo, useState } from 'react'
import { db } from '../store'
import { fetchBox, claimBox, acceptBox, joinPact } from '../sync'
import { FoldCanvas } from '../ui/FoldCanvas'
import { GardenView, capSandbox } from '../ui/GardenView'
import { AuthCard } from '../ui/AuthModal'
import { World } from '../engine/world'
import { go, toast } from '../App'

/** 迎新认证门：收到纸匣或纸约链接的新朋友，可直接通过手机/邮箱注册或登录并自动完成收匣/结约 */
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
        subtitle="新朋友用手机或邮箱注册登录后，会自动与对方结成纸约，以后随时可以互寄纸匣与纸飞机。"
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
            subtitle="从未玩过也没关系！用手机或邮箱注册登录后，会自动收进你的橱柜并与对方结成纸约，从此可以随时互寄。"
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

const IDEAS = ['乌云', '小狗', '雨伞', '奶茶', '锦鲤', '咖啡', '火锅', '熊猫', '纸箱', '孔明灯', '冰糖葫芦', '种子', '蜜蜂', '小熊', '蜂蜜', '鸡蛋', '蜡烛', '蛋糕', '烟花', '风筝', '雪人', '冰淇淋', '会飞的鲸鱼', '月亮船', '生气的雷雨云', '难过的小猫', '彩虹糖', '火凤凰', '闹钟', '吉他', '火箭', '独角兽']
export function Play() {
  const w = useMemo(() => {
    const raw = localStorage.getItem('fanji.play')
    try { if (raw) return World.restore(JSON.parse(raw)) } catch {}
    const w = World.fresh(77); w.gentle = false
    return w
  }, [])
  const save = () => localStorage.setItem('fanji.play', JSON.stringify(w.serialize()))
  useEffect(() => { const t = setInterval(save, 5000); return () => { clearInterval(t); save() } }, [])
  const add = (p: string) => { const e = w.spawn(createConcept(p), 200 + Math.random() * 2000, undefined, { fold: 0 }); e.note = { id: 'sb:' + e.id, author: '试', mine: true }; capSandbox(w); e.falling = e.c.move !== 'float' && e.c.move !== 'fly'; if (e.falling) e.y = 60 }
  return (
    <div className="page" style={{ maxWidth: 1400, paddingTop: 0 }}>
      <div className="row" style={{ marginBottom: '.5rem' }}>
        <div className="title">试纸台</div><span className="faint">写任何一个词都能折出来（词典没有的字按部首推断）。拖着一只放到另一只身上，就能撮合它们。</span>
        <button className="btn sm ghost" style={{ marginLeft: 'auto' }} onClick={() => { if (confirm('清空试纸台？')) { localStorage.removeItem('fanji.play'); location.reload() } }}>清场</button>
      </div>
      <div className="row" style={{ marginBottom: '.5rem', gap: '.3rem' }}>{IDEAS.map(i => <button key={i} className="tag" style={{ cursor: 'pointer', border: 0 }} onClick={() => add(i)}>＋{i}</button>)}</div>
      <GardenView world={w} mode="sandbox" full onSave={save} />
    </div>
  )
}
import { compose as createConcept } from '../engine/compose'
