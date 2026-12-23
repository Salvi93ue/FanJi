import { useEffect, useRef, useState } from 'react'
import { db, getAuthToken } from '../store'
import { fetchMyFeedbacks, submitFeedback, type MyFeedbackItem } from '../sync'
import { AUTHOR_EMAIL } from './Help'
import { toast } from '../App'

type Category = 'suggestion' | 'bug' | 'other'
interface CompressedImg { dataUrl: string; kb: number; name: string }
const CAT_LABEL: Record<string, string> = { suggestion: '建议与想法', bug: 'Bug 反馈', other: '其他' }
const fmtTime = (ts: number) => new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

const MAX_IMAGES = 3
const MAX_EDGE = 1280
const MAX_DATAURL_LEN = 240_000 // ~180 KB 原始字节，确保数据库和邮件附件极其轻盈

/** 前端 Canvas 自动压缩：长边缩至 ≤1280px，优先转 WebP/JPEG 并自适应降质到 ≤180KB */
async function compressImageFile(file: File): Promise<CompressedImg> {
  if (!file.type.startsWith('image/')) throw new Error('请选择图片文件（PNG / JPG / WebP）')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片读取失败'))
      el.src = url
    })
    let w = img.naturalWidth || img.width
    let h = img.naturalHeight || img.height
    if (!w || !h) throw new Error('无效图片尺寸')
    const scale = Math.min(1, MAX_EDGE / Math.max(w, h))
    w = Math.max(1, Math.round(w * scale))
    h = Math.max(1, Math.round(h * scale))

    const cv = document.createElement('canvas')
    const ctx = cv.getContext('2d')
    if (!ctx) throw new Error('浏览器不支持图片压缩')

    const tryEncode = (width: number, height: number, mime: 'image/webp' | 'image/jpeg', q: number) => {
      cv.width = width
      cv.height = height
      ctx.fillStyle = '#fbf7ee'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      return cv.toDataURL(mime, q)
    }

    // 探测是否支持 WebP 编码，否则回退 JPEG
    const testWebp = tryEncode(16, 16, 'image/webp', 0.7)
    const mime: 'image/webp' | 'image/jpeg' = testWebp.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'

    let dataUrl = ''
    for (const [ratio, q] of [[1, 0.78], [1, 0.62], [0.8, 0.56], [0.65, 0.48], [0.5, 0.42]] as [number, number][]) {
      dataUrl = tryEncode(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)), mime, q)
      if (dataUrl.length <= MAX_DATAURL_LEN) break
    }
    if (dataUrl.length > MAX_DATAURL_LEN) {
      throw new Error('这张图片内容过于复杂，压缩后仍偏大，请换一张截图')
    }
    const kb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024))
    return { dataUrl, kb, name: file.name.slice(0, 24) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function FeedbackModal({
  onClose,
  initialTab = 'submit',
  onViewedMine,
}: {
  onClose: () => void
  initialTab?: 'submit' | 'mine'
  onViewedMine?: (latestProcessedAt: number) => void
}) {
  const signedIn = !!getAuthToken() && db.profile?.mode === 'account'
  const [tab, setTab] = useState<'submit' | 'mine'>(initialTab === 'mine' && signedIn ? 'mine' : 'submit')
  const [category, setCategory] = useState<Category>('suggestion')
  const [content, setContent] = useState('')
  const [contact, setContact] = useState('')
  const [images, setImages] = useState<CompressedImg[]>([])
  const [compressing, setCompressing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [doneMsg, setDoneMsg] = useState('')
  const [mine, setMine] = useState<MyFeedbackItem[] | null>(null)
  const [mineErr, setMineErr] = useState('')
  const [mineLoading, setMineLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const loadMine = async () => {
    if (!signedIn) return
    setMineLoading(true)
    setMineErr('')
    try {
      const items = await fetchMyFeedbacks()
      setMine(items)
      const latest = items.reduce((max, item) => Math.max(max, item.processedAt || 0), 0)
      onViewedMine?.(latest)
    } catch (ex) {
      setMineErr(ex instanceof Error ? ex.message : '暂时无法读取反馈记录')
    } finally {
      setMineLoading(false)
    }
  }

  useEffect(() => {
    if (tab === 'mine' && signedIn) void loadMine()
  }, [tab, signedIn])

  const onPickFiles = async (list: FileList | null) => {
    if (!list || !list.length) return
    setErr('')
    const remain = MAX_IMAGES - images.length
    if (remain <= 0) { setErr(`最多上传 ${MAX_IMAGES} 张图片`); return }
    const picked = Array.from(list).slice(0, remain)
    setCompressing(true)
    const added: CompressedImg[] = []
    try {
      for (const f of picked) {
        added.push(await compressImageFile(f))
      }
      setImages(prev => [...prev, ...added].slice(0, MAX_IMAGES))
    } catch (e) {
      setErr(e instanceof Error ? e.message : '图片压缩失败')
    } finally {
      setCompressing(false)
    }
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    if (content.trim().length < 4) { setErr('请至少写 4 个字的建议或问题描述'); return }
    setBusy(true)
    try {
      const res = await submitFeedback({
        category,
        content: content.trim(),
        contact: contact.trim() || undefined,
        authorName: db.profile?.name || undefined,
        images: images.map(x => x.dataUrl),
      })
      setDoneMsg(res.message)
      toast('感谢反馈！已经稳妥收下')
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : '提交失败，请检查网络连接')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal fb-modal" role="dialog" aria-modal="true" aria-labelledby="fb-title">
        <button className="x" onClick={onClose} aria-label="关闭反馈">×</button>
        <h3 id="fb-title" style={{ marginBottom: '.35rem' }}>欢迎建议与 Bug 反馈</h3>
        <div className="seg" role="tablist" aria-label="反馈页签" style={{ marginBottom: '.65rem' }}>
          <button type="button" role="tab" aria-selected={tab === 'submit'} aria-pressed={tab === 'submit'} onClick={() => setTab('submit')}>写新反馈</button>
          <button type="button" role="tab" aria-selected={tab === 'mine'} aria-pressed={tab === 'mine'} onClick={() => setTab('mine')}>我的反馈</button>
        </div>

        {tab === 'mine' ? (
          <div className="fb-mine">
            {!signedIn ? (
              <div className="fb-empty faint">
                当前为游客模式。登录名印账号后提交的反馈，会在这里显示处理进度与作者回复。
              </div>
            ) : mineLoading && !mine ? (
              <div className="fb-empty faint" role="status">正在读取反馈进度…</div>
            ) : mineErr ? (
              <div className="fb-empty">
                <div className="err" role="alert">{mineErr}</div>
                <button type="button" className="btn sm" style={{ marginTop: '.5rem' }} onClick={() => void loadMine()}>重试</button>
              </div>
            ) : !mine || mine.length === 0 ? (
              <div className="fb-empty faint">
                你还没有在这个账号下提交过反馈。点「写新反馈」即可投递，处理完成后会在这里告知你。
              </div>
            ) : (
              <div className="fb-list">
                {mine.map(item => (
                  <article key={item.id} className="fb-item">
                    <div className="row" style={{ justifyContent: 'space-between', gap: '.4rem', flexWrap: 'wrap' }}>
                      <span className="faint" style={{ fontSize: '.78rem' }}>{CAT_LABEL[item.category] || '反馈'} · {fmtTime(item.createdAt)}</span>
                      <span className={'fb-badge ' + (item.processedAt ? 'done' : 'pending')}>
                        {item.processedAt ? '已处理' : '待处理'}
                      </span>
                    </div>
                    <p className="fb-item-body">{item.content}</p>
                    {item.processedAt && (
                      <div className="fb-reply">
                        <div className="fb-reply-head">作者已处理 · {fmtTime(item.processedAt)}</div>
                        <p className="fb-reply-body">{item.adminReply || '你的反馈已收到并处理完成，感谢你让凡几变得更好。'}</p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
            <div className="row" style={{ justifyContent: 'space-between', marginTop: '.85rem' }}>
              {signedIn ? <button type="button" className="btn ghost sm" disabled={mineLoading} onClick={() => void loadMine()}>{mineLoading ? '刷新中…' : '刷新进度'}</button> : <span />}
              <button type="button" className="btn" onClick={onClose}>关闭</button>
            </div>
          </div>
        ) : (
        <>
        <div className="faint" style={{ marginBottom: '.8rem' }}>
          你的每条想法或截图都会自动压缩归档并同步投递到作者信箱（<a href={`mailto:${AUTHOR_EMAIL}?subject=${encodeURIComponent('凡几 · 建议与反馈')}`}>{AUTHOR_EMAIL}</a>）。
        </div>

        {doneMsg ? (
          <div className="fb-done fadeup">
            <div className="seal" style={{ marginBottom: '.5rem' }}>谢</div>
            <p style={{ margin: '0 0 .9rem', lineHeight: 1.7 }}>{doneMsg}</p>
            <div className="row" style={{ justifyContent: 'center', gap: '.5rem', flexWrap: 'wrap' }}>
              {signedIn && <button type="button" className="btn" onClick={() => { setDoneMsg(''); setContent(''); setImages([]); setTab('mine') }}>查看我的反馈</button>}
              <button type="button" className="btn zhu" onClick={onClose}>好，回纸庭</button>
            </div>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            <div className="seg" role="group" aria-label="反馈类型">
              <button type="button" aria-pressed={category === 'suggestion'} onClick={() => setCategory('suggestion')}>💡 建议与想法</button>
              <button type="button" aria-pressed={category === 'bug'} onClick={() => setCategory('bug')}>🐞 Bug 反馈</button>
              <button type="button" aria-pressed={category === 'other'} onClick={() => setCategory('other')}>💌 夸夸 / 其他</button>
            </div>

            <div className="field">
              <label htmlFor="fb-text">想说的话（{content.length}/1000）</label>
              <textarea
                id="fb-text"
                className="input fb-textarea"
                rows={4}
                maxLength={1000}
                value={content}
                onChange={e => setContent(e.target.value)}
                placeholder={category === 'bug'
                  ? '遇到了什么问题？在哪一页点了什么触发的？也可以在下面附 1~3 张截图。'
                  : '你希望凡几增加什么折物、场景或小互动？欢迎畅所欲言～'}
              />
            </div>

            <div className="field">
              <label>附带截图（可选，最多 {MAX_IMAGES} 张，上传前会自动压缩至 ≤180KB/张）</label>
              <div className="fb-imgs">
                {images.map((im, i) => (
                  <div key={i} className="fb-thumb">
                    <img src={im.dataUrl} alt={`反馈图片 ${i + 1}`} />
                    <span className="fb-kb">{im.kb}KB</span>
                    <button
                      type="button"
                      className="fb-del"
                      aria-label="删除图片"
                      onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))}
                    >×</button>
                  </div>
                ))}
                {images.length < MAX_IMAGES && (
                  <button
                    type="button"
                    className="fb-add"
                    disabled={compressing}
                    onClick={() => fileRef.current?.click()}
                  >
                    <span>{compressing ? '压缩中…' : '＋ 添图'}</span>
                    <small>{images.length}/{MAX_IMAGES}</small>
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={e => { const f = e.target.files; void onPickFiles(f); e.target.value = '' }}
              />
            </div>

            <div className="field">
              <label htmlFor="fb-contact">联系方式（可选，方便作者回复你）</label>
              <input
                id="fb-contact"
                className="input"
                maxLength={80}
                value={contact}
                onChange={e => setContact(e.target.value)}
                placeholder="邮箱 / 微信 / 昵称（可留空）"
              />
            </div>

            {err && <div className="err" role="alert">{err}</div>}

            <div className="row" style={{ justifyContent: 'flex-end', gap: '.5rem', marginTop: '.2rem' }}>
              <button type="button" className="btn ghost" onClick={onClose}>取消</button>
              <button type="submit" className="btn zhu" disabled={busy || compressing}>
                {busy ? '正在投递…' : '发送反馈'}
              </button>
            </div>
          </form>
        )}
        </>
        )}
      </div>
    </div>
  )
}
