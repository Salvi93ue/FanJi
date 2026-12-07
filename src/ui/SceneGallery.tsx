import { createPortal } from 'react-dom'
import { SCENE_LIST, type SceneConfig, type SceneId } from '../engine/scenes'

const SCENE_SWATCH: Record<SceneId, { sky: string; accent: string; ground: string; badge: string; glyph: string }> = {
  creek: {
    sky: 'linear-gradient(180deg, #b7d7e4 0%, #efe6d5 100%)',
    accent: '#4e8ea8',
    ground: '#88ad6d',
    badge: '水循环 · 曲桥',
    glyph: '🎋',
  },
  cloud: {
    sky: 'linear-gradient(180deg, #b8cce4 0%, #f5dfc7 100%)',
    accent: '#e8b98a',
    ground: '#8db3a3',
    badge: '常山风 · 流星',
    glyph: '☁️',
  },
  lantern: {
    sky: 'linear-gradient(180deg, #3c345c 0%, #c66a45 100%)',
    accent: '#f0944d',
    ground: '#a6876a',
    badge: '长街灯 · 一灯传百',
    glyph: '🏮',
  },
  onsen: {
    sky: 'linear-gradient(180deg, #98b4cc 0%, #e6edf5 100%)',
    accent: '#6fa9b8',
    ground: '#dde7f0',
    badge: '暖汤池 · 竹惊鹿',
    glyph: '♨️',
  },
  sea: {
    sky: 'linear-gradient(180deg, #273b63 0%, #5b8cb5 100%)',
    accent: '#3e7da3',
    ground: '#d9c69e',
    badge: '潮汐贝 · 孤塔光',
    glyph: '🌊',
  },
}

