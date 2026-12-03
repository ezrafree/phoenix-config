const test = require('node:test')
const assert = require('node:assert/strict')
const { createPhoenix, rect } = require('./helpers/phoenix')

function setup(settings = {}) {
  return createPhoenix({
    screens: [
      { frame: rect(0, 0, 100, 100), visibleFrame: rect(0, 0, 100, 100) },
    ],
    windows: [{ id: 'w', frame: rect(0, 0, 10, 10) }],
    settings,
  })
}

const plain = value => JSON.parse(JSON.stringify(value))

test('commands use the configured path and the encoding wobblyctl takes', () => {
  const phoenix = setup({ WOBBLYCTL_PATH: '/tmp/fake-wobblyctl' })
  const noop = () => {}
  phoenix.context.queryWobblyFocusedFrame(5, noop)
  phoenix.context.queryWobblyWindowFrame(6, noop)
  phoenix.context.requestWobblyMove(6, rect(-10.5, 20, 300, 400), noop)
  assert.deepEqual(
    phoenix.tasks.map(task => [task.launchPath, ...task.args]),
    [
      ['/tmp/fake-wobblyctl', 'frame', '--focused', '--pid', '5'],
      ['/tmp/fake-wobblyctl', 'frame', '--window-id', '6'],
      [
        '/tmp/fake-wobblyctl',
        'move',
        '--window-id',
        '6',
        '--to',
        '-10.5',
        '20',
        '300',
        '400',
      ],
    ]
  )
})

test('the last JSON line of the output is the result', () => {
  const phoenix = setup()
  const results = []
  phoenix.context.requestWobblyMove(1, rect(0, 0, 1, 1), r => results.push(r))
  phoenix.respond(
    phoenix.tasks[0],
    'warning\n{"outcome":"failed","reason":"busy"}\n',
    1
  )
  assert.deepEqual(plain(results), [{ outcome: 'failed', reason: 'busy' }])
})

test('missing or unreadable output is unavailable', () => {
  const phoenix = setup()
  const results = []
  for (const output of ['', 'oops', '{"no":"outcome"}']) {
    phoenix.context.requestWobblyMove(1, rect(0, 0, 1, 1), r => results.push(r))
    phoenix.respond(phoenix.openTasks()[0], output, 127)
  }
  assert.deepEqual(
    results.map(result => result.outcome),
    ['unavailable', 'unavailable', 'unavailable']
  )
})

test('a client that cannot be launched is unavailable', () => {
  const phoenix = setup()
  phoenix.context.Task.run = () => {
    throw new Error('launch path not accessible')
  }
  const results = []
  phoenix.context.requestWobblyMove(1, rect(0, 0, 1, 1), r => results.push(r))
  assert.equal(results[0].outcome, 'unavailable')
})

test('invocation deadlines terminate the client and report a client timeout', () => {
  const phoenix = setup()
  const results = []
  phoenix.context.queryWobblyWindowFrame(1, r => results.push(['frame', r]))
  phoenix.context.requestWobblyMove(1, rect(0, 0, 1, 1), r =>
    results.push(['move', r])
  )
  phoenix.advance(999)
  assert.equal(results.length, 0)
  phoenix.advance(1)
  phoenix.advance(3999)
  assert.equal(results.length, 1)
  phoenix.advance(1)
  assert.deepEqual(plain(results), [
    ['frame', { outcome: 'timeout', reason: 'client_timeout' }],
    ['move', { outcome: 'timeout', reason: 'client_timeout' }],
  ])
  assert.ok(phoenix.tasks.every(task => task.terminated))

  // an answer after the deadline is ignored
  phoenix.respond(phoenix.tasks[1], { outcome: 'completed' })
  assert.equal(results.length, 2)
})

test('a completed frame answer without its fields is not a resolved window', () => {
  const phoenix = setup()
  const results = []
  phoenix.context.queryWobblyFocusedFrame(1, r => results.push(r))
  phoenix.respond(phoenix.tasks[0], { outcome: 'completed', windowId: 3 })
  assert.deepEqual(plain(results), [
    { outcome: 'failed', reason: 'invalid_response' },
  ])
})
