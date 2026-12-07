import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

/** 作者联系方式：邮箱与直传反馈共用 */
export const AUTHOR_EMAIL = 'salll_L@163.com'

type Sec = { id: string; n: string; t: string; tag: string; body: ReactNode }

const mailto = `mailto:${AUTHOR_EMAIL}?subject=${encodeURIComponent('凡几 · 想和你说')}`

const SECTIONS: Sec[] = [
  {
    id: 'flow', n: '一', t: '五步：写 → 折 → 封 → 拆 → 纸庭',
    tag: '写 折 封 拆 纸庭 流程 入门 怎么玩 五步 落笔 案头 纸匣 橱柜 拆开 回信 第一次',
    body: (
      <>
        <ol className="help-flow">
          <li className="help-step"><span className="sf">写</span><span><span className="st">写一句话，或者直接画</span><span className="sd">在「落笔」写下最多 500 字，也可以只画一张不写字。纸色会先跟着文字的心情走，想换随时换。</span></span></li>
          <li className="help-step"><span className="sf">折</span><span><span className="st">选一个折法</span><span className="sd">系统会按内容给出几个折法；也可以自己写一个词，任何词都能折（词典里没有的会按部首推断）。折好的先放在「案头」。</span></span></li>
          <li className="help-step"><span className="sf">封</span><span><span className="st">把案头的折物封成纸匣</span><span className="sd">勾选要寄的几只，封成一只纸匣，会得到「链接 + 6 位取件口令」。可以设每天最多拆几只，也可以定时拆封。</span></span></li>
          <li className="help-step"><span className="sf">拆</span><span><span className="st">对方打开链接、输入口令</span><span className="sd">拆开是一段折纸动画，然后才读到字和画。读完可以放进纸庭，也可以在背面回一句；想先收着也行。</span></span></li>
          <li className="help-step"><span className="sf">庭</span><span><span className="st">放进纸庭，让它自己过日子</span><span className="sd">拆开的折物住进你们共有的纸庭。乌云会下雨，雨淋湿小狗，小狗躲到伞下……一件引出一件，在「笺谱 → 纸庭日记」里能看到发生过什么。</span></span></li>
        </ol>
        <p className="help-note">第一次来：先留一个名字。凡几会先留一柜示例折物，拆几只就知道手感了。不注册也能先去「试纸台」随便折。</p>
      </>
    ),
  },
  {
    id: 'new', n: '二', t: '小玩法：画活、轻语、天气、日子、明信片',
    tag: '画 画画 画活 活过来 剪纸 今日纸题 灵感 不知道写什么 心情 情绪 想念 委屈 害羞 骄傲 抱歉 轻语 想你 早安 晚安 抱抱 摸摸头 加油 天气 心情天气 纪念日 认识 见面 倒计时 烟火 明信片 拍一张 分享 声音 雨声 环境音',
    body: (
      <>
        <dl className="help-kv">
          <dt>五境纸庭</dt><dd>点纸庭左上角的场景胶囊，可在「竹溪小院 / 山巅云台 / 秋灯夜市 / 霜雪温泉 / 潮汐纸海」五境之间切换。每境有专属风物与彩蛋（如一灯传百、云台流星、退潮拾贝），双人同庭还会同步换境。</dd>
          <dt>戳一戳 &amp; 星愿</dt><dd>轻点已选中的小纸人（或点名片里的「轻戳一下」）可以逗它果冻回弹说话，连戳三下会触发撒星彩蛋！工具栏最右侧的「🌠 星愿」能落下一颗许愿星。</dd>
          <dt>二阶合成 &amp; 有活彩蛋</dt><dd>试试把灯笼凑近火、把冰雪凑近果子、把奶茶递给头顶乌云的小生灵，或在「笺谱 → 反应图鉴」里看藏谜线索，解锁 5 组二阶纸艺合成与 10 组治愈彩蛋。</dd>
          <dt>灵犀一折 &amp; 加密云匣</dt><dd>完全不登录也能本地安心用；在右上角 ⚙ 设置里可按需立「名印」开启端到端加密云匣备份，也可开启可选的「灵思 AI」给折法与日记加点灵感。</dd>
          <dt>画活了</dt><dd>在「落笔」画一张画，勾上「让画活过来」。放进纸庭以后，它就长成你画的样子，自己走来走去；脾气按你选的折法来（选小狗就像小狗，选乌云就会下雨）。</dd>
          <dt>今日纸题</dt><dd>不知道写什么，就点「写这题」，每天一题，两个人看到的是同一题。选了心情，还会给你几句开头。</dd>
          <dt>心情</dt><dd>想念、心动、开心、骄傲、感激、期待、平静、害羞、累了、不安、委屈、难过、抱歉……心情会改变折物在纸庭里的样子：想念的会去找对方写的纸笺，道歉的会递一朵花，骄傲的会跳一下。</dd>
          <dt>轻语</dt><dd>纸约顶部那排「想你了 · 早安 · 晚安 · 抱抱 · 摸摸头 · 加油」。不用写字，点一下就送到；对方的纸庭会飞进纸飞机、落下星星粉或小爱心。</dd>
          <dt>心情天气</dt><dd>点顶部的「我 ◌」，选今天是晴、多云、小雨、雷雨还是雪。对方纸庭的上空会飘过同样的天气——看见 TA 那边在下雨，就送一个抱抱。</dd>
          <dt>我们的日子</dt><dd>点「认识第 N 天」，记下认识那天和下次见面。见面那天、每满 100 天、认识的周年，纸庭会放一场烟火。</dd>
          <dt>明信片</dt><dd>拆开的纸笺点「📮 做成明信片」，纸庭里点「📮 拍一张」，都会生成一张图片，可以保存或发出去。</dd>
          <dt>声音</dt><dd>纸庭里有雨声、白天的鸟叫和夜里的虫鸣，右上角 🔊 一点就关。</dd>
        </dl>
      </>
    ),
  },
  {
    id: 'tools', n: '三', t: '纸庭里的工具',
    tag: '拖动 缩放 平移 滚轮 双指 触摸 雨 雪 风 晴 冷 暖 寒气 火星 拍手 比心 星粉 撒种 连锁 红线 时间流速 换季 温和 野性 声音 纸庭 工具 多米诺 收起',
    body: (
      <>
        <dl className="help-kv">
          <dt>拖动</dt><dd>先点「✋ 拿起」，再按住一只折物拖它；拖到另一只身上就是撮合它们。在空白处拖动是平移画面。</dd>
          <dt>缩放</dt><dd>鼠标滚轮，或手机上双指捏合。画面放大后仍可拖动平移。</dd>
          <dt>雨 · 风 · 冷暖</dt><dd>底部有下雨、下雪、吹风、放晴、寒气、火星、撒种、拍手、比心、星粉。选中后点一下或拖过纸庭，就会对经过的折物生效。冷热、干湿会改变它们的状态。</dd>
          <dt>连锁</dt><dd>一件事引出下一件，屏幕上会冒出「连锁 ×N」。右上「红线」开关可以显示/隐藏连锁的红线；「反应图鉴」会记录你见过的事件。</dd>
          <dt>右上角</dt><dd>时间流速、换季、温和/野性（试纸台）、声音。点开一只折物还能看到它的湿度、冷暖、心情和经历。</dd>
        </dl>
        <p className="help-note">纸庭底部还可以「随手折」：写个词放进去，它会自己待一会儿再化掉，适合先试试手感。</p>
      </>
    ),
  },
  {
    id: 'links', n: '四', t: '链接：本机地址和异地地址',
    tag: '链接 本地 局域网 公网 异地 内网穿透 隧道 trycloudflare 对外地址 二维码 口令 分享 打不开 设置 地址 https',
    body: (
      <>
        <dl className="help-kv">
          <dt>本机地址</dt><dd>像 <code>localhost</code>、<code>127.0.0.1</code>、<code>192.168.x.x</code> 这样的地址，只有这台设备或同一个 Wi-Fi 下的人能打开。自己和自己的另一台设备试玩没问题，发给外地的人会打不开。</dd>
          <dt>异地地址</dt><dd>做一条内网穿透（隧道），把隧道给你的公网地址填进右上角 ⚙ 设置里的「对外地址」。之后生成的邀请链接、纸匣链接和二维码会自动用这个公网地址。</dd>
        </dl>
        <p className="help-note">前提是隧道进程要一直开着：隧道一关，旧链接立刻失效。设置里只接受 <b>http://</b> 或 <b>https://</b> 开头的地址，<b>https</b> 更稳妥；不会因为填了地址就自动帮你开隧道。</p>
        <p>链接和 6 位口令最好分开发（比如链接走聊天、口令口头说）。链接里的钥匙不经过服务器，没有口令谁也打不开。纸匣的链接在有效期内可以反复打开，收回后失效。</p>
      </>
    ),
  },
  {
    id: 'data', n: '五', t: '数据存在哪，哪些会同步',
    tag: '数据 存储 本机 浏览器 localStorage 备份 导出 恢复 导入 同步 纸庭 成员 演化 读心 模型 隐私 加密 清除 清空',
    body: (
      <>
        <ul className="help-list">
          <li><b>纸笺、草稿、收藏、纸庭，都先存在这台设备的浏览器里。</b>换设备、换浏览器、清掉网站数据，都会看不到本机内容。⚙ 设置里的导出会带上纸约、纸笺、纸匣和纸庭；草稿与收藏只在本机，不在备份里。</li>
          <li><b>纸庭成员会同步，演化不会完全同步。</b>你们把哪些折物放进纸庭，对方能看到；但天气、时间、连锁的细节是各自设备上跑出来的，两边的纸庭可能长得不一样——这算它的脾气，不算丢数据。</li>
          <li><b>没有读心模型。</b>折法根据你写下的字和选定的词推荐；只画不写时，由你挑选喜欢的折法，不会识别画的内容。心情可以手动更正，系统不会替你判断情绪背后的意思。</li>
          <li>发给对方的纸匣在传输前就加密了，信使只转交密文。备份恢复只接受凡几自己的 v1 备份，并会校验纸约、纸笺和手绘格式；校验不过就停手，不会覆盖本机数据。</li>
        </ul>
        <p className="help-note">「清空数据」会连同纸庭一起清掉，且不可撤销。清空前先导出备份。</p>
      </>
    ),
  },
  {
    id: 'about', n: '六', t: '关于与灵感来源',
    tag: '关于 作者 邮箱 邮件 灵感 来源 Slowly perfect-freehand WindowSwap 设计 参考 开源 库 联系 反馈',
    body: (
      <>
        <p>凡几，一个关于纸条、折纸和想念的小世界。想到你几次，就折几只；你想拆多少，就拆多少。</p>
        <p>作者的邮箱：<a href={mailto}>{AUTHOR_EMAIL}</a>。点开只会打开你常用的邮件程序，<b>页面不会自动发信</b>，写不写、发不发都由你决定。</p>
        <p style={{ marginTop: '.6rem' }}>设计上的参考（不是用了它们的库或服务）：</p>
        <div className="help-links">
          <a href="https://slowly.app" target="_blank" rel="noreferrer noopener">Slowly — 让信慢一点到 <span className="faint">slowly.app</span></a>
          <a href="https://github.com/steveruizok/perfect-freehand" target="_blank" rel="noreferrer noopener">perfect-freehand — 手绘笔触的思路 <span className="faint">GitHub</span></a>
          <a href="https://www.window-swap.com" target="_blank" rel="noreferrer noopener">WindowSwap — 看看别人窗外的世界 <span className="faint">window-swap.com</span></a>
        </div>
        <p className="faint" style={{ marginTop: '.4rem' }}>以上只作为气质与交互的参考，本作品没有使用这些产品，也没有引入它们的代码库。</p>
      </>
    ),
  },
]

