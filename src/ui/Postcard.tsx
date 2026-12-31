import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { saveOrShare } from '../postcard'

/** 明信片预览：先给看一眼，再决定保存 */
export function PostcardModal({ make, name, onClose }: { make: () => Promise<Blob>; name: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let u = ''
    make().then(b => { setBlob(b); u = URL.createObjectURL(b); setUrl(u) }).catch(e => setErr(e?.message || '明信片没做好'))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [])
  return createPortal(
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal pc-modal">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <h3>明信片</h3>
        {!url && !err && <div className="pc-wait"><span className="spin">✦</span> 正在印……</div>}
        {err && <div className="err">{err}</div>}
        {url && <img className="pc-img" src={url} alt="凡几明信片" />}
        <div className="hint" style={{ marginTop: '.55rem', marginBottom: 0 }}>
          ✦ 纸笺明信片已自动把折纸与旋律隐写进 PNG 原图里；把原图发给朋友后，拖进凡几首页「读明信片活信」就能当场复活！
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: '.6rem' }}>
          <span className="faint" style={{ marginRight: 'auto' }}>手机上会弹出分享，电脑上会保存成图片</span>
          <button className="btn" onClick={onClose}>先不要</button>
          <button className="btn zhu" disabled={!blob} onClick={async () => { if (blob) { await saveOrShare(blob, name); onClose() } }}>保存 / 分享</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
