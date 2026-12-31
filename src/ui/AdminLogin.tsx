import { useCallback, useEffect, useState } from 'react'

type UserRow = { id: string; username: string; hasPhone: boolean; hasEmail: boolean; emailVerified: boolean; createdAt: number }
type FeedbackRow = { id: string; category: string; content: string; emailed: boolean; createdAt: number; processedAt: number | null; adminReply: string; images?: string[] }
type AdminStats = { totalUsers: number; totalFeedbacks: number; pendingFeedbacks: number; recent7dFeedbacks: number; emailedFeedbacks: number }
type PageData = { rows: UserRow[] | FeedbackRow[]; total: number; page: number; size: number }
const dateTime = (ts: number) => new Date(ts).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
const fbCategory: Record<string, string> = { suggestion: '建议', bug: '问题', other: '其他' }

function AdminData({ token, onExpire }: { token: string; onExpire: () => void }) {
  const [kind, setKind] = useState<'feedback' | 'users'>('feedback')
  const [fbFilter, setFbFilter] = useState<'all' | 'pending' | 'done'>('all')
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<PageData | null>(null)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState('')
  const [updating, setUpdating] = useState(false)
  const [replies, setReplies] = useState<Record<string, string>>({})
  const [openImgs, setOpenImgs] = useState<Record<string, boolean>>({})
  useEffect(() => {
    const controller = new AbortController()
    setData(null); setError('')
    void (async () => {
      try {
        const qs = kind === 'feedback' ? `page=${page}&status=${fbFilter}` : `page=${page}`
        const [r, sr] = await Promise.all([
          fetch(`/api/admin/${kind}?${qs}`, {
            redirect: 'error', cache: 'no-store', signal: controller.signal, headers: { authorization: `Bearer ${token}` } }),
          fetch('/api/admin/stats', {
            redirect: 'error', cache: 'no-store', signal: controller.signal, headers: { authorization: `Bearer ${token}` } }),
        ])
        if (r.status === 401 || sr.status === 401) { if (!controller.signal.aborted) onExpire(); return }
        const result = await r.json()
        if (!r.ok) throw new Error(result.error || '读取失败')
        if (sr.ok) { const st = await sr.json(); if (!controller.signal.aborted) setStats(st) }
        if (!controller.signal.aborted) setData(result)
      } catch (e) {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '读取失败')
      }
    })()
    return () => controller.abort()
  }, [token, kind, fbFilter, page, version, onExpire])

  const updateStatus = async (row: FeedbackRow) => {
    setUpdating(true); setError('')
    const nextProcessed = !row.processedAt
    const reply = nextProcessed ? (replies[row.id] ?? row.adminReply ?? '').trim().slice(0, 300) : ''
    try {
      const body = nextProcessed ? { processed: true, reply } : { processed: false }
      const r = await fetch(`/api/admin/feedback/${encodeURIComponent(row.id)}/status`, { method: 'PATCH', redirect: 'error',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (r.status === 401) { onExpire(); return }
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '更新失败')
      if (nextProcessed) setReplies(prev => { const next = { ...prev }; delete next[row.id]; return next })
      setData(null); setVersion(v => v + 1)
    } catch (e) { setError(e instanceof Error ? e.message : '更新失败') }
    finally { setUpdating(false) }
  }

  const maxPage = Math.max(1, Math.ceil((data?.total || 0) / (data?.size || 20)))
  const changePage = (next: number) => { setData(null); setPage(next) }
  const changeKind = (next: 'feedback' | 'users') => { if (kind !== next) { setData(null); setPage(1); setKind(next) } }
  return <div className="paper auth-card">
    {stats && (
      <div className="row" style={{ gap: '.6rem', flexWrap: 'wrap', marginBottom: '.65rem', paddingBottom: '.55rem', borderBottom: '1px solid var(--line)' }}>
        <span className="tag">账号总数：{stats.totalUsers}</span>
        <span className="tag">反馈总数：{stats.totalFeedbacks}</span>
        <span className="tag">待处理：{stats.pendingFeedbacks}</span>
        <span className="tag">近 7 天新增：{stats.recent7dFeedbacks}</span>
      </div>
    )}
    <div className="row" aria-label="管理列表" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '.4rem' }}>
      <div className="row">
        <button type="button" className="btn" disabled={updating} aria-pressed={kind === 'feedback'} onClick={() => changeKind('feedback')}>用户反馈</button>
        <button type="button" className="btn" disabled={updating} aria-pressed={kind === 'users'} onClick={() => changeKind('users')}>账号概况</button>
      </div>
      {kind === 'feedback' && (
        <div className="seg" role="group" aria-label="按处理状态筛选">
          {([['all', '全部'], ['pending', '待处理'], ['done', '已处理']] as const).map(([k, label]) => (
            <button key={k} type="button" disabled={updating} aria-pressed={fbFilter === k} onClick={() => { if (fbFilter !== k) { setData(null); setPage(1); setFbFilter(k) } }}>{label}</button>
          ))}
        </div>
      )}
    </div>
    <p className="hint">反馈正文可能包含用户自行填写的个人信息，请勿外传。时间使用北京时间。</p>
    {error && <p className="err" role="alert">{error}</p>}
    {!data && !error && <p role="status">正在加载…</p>}
    {data && data.rows.length === 0 && <p>本页没有记录。</p>}
    {data && kind === 'feedback' && (data.rows as FeedbackRow[]).map(row => <article key={row.id} style={{ borderTop: '1px solid var(--line)', padding: '.7rem 0' }}>
      <strong>{fbCategory[row.category] || '反馈'} · {row.id}</strong>
      <p className="hint">{dateTime(row.createdAt)} · {row.emailed ? 'SMTP 已接收' : '未标记已发送'} · {row.processedAt ? `已处理 ${dateTime(row.processedAt)}` : '待处理'}</p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{row.content}</p>
      {row.images && row.images.length > 0 && (
        <div style={{ marginBottom: '.5rem' }}>
          <button type="button" className="btn ghost sm" onClick={() => setOpenImgs(prev => ({ ...prev, [row.id]: !prev[row.id] }))}>
            {openImgs[row.id] ? '收起附图' : `查看附图（${row.images.length} 张）`}
          </button>
          {openImgs[row.id] && (
            <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap', marginTop: '.45rem' }}>
              {row.images.map((src, i) => (
                <a key={i} href={src} target="_blank" rel="noopener noreferrer">
                  <img src={src} alt={`反馈附图 ${i + 1}`} style={{ maxWidth: 220, maxHeight: 160, borderRadius: 6, border: '1px solid var(--line)' }} />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
      {row.processedAt && row.adminReply && (
        <p className="hint" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>处理回复：{row.adminReply}</p>
      )}
      {!row.processedAt && (
        <div className="field" style={{ marginBottom: '.45rem' }}>
          <input
            className="input"
            maxLength={300}
            disabled={updating}
            value={replies[row.id] ?? ''}
            onChange={e => setReplies(prev => ({ ...prev, [row.id]: e.target.value }))}
            placeholder="处理回复（选填，最多 300 字；登录用户可在站内「我的反馈」看到）"
          />
        </div>
      )}
      <button type="button" className="btn sm" disabled={updating} onClick={() => void updateStatus(row)}>{row.processedAt ? '改回待处理' : '标记已处理'}</button>
    </article>)}
    {data && kind === 'users' && (data.rows as UserRow[]).map(row => <article key={row.id} style={{ borderTop: '1px solid var(--line)', padding: '.7rem 0' }}>
      <strong>{row.username}</strong> <span className="faint">{row.id}</span>
      <div className="hint">{dateTime(row.createdAt)} · {row.hasPhone ? '有旧手机号记录' : '无手机号记录'} · {row.emailVerified ? '邮箱已验证' : row.hasEmail ? '邮箱未验证' : '未绑定邮箱'}</div>
    </article>)}
    {data && <div className="row">
      <button className="btn sm" type="button" disabled={updating || page <= 1} onClick={() => changePage(page - 1)}>上一页</button>
      <span>第 {page} / {maxPage} 页，共 {data.total} 条</span>
      <button className="btn sm" type="button" disabled={updating || page >= maxPage} onClick={() => changePage(page + 1)}>下一页</button>
    </div>}
    {error && !data && <button type="button" className="btn sm" onClick={() => setVersion(v => v + 1)}>重试</button>}
  </div>
}

export function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaCode, setCaptchaCode] = useState('')
  const [captcha, setCaptcha] = useState<{ id: string; svg: string } | null>(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // 管理员凭据只发往当前站点，不跟随普通用户设置中的信使地址。
  const endpoint = '/api/auth/admin-session'
  const reloadCaptcha = useCallback(async () => {
    setCaptcha(null); setCaptchaCode('')
    try {
      const r = await fetch('/api/auth/captcha', { cache: 'no-store', redirect: 'error' })
      const result = await r.json()
      if (!r.ok || !result.id || !result.svg) throw new Error('captcha unavailable')
      setCaptcha(result)
    } catch { setError('图形验证码加载失败，请重试') }
  }, [])
  useEffect(() => { void reloadCaptcha() }, [reloadCaptcha])
  const expire = useCallback(() => { setToken(''); setError('会话已过期，请重新登录'); void reloadCaptcha() }, [reloadCaptcha])

  const login = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!captcha || !captchaCode.trim()) { setError('请填写图形验证码'); return }
    setBusy(true); setError('')
    try {
      const r = await fetch(endpoint, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, captchaId: captcha.id, captchaCode }) })
      const result = await r.json().catch(() => ({}))
      if (!r.ok || typeof result.token !== 'string') throw new Error(result.error || '管理员登录失败')
      setToken(result.token); setPassword(''); setEmail('')
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : '管理员登录失败')
      void reloadCaptcha()
    } finally { setBusy(false) }
  }

  const logout = async () => {
    setBusy(true); setError('')
    try {
      const r = await fetch(endpoint, { method: 'DELETE', redirect: 'error', headers: { authorization: `Bearer ${token}` } })
      if (!r.ok && r.status !== 401) throw new Error('暂时无法退出，请重试')
      setToken(''); void reloadCaptcha()
    } catch (ex) { setError(ex instanceof Error ? ex.message : '暂时无法退出，请重试') }
    finally { setBusy(false) }
  }

  return <main className="page" style={{ maxWidth: token ? 860 : 460, paddingTop: '3rem' }}>
    <h1>{token ? '凡几管理台' : '凡几管理员登录'}</h1>
    {token ? <>
      <button type="button" className="btn sm" style={{ marginBottom: '.7rem' }} disabled={busy} onClick={() => void logout()}>退出管理员会话</button>
      <AdminData token={token} onExpire={expire} />
    </> : <form className="paper auth-card auth-form" onSubmit={login}>
      <label className="field">已验证的管理员邮箱<input className="input" type="email" autoComplete="username" required disabled={busy} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="field">账号密码<input className="input" type="password" autoComplete="current-password" required disabled={busy} value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label className="field">图形验证码<input className="input" required disabled={busy} value={captchaCode} maxLength={4} onChange={e => setCaptchaCode(e.target.value)} /></label>
      {captcha ? <button type="button" className="captcha-img" disabled={busy} aria-label="刷新图形验证码" onClick={() => void reloadCaptcha()} dangerouslySetInnerHTML={{ __html: captcha.svg }} /> :
        <button type="button" className="btn" disabled={busy} onClick={() => void reloadCaptcha()}>重新获取图片</button>}
      <button type="submit" className="btn zhu" disabled={busy}>登录</button>
    </form>}
    {error && <p role="alert" className="err">{error}</p>}
  </main>
}
