/**
 * Loads the Phoenix config into a vm context with Phoenix's APIs, Task.run,
 * and timers faked. Task.run calls are recorded for the test to answer, as a
 * fake `wobblyctl`, and timers fire only when the test advances the clock.
 */

const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.join(__dirname, '..', '..')
const SCRIPTS = [
  'config/defaults.js',
  'modules/utils.js',
  'modules/variables.js',
  'modules/mouse.js',
  'modules/window.js',
  'modules/spaces.js',
  'modules/wobbly.js',
  'modules/screen-transfers.js',
  'modules/screens.js',
]

function rect(x, y, width, height) {
  return { x, y, width, height }
}

function overlapArea(a, b) {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}

// screens: [{ name, frame, visibleFrame }], in Screen.all() order
// windows: [{ id, frame, pid }], the first one focused
function createPhoenix({ screens, windows, settings = {} }) {
  const events = []
  const tasks = []
  const timers = []
  const logs = []
  let now = 0

  const fakeScreens = screens.map(spec => ({
    name: spec.name,
    flippedFrame: () => ({ ...spec.frame }),
    flippedVisibleFrame: () => ({ ...spec.visibleFrame }),
    windows: () => [],
  }))

  // Phoenix's window.screen(): the screen containing most of the window
  function screenForFrame(frame) {
    let best = fakeScreens[0]
    let bestArea = -1
    for (const screen of fakeScreens) {
      const area = overlapArea(frame, screen.flippedFrame())
      if (area > bestArea) {
        best = screen
        bestArea = area
      }
    }
    return best
  }

  class FakeWindow {
    constructor({ id, frame, pid = 100 }) {
      this.id = id
      this.pid = pid
      this.currentFrame = { ...frame }
      this.throwOn = {}
    }
    hash() {
      return this.id
    }
    frame() {
      return { ...this.currentFrame }
    }
    topLeft() {
      return { x: this.currentFrame.x, y: this.currentFrame.y }
    }
    screen() {
      return screenForFrame(this.currentFrame)
    }
    app() {
      return {
        processIdentifier: () => this.pid,
        name: () => `app ${this.pid}`,
      }
    }
    // Mirrors macOS keeping a window's top edge below the menu bar
    setFrame(frame) {
      events.push({ type: 'setFrame', window: this.id, frame: { ...frame } })
      if (this.throwOn.setFrame) throw new Error('setFrame failed')
      this.currentFrame = { ...frame }
      const visible = this.screen().flippedVisibleFrame()
      this.currentFrame.y = Math.max(this.currentFrame.y, visible.y)
      return true
    }
    maximize() {
      events.push({ type: 'maximize', window: this.id })
      this.currentFrame = this.screen().flippedVisibleFrame()
      return true
    }
    focus() {
      events.push({ type: 'focus', window: this.id })
      if (this.throwOn.focus) throw new Error('focus failed')
      focusedWindow = this
      return true
    }
  }

  const fakeWindows = windows.map(spec => new FakeWindow(spec))
  let focusedWindow = fakeWindows[0]

  const space = {
    next: () => nextSpace,
    previous: () => nextSpace,
    moveWindows: list =>
      events.push({ type: 'moveWindows', windows: list.map(w => w.id) }),
  }
  const nextSpace = {
    moveWindows: list =>
      events.push({ type: 'moveWindows', windows: list.map(w => w.id) }),
  }

  const context = {
    ...settings,
    _: undefined,
    Phoenix: { log() {}, set() {} },
    Modal: class {},
    Screen: { all: () => [...fakeScreens] },
    Space: { active: () => space },
    Window: { focused: () => focusedWindow, recent: () => [] },
    App: { focused: () => ({ mainWindow: () => focusedWindow }) },
    Mouse: {
      location: () => ({ x: 0, y: 0 }),
      move(point) {
        events.push({ type: 'mouse', point: { ...point } })
        return true
      },
    },
    // Like Phoenix, Task.run and Timer.after return an identifier, which
    // Task.terminate and Timer.off take
    Task: {
      run(launchPath, args, callback) {
        const task = {
          launchPath,
          args,
          callback,
          answered: false,
          terminated: false,
        }
        tasks.push(task)
        events.push({ type: 'task', command: args[0], args })
        return 1000 + tasks.length
      },
      terminate(identifier) {
        const task = tasks[identifier - 1001]
        if (task) task.terminated = true
      },
    },
    Timer: {
      after(seconds, callback) {
        const timer = {
          at: now + Math.round(seconds * 1000),
          callback,
          stopped: false,
        }
        timers.push(timer)
        return 2000 + timers.length
      },
      off(identifier) {
        const timer = timers[identifier - 2001]
        if (timer) timer.stopped = true
      },
    },
  }

  vm.createContext(context)
  for (const script of SCRIPTS) {
    const filename = path.join(ROOT, script)
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename })
  }
  context.debugLog = message => logs.push(message)
  context.moveToSpace = (window, from, to) =>
    events.push({ type: 'moveToSpace', window: window.id, to })

  function advance(milliseconds) {
    const target = now + milliseconds
    for (;;) {
      const due = timers
        .filter(timer => !timer.stopped && timer.at <= target)
        .sort((a, b) => a.at - b.at)[0]
      if (!due) break
      due.stopped = true
      now = due.at
      due.callback()
    }
    now = target
  }

  function openTasks(command) {
    return tasks.filter(
      task => !task.answered && (!command || task.args[0] === command)
    )
  }

  // Answer a wobblyctl invocation with one JSON line
  function respond(task, result, status) {
    task.answered = true
    task.callback({
      status:
        status === undefined
          ? result.outcome === 'completed'
            ? 0
            : 1
          : status,
      output:
        typeof result === 'string' ? result : JSON.stringify(result) + '\n',
      error: '',
    })
  }

  function moveDestination(task) {
    const start = task.args.indexOf('--to') + 1
    const [x, y, width, height] = task.args.slice(start, start + 4).map(Number)
    return { x, y, width, height }
  }

  function windowById(id) {
    return fakeWindows.find(window => window.id === id)
  }

  function focus(id) {
    focusedWindow = windowById(id)
  }

  return {
    context,
    events,
    logs,
    tasks,
    windows: fakeWindows,
    windowById,
    focus,
    advance,
    openTasks,
    respond,
    moveDestination,
    count: type => events.filter(event => event.type === type).length,
    eventsOf: type => events.filter(event => event.type === type),
    pending: () => Object.keys(context.pendingScreenTransfers),
  }
}

module.exports = { createPhoenix, rect }
