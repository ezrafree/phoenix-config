# Phoenix Config

My config for [Phoenix](https://github.com/kasper/phoenix).

This is a fairly customized/modified version of [danshan/.phoenix.js](https://gist.github.com/danshan/a2039396cfa19ec2379a19feacf05dc0) with inspirations taken from [fabiospampinato/phoenix](https://github.com/fabiospampinato/phoenix).

## Install Prerequisites

Install Phoenix

```sh
brew install --cask phoenix
```

Allow Phoenix in your system preferences

> System Preferences → Security & Privacy → Accessibility

### Install Karabiner

Download and install Karabiner-Elements:

[https://karabiner-elements.pqrs.org/](https://karabiner-elements.pqrs.org/)

Install my Karabiner-Elements configuration:

[https://github.com/ezrafree/karabiner-config](https://github.com/ezrafree/karabiner-config)

## Install Instructions

> Note: Whenever Phoenix is running and doesn't find a config, it will create an empty config file at `~/.phoenix.js`. Make sure Phoenix is not running when you clone this repo down, and if you find your config isn't taking effect, check to see if you have an empty file at `~/.phoenix.js`. If you do, make sure Phoenix isn't running, delete the file, and run Phoenix again. This should allow it to pick up your config at at `~/.config/phoenix`.

Clone to your `~/.config/phoenix` directory

Over HTTPS:

```sh
git clone https://github.com/ezrafree/phoenix-config ~/.config/phoenix
```

Or over SSH:

```sh
git clone git@github.com:ezrafree/phoenix-config.git ~/.config/phoenix
```

Make a copy of the example config

```sh
cd ~/.config/phoenix/config && cp example.config.js config.js
```

Now you can make any changes to `config.js` to configure. Any constant you delete or comment out in `config.js` falls back to the default in `config/defaults.js`.

## Debugging

If you run into problems, or when developing new features, set `DEBUG_MODE = true` in `config.js`. This logs app, screen, and space events, which you can follow with:

```sh
tail -f ~/Library/Logs/Phoenix-debug.log
```

When developing, log your own messages with `debugLog()`, using `JSON.stringify()` for objects. These are only written while `DEBUG_MODE` is enabled.

```js
debugLog('foo: ' + JSON.stringify(foo))
```

> `log stream --process Phoenix` still shows that Phoenix is logging, but macOS redacts the messages as `<private>`.

## Usage

> Please note: By default the `hyper` key is the <kbd>CAPS LOCK</kbd> key, remapped to send <kbd>control</kbd> + <kbd>option</kbd> + <kbd>command</kbd>. This can be changed to your preference.

### Spotlight

| Shortcut              | Description                |
| --------------------- | -------------------------- |
| Tap `hyper` by itself | Open Spotlight (`cmd` + `space`) |

> This one lives in the [Karabiner config](https://github.com/ezrafree/karabiner-config), not Phoenix. It only fires on a quick tap: the key has to be released within 200ms (`basic.to_if_alone_timeout_milliseconds`). That way, holding `hyper` while you decide on your next shortcut and then letting go won't open Spotlight.

### Halves

| Shortcut            | Description                             |
| ------------------- | --------------------------------------- |
| `hyper` + `shift` + `↑` | Move window to the top half of screen   |
| `hyper` + `shift` + `→` | Move window to the right half of screen |
| `hyper` + `shift` + `↓` | Move window to the bottom half          |
| `hyper` + `shift` + `←` | Move window to the left half            |

### Quadrant Corners

| Shortcut        | Description                            |
| --------------- | -------------------------------------- |
| `hyper` + `q` | Move window to the top-left corner     |
| `hyper` + `w` | Move window to the top-right corner    |
| `hyper` + `a` | Move window to the bottom-left corner  |
| `hyper` + `s` | Move window to the bottom-right corner |

### Percentage Sides

| Shortcut            | Description                                           |
| ------------------- | ----------------------------------------------------- |
| `hyper` + `[`           | Move window to left percentage of screen              |
| `hyper` + `]`           | Move window to right percentage of screen             |
| `hyper` + `shift` + `[` | Move window to opposite of left percentage of screen  |
| `hyper` + `shift` + `]` | Move window to opposite of right percentage of screen |

### Percentage Top/Bottom

| Shortcut  | Description                                |
| --------- | ------------------------------------------ |
| `hyper` + `↑` | Move window to top percentage of screen    |
| `hyper` + `↓` | Move window to bottom percentage of screen |

### Vertical Thirds

Full-width bands at a third of the screen height each, intended for vertically oriented monitors.

| Shortcut      | Description                             |
| ------------- | --------------------------------------- |
| `hyper` + `1` | Move window to top third of screen      |
| `hyper` + `2` | Move window to middle third of screen   |
| `hyper` + `3` | Move window to bottom third of screen   |

### Maximize Window

| Shortcut      | Description                               |
| ------------- | ----------------------------------------- |
| `hyper` + `e` | Maximize current window ("expand") |

### Resize Window

| Shortcut  | Description                  |
| --------- | ---------------------------- |
| `hyper` + `-` | Make the window smaller      |
| `hyper` + `+` | Make the window bigger.      |

### Center

| Shortcut                 | Description                  |
| ------------------------ | ---------------------------- |
| `hyper` + `shift` + `c`      | Center the window            |
| `hyper` + `shift` + `c`, `c` | Center and resize the window |

> Double-tap `c` (within `DOUBLE_KEY_INTERVAL`) to also resize the window.

### Move Window to Screen

| Shortcut      | Description                                |
| ------------- | ------------------------------------------ |
| `hyper` + `←`  | Move focused window to screen on the left  |
| `hyper` + `→` | Move focused window to screen on the right |

> With `ANIMATE_SCREEN_TRANSFERS` enabled, these two shortcuts animate the move with Wobbly. See [Animated Screen Transfers](#animated-screen-transfers).

### Move Mouse Focus to Screen

| Shortcut  | Description                         |
| --------- | ----------------------------------- |
| `hyper` + `d` | Move mouse focus to previous screen |
| `hyper` + `f` | Move mouse focus to next screen     |

## Move Mouse Focus to Center of Screen

| Shortcut                | Description                          |
| ----------------------- | ------------------------------------ |
| `hyper` + `shift` + `space` | Move mouse focus to center of screen |

### Focus Window in Current Screen

| Shortcut              | Description                             |
| --------------------- | --------------------------------------- |
| `hyper` + `tab`           | Focus next window in current screen     |
| `hyper` + `shift` + `tab` | Focus previous window in current screen |

### App Shortcuts

| Shortcut              | Description         |
| --------------------- | ------------------- |
| `hyper` + `shift` + `1` | Open app shortcut 1 |
| `hyper` + `shift` + `2` | Open app shortcut 2 |
| `hyper` + `shift` + `3` | Open app shortcut 3 |
| `hyper` + `shift` + `4` | Open app shortcut 4 |
| `hyper` + `shift` + `5` | Open app shortcut 5 |
| `hyper` + `shift` + `6` | Open app shortcut 6 |

> You can configure which apps these shortcuts open in the config file. To disable any of them, just set it to an empty string.

### Quit Application

To quit an application, hold down `cmd` and hit `q` twice rapidly (within 250 milliseconds by default).

> You can add apps you don't want to quit to the array in the `QUIT_BLACKLIST` constant in the config file. Be sure and leave 'Finder' in this array since Finder is a special app within macOS that can't be quit.
>
> If you like, you can also configure the double key interval in the `DOUBLE_KEY_INTERVAL` constant from the default of 250 milliseconds.

## Animated Screen Transfers

Moving a window to another monitor with `hyper` + `←` or `hyper` + `→` can hand the move to Wobbly, so the window wobbles to its new place. It ends up where the instant move would put it, and the cursor and focus behave the same way. Moving a window to another Space on a single monitor, and every other shortcut, stays instant.

This is off by default. To turn it on, set these in `config.js`:

| Setting | Default | Description |
| ------- | ------- | ----------- |
| `ANIMATE_SCREEN_TRANSFERS` | `false` | Animate monitor transfers through Wobbly |
| `WOBBLYCTL_PATH` | `/Applications/Wobbly.app/Contents/MacOS/wobblyctl` | Path to Wobbly's `wobblyctl` command-line client |

> **Prerequisite:** a Wobbly build with the automation interface (its `wobblyctl` client), with **Allow Automation** turned on in Wobbly's menu. Wobbly needs Screen Recording permission to animate; without it, Wobbly moves the window without the effect.

If Wobbly isn't running, automation is off, or Wobbly can't find the window, the shortcut falls back to the instant move. If a move fails after it was handed to Wobbly, Phoenix puts the window at its destination directly. With `DEBUG_MODE` enabled, each transfer's Wobbly result is logged.

Phoenix talks to `wobblyctl` with a provisional contract, since Wobbly's automation spec leaves some details open:

- `wobblyctl frame --focused --pid <pid>` and `wobblyctl frame --window-id <id>` print `{"outcome", "windowId", "pid", "frame": {"x", "y", "width", "height"}, "inTransition"}`.
- `wobblyctl move --window-id <id> --to <x>,<y>,<width>,<height>` prints `{"outcome", "reason", "windowId", "frame", "animated"}`, where `outcome` is `completed`, `superseded`, `cancelled`, or `failed`.
- The client reports its own results as `{"outcome": "unavailable"}` and `{"outcome": "client_timeout"}`. Output that isn't a JSON result counts as `unavailable`.
- Phoenix stops waiting on a `frame` query after 1 second and on a `move` after 5 seconds, and treats either as a client timeout. After a `move` times out, Phoenix polls `frame` every 100 ms until the transition has finished, for up to 3 seconds, then makes sure the window is at its destination.

## Development

For development purposes, you may optionally install the node modules to enable ESLint.

```sh
yarn
```

Then lint the project with:

```sh
yarn lint
```

Run the tests, which load the config into Node with Phoenix, `Task.run`, timers, and `wobblyctl` faked, with:

```sh
yarn test
```

The tests use Node's built-in test runner, so they need no extra dependencies. They don't exercise the real Phoenix or Wobbly.
