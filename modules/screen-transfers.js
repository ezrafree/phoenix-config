/**
 * Animated monitor transfers through Wobbly
 *
 * Frames are global points with y increasing downward, as in Phoenix's
 * flipped frames.
 */

var SCREEN_TRANSFER_POLL_INTERVAL_SECONDS = 0.1
var SCREEN_TRANSFER_RECOVERY_BOUND_SECONDS = 3

var pendingScreenTransfers = {} // by window.hash()
var latestScreenTransferId = 0

function getOverlapArea(a, b) {
  var width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  var height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  if (width <= 0 || height <= 0) return 0
  return width * height
}

// Index of the screen frame overlapping `frame` most; ties go to the first
function getIndexOfGreatestOverlap(frame, screenFrames) {
  var bestIndex = 0
  var bestArea = -1
  screenFrames.forEach((screenFrame, index) => {
    var area = getOverlapArea(frame, screenFrame)
    if (area > bestArea) {
      bestIndex = index
      bestArea = area
    }
  })
  return bestIndex
}

// The frame `moveToScreen` aims for when moving `frame` from the visible frame
// `source` to the visible frame `target`
function getScreenTransferDestination(frame, source, target) {
  if (frame.width === source.width && frame.height === source.height) {
    return {
      x: target.x,
      y: target.y,
      width: target.width,
      height: target.height,
    }
  }

  var xRatio = target.width / source.width
  var yRatio = target.height / source.height
  var midX = frame.x + Math.floor(0.5 * frame.width)
  var midY = frame.y + Math.floor(0.5 * frame.height)
  var destination = {
    x: (midX - source.x) * xRatio + target.x - 0.5 * frame.width,
    y: (midY - source.y) * yRatio + target.y - 0.5 * frame.height,
    width: frame.width,
    height: frame.height,
  }

  var isFullWidth = frame.width === source.width
  var isFullHeight = frame.height === source.height
  if (source.width > target.width && isFullWidth) {
    destination.x = target.x
    destination.width = target.width
  } else if (source.height > target.height && isFullHeight) {
    destination.y = target.y
    destination.height = target.height
  } else if (target.width > source.width && isFullWidth) {
    destination.x = target.x
    destination.width = target.width
  } else if (target.height > source.height && isFullHeight) {
    destination.y = target.y
    destination.height = target.height
  }

  destination.y = Math.max(destination.y, target.y)
  return destination
}

function getAdjacentScreenDestination(frame, offset) {
  var screens = getScreensSortedByX()
  var sourceIndex = getIndexOfGreatestOverlap(
    frame,
    screens.map(screen => screen.flippedFrame())
  )
  var targetIndex = (sourceIndex + offset + screens.length) % screens.length
  return getScreenTransferDestination(
    frame,
    screens[sourceIndex].flippedVisibleFrame(),
    screens[targetIndex].flippedVisibleFrame()
  )
}

function framesEqual(a, b) {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  )
}

function isLatestScreenTransfer(request) {
  return request.id === latestScreenTransferId
}

function isLatestScreenTransferForWindow(request) {
  var pending = pendingScreenTransfers[request.key]
  return !!pending && pending.latestRequestId === request.id
}

function endScreenTransfer(request) {
  if (isLatestScreenTransferForWindow(request)) {
    delete pendingScreenTransfers[request.key]
  }
}

function restoreCursorAndFocusIfLatest(request) {
  if (!isLatestScreenTransfer(request)) return
  restoreMousePositionForWindow(request.window)
  request.window.focus()
}

function finishWithInstantTransfer(request) {
  try {
    moveToAdjacentScreen(request.window, request.offset)
    restoreCursorAndFocusIfLatest(request)
  } finally {
    endScreenTransfer(request)
  }
}

// A newer request for the same window supersedes this one's destination, so
// only the window's latest request applies its destination directly
function finishScreenTransfer(request, shouldApplyDestination) {
  try {
    if (shouldApplyDestination && isLatestScreenTransferForWindow(request)) {
      request.window.setFrame(request.destination)
    }
    restoreCursorAndFocusIfLatest(request)
  } finally {
    endScreenTransfer(request)
  }
}

