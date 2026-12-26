import { lovePointsService } from '../../services/love-points'
import { createInitialState } from '../../store/state'
import type { LedgerEntry } from '../../types/index'
import { showError, hideSharing } from '../../utils/ui'

Page({
  data: {
    state: createInitialState(),
    entries: [] as LedgerEntry[],
    loading: true,
    loadError: false,
  },
  async onShow() {
    hideSharing()
    await this.refresh()
  },
  async refresh() {
    this.setData({ loading: true, loadError: false })
    try {
      const state = await lovePointsService.getState()
      this.setData({ state, entries: state.ledger.filter(entry => entry.type === 'personal'), loading: false })
    } catch (error) { this.setData({ loading: false, loadError: true }); showError(error) }
  },
  goRewards() { wx.setStorageSync('love-points-task-view', 'shop'); wx.switchTab({ url: '/pages/task/index' }) },
  goHome() { wx.switchTab({ url: '/pages/home/index' }) },
})
