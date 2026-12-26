import { lovePointsService } from '../../services/love-points'
import { createInitialState } from '../../store/state'
import type { Reward, RewardRedemption } from '../../types/index'
import { showError, showSuccess, hideSharing } from '../../utils/ui'

Page({
  data: { state: createInitialState(), reward: null as Reward | null, rewardId: '', redemption: null as RewardRedemption | null, canRefund: false, loading: true, loadError: false, busy: false },
  onLoad(query: Record<string, string | undefined>) { if (query.id) this.setData({ rewardId: query.id }) },
  async onShow() {
    hideSharing()
    await this.refresh()
  },
  async refresh() {
    this.setData({ loading: true, loadError: false })
    try {
      const state = await lovePointsService.getState()
      const reward = state.rewards.find((item) => item.id === this.data.rewardId && item.pointsType === 'personal')
      if (!reward) throw new Error('心愿不存在或已经下架')
      const redemption = state.redemptions.find((item) => item.rewardId === reward.id && item.requesterIsSelf)
      if (!redemption) throw new Error('没有找到这条兑换记录')
      const canRefund = redemption.status === 'active'
        && (redemption.refundStatus !== 'requested' || redemption.refundCanReview)
      this.setData({ state, reward, redemption, canRefund, loading: false })
    } catch (error) { this.setData({ loading: false, loadError: true }); showError(error) }
  },
  async refund() {
    const { reward, redemption, busy, canRefund } = this.data
    if (busy || !canRefund || !reward || !redemption) return
    this.setData({ busy: true })
    try {
      if (redemption.refundStatus !== 'requested') await lovePointsService.requestRefund(reward.id)
      await lovePointsService.approveRefund(reward.id)
      showSuccess('积分已退回')
      await this.refresh()
    } catch (error) {
      await this.refresh()
      if (this.data.redemption?.refundStatus !== 'approved') showError(error)
    } finally { this.setData({ busy: false }) }
  },
  goRewards() { wx.setStorageSync('love-points-task-view', 'shop'); wx.switchTab({ url: '/pages/task/index' }) },
})