function recoverFromClientTimeout(pending, request) {
  var finished = false

  var bound = Timer.after(SCREEN_TRANSFER_RECOVERY_BOUND_SECONDS, function () {
    if (finished) return
    finished = true
    debugLog(
      `screen transfer ${request.id}: Wobbly unresponsive after a client ` +
        `timeout, applying the destination directly`
    )
    finishScreenTransfer(request, true)
  })

  function poll() {
    if (finished) return
    queryWobblyWindowFrame(pending.windowId, function (result) {
      if (finished) return
      if (result.outcome === 'completed' && result.inTransition === false) {
        finished = true
        bound.stop()
        finishScreenTransfer(
          request,
          !framesEqual(request.window.frame(), request.destination)
        )
        return
      }
      Timer.after(SCREEN_TRANSFER_POLL_INTERVAL_SECONDS, poll)
    })
  }

  poll()
}

function handleWobblyMoveResult(pending, request, result) {
  debugLog(`screen transfer ${request.id}: ${JSON.stringify(result)}`)
  switch (result.outcome) {
    case 'superseded':
      endScreenTransfer(request)
      return
    case 'completed':
    case 'cancelled':
      finishScreenTransfer(request, false)
      return
    case WOBBLY_CLIENT_TIMEOUT:
      recoverFromClientTimeout(pending, request)
      return
    default:
      // `failed` (whatever the reason), `unavailable`, or anything unknown
      finishScreenTransfer(request, true)
  }
}

function startAnimatedScreenTransfer(pending, request) {
  try {
    request.destination = getAdjacentScreenDestination(
      pending.destination,
      request.offset
    )
  } catch (error) {
    endScreenTransfer(request)
    throw error
  }
  pending.destination = request.destination
  requestWobblyMove(pending.windowId, request.destination, function (result) {
    handleWobblyMoveResult(pending, request, result)
  })
}

function resolveScreenTransferStart(pending, result) {
  var queuedRequests = pending.queuedRequests
  pending.queuedRequests = []

  if (result.outcome !== 'completed') {
    debugLog(`screen transfer: no Wobbly window (${JSON.stringify(result)})`)
    // every queued press still runs and ends, even if an earlier one throws
    var firstError = null
    queuedRequests.forEach(request => {
      try {
        finishWithInstantTransfer(request)
      } catch (error) {
        firstError = firstError || error
      }
    })
    if (firstError) throw firstError
    return
  }

  debugLog(`screen transfer: Wobbly frame ${JSON.stringify(result)}`)
  pending.windowId = result.windowId
  pending.destination = result.frame
  var latestRequest = queuedRequests.pop()
  // Earlier presses only step the destination; the latest one moves there
  try {
    queuedRequests.forEach(request => {
      request.destination = getAdjacentScreenDestination(
        pending.destination,
        request.offset
      )
      pending.destination = request.destination
    })
  } catch (error) {
    endScreenTransfer(latestRequest)
    throw error
  }
  startAnimatedScreenTransfer(pending, latestRequest)
}

function requestAnimatedScreenTransfer(window, offset) {
  var request = {
    id: ++latestScreenTransferId,
    key: window.hash(),
    window,
    offset,
    destination: null,
  }

  var pending = pendingScreenTransfers[request.key]
  if (pending) {
    pending.latestRequestId = request.id
    if (pending.destination) {
      startAnimatedScreenTransfer(pending, request)
    } else {
      pending.queuedRequests.push(request)
    }
    return
  }

  pending = {
    latestRequestId: request.id,
    queuedRequests: [request],
    windowId: null,
    destination: null,
  }
  pendingScreenTransfers[request.key] = pending
  queryWobblyFocusedFrame(window.app().pid, function (result) {
    resolveScreenTransferStart(pending, result)
  })
}
