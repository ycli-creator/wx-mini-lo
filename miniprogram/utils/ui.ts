export const hideSharing = () => {
  if (typeof wx.hideShareMenu === 'function') wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
}

export const showSuccess = (title: string) => wx.showToast({ title, icon: 'success', duration: 1800 })

export const showError = (error: unknown) => {
  const title = error instanceof Error ? error.message : '操作失败，请稍后再试'
  wx.showToast({ title, icon: 'none', duration: 2400 })
}

type PageWithTabBar = WechatMiniprogram.Page.Instance<{}, {}> & {
  getTabBar?: () => WechatMiniprogram.Component.TrivialInstance
}

export const setActiveTab = (page: WechatMiniprogram.Page.Instance<{}, {}>, selected: number) => {
  const pageWithTabBar = page as PageWithTabBar
  pageWithTabBar.getTabBar?.()?.setData({ selected, visible: true })
}

export const setTabBarVisible = (page: WechatMiniprogram.Page.Instance<{}, {}>, visible: boolean) => {
  const pageWithTabBar = page as PageWithTabBar
  pageWithTabBar.getTabBar?.()?.setData({ visible })
}
