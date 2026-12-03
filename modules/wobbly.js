/**
 * Wobbly automation client
 *
 * Runs `wobblyctl` (WOBBLYCTL_PATH) through Task.run. Each command prints one
 * JSON line, which is parsed into a result with an `outcome`.
 *
 * Wire contract (Wobbly's Documentation/automation.md):
 *   wobblyctl frame --focused --pid <pid>
 *   wobblyctl frame --window-id <id>
 *     -> {"outcome":"completed","windowId":<id>,"pid":<pid>,
 *         "frame":{"x":..,"y":..,"width":..,"height":..},"inFlight":<bool>}
 *   wobblyctl move --window-id <id> --to <x> <y> <width> <height>
 *     -> {"outcome":"completed"|"superseded"|"cancelled"|"failed",
 *         "reason":..,"windowId":..,"frame":{..},"animated":<bool>}
 *   client-side results: {"outcome":"unavailable"} and
 *   {"outcome":"timeout","reason":"client_timeout"}
 *
 * Phoenix also enforces its own invocation deadlines: a command that hasn't
 * answered in time is terminated and reported as a client timeout. Output
 * that can't be read as a result is reported as `unavailable`.
 */

var WOBBLY_CLIENT_TIMEOUT = 'timeout'
var WOBBLY_FRAME_DEADLINE_SECONDS = 1
var WOBBLY_MOVE_DEADLINE_SECONDS = 5

function parseWobblyctlOutput(output) {
  var lines = String(output || '')
    .split('\n')
    .filter(line => line.trim() !== '')
  if (lines.length === 0) {
    return { outcome: 'unavailable', reason: 'no_response' }
  }
  try {
    var result = JSON.parse(lines[lines.length - 1])
    if (result && typeof result.outcome === 'string') return result
  } catch {
    // fall through to the unreadable result below
  }
  return { outcome: 'unavailable', reason: 'unreadable_response' }
}

function runWobblyctl(args, deadlineSeconds, callback) {
  var settled = false
  // Task.run and Timer.after return identifiers, not objects
  var deadline = null
  var task = null

  function settle(result) {
    if (settled) return
    settled = true
    if (deadline !== null) Timer.off(deadline)
    callback(result)
  }

  try {
    task = Task.run(WOBBLYCTL_PATH, args, function (finishedTask) {
      settle(parseWobblyctlOutput(finishedTask && finishedTask.output))
    })
  } catch (error) {
    if (settled) throw error
    settle({ outcome: 'unavailable', reason: 'launch_failed' })
    return
  }
  if (settled) return

  deadline = Timer.after(deadlineSeconds, function () {
    if (settled) return
    if (task !== null) Task.terminate(task)
    settle({ outcome: WOBBLY_CLIENT_TIMEOUT, reason: 'client_timeout' })
  })
}

function isWobblyFrame(frame) {
  return (
    !!frame &&
    ['x', 'y', 'width', 'height'].every(key => Number.isFinite(frame[key]))
  )
}

function runWobblyFrameQuery(args, callback) {
  runWobblyctl(args, WOBBLY_FRAME_DEADLINE_SECONDS, function (result) {
    if (result.outcome !== 'completed') {
      callback(result)
      return
    }
    if (
      result.windowId === undefined ||
      result.windowId === null ||
      !isWobblyFrame(result.frame) ||
      typeof result.inFlight !== 'boolean'
    ) {
      callback({ outcome: 'failed', reason: 'invalid_response' })
      return
    }
    callback(result)
  })
}

function queryWobblyFocusedFrame(pid, callback) {
  runWobblyFrameQuery(['frame', '--focused', '--pid', String(pid)], callback)
}

function queryWobblyWindowFrame(windowId, callback) {
  runWobblyFrameQuery(['frame', '--window-id', String(windowId)], callback)
}

function requestWobblyMove(windowId, destination, callback) {
  runWobblyctl(
    [
      'move',
      '--window-id',
      String(windowId),
      '--to',
      String(destination.x),
      String(destination.y),
      String(destination.width),
      String(destination.height),
    ],
    WOBBLY_MOVE_DEADLINE_SECONDS,
    callback
  )
}
