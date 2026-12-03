const test = require('node:test')
const assert = require('node:assert/strict')
const { createPhoenix, rect } = require('./helpers/phoenix')

// Screen.all() order is deliberately not x order: sorted it is C, A, B
const SCREENS = [
  {
    name: 'A',
    frame: rect(0, 0, 2560, 1440),
    visibleFrame: rect(0, 40, 2560, 1400),
  },
  {
    name: 'B',
    frame: rect(2560, 0, 1280, 720),
    visibleFrame: rect(2560, 25, 1280, 700),
  },
  {
    name: 'C',
    frame: rect(-1280, -200, 1280, 720),
    visibleFrame: rect(-1280, -175, 1280, 700),
  },
]

const START = rect(400, 440, 800, 600)
const ON_B = rect(2560, 75, 800, 600)
const ON_C = rect(-1280, -125, 800, 600)

function setup({ animate = true, screens = SCREENS, windows } = {}) {
  return createPhoenix({
    screens,
    windows: windows || [{ id: 'w1', frame: START, pid: 101 }],
    settings: { ANIMATE_SCREEN_TRANSFERS: animate, DEBUG_MODE: false },
  })
}

const plain = value => JSON.parse(JSON.stringify(value))

function frameOf(phoenix, id = 'w1') {
  return plain(phoenix.windowById(id).frame())
}

function resolveFrame(phoenix, frame = START, windowId = 7) {
  const [task] = phoenix.openTasks('frame')
  assert.ok(task, 'expected a frame query')
  phoenix.respond(task, {
    outcome: 'completed',
    windowId,
    pid: 101,
    frame,
    inFlight: false,
  })
}

// What Wobbly does for a completed move: the real window ends at the
// destination, without Phoenix calling setFrame
function completeMove(phoenix, task, id = 'w1', outcome = 'completed') {
  const destination = phoenix.moveDestination(task)
  phoenix.windowById(id).currentFrame = destination
  phoenix.respond(task, {
    outcome,
    reason: outcome === 'cancelled' ? 'preempted' : null,
    windowId: Number(task.args[2]),
    frame: destination,
    animated: true,
  })
}

function assertCursorAndFocusOnce(phoenix, id = 'w1') {
  const frame = phoenix.windowById(id).frame()
  assert.equal(phoenix.count('mouse'), 1)
  assert.deepEqual(plain(phoenix.eventsOf('mouse')[0].point), {
    x: frame.x + frame.width / 2,
    y: frame.y + frame.height / 2,
  })
  assert.deepEqual(
    phoenix.eventsOf('focus').map(event => event.window),
    [id]
  )
}

function assertNoCursorOrFocus(phoenix) {
  assert.equal(phoenix.count('mouse'), 0)
  assert.equal(phoenix.count('focus'), 0)
}

// The final frame of the same presses with animation off
function instantResult(presses) {
  const phoenix = setup({ animate: false })
  for (const press of presses) phoenix.context[press]()
  return frameOf(phoenix)
}

test('with animation off, transfers are instant and never call wobblyctl', () => {
  const phoenix = setup({ animate: false })
  phoenix.context.moveToNextScreen()
  assert.equal(phoenix.tasks.length, 0)
  assert.deepEqual(frameOf(phoenix), ON_B)
  assertCursorAndFocusOnce(phoenix)

  const maximized = setup({
    animate: false,
    windows: [{ id: 'w1', frame: rect(0, 40, 2560, 1400) }],
  })
  maximized.context.moveToPreviousScreen()
  assert.equal(maximized.tasks.length, 0)
  assert.deepEqual(frameOf(maximized), rect(-1280, -175, 1280, 700))
})

test('a single monitor still moves the window to the adjacent Space', () => {
  const phoenix = setup({ screens: [SCREENS[0]] })
  phoenix.context.moveToNextScreen()
  phoenix.context.moveToPreviousScreen()
  assert.equal(phoenix.tasks.length, 0)
  assert.equal(phoenix.count('moveToSpace'), 2)
})

test('the window is resolved through the focused window and its pid', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  assert.equal(phoenix.tasks.length, 1)
  assert.equal(
    phoenix.tasks[0].launchPath,
    '/Applications/Wobbly.app/Contents/MacOS/wobblyctl'
  )
  assert.deepEqual(plain(phoenix.tasks[0].args), [
    'frame',
    '--focused',
    '--pid',
    '101',
  ])
})

