// 凡几 · 美观版年末纪念册 PDF（含双城经纬度扉页）与 300 DPI 可打印实体折纸 A4 展开图
import type { NoteRec, PactRec } from './store'
import { compose } from './engine/compose'
import { cityDistanceKm, findCity } from './sky'
import { evaluateStamps } from './stamps'

const esc = (s: string) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

const FOLDABLE_TEMPLATES: Record<string, { name: string; steps: string[]; svg: string }> = {
  envelope: {
    name: '方折宣纸信封',
    steps: ['沿外侧深色实线剪下菱形展开图', '沿青色虚线（谷折）将左右两翼向内折齐', '下翼向上折起，上翼沿山折线封口贴上邮票即可'],
    svg: `<rect x="110" y="130" width="380" height="240" fill="none" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="7 5"/>
      <polygon points="110,130 300,20 490,130 580,250 490,370 300,480 110,370 20,250" fill="none" stroke="#2B2A28" stroke-width="2.2"/>
      <line x1="110" y1="130" x2="490" y2="130" stroke="#B5493A" stroke-width="1.8"/>`,
  },
  crane: {
    name: '经典千纸鹤（方纸米字折痕）',
    steps: ['沿外框实线剪出标准正方形宣纸', '按红赭实线（山折）对角折、青色虚线（谷折）对边折出米字痕', '收拢成双正方形鹤胚，拉出鹤首与双翼即可'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#B5493A" stroke-width="1.8"/>
      <line x1="500" y1="50" x2="100" y2="450" stroke="#B5493A" stroke-width="1.8"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="8 5"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="8 5"/>
      <polygon points="300,150 400,250 300,350 200,250" fill="none" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="5 5"/>`,
  },
  boat: {
    name: '乌篷纸小船（长方纸折痕）',
    steps: ['沿外框实线剪下长方形宣纸', '沿中线青色虚线对折，再将上两角沿斜线折向中轴', '翻起底边成帽状，拉开再对折即可撑出一只浮水小船'],
    svg: `<rect x="80" y="90" width="440" height="320" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="300" y1="90" x2="300" y2="410" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="8 5"/>
      <line x1="80" y1="250" x2="520" y2="250" stroke="#B5493A" stroke-width="1.6"/>
      <polyline points="80,250 300,90 520,250" fill="none" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="6 4"/>`,
  },
  plane: {
    name: '顺风纸飞机',
    steps: ['沿外框实线剪下纸张，先沿正中青色虚线对折压出脊线', '左右上角沿内斜线折向中脊，再二次折翼', '沿两条红赭实线翻出机翼，即可放飞'],
    svg: `<rect x="120" y="40" width="360" height="420" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="300" y1="40" x2="300" y2="460" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <polyline points="120,220 300,40 480,220" fill="none" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="6 4"/>
      <line x1="210" y1="40" x2="210" y2="460" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="390" y1="40" x2="390" y2="460" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  heart: {
    name: '方纸折爱心',
    steps: ['剪下正方形纸，沿青色虚线十字对折再展开', '下边折向中线后翻面，两底角沿斜线向上折齐', '顶部两角微向内折圆，即成一枚立挺纸爱心'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="350" x2="500" y2="350" stroke="#B5493A" stroke-width="1.6"/>
      <polyline points="100,250 300,450 500,250" fill="none" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  gift: {
    name: '方形小信匣（枡形三等分折盒）',
    steps: ['沿外框剪下正方形宣纸', '按红赭实线与青色虚线折出九宫格压痕', '四边竖起、四角斜折扣入，即成一只桌面小纸匣'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <rect x="200" y="150" width="200" height="200" fill="none" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="7 5"/>
      <line x1="200" y1="50" x2="200" y2="450" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="5 5"/>
      <line x1="400" y1="50" x2="400" y2="450" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="5 5"/>
      <line x1="100" y1="150" x2="500" y2="150" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="5 5"/>
      <line x1="100" y1="350" x2="500" y2="350" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="5 5"/>
      <line x1="100" y1="50" x2="200" y2="150" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="500" y1="50" x2="400" y2="150" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="100" y1="450" x2="200" y2="350" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="500" y1="450" x2="400" y2="350" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  butterfly: {
    name: '翩跹折纸蝴蝶（水雷基本型）',
    steps: ['沿外框剪下正方形宣纸，按米字折痕收拢成双三角形水雷胚', '将表层左右两底角沿斜线向上折至顶角', '翻面把后顶角向上拉过顶边微扣，再轻捏中脊即可展翅'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.7" stroke-dasharray="7 5"/>
      <line x1="500" y1="50" x2="100" y2="450" stroke="#3E6B6E" stroke-width="1.7" stroke-dasharray="7 5"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#B5493A" stroke-width="1.7"/>
      <polyline points="100,250 300,120 500,250" fill="none" stroke="#B5493A" stroke-width="1.3" stroke-dasharray="4 4"/>`,
  },
  frog: {
    name: '弹跳小青蛙（长方纸弹簧折）',
    steps: ['剪下长方形纸，上半部分按对角交叉折痕压成双三角形蛙背', '左右下缘向中线折窄成蛙身，再翻出前后四条小腿', '尾部按红赭实线与青色虚线做 Z 字弹簧折，轻按蛙背即可弹跳'],
    svg: `<rect x="140" y="40" width="320" height="420" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="140" y1="40" x2="460" y2="360" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="460" y1="40" x2="140" y2="360" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="300" y1="40" x2="300" y2="460" stroke="#3E6B6E" stroke-width="1.5" stroke-dasharray="7 5"/>
      <line x1="140" y1="200" x2="460" y2="200" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="140" y1="360" x2="460" y2="360" stroke="#B5493A" stroke-width="1.8"/>
      <line x1="140" y1="410" x2="460" y2="410" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="6 4"/>`,
  },
  tulip: {
    name: '唯美郁金香（三瓣花苞折）',
    steps: ['剪下正方形宣纸，沿对角青色虚线折成大三角形', '左右两底角沿两侧斜线向上翻折成花瓣弧度', '把底角微微向背面山折收齐，即成一朵立挺郁金香'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="450" x2="500" y2="50" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.3" stroke-dasharray="4 4"/>
      <polyline points="200,350 300,120 400,350" fill="none" stroke="#B5493A" stroke-width="1.7"/>`,
  },
  lotus: {
    name: '盛开纸莲花（双层坐垫基本型）',
    steps: ['沿外框剪下正方形宣纸，四角依次向中心谷折一次形成小正方形', '再次将四角向中心谷折，然后翻面再把四角折向中心', '轻轻把底层四个三角花瓣依次翻出整理，即成重瓣纸莲花'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <polygon points="300,50 500,250 300,450 100,250" fill="none" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="7 5"/>
      <rect x="200" y="150" width="200" height="200" fill="none" stroke="#B5493A" stroke-width="1.7"/>
      <polygon points="300,150 400,250 300,350 200,250" fill="none" stroke="#3E6B6E" stroke-width="1.4" stroke-dasharray="5 5"/>`,
  },
  windmill: {
    name: '旋转纸风车（风车基本型）',
    steps: ['剪下正方形宣纸，先折出十字与米字基础折痕', '上下两边向中线折成双门，再把四个内角压平拉出四片风叶', '将两片对角风叶一上一下反向翻折，即成传统四叶纸风车'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="200" y1="50" x2="200" y2="450" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="400" y1="50" x2="400" y2="450" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="150" x2="500" y2="150" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="350" x2="500" y2="350" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="50" x2="200" y2="150" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="500" y1="50" x2="400" y2="150" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="100" y1="450" x2="200" y2="350" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="500" y1="450" x2="400" y2="350" stroke="#B5493A" stroke-width="1.7"/>`,
  },
  fish: {
    name: '游动小金鱼（鱼基本型）',
    steps: ['剪下正方形宣纸，按风筝基本型先将两邻边折向对角中轴', '另一对邻边同样向中轴折齐并压出两侧小鱼鳍', '将尾部向上轻折分叉，画上眼睛即成游动小金鱼'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="100" y1="50" x2="500" y2="215" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="100" y1="50" x2="265" y2="450" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="500" y1="450" x2="100" y2="285" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="500" y1="450" x2="335" y2="50" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  whale: {
    name: '喷水小鲸鱼（风筝基本型）',
    steps: ['沿外框剪下正方形宣纸，按对角青色虚线对折再展开', '上下两邻边沿红赭斜线向中轴折成风筝形', '将尖尾向上弯折翘起、头部微向内收圆，即成可爱小鲸鱼'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="7 5"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="100" y1="50" x2="500" y2="215" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="100" y1="50" x2="265" y2="450" stroke="#B5493A" stroke-width="1.7"/>`,
  },
  quad: {
    name: '乖巧小猫 / 小狗 / 狐狸头（经典三折）',
    steps: ['剪下正方形宣纸，沿对角虚线折成倒三角形', '左右两顶角沿红赭线向上折成尖耳（猫/狐狸）或向下折成垂耳（小狗）', '把底尖微微向上翻折做小鼻头，添两笔眼睛胡须即成'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="220" y1="50" x2="100" y2="170" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="500" y1="330" x2="380" y2="450" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="420" y1="50" x2="500" y2="130" stroke="#3E6B6E" stroke-width="1.5" stroke-dasharray="5 4"/>`,
  },
  bird: {
    name: '展翅和平鸽 / 振翅小鸟',
    steps: ['剪下正方形宣纸，沿对角线折成大三角形并按中线压痕', '两翼沿红赭斜线向两侧翻折展翅', '前尖向内段折成鸟喙，尾端轻拉即成展翅小鸟'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="450" x2="500" y2="50" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#3E6B6E" stroke-width="1.4" stroke-dasharray="5 5"/>`,
  },
  house: {
    name: '温馨小房子（橱柜基本型）',
    steps: ['剪下正方形宣纸，左右对折后再将左右两边向中线折成双门', '将上半部左右两角撑开压平，自然形成坡顶屋檐', '在下方空白处写下寄语或画一扇亮灯小窗'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="200" y1="50" x2="200" y2="450" stroke="#3E6B6E" stroke-width="1.7" stroke-dasharray="7 5"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#3E6B6E" stroke-width="1.4" stroke-dasharray="5 5"/>
      <line x1="400" y1="50" x2="400" y2="450" stroke="#3E6B6E" stroke-width="1.7" stroke-dasharray="7 5"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#B5493A" stroke-width="1.7"/>
      <polyline points="100,250 200,150 400,150 500,250" fill="none" stroke="#B5493A" stroke-width="1.7"/>`,
  },
  cup: {
    name: '实用折纸小茶杯',
    steps: ['剪下正方形纸，沿对角虚线折成大三角形', '左右两底角分别斜折至对边中点处相互锁定', '将顶部两层三角分别向前、向后翻折压平，撑开即成小茶杯'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="450" x2="500" y2="50" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="100" y1="250" x2="300" y2="450" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="300" y1="50" x2="500" y2="250" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  cap: {
    name: '传统纸头盔 / 小纸帽',
    steps: ['剪下正方形纸，沿对角折成大三角形', '左右两角折向底尖后再向上翻折成帽角', '底边表层向上折两道成帽檐，撑开即成小纸帽'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="100" y1="50" x2="500" y2="450" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="8 5"/>
      <line x1="500" y1="50" x2="100" y2="450" stroke="#3E6B6E" stroke-width="1.4" stroke-dasharray="5 5"/>
      <rect x="200" y="150" width="200" height="200" fill="none" stroke="#B5493A" stroke-width="1.5"/>`,
  },
  star5: {
    name: '东南西北许愿星（坐垫基本型）',
    steps: ['剪下正方形宣纸，四角全部向中心谷折一次', '翻面再次将四角向中心谷折，沿十字对折压松', '四指伸入背面小袋撑开，内侧可写上四个小心愿'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <polygon points="300,50 500,250 300,450 100,250" fill="none" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="7 5"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#B5493A" stroke-width="1.6"/>
      <line x1="100" y1="250" x2="500" y2="250" stroke="#B5493A" stroke-width="1.6"/>`,
  },
  pine: {
    name: '层次小松树（风琴三段叠折）',
    steps: ['剪下正方形纸，先沿对角线折出中脊并左右向中轴折成尖塔', '沿三条横线做风琴式一山一谷段折，撑出三层松枝层次', '底部内折收成树干即可立在桌面'],
    svg: `<rect x="100" y="50" width="400" height="400" fill="none" stroke="#2B2A28" stroke-width="2.4"/>
      <line x1="300" y1="50" x2="300" y2="450" stroke="#3E6B6E" stroke-width="1.8" stroke-dasharray="7 5"/>
      <line x1="100" y1="180" x2="500" y2="180" stroke="#B5493A" stroke-width="1.7"/>
      <line x1="100" y1="270" x2="500" y2="270" stroke="#3E6B6E" stroke-width="1.6" stroke-dasharray="6 4"/>
      <line x1="100" y1="360" x2="500" y2="360" stroke="#B5493A" stroke-width="1.7"/>`,
  },
}

const TEMPLATE_ALIAS: Record<string, string> = {
  flower: 'tulip', sunflower: 'lotus', dandelion: 'lotus', balloon: 'butterfly',
  kite: 'whale', tree: 'pine', willow: 'pine', bamboo: 'pine', lantern: 'gift',
  chest: 'gift', book: 'envelope',
}

function openPrintWindow(title: string, bodyHtml: string) {
  const w = window.open('', '_blank', 'width=900,height=1000')
  if (!w) return false
  w.document.open()
  w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Songti SC","SimSun","Microsoft YaHei",serif; background: #f7f2e8; color: #2c2a27; line-height: 1.75; }
    .toolbar { position: sticky; top: 0; background: #2b3e42; color: #fbf3ea; padding: 10px 18px; display: flex; justify-content: space-between; align-items: center; }
    .toolbar button { background: #c8553d; color: #fff; border: 0; padding: 7px 16px; border-radius: 4px; cursor: pointer; font-size: 14px; }
    .sheet { max-width: 780px; margin: 22px auto; background: #fbf7ee; padding: 44px 48px; border: 1px solid #d9cfc0; box-shadow: 0 10px 30px rgba(60,40,20,.12); page-break-after: always; }
    .seal { display: inline-grid; place-items: center; width: 42px; height: 42px; background: #b5493a; color: #fbf3ea; font-weight: 700; border-radius: 3px; transform: rotate(-4deg); }
    .cover { min-height: 245mm; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid #d9cfc0; padding: 48px; }
    h1 { font-size: 32px; color: #2b3e42; letter-spacing: .12em; margin: 18px 0 8px; }
    h2 { font-size: 20px; color: #2b3e42; border-bottom: 1.5px solid #d9cfc0; padding-bottom: 6px; margin-top: 0; }
    .muted { color: #6b655d; font-size: 13px; }
    .coord { margin-top: 18px; padding: 12px 16px; background: #f2eadb; border-left: 3px solid #b5493a; font-size: 13px; }
    .note-card { border-bottom: 1px dashed #d9cfc0; padding: 14px 0; page-break-inside: avoid; }
    .note-meta { font-size: 12px; color: #6b655d; margin-bottom: 4px; }
    .note-text { white-space: pre-wrap; font-size: 15px; }
    .stamps { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .stamp { border: 1.5px dashed #b5493a; padding: 6px 12px; font-size: 13px; color: #b5493a; background: #fffaf1; }
    @media print { body { background: #fff; } .toolbar { display: none; } .sheet { margin: 0; border: 0; box-shadow: none; max-width: none; padding: 0; } }
  </style></head><body>
  <div class="toolbar"><span>${esc(title)}（矢量 300 DPI 打印 / 另存 PDF）</span><button onclick="window.print()">🖨 打印 / 另存为 PDF</button></div>
  ${bodyHtml}
  </body></html>`)
  w.document.close()
  return true
}

/** 导出美观版年末纪念册 PDF（含双城经纬度扉页、往来纸笺、双盲诗合卷与邮印簿） */
export function openYearEndBookPrint(p: PactRec, allNotes: NoteRec[]): boolean {
  const cMe = findCity(p.myCity), cTa = findCity(p.peerCity)
  const dist = cityDistanceKm(p.myCity, p.peerCity)
  const coordLine = cMe && cTa
    ? `${cMe.name}（${cMe.lat.toFixed(2)}°N, ${cMe.lon.toFixed(2)}°E） ↔ ${cTa.name}（${cTa.lat.toFixed(2)}°N, ${cTa.lon.toFixed(2)}°E）${dist ? ` · 直线相隔 ${dist} 公里` : ''}`
    : '一纸折物 · 跨越山海的慢书信'
  const notes = allNotes.filter(n => n.status !== 'draft').slice().sort((a, b) => a.created - b.created)
  const poems = (p.blindPrompts || []).filter(b => b.myAnswer && b.peerAnswer)
  const stamps = evaluateStamps(p, allNotes).filter(s => s.unlocked)

  const cover = `<section class="sheet cover">
    <div>
      <span class="seal">凡几</span>
      <h1>${esc(p.kind === 'self' ? '写给未来的自己' : `你与 ${p.peer} · 凡几纪念册`)}</h1>
      <p class="muted">生成日期：${new Date().toLocaleDateString('zh-CN')} · 共收存 ${notes.length} 封纸笺 · ${(p.keepsakes || []).length} 件双人合折信物 · ${stamps.length} 枚邮印</p>
      <div class="coord">${esc(coordLine)}</div>
    </div>
    <div>
      <p class="muted">「凡几」是「一共多少」。想到你几次，就折给你几只。</p>
      <p class="muted">fanji.fun · 端到端加密手工折纸慢信笺</p>
    </div>
  </section>`

  const lettersHtml = `<section class="sheet"><h2>一、往来纸笺（共 ${notes.length} 封）</h2>${
    notes.length ? notes.map(n => {
      const d = new Date(n.created).toLocaleDateString('zh-CN')
      return `<article class="note-card">
        <div class="note-meta">${d} · ${esc(n.from === 'me' ? '我' : n.author)} · 折成了「${esc(n.phrase)}」${n.openWhen ? ` · 封条：${esc(n.openWhen)}` : ''}</div>
        <div class="note-text">${esc(n.text || '（一幅手绘小画）')}</div>
        ${n.scratchText ? `<div class="muted">✦ 金箔暗签：${esc(n.scratchText)}</div>` : ''}
        ${n.reply ? `<div class="muted">纸背回音：${esc(n.reply)}</div>` : ''}
      </article>`
    }).join('') : '<p class="muted">暂无已寄出或拆开的纸笺。</p>'
  }</section>`

  const extraHtml = (poems.length || stamps.length) ? `<section class="sheet">
    ${poems.length ? `<h2>二、双盲诗与同题盲答合卷</h2>${poems.map(b => `<article class="note-card"><div class="note-meta">${esc(b.prompt)}</div><div class="note-text"><b>我：</b>${esc(b.myAnswer || '')}\n<b>${esc(p.peer)}：</b>${esc(b.peerAnswer || '')}</div></article>`).join('')}` : ''}
    ${stamps.length ? `<h2 style="margin-top:24px">邮印簿 · 已集邮票（${stamps.length}/12）</h2><div class="stamps">${stamps.map(s => `<span class="stamp">【${esc(s.glyph)}】${esc(s.name)}</span>`).join('')}</div>` : ''}
  </section>` : ''

  return openPrintWindow(`凡几纪念册-${p.peer}`, cover + lettersHtml + extraHtml)
}

/** 为经典可折模具导出 300 DPI A4 实体折纸展开图（其余造型自动导出手工书签模板） */
export function openOrigamiCraftPrint(note: NoteRec, peer: string): boolean {
  const c = compose(note.phrase)
  const tpl = FOLDABLE_TEMPLATES[c.body] ?? FOLDABLE_TEMPLATES[TEMPLATE_ALIAS[c.body]]
  const d = new Date(note.created).toLocaleDateString('zh-CN')
  if (tpl) {
    const html = `<section class="sheet">
      <h2>实体折纸展开图 · ${esc(tpl.name)}</h2>
      <p class="muted">红赭实线 = 山折 · 青色虚线 = 谷折 · 深色外框 = 剪裁线 · 纸笺折物「${esc(note.phrase)}」</p>
      <div style="text-align:center;margin:12px 0">
        <svg viewBox="0 0 600 500" style="width:100%;max-width:560px;background:#fffdf8;border:1px solid #d9cfc0">
          ${tpl.svg}
          <text x="300" y="255" text-anchor="middle" font-size="15" fill="#6b655d">${esc((note.text || note.phrase).slice(0, 26))}</text>
          <text x="300" y="280" text-anchor="middle" font-size="12" fill="#b5493a">—— ${esc(note.from === 'me' ? '我' : note.author)} · ${d}</text>
        </svg>
      </div>
      <ol>${tpl.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    </section>`
    return openPrintWindow(`实体折纸展开图-${note.phrase}`, html)
  }
  const html = `<section class="sheet">
    <h2>可打印手工宣纸书签 · 「${esc(note.phrase)}」</h2>
    <p class="muted">注：「${esc(note.phrase)}」属于艺术剪影造型，不适合方纸直折，已为你转为可剪裁对折的实体宣纸书签模板。</p>
    <div style="border:2px solid #2b2a28;padding:28px;max-width:340px;margin:24px auto;background:#fffdf8">
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="seal">凡几</span><span class="muted">${d}</span></div>
      <h3 style="margin:18px 0 8px">折成了「${esc(note.phrase)}」</h3>
      <div class="note-text">${esc(note.text || '（一张画，没写字）')}</div>
      <p class="muted" style="text-align:right;margin-top:24px">写给 ${esc(note.from === 'me' ? peer : '我')} · —— ${esc(note.from === 'me' ? '我' : note.author)}</p>
    </div>
  </section>`
  return openPrintWindow(`手工宣纸书签-${note.phrase}`, html)
}
