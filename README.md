# TimeTracker for Gnome

A simple and elegant GNOME Shell extension to track your work time directly from the top panel.

🌍 **Available on the [GNOME Extensions Store](https://extensions.gnome.org/extension/9639/timetracker-for-gnome/)**

## Features

- **Top Panel Integration**: View your active session time directly in the GNOME top panel.
- **Task Management**: Name your tasks and log them easily.
- **Session History**: Keep track of your daily tasks with a session history stored locally.
- **Daily Summary**: Calculates the total time spent across all tasks for the current day.
- **Visual Indicators**: Icon turns green when a timer is actively running.
- **Notifications**: Receive system notifications with the session summary when a task is stopped.
- **Resilience**: Accurate time tracking across system suspends and state persistence across GNOME Shell restarts.

## Compatibility

This extension supports the modern GNOME Shell extension architecture (ESM) and is compatible with:
- GNOME 45
- GNOME 46
- GNOME 47

## Installation

### Manual Installation

1. Clone or download this repository.
2. Ensure the folder is named exactly `timetracker@matkulcik.sk`.
3. Move the folder to your GNOME Shell extensions directory:
   `~/.local/share/gnome-shell/extensions/timetracker@matkulcik.sk`
4. Log out and log back in, or restart GNOME Shell (if on X11, press `Alt+F2`, type `r`, and press `Enter`).
5. Enable the extension via the **Extensions** app or using `gnome-extensions enable timetracker@matkulcik.sk`.

Alternatively, you can use the provided deployment script (if available in the source):
```bash
./deploy.sh
```

## Development

- `extension.js`: Core extension logic handling the UI, timer, and state persistence.
- `stylesheet.css`: Custom styling for the popup menu and its elements.
- `metadata.json`: Extension metadata and supported GNOME versions.

State and history data are saved locally in `~/.cache/timetracker-state.json`.

## License

MIT License
