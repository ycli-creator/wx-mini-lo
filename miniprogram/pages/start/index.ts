import { hideSharing, showError } from '../../utils/ui'
import { closeAccount, restartAccount } from '../../services/account'

Page({
  data: { status: '', busy: false },
  onLoad(options: { account?: string }) {
    if (options.account === 'closed') this.setData({ status: 'closed' })
    if (options.account === 'resume') void this.resume()
  },
  onShow() {
    hideSharing()
    if (!this.data.status) wx.switchTab({ url: '/pages/home/index' })
  },
  async resume() {
    if (this.data.busy) return
    this.setData({ busy: true, status: 'closing' })
    try {
      await closeAccount()
      this.setData({ status: 'closed' })
    } catch (error) {
      this.setData({ status: 'error' })
      showError(error)
    } finally { this.setData({ busy: false }) }
  },
  async restart() {
    if (this.data.busy || this.data.status !== 'closed') return
    this.setData({ busy: true })
    try {
      await restartAccount()
      this.home()
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  home() { wx.reLaunch({ url: '/pages/home/index' }) },
})
