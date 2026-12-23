import { useEffect, useState } from 'react'
import { fetchCaptcha, submitEmailAccess } from '../sync'

export function EmailAccess({ mode, onDone, onClose }: { mode: 'bind' | 'reset'; onDone: () => void; onClose: () => void }) {
  const bind = mode === 'bind'
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [captcha, setCaptcha] = useState<{ id: string; svg: string } | null>(null)
  const [captchaCode, setCaptchaCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadCaptcha = async () => {
    setCaptcha(null); setCaptchaCode('')
    try { setCaptcha(await fetchCaptcha()) } catch { setError('图形验证码未加载，请点击重新获取') }
  }
  useEffect(() => { void loadCaptcha() }, [])

  const request = async () => {
    if (!email.trim() || (!bind && !username.trim()) || (bind && !password) || !captcha || !captchaCode.trim()) {
      setError('请先填写账号所需信息和图形验证码'); return
    }
    setBusy(true); setError(''); setMessage('')
    try {
      const identity: Record<string, string> = bind ? { password } : { username: username.trim() }
      await submitEmailAccess(bind ? 'email-bind-code' : 'password-reset-code',
        { email: email.trim(), ...identity, captchaId: captcha.id, captchaCode: captchaCode.trim() })
      setSent(true)
      setMessage(bind ? '验证码邮件已提交发送，5 分钟内有效。' : '如果用户名和已验证邮箱匹配，会收到验证码。未绑定邮箱无法自助找回。')
    } catch (e) {
      setError(e instanceof Error ? e.message : '获取验证码失败')
      void loadCaptcha()
    } finally { setBusy(false) }
  }

  const complete = async () => {
    if (!/^\d{6}$/.test(code) || !password || (!bind && password.length < 8)) {
      setError(bind ? '请填写邮件中的 6 位验证码及当前密码' : '请填写 6 位验证码及至少 8 位的新密码'); return
    }
    setBusy(true); setError('')
    try {
      await submitEmailAccess(bind ? 'email-bind' : 'password-reset', { email: email.trim(), username: username.trim(), password, code })
      onDone()
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败') }
    finally { setBusy(false) }
  }

  return <div className="cloud-form" role="group" aria-label={bind ? '绑定邮箱' : '重置密码'}>
    {!bind && <label className="field">用户名<input className="input" value={username} disabled={busy || sent} onChange={e => setUsername(e.target.value)} autoComplete="username" /></label>}
    <label className="field">{bind ? '要绑定的邮箱' : '已验证的绑定邮箱'}<input className="input" type="email" value={email} disabled={busy || sent} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
    {(bind || sent) && <label className="field">{bind ? '当前密码' : '新密码（至少 8 位）'}<input className="input" type="password" value={password} disabled={busy} onChange={e => setPassword(e.target.value)} autoComplete={bind ? 'current-password' : 'new-password'} /></label>}
    {!sent && <div className="field">
      <label>图形验证码<input className="input" value={captchaCode} disabled={busy} maxLength={4} onChange={e => setCaptchaCode(e.target.value)} /></label>
      {captcha && <button className="captcha-img" type="button" disabled={busy} aria-label="刷新图形验证码" onClick={() => void loadCaptcha()} dangerouslySetInnerHTML={{ __html: captcha.svg }} />}
      {!captcha && <button className="btn sm" type="button" disabled={busy} onClick={() => void loadCaptcha()}>重新获取图片</button>}
    </div>}
    {sent && <label className="field">邮件验证码<input className="input" value={code} disabled={busy} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" /></label>}
    {message && <p className="hint" role="status">{message}</p>}
    {error && <p className="err" role="alert">{error}</p>}
    <div className="row">
      <button className="btn zhu sm" type="button" disabled={busy} onClick={() => void (sent ? complete() : request())}>{sent ? (bind ? '确认绑定' : '确认重置') : '获取邮件验证码'}</button>
      {sent && <button className="btn sm" type="button" disabled={busy} onClick={() => { setSent(false); setMessage(''); setCode(''); void loadCaptcha() }}>返回重填 / 重发</button>}
      <button className="btn ghost sm" type="button" disabled={busy} onClick={onClose}>取消</button>
    </div>
  </div>
}
