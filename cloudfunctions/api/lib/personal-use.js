// The client and cloud function ship separately. The structure check compares these copies.
const actions = [
  'auth.login',
  'account.prepare',
  'account.close',
  'account.restart',
  'home.summary',
  'points.summary',
  'points.ledger',
  'profile.update',
  'records.list',
  'records.save',
  'records.delete',
  'health.read',
  'health.change',
  'health.statistics',
  'diary.list',
  'diary.save',
  'diary.history',
  'diary.scope',
  'task.list',
  'task.create',
  'task.update',
  'task.media.add',
  'task.submit',
  'task.review',
  'reward.list',
  'reward.create',
  'reward.redeem',
  'reward.refund.request',
  'reward.refund.review',
  'documents.list',
  'documents.detail',
  'documents.groups',
  'documents.groups.create',
  'documents.lock',
  'documents.unlock',
  'documents.save'
]

const isPersonalAction = (action, payload) =>
  actions.includes(action) && !(action === 'health.change' && payload.kind === 'share.settings')

module.exports = { personalOnly: true, actions, isPersonalAction }
