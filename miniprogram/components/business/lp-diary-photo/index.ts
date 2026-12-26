import { diaryMediaUrl } from '../../../services/diary-media'

Component({
  properties: { src: String },
  data: { url: '', failed: false, retried: false },
  observers: {
    src(src: string) { void this.resolvePhoto(src, false) },
  },
  methods: {
    async resolvePhoto(src: string, retried: boolean) {
      this.setData({ url: '', failed: false, retried })
      if (!src) return
      try {
        const url = await diaryMediaUrl(src)
        if (src === this.data.src) this.setData({ url })
      } catch {
        if (src === this.data.src) this.setData({ failed: true })
      }
    },
    imageError(event: WechatMiniprogram.ImageError) {
      if (event.currentTarget.dataset.url !== this.data.url) return
      if (!this.data.retried && this.data.src.startsWith('cloud://')) void this.resolvePhoto(this.data.src, true)
      else this.setData({ failed: true, url: '' })
    },
    retry() { void this.resolvePhoto(this.data.src, false) },
  },
})
