const test = require('node:test')
const assert = require('node:assert/strict')
const { createPhoenix, rect } = require('./helpers/phoenix')

const { context } = createPhoenix({
  screens: [
    { frame: rect(0, 0, 100, 100), visibleFrame: rect(0, 0, 100, 100) },
  ],
  windows: [{ id: 'w', frame: rect(0, 0, 10, 10) }],
})
const destination = (frame, source, target) =>
  // round-trip through JSON so objects from the vm context compare cleanly
  JSON.parse(
    JSON.stringify(context.getScreenTransferDestination(frame, source, target))
  )

test('maps the centre proportionally across unequal display sizes', () => {
  assert.deepEqual(
    destination(
      rect(400, 300, 800, 600),
      rect(0, 0, 2560, 1440),
      rect(2560, 0, 1920, 1080)
    ),
    rect(2760, 150, 800, 600)
  )
})

test('handles a display at negative coordinates', () => {
  assert.deepEqual(
    destination(
      rect(100, 200, 640, 480),
      rect(0, 0, 1920, 1080),
      rect(-3840, -1080, 3840, 2160)
    ),
    rect(-3320, -440, 640, 480)
  )
})

test('floors the half size and keeps the top edge on a vertically offset display', () => {
  // centre y lands at 549.5, above the target's top edge at 600
  assert.deepEqual(
    destination(
      rect(10, 0, 1001, 201),
      rect(0, 0, 2560, 1440),
      rect(2560, 600, 1280, 720)
    ),
    rect(2314.5, 600, 1001, 201)
  )
})

test('a vertically offset display above the source keeps the mapped y', () => {
  assert.deepEqual(
    destination(
      rect(200, 300, 400, 200),
      rect(0, 0, 1000, 1000),
      rect(1000, -500, 1000, 1000)
    ),
    rect(1200, -200, 400, 200)
  )
})

test('a maximized window takes the target visible frame', () => {
  assert.deepEqual(
    destination(
      rect(0, 25, 2560, 1415),
      rect(0, 25, 2560, 1415),
      rect(-1920, 300, 1920, 1055)
    ),
    rect(-1920, 300, 1920, 1055)
  )
})

test('a full-width window fits a narrower target', () => {
  assert.deepEqual(
    destination(
      rect(0, 200, 2560, 800),
      rect(0, 0, 2560, 1440),
      rect(2560, 0, 1920, 1080)
    ),
    rect(2560, 50, 1920, 800)
  )
})

test('a full-width window fits a wider target', () => {
  assert.deepEqual(
    destination(
      rect(0, 100, 1920, 500),
      rect(0, 0, 1920, 1080),
      rect(1920, 0, 3840, 2160)
    ),
    rect(1920, 450, 3840, 500)
  )
})

test('a full-height window fits a shorter target', () => {
  assert.deepEqual(
    destination(
      rect(100, 0, 800, 2560),
      rect(0, 0, 1440, 2560),
      rect(1440, 0, 2880, 1280)
    ),
    rect(2040, 0, 800, 1280)
  )
})

test('a full-height window fits a taller target', () => {
  assert.deepEqual(
    destination(
      rect(200, 0, 600, 1080),
      rect(0, 0, 1920, 1080),
      rect(1920, 0, 1920, 2160)
    ),
    rect(2120, 0, 600, 2160)
  )
})

test('a full-width window between equal widths keeps its size', () => {
  assert.deepEqual(
    destination(
      rect(0, 100, 1920, 500),
      rect(0, 0, 1920, 1080),
      rect(1920, 0, 1920, 1080)
    ),
    rect(1920, 100, 1920, 500)
  )
})

test('the source screen is the one the frame overlaps most', () => {
  const screens = [
    rect(-1000, 0, 1000, 1000),
    rect(0, 0, 1000, 1000),
    rect(1000, 0, 1000, 1000),
  ]
  assert.equal(
    context.getIndexOfGreatestOverlap(rect(900, 0, 400, 100), screens),
    2
  )
})

test('equal overlaps, including none at all, go to the first screen', () => {
  const screens = [rect(-1000, 0, 1000, 1000), rect(0, 0, 1000, 1000)]
  assert.equal(
    context.getIndexOfGreatestOverlap(rect(-100, 0, 200, 100), screens),
    0
  )
  assert.equal(
    context.getIndexOfGreatestOverlap(rect(5000, 5000, 10, 10), screens),
    0
  )
})
