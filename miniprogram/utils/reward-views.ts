import type { LovePointsState, Reward, RewardRedemption } from '../types/index'

export type RewardFilter = 'all' | 'available' | 'purchased' | 'refund'
export type DisplayReward = Reward & {
  enough: boolean
  redeemed: boolean
  statusLabel: string
  statusClass: string
}

const labels = {
  available: { statusLabel: '可兑换', statusClass: 'status-todo' },
  insufficient: { statusLabel: '积分不足', statusClass: 'status-warning' },
  pending: { statusLabel: '未完成兑换', statusClass: 'status-warning' },
  purchased: { statusLabel: '已兑换', statusClass: 'status-done' },
  refund: { statusLabel: '积分待退回', statusClass: 'status-pending' },
}

function rewardStatus(redemption: RewardRedemption | undefined, enough: boolean): keyof typeof labels {
  if (!redemption) return enough ? 'available' : 'insufficient'
  if (redemption.status === 'pending') return 'pending'
  if (redemption.refundStatus === 'requested') return 'refund'
  return 'purchased'
}

export function rewardsForFilter(state: LovePointsState, filter: RewardFilter): DisplayReward[] {
  const visible: DisplayReward[] = []
  for (const reward of state.rewards) {
    if (reward.pointsType !== 'personal') continue
    const enough = state.personalPoints >= reward.cost
    const redemption = state.redemptions.find(item => item.rewardId === reward.id && item.requesterIsSelf && item.status !== 'refunded')
    const status = rewardStatus(redemption, enough)
    const matches = filter === 'all' || filter === status || (filter === 'purchased' && redemption?.status === 'active')
    if (matches) visible.push({ ...reward, enough, redeemed: Boolean(redemption), ...labels[status] })
  }
  return visible
}
