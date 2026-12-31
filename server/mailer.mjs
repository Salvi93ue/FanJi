// 凡几 v5 · 零外部依赖原生 SMTPS 邮件发送器（支持 163 / QQ / 企业邮 SSL 465 端口 + 图片附件）
import tls from 'node:tls'
import crypto from 'node:crypto'

const safeHeader = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim()
const b64Header = (s) => `=?UTF-8?B?${Buffer.from(safeHeader(s), 'utf8').toString('base64')}?=`
const wrapBase64 = (b64) => b64.replace(/.{1,76}/g, '$&\r\n')

/** 构造标准 multipart/mixed MIME 邮件（带正文 + 最多 3 张压缩截图附件） */
export function buildFeedbackMime({ from, to, subject, text, images = [], fromName = '凡几 · 用户反馈信箱' }) {
  const boundary = `----FanjiFB_${crypto.randomBytes(10).toString('hex')}`
  const lines = [
    `From: ${b64Header(fromName)} <${safeHeader(from)}>`,
    `To: <${safeHeader(to)}>`,
    `Subject: ${b64Header(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomBytes(12).toString('hex')}@fanji.local>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(String(text || ''), 'utf8').toString('base64')),
  ]

  images.slice(0, 3).forEach((dataUrl, idx) => {
    const m = String(dataUrl).match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/)
    if (!m) return
    const mime = m[1]
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
    const name = `feedback-${idx + 1}.${ext}`
    lines.push(
      `--${boundary}`,
      `Content-Type: ${mime}; name="${name}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${name}"`,
      '',
      wrapBase64(m[2]),
    )
  })

  lines.push(`--${boundary}--`, '')
  // SMTP DATA 点填充（行首单个 '.' 转为 '..'）
  return lines.join('\r\n').replace(/^\./gm, '..')
}

function smtpSendRaw({ host, port, user, pass, from, to, mime, timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host, rejectUnauthorized: true })
    sock.setTimeout(timeoutMs)
    let buf = ''
    let step = 0
    let done = false
    const finish = (err) => {
      if (done) return
      done = true
      try { sock.destroy() } catch {}
      if (err) reject(err)
      else resolve({ ok: true })
    }
    const sendCmd = (cmd) => sock.write(cmd + '\r\n')
    const queue = [
      { expect: 220, next: () => sendCmd('EHLO fanji.local') },
      { expect: 250, next: () => sendCmd('AUTH LOGIN') },
      { expect: 334, next: () => sendCmd(Buffer.from(user, 'utf8').toString('base64')) },
      { expect: 334, next: () => sendCmd(Buffer.from(pass, 'utf8').toString('base64')) },
      { expect: 235, next: () => sendCmd(`MAIL FROM:<${safeHeader(from)}>`) },
      { expect: 250, next: () => sendCmd(`RCPT TO:<${safeHeader(to)}>`) },
      { expect: 250, next: () => sendCmd('DATA') },
      { expect: 354, next: () => sock.write(mime + '\r\n.\r\n') },
      { expect: 250, next: () => { sendCmd('QUIT'); finish() } },
    ]

    sock.on('timeout', () => finish(new Error('SMTP 连接超时')))
    sock.on('error', (e) => finish(e))
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8')
      const parts = buf.split('\r\n')
      buf = parts.pop() || ''
      for (const line of parts) {
        if (!line) continue
        // 多行响应形如 "250-..."，等到 "250 ..." 再推进状态机
        if (line.length >= 4 && line[3] === '-') continue
        const code = Number(line.slice(0, 3))
        const cur = queue[step]
        if (!cur) return finish()
        if (code !== cur.expect) return finish(new Error(`SMTP ${code}: ${line}`))
        step++
        cur.next()
      }
    })
  })
}

export function createFeedbackMailer(env = process.env) {
  const cfg = () => ({
    host: String(env.FANJI_SMTP_HOST || 'smtp.163.com').trim(),
    port: Number(env.FANJI_SMTP_PORT || 465) || 465,
    user: String(env.FANJI_SMTP_USER || '').trim(),
    pass: String(env.FANJI_SMTP_PASS || '').trim(),
    to: String(env.FANJI_FEEDBACK_TO || 'salll_L@163.com').trim(),
  })

  return {
    configured() {
      const c = cfg()
      return !!(c.host && c.user && c.pass && c.to)
    },
    targetEmail() {
      return cfg().to
    },
    async sendFeedback({ id, category, content, contact, images, authorName }) {
      const c = cfg()
      if (!c.user || !c.pass) {
        return { sent: false, reason: 'smtp_not_configured' }
      }
      const catCn = category === 'bug' ? 'Bug 反馈' : category === 'suggestion' ? '建议与想法' : '其他反馈'
      const subject = `[凡几反馈 · ${catCn}] #${id}`
      const text = [
        `反馈编号：${id}`,
        `反馈分类：${catCn}`,
        `提交时间：${new Date().toLocaleString('zh-CN')}`,
        `用户昵称：${authorName || '匿名纸友'}`,
        `联系方式：${contact || '未填写'}`,
        `附带图片：${images.length} 张（已自动压缩）`,
        '',
        '——— 反馈正文 ———',
        content,
      ].join('\n')
      const mime = buildFeedbackMime({ from: c.user, to: c.to, subject, text, images })
      try {
        await smtpSendRaw({ host: c.host, port: c.port, user: c.user, pass: c.pass, from: c.user, to: c.to, mime })
        return { sent: true }
      } catch (e) {
        return { sent: false, reason: e instanceof Error ? e.message : 'smtp_error' }
      }
    },
  }
}

export function createRegistrationMailer(env = process.env, transport = smtpSendRaw) {
  const host = String(env.FANJI_SMTP_HOST || 'smtp.163.com').trim()
  const port = Number(env.FANJI_SMTP_PORT || 465)
  const user = String(env.FANJI_SMTP_USER || '').trim()
  const pass = String(env.FANJI_SMTP_PASS || '').trim()
  const configured = () => !!(host && Number.isInteger(port) && port > 0 && port <= 65535 && user && pass)
  return {
    configured,
    async sendCode(to, code, purpose) {
      if (!configured()) return false
      try {
        const action = purpose === 'bind' ? '绑定邮箱' : '重置密码'
        const mime = buildFeedbackMime({
          from: user, to, fromName: '凡几 · 名印验证', subject: `凡几${action}验证码`,
          text: `你的${action}验证码是：${code}。5 分钟内有效，请勿转发。若这不是你的操作，可忽略此邮件。`,
        })
        await transport({ host, port, user, pass, from: user, to, mime })
        return true
      } catch {
        return false
      }
    },
    async sendLetterNotice(to) {
      if (!configured()) return false
      try {
        const mime = buildFeedbackMime({
          from: user, to, fromName: '凡几 · 纸庭信使', subject: '凡几 · 你的纸庭来了一封新信',
          text: '你的凡几纸庭收到了一封新来信（为保护端到端隐私，本邮件不包含任何正文或折物内容）。请前往 https://fanji.fun 查收。',
        })
        await transport({ host, port, user, pass, from: user, to, mime })
        return true
      } catch {
        return false
      }
    },
  }
}
