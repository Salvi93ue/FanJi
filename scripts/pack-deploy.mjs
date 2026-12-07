// 打一个部署包：不带 node_modules、安卓工程、截图和本机数据
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
const out = path.resolve(root, '..', 'fanji-deploy.tgz')
const keep = ['package.json', 'package-lock.json', 'index.html', 'tsconfig.json', 'vite.config.ts', 'capacitor.config.json', 'src', 'public', 'server/server.mjs', 'server/db.mjs', 'server/ai.mjs', 'server/mailer.mjs', 'deploy', 'README.md']
  .filter(p => fs.existsSync(path.join(root, p)))
// Windows 自带的 bsdtar 认得盘符；git-bash 里的 GNU tar 会把 F: 当成远程主机
const winTar = 'C:/Windows/System32/tar.exe'
const tar = process.platform === 'win32' && fs.existsSync(winTar) ? winTar : 'tar'
execFileSync(tar, ['-czf', '../fanji-deploy.tgz', ...keep], { stdio: 'inherit', cwd: root })
console.log(`部署包已生成：${out}（${(fs.statSync(out).size / 1024).toFixed(0)} KB）`)
console.log('下一步：把它和 deploy/setup.sh 传到服务器 /root/，执行 bash setup.sh')
