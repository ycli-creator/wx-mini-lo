import { isCloudEnabled } from '../../config/env'
import { lovePointsService } from '../../services/love-points'
import { diaryService } from '../../services/diary'
import { clearRecoveries, recoveryCount, prepareClose, closeAccount } from '../../services/account'
import { hideSharing, showError, showSuccess } from '../../utils/ui'

Page({
  data: { cloud: isCloudEnabled(), nickname: '', count: 0, loading: true, loadError: false, busy: false, closing: false },
  scope: '',
  async onShow() {
    hideSharing()
    await this.refresh()
  },
  async refresh() {
    if (this.data.busy) return
    this.setData({ loading: true, loadError: false })
    try {
      const [state, scope] = await Promise.all([lovePointsService.getState(), diaryService.recoveryScope()])
      this.scope = scope
      this.setData({ nickname: state.profile.nickname, count: recoveryCount(scope), loading: false })
    } catch (error) {
      this.setData({ loading: false, loadError: true })
      showError(error)
    }
  },
  editProfile() {
    if (!this.data.busy) wx.navigateTo({ url: '/pages/profile/edit' })
  },
  async clearDrafts() {
    if (this.data.busy || !this.scope) return
    if (!this.data.count) return wx.showToast({ title: '没有日记暂存', icon: 'none' })
    this.setData({ busy: true })
    try {
      const result = await wx.showModal({
        title: '清除本机日记暂存？', content: `将丢弃 ${this.data.count} 条未保存的编辑。已保存的日记和草稿不受影响。`,
        confirmText: '清除', confirmColor: '#b72f46',
      })
      if (!result.confirm) return
      clearRecoveries(this.scope)
      this.setData({ count: recoveryCount(this.scope) })
      showSuccess('暂存已清除')
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  async close() {
    if (this.data.busy || !this.scope) return
    this.setData({ busy: true })
    try {
      const first = await wx.showModal({
        title: '注销 Love Points 账号？',
        content: '将永久删除个人资料、日记、日历、待办、积分、心愿、文档和本机暂存。旧版共同空间及无法核实归属的旧附件会保留。',
        confirmText: '继续注销', cancelText: '取消', confirmColor: '#b72f46',
      })
      if (!first.confirm) return
      const { ticket } = await prepareClose()
      if (!ticket) throw new Error('请重新确认注销账号')
      const final = await wx.showModal({
        title: '确认永久注销？',
        content: this.data.cloud ? '删除后无法恢复。再次使用同一微信重新开始，个人空间将为空。此操作不会注销微信账号。' : '本机个人数据删除后无法恢复。',
        confirmText: '确认注销', cancelText: '取消', confirmColor: '#b72f46',
      })
      if (!final.confirm) return
      this.setData({ closing: true })
      await closeAccount(ticket)
      wx.reLaunch({ url: '/pages/start/index?account=closed' })
    } catch (error) {
      if (this.data.closing) wx.reLaunch({ url: '/pages/start/index?account=resume' })
      else showError(error)
    } finally { this.setData({ busy: false, closing: false }) }
  },
})
