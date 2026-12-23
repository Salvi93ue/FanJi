import { useEffect, useState } from 'react'
import { db, save, uid } from '../store'
import { authLogin, authRegister, fetchCaptcha, type AuthUser } from '../sync'
import { toast } from '../App'
import { EmailAccess } from './EmailAccess'

const isUsername = (s: string) => /^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(s) && !/^\d+$/.test(s)

export interface AuthCardProps {
  defaultTab?: 'login' | 'register'
  title?: string
  subtitle?: string
  submitLabel?: string
  allowGuest?: boolean
  guestLabel?: string
  onSuccess: (user?: AuthUser) => void | Promise<void>
}

/** 用户名注册、旧账号登录、游客试玩和邮箱找回入口。 */
export function AuthCard({
  defaultTab = 'register',
  title,
  subtitle,
  submitLabel,
  allowGuest = true,
  guestLabel = '暂不注册，先留个名字试玩',
  onSuccess,
}: AuthCardProps) {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab)
  const [account, setAccount] = useState('')
  const [nickname, setNickname] = useState(db.profile?.name || '')
  const [password, setPassword] = useState('')
  const [captcha, setCaptcha] = useState<{ id: string; svg: string } | null>(null)
  const [captchaCode, setCaptchaCode] = useState('')
  const [resetMode, setResetMode] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [guestMode, setGuestMode] = useState(false)
  const [guestName, setGuestName] = useState('')

  const loadCaptcha = async () => {
    setCaptcha(null)
    setCaptchaCode('')
    try {
      const c = await fetchCaptcha()
      setCaptcha(c)
      setCaptchaCode('')
    } catch {
      setCaptcha(null)
    }
  }

  useEffect(() => {
    void loadCaptcha()
  }, [tab])


  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const acct = account.trim()
    if (!acct) { setErr(tab === 'register' ? '请填写用户名' : '请填写原账号'); return }
    if (password.length < (tab === 'register' ? 8 : 6)) { setErr(tab === 'register' ? '密码请至少输入 8 位' : '请输入原账号密码'); return }
    if (tab === 'register') {
      if (!isUsername(acct)) { setErr('用户名需为 2~20 位中英文、数字或下划线，不能全是数字'); return }
      if (!nickname.trim()) { setErr('请填写一个纸笺昵称（会盖在你的折物上）'); return }
      if (!captcha || !captchaCode.trim()) {
        setErr('请填写图形验证码')
        return
      }
    } else if (captcha && !captchaCode.trim()) {
      setErr('请填写 4 位图形验证码')
      return
    }

    setBusy(true)
    try {
      const user = tab === 'register'
        ? await authRegister({
            username: acct,
            password,
            displayName: nickname.trim().slice(0, 16),
            captchaId: captcha!.id,
            captchaCode: captchaCode.trim(),
          })
        : await authLogin({
            account: acct,
            password,
            captchaId: captcha?.id,
            captchaCode: captchaCode.trim(),
          })
      await onSuccess(user)
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : '操作失败，请检查网络连接')
      void loadCaptcha()
    } finally {
      setBusy(false)
    }
  }

  const submitGuest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!guestName.trim()) return
    db.profile = { id: uid(12), name: guestName.trim().slice(0, 12), created: Date.now(), mode: 'guest' }
    save()
    toast(`你好，${db.profile.name}（游客模式，随时可在右上角注册名印）`)
    await onSuccess(undefined)
  }

  if (resetMode) return <div className="paper auth-card crease">
    <h3 className="title">用已绑定邮箱找回密码</h3>
    <EmailAccess mode="reset" onClose={() => { setResetMode(false); void loadCaptcha() }} onDone={() => {
      setResetMode(false); setPassword(''); setMessage('密码已重置，请用新密码登录。'); void loadCaptcha()
    }} />
  </div>

  if (guestMode) {
    return (
      <div className="paper auth-card crease">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.4rem' }}>
          <h3 className="title" style={{ margin: 0 }}>{title || '先留个名字试玩'}</h3>
          <button type="button" className="btn ghost sm" onClick={() => setGuestMode(false)}>← 返回账号登录/注册</button>
        </div>
        <p className="faint" style={{ marginTop: 0 }}>纸笺上会盖你的印，本机免登可先体验；随时可在右上角用用户名注册名印。</p>
        <form className="row" onSubmit={submitGuest}>
          <input className="input grow" value={guestName} onChange={e => setGuestName(e.target.value)} placeholder="你的名字或昵称（1~12字）" maxLength={12} />
          <button className="btn zhu" type="submit" disabled={!guestName.trim()}>进入凡几</button>
        </form>
      </div>
    )
  }

  return (
    <div className="paper auth-card crease">
      <div className="auth-head">
        <div>
          <h3 className="title" style={{ margin: 0 }}>{title || (tab === 'register' ? '注册名印 · 开启两相寄送' : '登录你的凡几名印')}</h3>
          {subtitle && <div className="faint" style={{ marginTop: '.2rem' }}>{subtitle}</div>}
        </div>
        <div className="seg" role="group" aria-label="登录或注册">
          <button type="button" disabled={busy} aria-pressed={tab === 'login'} onClick={() => { setTab('login'); setErr(''); setMessage('') }}>登录</button>
          <button type="button" disabled={busy} aria-pressed={tab === 'register'} onClick={() => { setTab('register'); setErr(''); setMessage('') }}>注册</button>
        </div>
      </div>

      <form className="auth-form" onSubmit={submit}>
        {tab === 'register' && (
          <div className="field">
            <label htmlFor="auth-nick">昵称（折物和纸笺上的印章名）</label>
            <input id="auth-nick" className="input" value={nickname} onChange={e => setNickname(e.target.value)} placeholder="如：折枝 / 阿梨" maxLength={16} />
          </div>
        )}
        <div className="field">
          <label htmlFor="auth-acct">{tab === 'register' ? '用户名' : '用户名 / 已登记邮箱 / 旧手机号'}</label>
          <input
            id="auth-acct"
            className="input"
            value={account}
            disabled={busy}
            onChange={e => setAccount(e.target.value)}
            placeholder={tab === 'register' ? '2~20 位，不能全是数字' : '请输入原账号'}
            autoComplete="username"
          />
        </div>
        <div className="field">
          <label htmlFor="auth-pwd">{tab === 'register' ? '密码（至少 8 位）' : '密码'}</label>
          <input
            id="auth-pwd"
            className="input"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="请输入密码"
            autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
          />
        </div>

        {/* 图形验证码用于登录和请求邮件 */}
        {captcha && (
          <div className="field">
            <label htmlFor="auth-cap">图形验证码（点击图片可刷新）</label>
            <div className="captcha-row">
              <input
                id="auth-cap"
                className="input grow"
                value={captchaCode}
                onChange={e => setCaptchaCode(e.target.value.slice(0, 6))}
                placeholder="输入右侧 4 位字符"
                maxLength={6}
                autoComplete="off"
              />
              <button
                type="button"
                className="captcha-img"
                onClick={() => void loadCaptcha()}
                title="看不清？点一下换一张"
                dangerouslySetInnerHTML={{ __html: captcha.svg }}
              />
            </div>
          </div>
        )}

        {tab === 'register' && !captcha && (
          <button type="button" className="btn ghost sm" disabled={busy} onClick={() => void loadCaptcha()}>重新获取图片</button>
        )}
        {message && <p role="status">{message}</p>}

        {err && <div className="err" role="alert">{err}</div>}

        <div className="row" style={{ marginTop: '.25rem', justifyContent: 'space-between', flexWrap: 'wrap', gap: '.5rem' }}>
          <button type="submit" className="btn zhu grow" disabled={busy}>
            {busy ? '正在处理…' : (submitLabel || (tab === 'register' ? '注册并进入凡几' : '登录名印'))}
          </button>
          {tab === 'login' && <button type="button" className="link-btn" disabled={busy} onClick={() => { setResetMode(true); setMessage(''); setErr('') }}>忘记密码</button>}
        </div>
      </form>

      {allowGuest && (
        <div className="auth-foot">
          <button type="button" className="link-btn faint" onClick={() => setGuestMode(true)}>{guestLabel}</button>
        </div>
      )}
    </div>
  )
}

export function AuthModal({
  defaultTab = 'login',
  onClose,
  onSuccess,
}: {
  defaultTab?: 'login' | 'register'
  onClose: () => void
  onSuccess?: (user?: AuthUser) => void
}) {
  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal auth-modal" role="dialog" aria-modal="true" aria-label="登录或注册">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <AuthCard
          defaultTab={defaultTab}
          allowGuest={false}
          onSuccess={(u) => {
            onSuccess?.(u)
            onClose()
          }}
        />
      </div>
    </div>
  )
}
