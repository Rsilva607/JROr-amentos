import Database from 'better-sqlite3'

test('sqlite abre em memória no Node do Electron', () => {
  const db = new Database(':memory:')
  expect(db.prepare('select 1+1 as n').get()).toEqual({ n: 2 })
})
