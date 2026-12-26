import { hideSharing } from '../../utils/ui'

import { APP_VERSION } from '../../config/env'

Page({
  onShow: hideSharing,
  data: { appVersion: APP_VERSION },
  openAccount() { wx.navigateTo({ url: '/pages/settings/account' }) },
  openPolicies() { wx.navigateTo({ url: '/pages/legal/index' }) },
})
