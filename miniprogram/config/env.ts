export const CLOUD_ENV_ID = 'cloud1-d8grmd06k6e68e512'

export const WECHAT_APP_ID = 'wx2f2b626c271ccbcc'

export const API_FUNCTION_NAME = 'api'

export const APP_VERSION = '0.4.2'

// Enable only after the diary/private/ storage rules have been verified with two users.
export const DIARY_PRIVATE_MEDIA_ENABLED = false
// Photo ACL verified with two WeChat identities on 2026-12-25.
export const DIARY_CLOUD_PHOTOS_ENABLED = true

export const COMMUNITY_POLICY_VERSION = '2026-09-02'

type LovePointsTestRuntime = typeof globalThis & {
  __LOVE_POINTS_FORCE_LOCAL__?: boolean
}

export const isCloudEnabled = () =>
  Boolean(CLOUD_ENV_ID.trim()) && !(globalThis as LovePointsTestRuntime).__LOVE_POINTS_FORCE_LOCAL__