for (const [name, answer] of [
  ['unavailable', { outcome: 'unavailable' }],
  ['disabled', { outcome: 'failed', reason: 'disabled' }],
  ['window_not_found', { outcome: 'failed', reason: 'window_not_found' }],
  ['an unreadable response', 'not json'],
  ['a client timeout', null],
]) {
  test(`an unresolved frame query (${name}) falls back to the instant transfer`, () => {
    const phoenix = setup()
    phoenix.context.moveToNextScreen()
    const [task] = phoenix.openTasks('frame')
    if (answer === null) {
      phoenix.advance(1000)
      assert.ok(task.terminated)
    } else {
      phoenix.respond(task, answer, 1)
    }
    assert.equal(phoenix.openTasks('move').length, 0)
    assert.equal(phoenix.tasks.length, 1)
    assert.deepEqual(frameOf(phoenix), instantResult(['moveToNextScreen']))
    assertCursorAndFocusOnce(phoenix)
    assert.deepEqual(phoenix.pending(), [])
  })
}

test('the move request precedes any frame change and uses the resolved ID', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, START, 42)
  const [move] = phoenix.openTasks('move')
  assert.deepEqual(plain(move.args), [
    'move',
    '--window-id',
    '42',
    '--to',
    '2560',
    '75',
    '800',
    '600',
  ])
  assert.equal(phoenix.count('setFrame'), 0)

  phoenix.respond(move, { outcome: 'failed', reason: 'busy' })
  const types = phoenix.events.map(event => event.type)
  assert.ok(types.indexOf('task') < types.indexOf('setFrame'))
  assert.equal(
    types.lastIndexOf('task'),
    types.indexOf('task') + 1,
    'only frame then move were requested'
  )
})

test('the destination comes from the logical frame, not the real one', () => {
  const phoenix = setup()
  // Wobbly parks the real window off-screen during a transition
  phoenix.windowById('w1').currentFrame = rect(-20000, -20000, 800, 600)
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, START)
  assert.deepEqual(phoenix.moveDestination(phoenix.openTasks('move')[0]), ON_B)
})

for (const outcome of ['completed', 'cancelled']) {
  test(`a ${outcome} move restores the cursor and focuses once`, () => {
    const phoenix = setup()
    phoenix.context.moveToNextScreen()
    resolveFrame(phoenix)
    completeMove(phoenix, phoenix.openTasks('move')[0], 'w1', outcome)
    assert.equal(phoenix.count('setFrame'), 0)
    assert.deepEqual(frameOf(phoenix), ON_B)
    assertCursorAndFocusOnce(phoenix)
    assert.deepEqual(phoenix.pending(), [])
  })
}