function SceneThumb({ sc }: { sc: SceneConfig }) {
  const sw = SCENE_SWATCH[sc.id]
  return (
    <div className="sg-thumb" style={{ background: sw.sky }} aria-hidden="true">
      <svg viewBox="0 0 200 84" preserveAspectRatio="none" className="sg-svg">
        {sc.id === 'creek' && (
          <>
            <path d="M0 54 Q45 32 95 48 T200 44 L200 84 L0 84 Z" fill="rgba(118,154,132,0.42)" />
            <rect x="64" y="58" width="76" height="26" fill={sw.accent} opacity="0.88" />
            <path d="M58 62 Q102 36 146 62" fill="none" stroke="#a67c52" strokeWidth="4" strokeLinecap="round" />
            <path d="M0 60 Q42 54 68 62 L68 84 L0 84 Z" fill={sw.ground} />
            <path d="M136 62 Q168 54 200 60 L200 84 L136 84 Z" fill={sw.ground} />
          </>
        )}
        {sc.id === 'cloud' && (
          <>
            <path d="M0 44 Q42 18 90 36 T200 32 L200 84 L0 84 Z" fill="rgba(162,184,205,0.48)" />
            <circle cx="32" cy="58" r="18" fill="rgba(255,250,242,0.85)" />
            <circle cx="64" cy="54" r="22" fill="rgba(255,250,242,0.88)" />
            <circle cx="104" cy="60" r="20" fill="rgba(255,250,242,0.85)" />
            <circle cx="146" cy="53" r="22" fill="rgba(255,250,242,0.88)" />
            <circle cx="182" cy="58" r="18" fill="rgba(255,250,242,0.85)" />
            <path d="M0 68 Q100 58 200 66 L200 84 L0 84 Z" fill={sw.ground} />
            <path d="M132 18 L156 26" stroke="#fff7d6" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
        {sc.id === 'lantern' && (
          <>
            <path d="M18 46 Q46 30 74 46 L70 70 L22 70 Z" fill="rgba(42,35,58,0.72)" />
            <path d="M118 44 Q152 24 186 44 L180 70 L124 70 Z" fill="rgba(42,35,58,0.72)" />
            <path d="M10 34 Q100 50 190 34" fill="none" stroke="rgba(64,38,24,0.6)" strokeWidth="1.5" />
            {[42, 74, 106, 138, 166].map((cx, idx) => (
              <g key={cx}>
                <circle cx={cx} cy={42 + (idx === 2 ? 4 : idx === 1 || idx === 3 ? 2 : 0)} r="9" fill="rgba(255,190,104,0.34)" />
                <ellipse cx={cx} cy={42 + (idx === 2 ? 4 : idx === 1 || idx === 3 ? 2 : 0)} rx="4.2" ry="5.6" fill="#e86f42" />
              </g>
            ))}
            <path d="M0 66 Q100 62 200 66 L200 84 L0 84 Z" fill={sw.ground} />
          </>
        )}
        {sc.id === 'onsen' && (
          <>
            <path d="M0 50 Q50 28 100 44 T200 40 L200 84 L0 84 Z" fill="rgba(170,192,214,0.55)" />
            <rect x="60" y="54" width="80" height="14" fill="#8b6b4f" opacity="0.82" />
            <rect x="58" y="52" width="84" height="4" rx="2" fill="#f7fbff" />
            <rect x="60" y="64" width="80" height="20" fill={sw.accent} />
            <circle cx="88" cy="48" r="10" fill="rgba(255,255,255,0.45)" />
            <circle cx="112" cy="44" r="12" fill="rgba(255,255,255,0.38)" />
            <path d="M0 62 Q40 56 64 66 L64 84 L0 84 Z" fill={sw.ground} />
            <path d="M136 66 Q165 56 200 62 L200 84 L136 84 Z" fill={sw.ground} />
            <circle cx="164" cy="42" r="3.5" fill="#d85c6b" />
            <circle cx="174" cy="36" r="3.5" fill="#e67d8b" />
          </>
        )}
        {sc.id === 'sea' && (
          <>
            <path d="M16 18 L178 40" stroke="rgba(255,244,210,0.22)" strokeWidth="14" strokeLinecap="round" />
            <rect x="86" y="56" width="114" height="28" fill={sw.accent} />
            <path d="M0 58 Q56 54 94 64 L94 84 L0 84 Z" fill={sw.ground} />
            <path d="M36 58 L40 28 L48 28 L52 58 Z" fill="#f7f1e6" />
            <rect x="38" y="37" width="12" height="7" fill="#c8553d" />
            <path d="M48 31 L142 18 L142 46 Z" fill="rgba(255,244,196,0.24)" />
            <path d="M136 54 L136 38 L146 54 Z" fill="#fbf5ea" />
            <path d="M90 61 Q106 63 122 61" fill="none" stroke="rgba(255,252,246,0.8)" strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
      </svg>
      <span className="sg-badge">{sw.badge}</span>
    </div>
  )
}

export function SceneGallery({
  current,
  onSelect,
  onClose,
  syncTip,
}: {
  current: SceneId
  onSelect: (id: SceneId) => void
  onClose: () => void
  syncTip?: string
}) {
  const dialog = (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal sg-modal" role="dialog" aria-modal="true" aria-labelledby="sg-title" tabIndex={-1}>
        <button className="x" onClick={onClose} aria-label="关闭五境画廊">×</button>
        <div className="sg-head">
          <h3 id="sg-title">五境纸庭</h3>
          <div className="faint">一境一风物，换境后住户小纸人会自动稳稳落岸。{syncTip ? ` ${syncTip}` : ''}</div>
        </div>
        <div className="sg-grid">
          {SCENE_LIST.map(sc => {
            const on = sc.id === current
            const sw = SCENE_SWATCH[sc.id]
            return (
              <button
                key={sc.id}
                type="button"
                className={'paper sg-card' + (on ? ' on' : '')}
                onClick={() => { onSelect(sc.id); onClose() }}
              >
                <SceneThumb sc={sc} />
                <div className="sg-body">
                  <div className="sg-row">
                    <span className="sg-name">{sw.glyph} {sc.name}</span>
                    {on && <span className="seal sg-seal">今</span>}
                  </div>
                  <div className="sg-sub">{sc.subtitle}</div>
                  <div className="sg-hint">{sc.eggHint}</div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog
}
