type TrackRect = {
  left: number
  width: number
}

type SliderRuntime = {
  rect: TrackRect | null
  dragging: boolean
  pendingCommit: boolean
  lastClientX: number | null
  lastEmitted: number | null
}

const runtimes = new WeakMap<object, SliderRuntime>()

const runtimeOf = (instance: object): SliderRuntime => {
  let state = runtimes.get(instance)
  if (!state) {
    state = { rect: null, dragging: false, pendingCommit: false, lastClientX: null, lastEmitted: null }
    runtimes.set(instance, state)
  }
  return state
}

export const clampSliderValue = (raw: number, min: number, max: number, step: number): number => {
  const safeStep = step > 0 ? step : 1
  const snapped = min + Math.round((raw - min) / safeStep) * safeStep
  return Math.max(min, Math.min(max, snapped))
}

export const sliderPercent = (value: number, min: number, max: number): number => {
  const span = Math.max(1, max - min)
  const ratio = (value - min) / span
  return Math.max(0, Math.min(100, Math.round(ratio * 1000) / 10))
}

export const valueAtClientX = (clientX: number, rect: TrackRect, min: number, max: number, step: number): number => {
  if (rect.width <= 0) return clampSliderValue(min, min, max, step)
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  return clampSliderValue(min + ratio * (max - min), min, max, step)
}

const clientXOf = (event: WechatMiniprogram.TouchEvent): number | null => {
  const touch = event.touches?.[0] || event.changedTouches?.[0]
  return typeof touch?.clientX === 'number' ? touch.clientX : null
}

Component({
  properties: {
    value: { type: Number, value: 0 },
    min: { type: Number, value: 0 },
    max: { type: Number, value: 2000 },
    step: { type: Number, value: 50 },
    disabled: { type: Boolean, value: false },
    showScale: { type: Boolean, value: true },
  },
  data: {
    displayValue: 0,
    percent: 0,
    midLabel: '1000ml',
    dragging: false,
  },
  observers: {
    'value, min, max'(value: number, min: number, max: number) {
      const state = runtimeOf(this)
      const mid = Math.round((min + max) / 2)
      const midLabel = `${mid}ml`
      if (state.dragging) {
        if (this.data.midLabel !== midLabel) this.setData({ midLabel })
        return
      }
      const next = clampSliderValue(Number(value || 0), min, max, this.properties.step)
      this.setData({
        displayValue: next,
        percent: sliderPercent(next, min, max),
        midLabel,
      })
    },
  },
  lifetimes: {
    ready() {
      const run = () => this.measureTrack()
      if (typeof wx !== 'undefined' && typeof wx.nextTick === 'function') wx.nextTick(run)
      else run()
    },
    detached() {
      runtimes.delete(this)
    },
  },
  methods: {
    measureTrack(onReady?: (rect: TrackRect) => void) {
      if (typeof this.createSelectorQuery !== 'function') return
      const query = this.createSelectorQuery()
      query.select('.slider-track').boundingClientRect((rect: WechatMiniprogram.BoundingClientRectCallbackResult | null) => {
        if (!rect || rect.width <= 0) return
        const nextRect: TrackRect = { left: rect.left, width: rect.width }
        runtimeOf(this).rect = nextRect
        onReady?.(nextRect)
      }).exec()
    },
    applyClientX(clientX: number, rect: TrackRect, commit: boolean) {
      const state = runtimeOf(this)
      const { min, max, step } = this.properties
      const next = valueAtClientX(clientX, rect, min, max, step)
      const percent = sliderPercent(next, min, max)
      if (next !== this.data.displayValue || percent !== this.data.percent) {
        this.setData({ displayValue: next, percent })
      }
      if (commit) {
        state.lastEmitted = next
        this.triggerEvent('change', { value: next })
      } else if (state.lastEmitted !== next) {
        state.lastEmitted = next
        this.triggerEvent('changing', { value: next })
      }
    },
    onTouchStart(event: WechatMiniprogram.TouchEvent) {
      if (this.properties.disabled) return
      const clientX = clientXOf(event)
      if (clientX === null) return
      const state = runtimeOf(this)
      state.dragging = true
      state.pendingCommit = false
      state.lastClientX = clientX
      state.lastEmitted = null
      this.setData({ dragging: true })
      if (state.rect) {
        this.applyClientX(clientX, state.rect, false)
      }
      this.measureTrack((freshRect) => {
        if (state.dragging && state.lastClientX !== null) {
          this.applyClientX(state.lastClientX, freshRect, false)
        } else if (state.pendingCommit && state.lastClientX !== null) {
          state.pendingCommit = false
          this.applyClientX(state.lastClientX, freshRect, true)
        }
      })
    },
    onTouchMove(event: WechatMiniprogram.TouchEvent) {
      if (this.properties.disabled) return
      const state = runtimeOf(this)
      if (!state.dragging) return
      const clientX = clientXOf(event)
      if (clientX === null) return
      state.lastClientX = clientX
      if (state.rect) {
        this.applyClientX(clientX, state.rect, false)
      }
    },
    finishDrag(event: WechatMiniprogram.TouchEvent) {
      if (this.properties.disabled) return
      const state = runtimeOf(this)
      if (!state.dragging) return
      const clientX = clientXOf(event) ?? state.lastClientX
      state.dragging = false
      this.setData({ dragging: false })
      if (clientX === null) {
        this.triggerEvent('change', { value: this.data.displayValue })
        return
      }
      state.lastClientX = clientX
      if (state.rect) {
        this.applyClientX(clientX, state.rect, true)
      } else {
        state.pendingCommit = true
        this.measureTrack((freshRect) => {
          if (!state.pendingCommit || state.lastClientX === null) return
          state.pendingCommit = false
          this.applyClientX(state.lastClientX, freshRect, true)
        })
      }
    },
    onTouchEnd(event: WechatMiniprogram.TouchEvent) {
      this.finishDrag(event)
    },
    onTouchCancel(event: WechatMiniprogram.TouchEvent) {
      this.finishDrag(event)
    },
  },
})