export function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [opened, setOpened] = useState<string[]>(['flow'])
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 80)
    return () => window.clearTimeout(t)
  }, [open])

  const query = q.trim().toLowerCase()
  const tokens = useMemo(() => query.split(/\s+/).filter(Boolean), [query])
  const list = useMemo(() => tokens.length
    ? SECTIONS.filter(s => tokens.every(t => (s.t + ' ' + s.tag).toLowerCase().includes(t)))
    : SECTIONS, [tokens])

  if (!open) return null

  const toggle = (id: string) => setOpened(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id])
  const isOpen = (id: string) => !!query || opened.includes(id)
  const noMatch = !!query && list.length === 0

  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal help-paper" role="dialog" aria-modal="true" aria-labelledby="help-title" tabIndex={-1}>
        <div className="help-head">
          <div>
            <h3 id="help-title">怎么玩</h3>
            <div className="help-sub">一张纸 · 五步 · 慢慢来</div>
          </div>
          <button className="x" onClick={onClose} aria-label="关闭帮助">×</button>
        </div>
        <div className="help-search">
          <label className="sr-only" htmlFor="help-q">搜索帮助</label>
          <input
            id="help-q"
            ref={inputRef}
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="搜：纸匣、链接、纸庭…"
            autoComplete="off"
            enterKeyHint="search"
          />
          {q && <button type="button" className="help-clear" onClick={() => setQ('')} aria-label="清空搜索">×</button>}
        </div>
        <div className="help-body">
          {noMatch && (
            <div className="help-empty">
              <p>没找到「{q}」。</p>
              <p>换个词试试，比如「链接」「纸庭」；或者写信问作者：<a href={mailto}>{AUTHOR_EMAIL}</a></p>
            </div>
          )}
          {list.map(s => {
            const expanded = isOpen(s.id)
            return (
              <section className="help-sec" key={s.id}>
                <h4 className="sr-only">{s.t}</h4>
                <button
                  type="button"
                  className="help-q"
                  aria-expanded={expanded}
                  aria-controls={`help-${s.id}`}
                  onClick={() => { if (!query) toggle(s.id) }}
                >
                  <span className="help-n" aria-hidden="true">{s.n}</span>
                  <span>{s.t}</span>
                  <span className="help-chev" aria-hidden="true">{expanded ? '−' : '+'}</span>
                </button>
                <div className="help-a" id={`help-${s.id}`} hidden={!expanded}>{s.body}</div>
              </section>
            )
          })}
        </div>
        <div className="help-foot">
          <span className="faint">作者 <a href={mailto}>{AUTHOR_EMAIL}</a> · 点开才发信，本文不会自动发邮件</span>
          <button className="btn sm" onClick={onClose}>知道了</button>
        </div>
      </div>
    </div>
  )
}
