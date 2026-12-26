import { MAIN_TABS } from '../../../utils/navigation'

const rootRoutes = new Set(MAIN_TABS.map(tab => tab.pagePath.slice(1)))

Component({
  properties: {
    title: { type: String, value: '' },
    subtitle: { type: String, value: '' },
    interceptBack: { type: Boolean, value: false },
  },
  data: { showBack: false },
  lifetimes: {
    attached() {
      const pages = getCurrentPages()
      const route = pages[pages.length - 1]?.route || ''
      this.setData({ showBack: Boolean(route && !rootRoutes.has(route)) })
    },
  },
  methods: {
    goBack() {
      if (this.properties.interceptBack) { this.triggerEvent('back'); return }
      if (getCurrentPages().length > 1) {
        wx.navigateBack()
        return
      }
      wx.switchTab({ url: '/pages/home/index' })
    },
  },
})
