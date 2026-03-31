import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { Extension, gettext as _ } from 'resource:///org/gnome/shell/extensions/extension.js';

const DATA_DIR = GLib.build_filenamev([GLib.get_user_data_dir(), 'time-tracker-gnome']);
const HISTORY_FILE = GLib.build_filenamev([DATA_DIR, 'history.json']);
const STATE_FILE = GLib.build_filenamev([GLib.get_user_cache_dir(), 'timetracker-state.json']);

const TimeTrackerIndicator = GObject.registerClass(
class TimeTrackerIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'TimeTracker');

        this._startTime = 0;
        this._elapsedTime = 0; // in seconds
        this._timerId = null;
        this._status = 'Idle'; // Idle, Running, Paused
        this._history = this._loadHistory();
        this._currentPage = 0;

        // Panel top indicator
        const box = new St.BoxLayout({ style_class: 'panel-status-menu-box' });
        this._icon = new St.Icon({
            icon_name: 'alarm-symbolic',
            style_class: 'system-status-icon',
        });
        box.add_child(this._icon);

        this._timeLabel = new St.Label({
            text: '00:00:00',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'time-tracker-panel-label system-monospace-font',
            visible: false
        });
        box.add_child(this._timeLabel);
        this.add_child(box);

        // Popup Menu
        this.menu.box.add_style_class_name('time-tracker-menu');

        this._menuOpenId = this.menu.connect('open-state-changed', (menu, isOpen) => {
            if (isOpen) {
                this._taskEntry.clutter_text.grab_key_focus();
            }
        });

        // Status Label
        this._statusLabel = new PopupMenu.PopupMenuItem(_('Status: Idle'), { reactive: false });
        this.menu.addMenuItem(this._statusLabel);

        // Task Entry
        const taskItem = new PopupMenu.PopupBaseMenuItem({ reactive: false });
        this._taskEntry = new St.Entry({
            name: 'taskEntry',
            hint_text: _('Current Task...'),
            track_hover: true,
            can_focus: true,
            style_class: 'time-tracker-entry',
            x_expand: true
        });
        taskItem.add_child(this._taskEntry);
        this.menu.addMenuItem(taskItem);

        // Controls
        const controlsItem = new PopupMenu.PopupBaseMenuItem({ reactive: false });
        const controlsBox = new St.BoxLayout({ style_class: 'time-tracker-controls-box' });
        
        this._startBtn = new St.Button({ style_class: 'time-tracker-button-start', label: _('Start'), can_focus: true, x_expand: true, x_align: Clutter.ActorAlign.CENTER });
        this._pauseBtn = new St.Button({ style_class: 'time-tracker-button-pause', label: _('Pause'), can_focus: true, x_expand: true, x_align: Clutter.ActorAlign.CENTER });
        this._stopBtn = new St.Button({ style_class: 'time-tracker-button-stop', label: _('Stop'), can_focus: true, x_expand: true, x_align: Clutter.ActorAlign.CENTER });

        this._startBtn.connect('clicked', this._onStart.bind(this));
        this._pauseBtn.connect('clicked', this._onPause.bind(this));
        this._stopBtn.connect('clicked', this._onStop.bind(this));

        controlsBox.add_child(this._startBtn);
        controlsBox.add_child(this._pauseBtn);
        controlsBox.add_child(this._stopBtn);
        controlsItem.add_child(controlsBox);
        this.menu.addMenuItem(controlsItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._totalTodayLabel = new PopupMenu.PopupMenuItem(_('Total Today: 00:00:00'), { reactive: false });
        this._totalTodayLabel.label.add_style_class_name('time-tracker-total-today');
        this.menu.addMenuItem(this._totalTodayLabel);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // History Section
        this.menu.addMenuItem(new PopupMenu.PopupMenuItem(_('Recent Sessions:'), { reactive: false }));
        this._historyScrollView = new St.ScrollView({
            style_class: 'vfade time-tracker-history-scroll',
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            hscrollbar_policy: St.PolicyType.NEVER,
        });
        this._historyList = new St.BoxLayout({ vertical: true });
        this._historyScrollView.set_child(this._historyList);
        
        const historyItem = new PopupMenu.PopupBaseMenuItem({ reactive: false });
        historyItem.add_child(this._historyScrollView);
        this.menu.addMenuItem(historyItem);

        // Pagination controls
        const paginationItem = new PopupMenu.PopupBaseMenuItem({ reactive: false });
        const paginationBox = new St.BoxLayout({ style_class: 'time-tracker-controls-box' });
        this._prevBtn = new St.Button({ label: _('Previous'), x_expand: true, x_align: Clutter.ActorAlign.CENTER, can_focus: true });
        this._nextBtn = new St.Button({ label: _('Next'), x_expand: true, x_align: Clutter.ActorAlign.CENTER, can_focus: true });
        
        this._prevBtn.connect('clicked', () => {
            if (this._currentPage > 0) {
                this._currentPage--;
                this._updateHistoryUI();
            }
        });
        
        this._nextBtn.connect('clicked', () => {
            if ((this._currentPage + 1) * 5 < this._history.length) {
                this._currentPage++;
                this._updateHistoryUI();
            }
        });

        paginationBox.add_child(this._prevBtn);
        paginationBox.add_child(this._nextBtn);
        paginationItem.add_child(paginationBox);
        this.menu.addMenuItem(paginationItem);

        // Clear History button
        const clearBtnItem = new PopupMenu.PopupBaseMenuItem({ reactive: false });
        const clearBtn = new St.Button({ label: _('Clear History'), x_align: Clutter.ActorAlign.CENTER, x_expand: true, can_focus: true });
        clearBtn.connect('clicked', () => {
            this._history = [];
            this._currentPage = 0;
            this._saveHistory();
            this._updateHistoryUI();
        });
        clearBtnItem.add_child(clearBtn);
        this.menu.addMenuItem(clearBtnItem);

        this._loadState();

        if (this._status === 'Running') {
            this._updateElapsedTime();
            this._timeLabel.set_text(this._formatTime(this._elapsedTime));
            this._startTimer();
        } else if (this._status === 'Paused') {
            this._timeLabel.set_text(this._formatTime(this._elapsedTime));
        }

        this._updateUIState();
        this._updateHistoryUI();
    }

    _onStart() {
        if (this._status === 'Running') return;

        const now = GLib.DateTime.new_now_local().to_unix();

        if (this._status === 'Idle') {
            this._elapsedTime = 0;
            this._startTime = now;
        } else if (this._status === 'Paused') {
            this._startTime = now - this._elapsedTime;
        }

        this._status = 'Running';
        this._saveState();
        this._startTimer();
        this._updateUIState();
    }

    _onPause() {
        if (this._status !== 'Running') return;

        this._stopTimer();
        this._updateElapsedTime();
        this._status = 'Paused';
        this._saveState();
        this._updateUIState();
    }

    _onStop() {
        if (this._status === 'Idle') return;

        this._stopTimer();
        if (this._status === 'Running') {
            this._updateElapsedTime();
        }

        if (this._elapsedTime > 0) {
            const taskName = this._taskEntry.get_text() || _('Unnamed Task');
            const dateStr = new Date().toLocaleString();
            const durationStr = this._formatTime(this._elapsedTime);

            Main.notify(_('TimeTracker'), _(`Session Stopped\nTask: ${taskName}\nDuration: ${durationStr}`));

            this._history.unshift({
                date: dateStr,
                duration: durationStr,
                task: taskName
            });

            if (this._history.length > 50) {
                this._history.pop();
            }
            this._saveHistory();
            this._updateHistoryUI();
        }

        this._status = 'Idle';
        this._elapsedTime = 0;
        this._timeLabel.set_text('00:00:00');
        this._taskEntry.set_text('');
        this._saveState();
        this._updateUIState();
    }
    
    _updateElapsedTime() {
        const now = GLib.DateTime.new_now_local().to_unix();
        this._elapsedTime = now - this._startTime;
    }

    _startTimer() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = null;
        }

        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1000, () => {
            this._updateElapsedTime();
            this._timeLabel.set_text(this._formatTime(this._elapsedTime));
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopTimer() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = null;
        }
    }

    _formatTime(seconds) {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    _updateUIState() {
        this._statusLabel.label.set_text(_(`Status: ${this._status}`));
        
        if (this._status === 'Running') {
            this._icon.add_style_class_name('time-tracker-icon-running');
            this._timeLabel.show();
            this._startBtn.hide();
            this._pauseBtn.show();
        } else if (this._status === 'Paused') {
            this._icon.remove_style_class_name('time-tracker-icon-running');
            this._timeLabel.show();
            this._startBtn.show();
            this._pauseBtn.hide();
        } else {
            this._icon.remove_style_class_name('time-tracker-icon-running');
            this._timeLabel.hide();
            this._startBtn.show();
            this._pauseBtn.hide();
        }
    }

    _parseDuration(durationStr) {
        const parts = durationStr.split(':');
        if (parts.length === 3) {
            return parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseInt(parts[2], 10);
        }
        return 0;
    }

    _updateTotalToday() {
        if (!this._totalTodayLabel) return;
        
        const today = new Date().toDateString();
        let totalSeconds = 0;
        
        for (const entry of this._history) {
            const entryDate = new Date(entry.date).toDateString();
            if (entryDate === today) {
                totalSeconds += this._parseDuration(entry.duration);
            }
        }
        
        this._totalTodayLabel.label.set_text(_(`Total Today: ${this._formatTime(totalSeconds)}`));
    }

    _updateHistoryUI() {
        this._historyList.destroy_all_children();
        
        const start = this._currentPage * 5;
        const end = start + 5;
        const page = this._history.slice(start, end);
        
        for (let i = 0; i < page.length; i++) {
            const entry = page[i];
            const absoluteIndex = start + i;
            
            const row = new St.BoxLayout({ style_class: 'time-tracker-history-row', x_expand: true });
            const itemContent = new St.BoxLayout({ vertical: true, x_expand: true });
            
            const dateLabel = new St.Label({ text: entry.date, style_class: 'time-tracker-history-date' });
            const taskLabel = new St.Label({ text: `${entry.task} - ${entry.duration}`, style_class: 'time-tracker-history-task', y_align: Clutter.ActorAlign.CENTER });
            
            itemContent.add_child(dateLabel);
            itemContent.add_child(taskLabel);
            
            const actionBox = new St.BoxLayout({ style_class: 'time-tracker-action-box', y_align: Clutter.ActorAlign.CENTER });
            const editIcon = new St.Icon({ icon_name: 'document-edit-symbolic', icon_size: 16 });
            const editBtn = new St.Button({ style_class: 'time-tracker-action-btn', child: editIcon });
            
            const deleteIcon = new St.Icon({ icon_name: 'user-trash-symbolic', icon_size: 16 });
            const deleteBtn = new St.Button({ style_class: 'time-tracker-action-btn', child: deleteIcon });
            
            let isEditing = false;
            let editEntry = null;

            editBtn.connect('clicked', () => {
                if (!isEditing) {
                    isEditing = true;
                    editEntry = new St.Entry({ text: entry.task, x_expand: true });
                    itemContent.remove_child(taskLabel);
                    itemContent.insert_child_at_index(editEntry, 1);
                    editIcon.icon_name = 'document-save-symbolic';
                    editEntry.clutter_text.grab_key_focus();
                } else {
                    const newName = editEntry.get_text().trim();
                    if (newName) {
                        this._history[absoluteIndex].task = newName;
                        this._saveHistory();
                        Main.notify(_('TimeTracker'), _('Session renamed.'));
                    }
                    this._updateHistoryUI(); 
                }
            });

            deleteBtn.connect('clicked', () => {
                this._history.splice(absoluteIndex, 1);
                this._saveHistory();
                if (this._currentPage > 0 && this._currentPage * 5 >= this._history.length) {
                    this._currentPage--;
                }
                Main.notify(_('TimeTracker'), _('Session deleted.'));
                this._updateHistoryUI();
            });

            actionBox.add_child(editBtn);
            actionBox.add_child(deleteBtn);
            
            row.add_child(itemContent);
            row.add_child(actionBox);
            
            this._historyList.add_child(row);
        }
        
        this._updateTotalToday();

        if (this._prevBtn) {
            this._prevBtn.visible = this._currentPage > 0;
            this._nextBtn.visible = end < this._history.length;
        }
    }

    _loadHistory() {
        const file = Gio.File.new_for_path(HISTORY_FILE);
        if (!file.query_exists(null)) return [];

        try {
            const [success, contents] = file.load_contents(null);
            if (success) {
                const text = new TextDecoder('utf-8').decode(contents);
                return JSON.parse(text);
            }
        } catch (e) {
            console.error('TimeTracker: Failed to load history', e);
        }
        return [];
    }

    _saveHistory() {
        const dir = Gio.File.new_for_path(DATA_DIR);
        if (!dir.query_exists(null)) {
            dir.make_directory_with_parents(null);
        }

        const file = Gio.File.new_for_path(HISTORY_FILE);
        const content = JSON.stringify(this._history, null, 2);
        try {
            file.replace_contents(
                new TextEncoder().encode(content),
                null, 
                false, 
                Gio.FileCreateFlags.REPLACE_DESTINATION, 
                null
            );
        } catch (e) {
            console.error('TimeTracker: Failed to save history', e);
        }
    }

    _loadState() {
        const file = Gio.File.new_for_path(STATE_FILE);
        if (!file.query_exists(null)) return;

        try {
            const [success, contents] = file.load_contents(null);
            if (success) {
                const text = new TextDecoder('utf-8').decode(contents);
                const state = JSON.parse(text);
                if (state) {
                    this._startTime = state.startTime || 0;
                    this._elapsedTime = state.elapsedTime || 0;
                    this._status = state.status || 'Idle';
                    if (state.taskEntryText) {
                        this._taskEntry.set_text(state.taskEntryText);
                    }
                }
            }
        } catch (e) {
            console.error('TimeTracker: Failed to load state', e);
        }
    }

    _saveState() {
        const dir = Gio.File.new_for_path(GLib.get_user_cache_dir());
        if (!dir.query_exists(null)) {
            dir.make_directory_with_parents(null);
        }

        const file = Gio.File.new_for_path(STATE_FILE);
        const state = {
            startTime: this._startTime,
            elapsedTime: this._elapsedTime,
            status: this._status,
            taskEntryText: this._taskEntry.get_text()
        };
        const content = JSON.stringify(state, null, 2);
        try {
            file.replace_contents(
                new TextEncoder().encode(content),
                null, 
                false, 
                Gio.FileCreateFlags.REPLACE_DESTINATION, 
                null
            );
        } catch (e) {
            console.error('TimeTracker: Failed to save state', e);
        }
    }

    destroy() {
        if (this._status === 'Running') {
            this._updateElapsedTime();
        }
        this._saveState();
        this._stopTimer();

        if (this._menuOpenId) {
            this.menu.disconnect(this._menuOpenId);
            this._menuOpenId = null;
        }

        this._startTime = null;
        this._elapsedTime = null;
        this._status = null;
        this._history = null;

        super.destroy();
    }
});

export default class TimeTrackerExtension extends Extension {
    enable() {
        this._indicator = new TimeTrackerIndicator();
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator.destroy();
        this._indicator = null;
    }
}
