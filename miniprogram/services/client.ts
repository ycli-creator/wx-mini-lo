import * as policy from '../config/personal-use.js'
import { API_FUNCTION_NAME, isCloudEnabled } from '../config/env'
import type { ApiResult } from '../types/index'

const retryableActions = new Set([
  'auth.login', 'home.summary', 'points.summary', 'points.ledger',
  'invite.pending', 'invite.status', 'task.list', 'reward.list',
  'documents.list', 'documents.groups', 'documents.detail',
  'community.list', 'records.list', 'health.read', 'health.partnerCalendar', 'diary.list',
  'health.change', // Both attempts carry the same operationId.
  'heat.summary', 'chat.list', 'chat.unread',
  'share.resolve',
  'notifications.list', 'friends.search', 'friends.list', 'relationship.list', 'achievements.list',
])

const silentActions = new Set(['documents.lock', 'documents.unlock', 'diary.scope'])

export const runAction = async <T>(
  action: string,
  payload: Record<string, unknown>,
  localAction: () => T | Promise<T>,
  options: { silent?: boolean } = {},
): Promise<T> => {
  if (policy.personalOnly && !policy.isPersonalAction(action, payload)) {
    throw new Error('当前版本仅支持个人使用')
  }
  if (!isCloudEnabled()) {
    if (!action.startsWith('account.') && wx.getStorageSync('love-points-local-closed')) {
      wx.reLaunch({ url: '/pages/start/index?account=resume' })
      throw new Error('账号已注销')
    }
    return localAction()
  }

  let loadingShown = false
  const loadingTimer = options.silent || silentActions.has(action) ? undefined : setTimeout(() => {
    loadingShown = true
    wx.showLoading({ title: '正在同步', mask: true })
  }, 180)
  const invoke = () => wx.cloud.callFunction({ name: API_FUNCTION_NAME, data: { action: policy.personalOnly ? 'personal.' + action : action, payload } })
  let response: Awaited<ReturnType<typeof wx.cloud.callFunction>>
  try {
    try {
      response = await invoke()
    } catch (error) {
      if (!retryableActions.has(action)) throw error
      response = await invoke()
    }
  } finally {
    if (loadingTimer !== undefined) clearTimeout(loadingTimer)
    if (loadingShown) wx.hideLoading()
  }
  const result = response.result as ApiResult<T>
  if (result?.code === 'ACCOUNT_CLOSED' || result?.code === 'ACCOUNT_CLOSING') {
    wx.reLaunch({ url: '/pages/start/index?account=resume' })
  }
  if (!result?.ok) throw new Error(result?.message || '请求失败，请稍后重试')
  return result.data
}

// Keep existing storage directories and give new files a verifiable owner prefix.
export const mediaPrefix = async () => {
  const scope = await runAction('diary.scope', {}, () => '')
  if (!/^[a-f0-9]{64}$/.test(scope)) throw new Error('请重新同步账号后上传')
  return scope.slice(0, 32) + '_'
}
