import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import policy from '../config/personal-use.js'

const root = process.cwd()
const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'))
const errors = []
const registeredPages = new Set(appConfig.pages)

const socialPage = /^pages\/(?:invite|onboarding|community|chat|heat|share-entry|friends|unbind)\/|^pages\/(?:settings\/relationship|task\/review)$/
if (appConfig.pages.some(page => socialPage.test(page))) errors.push('个人版包含社交页面')
if ((appConfig.entryPagePath || appConfig.pages[0]) !== 'pages/home/index') errors.push('个人版应直接进入首页')

for (const page of appConfig.pages) {
  for (const extension of ['ts', 'wxml', 'json']) {
    const file = path.join(root, `${page}.${extension}`)
    if (!fs.existsSync(file)) errors.push(`缺少页面文件：${page}.${extension}`)
  }
}

const tabPages = appConfig.tabBar?.list?.map((item) => item.pagePath) || []
if (tabPages.length !== 3) errors.push(`应有 3 个主 Tab，当前为 ${tabPages.length} 个`)
for (const page of tabPages) {
  if (!registeredPages.has(page)) errors.push('Tab 页面未注册：' + page)
}

const shareButton = /open-type\s*=\s*["'](?:share|contact|contactPlugin)["']|show-menu-by-longpress\s*=\s*["'](?:true|\{\{\s*true\s*\}\})["']/i
const shareApi = /\b(?:onShareAppMessage|onShareTimeline|showShareMenu|shareFileMessage|shareVideoMessage|openCustomerServiceChat)\b/
const hidesShareMenu = /\b(?:hideSharing\(\)|onShow:\s*hideSharing\b)/
const routeReference = /\/(pages\/[\w-]+\/[\w-]+)\b/g

const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name)
    const relative = path.relative(root, absolute).split(path.sep).join('/')
    if (entry.isDirectory()) {
      walk(absolute)
      continue
    }
    if (!entry.isFile() || !/\.(?:ts|wxml)$/.test(entry.name)) continue
    const source = fs.readFileSync(absolute, 'utf8')
    if (entry.name.endsWith('.wxml')) {
      const page = relative.slice(0, -'.wxml'.length)
      if (/\{\{[^}]*\.(?:trim|slice|map|filter)\s*\(/.test(source)) {
        errors.push('WXML 中包含不支持的方法调用：' + relative)
      }
      if (socialPage.test(page)) errors.push('仍有社交页面文件：' + relative)
      if (shareButton.test(source)) errors.push('仍有分享或联系按钮：' + relative)
    }
    if (shareApi.test(source)) errors.push('仍有分享或联系接口：' + relative)
    for (const [, target] of source.matchAll(routeReference)) {
      if (!registeredPages.has(target)) errors.push('跳转目标未注册：' + relative + ' → ' + target)
    }
  }
}

for (const directory of ['pages', 'components', 'custom-tab-bar']) walk(path.join(root, directory))

const clientPolicy = fs.readFileSync(path.join(root, 'config/personal-use.js'), 'utf8')
const serverPolicy = fs.readFileSync(path.join(root, '../cloudfunctions/api/lib/personal-use.js'), 'utf8')
if (!policy.personalOnly || serverPolicy !== clientPolicy) errors.push('个人版客户端与云端的功能配置必须一致')
for (const page of appConfig.pages) {
  const scriptPath = path.join(root, page + '.ts')
  const configPath = path.join(root, page + '.json')
  if (fs.existsSync(scriptPath) && !hidesShareMenu.test(fs.readFileSync(scriptPath, 'utf8'))) {
    errors.push('页面未隐藏微信转发菜单：' + page)
  }
  if (fs.existsSync(configPath)) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    if (config.enableShareAppMessage || config.enableShareTimeline) errors.push('页面启用了微信转发：' + page)
  }
}

if (errors.length) {
  console.error(errors.map((message) => `- ${message}`).join('\n'))
  process.exit(1)
}

console.log(`结构检查通过：${appConfig.pages.length} 个页面、${tabPages.length} 个主 Tab、${policy.actions.length} 个业务 Action。`)
