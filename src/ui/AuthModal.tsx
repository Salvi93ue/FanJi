import { useEffect, useState } from 'react'
import { db, save, uid } from '../store'
import { authLogin, authRegister, fetchCaptcha, sendVerifyCode, type AuthUser } from '../sync'
import { toast } from '../App'

const isPhoneOrEmail = (s: string) => /^1[3-9]\d{9}$/.test(s.trim()) || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim())

export interface AuthCardProps {
  defaultTab?: 'login' | 'register'
  title?: string
  subtitle?: string
  submitLabel?: string
  allowGuest?: boolean
  guestLabel?: string
  onSuccess: (user?: AuthUser) => void | Promise<void>
}

/** 统一登录 / 注册名印卡片（支持手机号/邮箱/账号 + 密码 + 昵称 + 图形/动态验证码） */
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
  const [verifyCode, setVerifyCode] = useState('')
  const [demoTip, setDemoTip] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [guestMode, setGuestMode] = useState(false)
  const [guestName, setGuestName] = useState('')

  const contactMode = isPhoneOrEmail(account)

  const loadCaptcha = async () => {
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

  useEffect(() => {
    if (cooldown <= 0) return
    const t = window.setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const requestCode = async () => {
    setErr('')
    if (!contactMode) {
      setErr('请先填写 11 位手机号或有效邮箱地址，再获取验证码')
      return
    }
    if (captcha && !captchaCode.trim()) {
      setErr('请先填写右侧 4 位图形验证码')
      return
    }
    setBusy(true)
    try {
      const res = await sendVerifyCode({
        target: account.trim(),
        captchaId: captcha?.id,
        captchaCode: captchaCode.trim(),
      })
      setCooldown(45)
      if (res.demoCode) {
        setDemoTip(`演示模式验证码已派发：${res.demoCode}（已为你自动填入，接入邮件/短信通道后真实下发）`)
        setVerifyCode(res.demoCode)
      } else {
        setDemoTip(`验证码已发送至 ${account.trim()}，5 分钟内有效`)
      }
      void loadCaptcha()
    } catch (e) {
      setErr(e instanceof Error ? e.message : '发送验证码失败')
      void loadCaptcha()
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const acct = account.trim()
    if (!acct) { setErr('请填写手机号、邮箱或账号名'); return }
    if (password.length < 6) { setErr('密码请至少输入 6 位'); return }
    if (tab === 'register') {
      if (!nickname.trim()) { setErr('请填写一个纸笺昵称（会盖在你的折物上）'); return }
      if (contactMode && !verifyCode.trim()) {
        setErr('请先点「获取验证码」并填写 6 位动态验证码')
        return
      }
      if (!contactMode && captcha && !captchaCode.trim()) {
        setErr('请填写 4 位图形验证码')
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
            account: acct,
            password,
            displayName: nickname.trim().slice(0, 16),
            verifyCode: contactMode ? verifyCode.trim() : undefined,
            captchaId: !contactMode ? captcha?.id : undefined,
            captchaCode: !contactMode ? captchaCode.trim() : undefined,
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

  if (guestMode) {
    return (
      <div className="paper auth-card crease">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.4rem' }}>
          <h3 className="title" style={{ margin: 0 }}>{title || '先留个名字试玩'}</h3>
          <button type="button" className="btn ghost sm" onClick={() => setGuestMode(false)}>← 返回账号登录/注册</button>
        </div>
        <p className="faint" style={{ marginTop: 0 }}>纸笺上会盖你的印，本机免登可先体验；随时可在右上角注册手机/邮箱名印开启跨端同步。</p>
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
          <button type="button" aria-pressed={tab === 'login'} onClick={() => { setTab('login'); setErr(''); setDemoTip('') }}>登录</button>
          <button type="button" aria-pressed={tab === 'register'} onClick={() => { setTab('register'); setErr(''); setDemoTip('') }}>注册</button>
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
          <label htmlFor="auth-acct">手机号 / 邮箱（也兼容用户名）</label>
          <input
            id="auth-acct"
            className="input"
            value={account}
            onChange={e => { setAccount(e.target.value); setDemoTip('') }}
            placeholder="请输入 11 位手机号或邮箱地址"
            autoComplete="username"
          />
        </div>
        <div className="field">
          <label htmlFor="auth-pwd">密码（至少 6 位）</label>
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

        {/* 宣纸印章风图形验证码（登录 / 用户名注册 / 获取动态验证码前校验） */}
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

        {/* 手机号或邮箱注册：6 位动态验证码 */}
        {tab === 'register' && contactMode && (
          <div className="field">
            <label htmlFor="auth-vcode">手机 / 邮箱动态验证码</label>
            <div className="row" style={{ gap: '.45rem' }}>
              <input
                id="auth-vcode"
                className="input grow"
                inputMode="numeric"
                value={verifyCode}
                onChange={e => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 位数字验证码"
                maxLength={6}
              />
              <button
                type="button"
                className="btn dai sm"
                disabled={busy || cooldown > 0}
                onClick={() => void requestCode()}
              >
                {cooldown > 0 ? `${cooldown}s 后重发` : '获取验证码'}
              </button>
            </div>
            {demoTip && <div className="auth-demo-tip">{demoTip}</div>}
          </div>
        )}

        {err && <div className="err" role="alert">{err}</div>}

        <div className="row" style={{ marginTop: '.25rem', justifyContent: 'space-between', flexWrap: 'wrap', gap: '.5rem' }}>
          <button type="submit" className="btn zhu grow" disabled={busy}>
            {busy ? '正在处理…' : (submitLabel || (tab === 'register' ? '注册并进入凡几' : '登录名印'))}
          </button>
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
