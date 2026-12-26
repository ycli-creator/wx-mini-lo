Component({
  options: { virtualHost: true },
  properties: {
    mood: Object,
    size: { type: String, value: '38rpx' },
    sculpted: Boolean,
    playing: Boolean,
  },
  data: { failedSrc: '', readyAnimation: '', failedAnimation: '' },
  observers: {
    playing(playing: boolean) {
      if (!playing && (this.data.readyAnimation || this.data.failedAnimation)) {
        this.setData({ readyAnimation: '', failedAnimation: '' })
      }
    },
  },
  methods: {
    animationLoaded(event: WechatMiniprogram.ImageLoad) {
      const src = event.currentTarget.dataset.src
      if (this.data.playing && src === this.data.mood?.animAsset && src !== this.data.failedAnimation) {
        this.setData({ readyAnimation: src })
      }
    },
    imageFailed(event: WechatMiniprogram.ImageError) {
      const src = event.currentTarget.dataset.src
      if (src === this.data.mood?.staticAsset) this.setData({ failedSrc: src })
      if (this.data.playing && src === this.data.mood?.animAsset) this.setData({ failedAnimation: src, readyAnimation: '' })
    },
  },
})