test('a superseded move does nothing and clears the pending state', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix)
  phoenix.respond(phoenix.openTasks('move')[0], { outcome: 'superseded' })
  assert.equal(phoenix.count('setFrame'), 0)
  assertNoCursorOrFocus(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

for (const [name, answer] of [
  ['failed: timeout', { outcome: 'failed', reason: 'timeout' }],
  [
    'failed: window_not_found',
    { outcome: 'failed', reason: 'window_not_found' },
  ],
  [
    'failed: geometry_mismatch',
    { outcome: 'failed', reason: 'geometry_mismatch' },
  ],
  ['failed: busy', { outcome: 'failed', reason: 'busy' }],
  ['failed: disabled', { outcome: 'failed', reason: 'disabled' }],
  [
    'failed: unsupported_window',
    { outcome: 'failed', reason: 'unsupported_window' },
  ],
  [
    'failed: ambiguous_window',
    { outcome: 'failed', reason: 'ambiguous_window' },
  ],
  ['unavailable', { outcome: 'unavailable' }],
  ['an unreadable response', ''],
]) {
  test(`a move result of ${name} applies the destination directly`, () => {
    const phoenix = setup()
    phoenix.context.moveToNextScreen()
    resolveFrame(phoenix)
    // Wobbly may or may not have moved the window already
    phoenix.windowById('w1').currentFrame = ON_B
    phoenix.respond(phoenix.openTasks('move')[0], answer, 1)
    assert.deepEqual(
      phoenix.eventsOf('setFrame').map(event => plain(event.frame)),
      [ON_B],
      'one direct setFrame and no relative instant transfer'
    )
    assert.equal(phoenix.count('maximize'), 0)
    assert.deepEqual(frameOf(phoenix), ON_B)
    assertCursorAndFocusOnce(phoenix)
    assert.deepEqual(phoenix.pending(), [])
  })
}

test('three presses in one direction land where three instant presses do', () => {
  const phoenix = setup()
  phoenix.windowById('w1').currentFrame = rect(400, 240, 800, 600)
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, rect(400, 240, 800, 600))
  phoenix.context.moveToNextScreen()
  phoenix.context.moveToNextScreen()

  const moves = phoenix.openTasks('move')
  // A -> B -> C (wrapping) -> A, the top edge kept below B's menu bar
  assert.deepEqual(
    moves.map(task => phoenix.moveDestination(task)),
    [
      rect(2560, 25, 800, 600),
      rect(-1280, -175, 800, 600),
      rect(400, 340, 800, 600),
    ]
  )
  phoenix.respond(moves[0], { outcome: 'superseded' })
  phoenix.respond(moves[1], { outcome: 'superseded' })
  assert.equal(phoenix.pending().length, 1)
  completeMove(phoenix, moves[2])

  const instant = setup({
    animate: false,
    windows: [{ id: 'w1', frame: rect(400, 240, 800, 600) }],
  })
  for (let press = 0; press < 3; press++) instant.context.moveToNextScreen()
  assert.deepEqual(frameOf(phoenix), frameOf(instant))
  assert.deepEqual(frameOf(phoenix), rect(400, 340, 800, 600))
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

test('Left then Right returns to the starting monitor and frame', () => {
  const phoenix = setup()
  phoenix.context.moveToPreviousScreen()
  resolveFrame(phoenix)
  phoenix.context.moveToNextScreen()

  const moves = phoenix.openTasks('move')
  assert.deepEqual(
    moves.map(task => phoenix.moveDestination(task)),
    [ON_C, START]
  )
  phoenix.respond(moves[0], { outcome: 'superseded' })
  completeMove(phoenix, moves[1])

  assert.deepEqual(
    frameOf(phoenix),
    instantResult(['moveToPreviousScreen', 'moveToNextScreen'])
  )
  assert.deepEqual(frameOf(phoenix), START)
  assert.equal(phoenix.windowById('w1').screen().name, 'A')
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

test('a press during the initial frame query steps from the first destination', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  phoenix.context.moveToNextScreen()
  assert.equal(phoenix.tasks.length, 1, 'no second frame query')

  resolveFrame(phoenix)
  const moves = phoenix.openTasks('move')
  assert.equal(moves.length, 1)
  assert.deepEqual(phoenix.moveDestination(moves[0]), ON_C)
  completeMove(phoenix, moves[0])

  assert.deepEqual(
    frameOf(phoenix),
    instantResult(['moveToNextScreen', 'moveToNextScreen'])
  )
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

test('an older transfer finishing later neither moves the cursor nor steals focus', () => {
  const phoenix = setup({
    windows: [
      { id: 'w1', frame: START, pid: 101 },
      { id: 'w2', frame: rect(100, 100, 400, 300), pid: 202 },
    ],
  })
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, START, 1)
  const [olderMove] = phoenix.openTasks('move')

  phoenix.focus('w2')
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, rect(100, 100, 400, 300), 2)
  const [newerMove] = phoenix.openTasks('move').filter(t => t !== olderMove)

  completeMove(phoenix, newerMove, 'w2')
  assertCursorAndFocusOnce(phoenix, 'w2')

  // The older one still applies its fallback, but leaves cursor and focus
  phoenix.respond(olderMove, { outcome: 'failed', reason: 'timeout' })
  assert.deepEqual(frameOf(phoenix, 'w1'), ON_B)
  assertCursorAndFocusOnce(phoenix, 'w2')
  assert.deepEqual(phoenix.pending(), [])
})

test('an older completion does not clear newer pending work', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix)
  phoenix.context.moveToNextScreen()
  const [first, second] = phoenix.openTasks('move')

  completeMove(phoenix, first)
  assert.deepEqual(phoenix.pending(), ['w1'])
  assertNoCursorOrFocus(phoenix)

  completeMove(phoenix, second)
  assert.deepEqual(phoenix.pending(), [])
  assertCursorAndFocusOnce(phoenix)
})

test('an older same-window failure still applies its destination directly', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix)
  phoenix.context.moveToNextScreen()
  const [older, newer] = phoenix.openTasks('move')

  phoenix.respond(older, { outcome: 'failed', reason: 'timeout' })
  assert.equal(phoenix.count('setFrame'), 1)
  assert.deepEqual(frameOf(phoenix), ON_B)
  assertNoCursorOrFocus(phoenix)
  assert.deepEqual(phoenix.pending(), ['w1'])

  completeMove(phoenix, newer)
  assert.deepEqual(frameOf(phoenix), ON_C)
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

function timeOutMove(phoenix) {
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, START, 9)
  const [move] = phoenix.openTasks('move')
  phoenix.advance(5000)
  assert.ok(move.terminated, 'the client invocation deadline terminates it')
  return move
}

