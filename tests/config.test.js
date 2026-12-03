const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.join(__dirname, '..')
const WOBBLYCTL = '/Applications/Wobbly.app/Contents/MacOS/wobblyctl'
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8')

function load(files, globals = {}) {
  const context = vm.createContext({ ...globals })
  for (const file of files) vm.runInContext(read(file), context)
  return name => vm.runInContext(name, context)
}

test('defaults turn animation off and point at the bundled client', () => {
  const get = load(['config/defaults.js'])
  assert.equal(get('ANIMATE_SCREEN_TRANSFERS'), false)
  assert.equal(get('WOBBLYCTL_PATH'), WOBBLYCTL)
})

test('defaults keep values from a user config loaded first', () => {
  const get = load(['config/defaults.js'], {
    ANIMATE_SCREEN_TRANSFERS: true,
    WOBBLYCTL_PATH: '/elsewhere/wobblyctl',
  })
  assert.equal(get('ANIMATE_SCREEN_TRANSFERS'), true)
  assert.equal(get('WOBBLYCTL_PATH'), '/elsewhere/wobblyctl')
})

test('the example config declares both settings with the defaults', () => {
  const get = load(['config/example.config.js'])
  assert.equal(get('ANIMATE_SCREEN_TRANSFERS'), false)
  assert.equal(get('WOBBLYCTL_PATH'), WOBBLYCTL)
})

test('the README documents both settings', () => {
  const readme = read('README.md')
  assert.match(readme, /ANIMATE_SCREEN_TRANSFERS/)
  assert.match(readme, /WOBBLYCTL_PATH/)
  assert.ok(readme.includes(WOBBLYCTL))
  assert.match(readme, /yarn test/)
})
