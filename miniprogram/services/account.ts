import { runAction } from './client'
import { isCloudEnabled } from '../config/env'
import { resetState } from '../store/state'

const closedKey = 'love-points-local-closed'
const recoveryKeys = (scope: string) => wx.getStorageInfoSync().keys.filter(key =>
  key.startsWith(`diary-recovery-v2:${scope}:`) && wx.getStorageSync(key)?.entry)

export const recoveryCount = (scope: string) => recoveryKeys(scope).length
const mediaPaths = (keys: string[]) => {
  const paths = new Set<string>()
  const collect = (value: unknown, field = '') => {
    if (value && typeof value === 'object') {
      for (const [name, child] of Object.entries(value)) collect(child, name)
    } else if ((field === 'src' || field === 'drawing') && typeof value === 'string' && wx.env?.USER_DATA_PATH) {
      const root = wx.env.USER_DATA_PATH + '/'
      if (value.startsWith(root) && /^diary-media_[a-zA-Z0-9_]+\.[a-z0-9]{2,5}$/.test(value.slice(root.length))) paths.add(value)
    }
  }
  for (const key of keys) collect(wx.getStorageSync(key))
  return paths
}

// A recovery can point at a photo also used by a saved entry or a revision.
const removeKeys = (keys: string[]) => {
  const selected = new Set(keys)
  const retained = mediaPaths(wx.getStorageInfoSync().keys.filter(key => !selected.has(key)
    && (key.startsWith('diary-') || key === 'love-points-diary-demo-v1')))
  for (const path of mediaPaths(keys)) {
    if (retained.has(path)) continue
    try { wx.getFileSystemManager().unlinkSync(path) }
    catch (error) {
      const message = (error as { errMsg?: string })?.errMsg || String(error)
      if (!/no such file|not exist|ENOENT/i.test(message)) throw new Error('本机文件清理失败，请重试')
    }
  }
  for (const key of keys) wx.removeStorageSync(key)
}

export const clearRecoveries = (scope: string) => removeKeys(recoveryKeys(scope))

const clearDeviceData = (scope: string) => {
  const local = !isCloudEnabled()
  if (local ? scope !== 'local-demo' : !/^[0-9a-f]{64}$/.test(scope)) throw new Error('账号信息无效')
  removeKeys(wx.getStorageInfoSync().keys.filter(key =>
    key.startsWith(`diary-recovery-v2:${scope}:`) || key.startsWith(`diary-device-photos-v1:${scope}:`)
    || key === `diary-templates:${scope}` || key === 'love-points-task-view'
    || (local && ['love-points-diary-demo-v1', 'love-points-health-local-v1', 'love-points-personal-v1'].includes(key))))
}

export const prepareClose = () => runAction('account.prepare', {}, () => ({ ticket: 'local' }))

export const closeAccount = async (ticket?: string) => {
  let payload = ticket ? { ticket, confirm: true } : {}
  for (;;) {
    const result = await runAction<{ done: boolean; scope?: string }>('account.close', payload, () => {
      if (ticket !== 'local' && !wx.getStorageSync(closedKey)) throw new Error('请重新确认注销账号')
      wx.setStorageSync(closedKey, true)
      return { done: true, scope: 'local-demo' }
    })
    if (result.done) {
      clearDeviceData(result.scope || '')
      return
    }
    payload = {}
  }
}

export const restartAccount = () => runAction('account.restart', {}, () => {
  if (!wx.getStorageSync(closedKey)) throw new Error('请重新打开小程序')
  resetState()
  wx.removeStorageSync(closedKey)
  return { started: true }
})