function answerPoll(phoenix, inFlight, frame) {
  const [poll] = phoenix.openTasks('frame')
  assert.ok(poll, 'expected a poll')
  assert.deepEqual(plain(poll.args), ['frame', '--window-id', '9'])
  phoenix.respond(poll, {
    outcome: 'completed',
    windowId: 9,
    pid: 101,
    frame,
    inFlight,
  })
}

test('after a client timeout, polling until idle skips a fallback already in place', () => {
  const phoenix = setup()
  const move = timeOutMove(phoenix)
  answerPoll(phoenix, true, ON_B)
  assert.equal(phoenix.openTasks('frame').length, 0)
  phoenix.advance(100)
  phoenix.windowById('w1').currentFrame = ON_B
  answerPoll(phoenix, false, ON_B)

  assert.equal(phoenix.count('setFrame'), 0)
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])

  // late answers change nothing
  phoenix.respond(move, { outcome: 'completed' })
  phoenix.advance(5000)
  assertCursorAndFocusOnce(phoenix)
})

test('after a client timeout, polling until idle applies a differing destination', () => {
  const phoenix = setup()
  timeOutMove(phoenix)
  answerPoll(phoenix, false, START)

  assert.deepEqual(
    phoenix.eventsOf('setFrame').map(event => plain(event.frame)),
    [ON_B]
  )
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

test('a client timeout reported by wobblyctl itself also starts polling', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix, START, 9)
  phoenix.respond(phoenix.openTasks('move')[0], {
    outcome: 'timeout',
    reason: 'client_timeout',
  })
  answerPoll(phoenix, false, START)
  assert.deepEqual(frameOf(phoenix), ON_B)
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])
})

test('when Wobbly stays unresponsive, the bound applies the fallback and logs it', () => {
  const phoenix = setup()
  timeOutMove(phoenix)
  answerPoll(phoenix, true, ON_B)
  phoenix.advance(100)
  answerPoll(phoenix, true, ON_B)
  phoenix.advance(100)
  // this poll never answers; its own deadline must not hold up the bound
  const [stuckPoll] = phoenix.openTasks('frame')
  phoenix.advance(2799)
  assert.equal(phoenix.count('setFrame'), 0)
  assert.ok(stuckPoll.terminated)
  assert.deepEqual(phoenix.pending(), ['w1'])

  phoenix.advance(1)
  assert.deepEqual(
    phoenix.eventsOf('setFrame').map(event => plain(event.frame)),
    [ON_B]
  )
  assert.ok(phoenix.logs.some(message => /unresponsive/.test(message)))
  assertCursorAndFocusOnce(phoenix)
  assert.deepEqual(phoenix.pending(), [])

  for (const poll of phoenix.openTasks('frame')) {
    answerPoll(phoenix, false, START)
    assert.ok(poll.answered)
  }
  phoenix.advance(5000)
  assert.equal(phoenix.count('setFrame'), 1)
  assertCursorAndFocusOnce(phoenix)
})

test('pending state clears when the direct fallback throws', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix)
  phoenix.windowById('w1').throwOn.setFrame = true
  assert.throws(() =>
    phoenix.respond(phoenix.openTasks('move')[0], { outcome: 'failed' })
  )
  assert.deepEqual(phoenix.pending(), [])
})

test('pending state clears when cursor and focus handling throws', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  resolveFrame(phoenix)
  phoenix.windowById('w1').throwOn.focus = true
  assert.throws(() => completeMove(phoenix, phoenix.openTasks('move')[0]))
  assert.deepEqual(phoenix.pending(), [])
})

test('pending state clears when the instant fallback throws', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  phoenix.windowById('w1').throwOn.focus = true
  assert.throws(() =>
    phoenix.respond(phoenix.openTasks('frame')[0], { outcome: 'unavailable' })
  )
  assert.deepEqual(phoenix.pending(), [])
})

test('pending state clears when an earlier queued instant fallback throws', () => {
  const phoenix = setup()
  phoenix.context.moveToNextScreen()
  phoenix.context.moveToNextScreen()
  phoenix.windowById('w1').throwOn.setFrame = true
  assert.throws(() =>
    phoenix.respond(phoenix.openTasks('frame')[0], { outcome: 'unavailable' })
  )
  assert.equal(phoenix.count('setFrame'), 2, 'both queued presses ran')
  assert.deepEqual(phoenix.pending(), [])
})
