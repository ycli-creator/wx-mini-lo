import type { MoodCelebration } from '../../../utils/mood-selection'

const HOLD_MS = 2200
const EXIT_MS = 220
const timers = new WeakMap<object, ReturnType<typeof setTimeout>>()

// Polar slots keep the ornaments around the face at every screen width.
const ornaments = [
  { angle: -56, radius: 181, size: 20, delay: -420 },
  { angle: -16, radius: 207, size: 15, delay: -960 },
  { angle: 38, radius: 185, size: 28, delay: -230 },
  { angle: 81, radius: 219, size: 13, delay: -1110 },
  { angle: 127, radius: 191, size: 21, delay: -660 },
  { angle: 209, radius: 185, size: 16, delay: -1440 },
  { angle: 266, radius: 210, size: 24, delay: -830 },
]

Component({
  properties: { visible: Boolean, celebration: Object },
  data: {
    scenes: [] as MoodCelebration[],
    closing: false,
    animStatus: 'loading',
    ornaments,
  },
  observers: {
    'visible, celebration'(visible: boolean, scene: MoodCelebration | null) {
      if (!visible || !scene) { this.stop(); return }
      if (scene.id === this.data.scenes[0]?.id) return
      this.clearTimer()
      this.setData({ scenes: [scene], closing: false, animStatus: 'loading' })
      timers.set(this, setTimeout(() => {
        if (this.data.scenes[0]?.id === scene.id) this.dismiss()
      }, HOLD_MS))
      if (typeof wx !== 'undefined' && typeof wx.vibrateShort === 'function') wx.vibrateShort({ type: 'light' })
    },
  },
  lifetimes: { detached() { this.clearTimer() } },
  pageLifetimes: { hide() { this.stop() } },
  methods: {
    clearTimer() {
      const timer = timers.get(this)
      if (timer !== undefined) clearTimeout(timer)
      timers.delete(this)
    },
    stop() {
      this.clearTimer()
      if (this.data.scenes.length) this.setData({ scenes: [], closing: false })
    },
    dismiss() {
      const scene = this.data.scenes[0]
      if (!scene || this.data.closing) return
      this.clearTimer()
      this.setData({ closing: true })
      timers.set(this, setTimeout(() => {
        if (this.data.scenes[0]?.id !== scene.id) return
        this.stop()
        this.triggerEvent('close', { id: scene.id })
      }, EXIT_MS))
    },
    animLoaded(event: WechatMiniprogram.ImageLoad) {
      if (this.data.animStatus === 'loading' && event.currentTarget.dataset.id === this.data.scenes[0]?.id) this.setData({ animStatus: 'ready' })
    },
    animFailed(event: WechatMiniprogram.ImageError) {
      if (event.currentTarget.dataset.id === this.data.scenes[0]?.id) this.setData({ animStatus: 'failed' })
    },
    noop() {},
  },
})
