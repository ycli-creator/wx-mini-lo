import { lovePointsService } from '../../services/love-points'
import { createInitialState } from '../../store/state'
import type { AchievementItem } from '../../types/index'
import { buildAchievements } from '../../utils/achievements'
import { setActiveTab, showError, hideSharing } from '../../utils/ui'

Page({
  data: { state: createInitialState(), loading: true, loadError: false, achievements: [] as AchievementItem[] },
  async onShow() {
    hideSharing()
    setActiveTab(this, 2); await this.refresh()
  },
  async refresh() {
    this.setData({ loading: true, loadError: false })
    try {
      const state = await lovePointsService.getState()
      const achievements = buildAchievements(state).filter(item => item.category === 'task')
      this.setData({ state, achievements, loading: false })
    } catch (error) { this.setData({ loading: false, loadError: true }); showError(error) }
  },
  editProfile() { wx.navigateTo({ url: '/pages/profile/edit' }) },
  openPoints() { wx.navigateTo({ url: '/pages/points/index' }) },
  openDocuments() { wx.navigateTo({ url: '/pages/documents/index' }) },
  openSettings() { wx.navigateTo({ url: '/pages/settings/index' }) },
})
