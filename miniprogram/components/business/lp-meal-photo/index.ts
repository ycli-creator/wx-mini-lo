import { forgetMealPhotoUrl } from '../../../services/meal-media'

Component({
  properties: {
    src: {
      type: String,
      value: '',
      observer(next: string, previous: string) {
        if (next !== previous) this.setData({ status: 'loading' })
      },
    },
    label: { type: String, value: '餐食照片' },
  },
  data: { status: 'loading' },
  methods: {
    imageLoaded(event: WechatMiniprogram.ImageLoad) {
      if (event.currentTarget.dataset.src === this.data.src) this.setData({ status: 'loaded' })
    },
    imageFailed(event: WechatMiniprogram.ImageError) {
      if (event.currentTarget.dataset.src !== this.data.src) return
      forgetMealPhotoUrl(this.data.src)
      this.setData({ status: 'failed' })
    },
    preview() {
      if (this.data.status === 'loaded') this.triggerEvent('preview', { url: this.data.src })
    },
  },
})
