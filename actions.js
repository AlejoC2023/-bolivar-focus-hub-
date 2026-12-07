(() => {
  'use strict';

  const TASKS_STORAGE_KEY = 'bolivar_focus_hub_tasks_v1';
  const STATS_STORAGE_KEY = 'bolivar_focus_hub_stats_v1';
  const THEME_STORAGE_KEY = 'bolivar_focus_hub_theme_v1';

  const STUDY_SESSION_MODES = new Set(['focus', 'demo']);

  const SUBJECT_CONFIG = {
    Math: { label: 'Math', badgeClass: 'task-badge--math' },
    Science: { label: 'Science', badgeClass: 'task-badge--science' },
    English: { label: 'English', badgeClass: 'task-badge--english' },
    History: { label: 'History', badgeClass: 'task-badge--history' },
    AI: { label: 'AI', badgeClass: 'task-badge--ai' }
  };

  const TIMER_MODES = {
    focus: { label: 'Enfoque Profundo', durationSeconds: 25 * 60 },
    'short-break': { label: 'Descanso Corto', durationSeconds: 5 * 60 },
    'long-break': { label: 'Descanso Largo', durationSeconds: 15 * 60 },
    demo: { label: 'Demo Rápida', durationSeconds: 10 }
  };

  const FocusHub = {
    elements: {},
    modules: {
      timer: {
        state: {
          mode: 'focus',
          totalSeconds: TIMER_MODES.focus.durationSeconds,
          remainingSeconds: TIMER_MODES.focus.durationSeconds,
          isRunning: false,
          endTimestamp: null,
          intervalId: null,
          statusText: 'Listo'
        },
        ui: {},
        audioCtx: null,

        init(container, hub) {
          if (!container) return;
          this.hub = hub;
          this.cacheElements(container);
          this.bindEvents();
          this.render();
          container.dataset.initialized = 'true';
        },

        cacheElements(container) {
          this.ui = {
            modeButtons: container.querySelectorAll('[data-timer-mode]'),
            modeLabel: container.querySelector('#timer-mode-label'),
            display: container.querySelector('#timer-display'),
            progress: container.querySelector('#timer-progress'),
            progressBar: container.querySelector('#timer-progress-bar'),
            startBtn: container.querySelector('#timer-start'),
            pauseBtn: container.querySelector('#timer-pause'),
            resetBtn: container.querySelector('#timer-reset')
          };
        },

        bindEvents() {
          this.ui.modeButtons.forEach((button) => {
            button.addEventListener('click', () => {
              this.selectMode(button.dataset.timerMode);
            });
          });

          if (this.ui.startBtn) {
            this.ui.startBtn.addEventListener('click', () => this.start());
          }
          if (this.ui.pauseBtn) {
            this.ui.pauseBtn.addEventListener('click', () => this.pause());
          }
          if (this.ui.resetBtn) {
            this.ui.resetBtn.addEventListener('click', () => this.reset());
          }
        },

        formatTime(seconds) {
          const safeSeconds = Math.max(0, Math.floor(seconds));
          const mins = String(Math.floor(safeSeconds / 60)).padStart(2, '0');
          const secs = String(safeSeconds % 60).padStart(2, '0');
          return `${mins}:${secs}`;
        },

        selectMode(modeKey) {
          const config = TIMER_MODES[modeKey];
          if (!config) return;

          this.stopInterval();
          this.state.mode = modeKey;
          this.state.totalSeconds = config.durationSeconds;
          this.state.remainingSeconds = config.durationSeconds;
          this.state.isRunning = false;
          this.state.endTimestamp = null;
          this.state.statusText = 'Listo';

          this.render();
          this.hub?.setStatus(`${config.label} seleccionado`);
        },

        start() {
          if (this.state.isRunning) return;

          if (this.state.remainingSeconds <= 0) {
            this.state.remainingSeconds = this.state.totalSeconds;
          }

          this.unlockAudio();
          this.state.isRunning = true;
          this.state.endTimestamp = Date.now() + this.state.remainingSeconds * 1000;
          this.state.statusText = 'En curso';

          this.stopInterval();
          this.state.intervalId = window.setInterval(() => this.tick(), 250);
          this.render();
          this.hub?.setStatus(`${TIMER_MODES[this.state.mode].label} en curso`);
        },

        pause() {
          if (!this.state.isRunning) return;

          this.syncRemainingFromClock();
          this.stopInterval();
          this.state.isRunning = false;
          this.state.endTimestamp = null;
          this.state.statusText = 'Pausado';

          this.render();
          this.hub?.setStatus(`${TIMER_MODES[this.state.mode].label} en pausa`);
        },

        reset() {
          this.stopInterval();
          this.state.isRunning = false;
          this.state.endTimestamp = null;
          this.state.remainingSeconds = this.state.totalSeconds;
          this.state.statusText = 'Listo';

          this.render();
          this.hub?.setStatus('Temporizador reiniciado');
        },

        tick() {
          if (!this.state.isRunning) return;

          this.syncRemainingFromClock();
          if (this.state.remainingSeconds <= 0) {
            this.complete();
            return;
          }
          this.render();
        },

        syncRemainingFromClock() {
          if (!this.state.endTimestamp) return;
          const msLeft = this.state.endTimestamp - Date.now();
          this.state.remainingSeconds = Math.max(0, Math.ceil(msLeft / 1000));
        },

        complete() {
          this.stopInterval();
          this.state.isRunning = false;
          this.state.endTimestamp = null;
          this.state.remainingSeconds = 0;
          this.state.statusText = '¡Completado!';

          this.render();
          this.playCompletionAlert();
          this.hub?.recordCompletedSession?.(this.state.mode, this.state.totalSeconds);
          this.hub?.setStatus(`¡${TIMER_MODES[this.state.mode].label} completado!`);
        },

        stopInterval() {
          if (this.state.intervalId !== null) {
            window.clearInterval(this.state.intervalId);
            this.state.intervalId = null;
          }
        },

        unlockAudio() {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;

          try {
            if (!this.audioCtx) {
              this.audioCtx = new AudioCtx();
            }
            if (this.audioCtx.state === 'suspended') {
              this.audioCtx.resume();
            }
          } catch (err) {
            // Ignorar si el navegador restringe AudioContext
          }
        },

        playCompletionAlert() {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return;

          try {
            this.unlockAudio();
            if (!this.audioCtx) return;

            const notes = [523.25, 659.25, 783.99];
            const now = this.audioCtx.currentTime;

            notes.forEach((freq, index) => {
              const startTime = now + index * 0.16;
              const osc = this.audioCtx.createOscillator();
              const gain = this.audioCtx.createGain();

              osc.type = 'sine';
              osc.frequency.setValueAtTime(freq, startTime);

              gain.gain.setValueAtTime(0.0001, startTime);
              gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.02);
              gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.38);

              osc.connect(gain);
              gain.connect(this.audioCtx.destination);
              osc.start(startTime);
              osc.stop(startTime + 0.4);
            });
          } catch (err) {
            // Falla silenciosa si Web Audio API no está disponible
          }
        },

        render() {
          const modeConfig = TIMER_MODES[this.state.mode];
          const elapsed = this.state.totalSeconds - this.state.remainingSeconds;
          const progressPct = this.state.totalSeconds > 0
            ? Math.min(100, Math.max(0, Math.round((elapsed / this.state.totalSeconds) * 100)))
            : 0;

          if (this.ui.display) {
            this.ui.display.textContent = this.formatTime(this.state.remainingSeconds);
          }

          if (this.ui.modeLabel && modeConfig) {
            this.ui.modeLabel.textContent = `${modeConfig.label} · ${this.state.statusText}`;
          }

          if (this.ui.progress && this.ui.progressBar) {
            this.ui.progress.setAttribute('aria-valuenow', String(progressPct));
            this.ui.progressBar.style.width = `${progressPct}%`;
            this.ui.progressBar.classList.toggle('is-complete', progressPct === 100);
          }

          this.ui.modeButtons.forEach((button) => {
            const isActive = button.dataset.timerMode === this.state.mode;
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', String(isActive));
          });

          if (this.ui.startBtn) {
            this.ui.startBtn.disabled = this.state.isRunning;
          }
          if (this.ui.pauseBtn) {
            this.ui.pauseBtn.disabled = !this.state.isRunning;
          }
        }
      },
      tasks: {
        state: {
          tasks: []
        },
        ui: {},

        init(container, hub) {
          if (!container) return;
          this.hub = hub;
          this.cacheElements(container);
          this.loadTasks();
          this.bindEvents();
          this.render();
          container.dataset.initialized = 'true';
        },

        cacheElements(container) {
          this.ui = {
            form: container.querySelector('#tasks-form'),
            input: container.querySelector('#task-input'),
            subject: container.querySelector('#task-subject'),
            list: container.querySelector('#tasks-list'),
            empty: container.querySelector('#tasks-empty'),
            summary: container.querySelector('#tasks-summary')
          };
        },

        bindEvents() {
          if (this.ui.form) {
            this.ui.form.addEventListener('submit', (event) => {
              event.preventDefault();
              this.handleAdd();
            });
          }

          if (this.ui.list) {
            this.ui.list.addEventListener('change', (event) => {
              const checkbox = event.target.closest('[data-task-toggle]');
              if (!checkbox) return;
              this.toggleTask(checkbox.dataset.taskToggle);
            });

            this.ui.list.addEventListener('click', (event) => {
              const deleteBtn = event.target.closest('[data-task-delete]');
              if (!deleteBtn) return;
              this.deleteTask(deleteBtn.dataset.taskDelete);
            });
          }
        },

        loadTasks() {
          try {
            const raw = window.localStorage.getItem(TASKS_STORAGE_KEY);
            if (!raw) {
              this.state.tasks = [];
              return;
            }
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
              this.state.tasks = [];
              return;
            }
            this.state.tasks = parsed
              .filter((item) => item && typeof item.text === 'string' && item.text.trim())
              .map((item) => ({
                id: String(item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
                text: item.text.trim(),
                subject: SUBJECT_CONFIG[item.subject] ? item.subject : 'Math',
                completed: Boolean(item.completed)
              }));
          } catch (err) {
            this.state.tasks = [];
          }
        },

        saveTasks() {
          try {
            window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(this.state.tasks));
          } catch (err) {
            // Falla silenciosa si localStorage no está disponible
          }
        },

        handleAdd() {
          if (!this.ui.input) return;
          const text = this.ui.input.value.trim();
          if (!text) return;

          const subjectValue = this.ui.subject ? this.ui.subject.value : 'Math';
          const subject = SUBJECT_CONFIG[subjectValue] ? subjectValue : 'Math';

          this.state.tasks.unshift({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            text,
            subject,
            completed: false
          });

          this.ui.input.value = '';
          this.saveTasks();
          this.render();
          this.hub?.setStatus(`Tarea agregada (${subject})`);
        },

        toggleTask(taskId) {
          const target = this.state.tasks.find((task) => task.id === taskId);
          if (!target) return;

          target.completed = !target.completed;
          this.saveTasks();
          this.render();
          this.hub?.setStatus(target.completed ? 'Tarea completada' : 'Tarea marcada como pendiente');
        },

        deleteTask(taskId) {
          const prevLength = this.state.tasks.length;
          this.state.tasks = this.state.tasks.filter((task) => task.id !== taskId);
          if (this.state.tasks.length === prevLength) return;

          this.saveTasks();
          this.render();
          this.hub?.setStatus('Tarea eliminada');
        },

        createTaskElement(task) {
          const li = document.createElement('li');
          li.className = task.completed ? 'task-item is-completed' : 'task-item';

          const label = document.createElement('label');
          label.className = 'task-item__label';

          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'task-item__checkbox';
          checkbox.checked = task.completed;
          checkbox.dataset.taskToggle = task.id;

          const textSpan = document.createElement('span');
          textSpan.className = 'task-item__text';
          textSpan.textContent = task.text;

          label.appendChild(checkbox);
          label.appendChild(textSpan);

          const meta = document.createElement('div');
          meta.className = 'task-item__meta';

          const subjectMeta = SUBJECT_CONFIG[task.subject] || SUBJECT_CONFIG.Math;
          const badge = document.createElement('span');
          badge.className = `task-badge ${subjectMeta.badgeClass}`;
          badge.textContent = subjectMeta.label;

          const deleteBtn = document.createElement('button');
          deleteBtn.type = 'button';
          deleteBtn.className = 'task-item__delete';
          deleteBtn.dataset.taskDelete = task.id;
          deleteBtn.setAttribute('aria-label', `Eliminar tarea: ${task.text}`);
          deleteBtn.textContent = '×';

          meta.appendChild(badge);
          meta.appendChild(deleteBtn);

          li.appendChild(label);
          li.appendChild(meta);
          return li;
        },

        render() {
          const pendingCount = this.state.tasks.filter((task) => !task.completed).length;
          const completedCount = this.state.tasks.length - pendingCount;

          if (this.ui.summary) {
            this.ui.summary.textContent = `${pendingCount} pendientes · ${completedCount} completadas`;
          }

          if (this.ui.empty) {
            this.ui.empty.classList.toggle('is-hidden', this.state.tasks.length > 0);
          }

          if (this.ui.list) {
            this.ui.list.innerHTML = '';
            this.state.tasks.forEach((task) => {
              this.ui.list.appendChild(this.createTaskElement(task));
            });
          }
        }
      },
      stats: {
        state: {
          date: '',
          completedSessions: 0,
          studySeconds: 0
        },
        ui: {},

        init(container) {
          if (!container) return;
          this.cacheElements(container);
          this.loadStats();
          this.render();
          container.dataset.initialized = 'true';
        },

        cacheElements(container) {
          this.ui = {
            sessions: container.querySelector('#stats-sessions'),
            minutes: container.querySelector('#stats-minutes')
          };
        },

        getTodayKey() {
          const now = new Date();
          const year = now.getFullYear();
          const month = String(now.getMonth() + 1).padStart(2, '0');
          const day = String(now.getDate()).padStart(2, '0');
          return `${year}-${month}-${day}`;
        },

        loadStats() {
          const today = this.getTodayKey();
          this.state = { date: today, completedSessions: 0, studySeconds: 0 };

          try {
            const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.date === today) {
              this.state.completedSessions = Math.max(0, Number(parsed.completedSessions) || 0);
              this.state.studySeconds = Math.max(0, Number(parsed.studySeconds) || 0);
            }
          } catch (err) {
            // Ignorar si localStorage no está disponible
          }
        },

        saveStats() {
          try {
            window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(this.state));
          } catch (err) {
            // Falla silenciosa si localStorage no está disponible
          }
        },

        recordSession(modeKey, durationSeconds) {
          if (!STUDY_SESSION_MODES.has(modeKey)) return;
          const today = this.getTodayKey();
          if (this.state.date !== today) {
            this.state = { date: today, completedSessions: 0, studySeconds: 0 };
          }
          this.state.completedSessions += 1;
          this.state.studySeconds += Math.max(0, Number(durationSeconds) || 0);
          this.saveStats();
          this.render();
        },

        formatMinutes(totalSeconds) {
          if (totalSeconds <= 0) return '0';
          if (totalSeconds % 60 === 0) return String(totalSeconds / 60);
          return (totalSeconds / 60).toFixed(1);
        },

        render() {
          if (this.ui.sessions) {
            this.ui.sessions.textContent = String(this.state.completedSessions);
          }
          if (this.ui.minutes) {
            this.ui.minutes.textContent = this.formatMinutes(this.state.studySeconds);
          }
        }
      },
      notes: {
        init(container) {
          if (!container) return;
          container.dataset.initialized = 'true';
        }
      }
    },

    theme: 'light',

    cacheDOM() {
      this.elements.status = document.getElementById('hub-status');
      this.elements.themeToggle = document.getElementById('theme-toggle');
      this.elements.moduleContainers = document.querySelectorAll('[data-module]');
    },

    initTheme() {
      let savedTheme = 'light';
      try {
        const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === 'dark' || stored === 'light') {
          savedTheme = stored;
        }
      } catch (err) {
        // Usar tema claro por defecto
      }

      this.applyTheme(savedTheme, false);

      if (this.elements.themeToggle) {
        this.elements.themeToggle.addEventListener('click', () => {
          const nextTheme = this.theme === 'dark' ? 'light' : 'dark';
          this.applyTheme(nextTheme, true);
        });
      }
    },

    applyTheme(themeName, persist = true) {
      this.theme = themeName === 'dark' ? 'dark' : 'light';
      if (document.documentElement) {
        document.documentElement.setAttribute('data-theme', this.theme);
      }

      if (this.elements.themeToggle) {
        const isDark = this.theme === 'dark';
        this.elements.themeToggle.textContent = isDark ? 'Modo Claro' : 'Modo Oscuro';
        this.elements.themeToggle.setAttribute('aria-pressed', String(isDark));
      }

      if (persist) {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, this.theme);
        } catch (err) {
          // Falla silenciosa si localStorage no está disponible
        }
        this.setStatus(this.theme === 'dark' ? 'Modo Oscuro activado' : 'Modo Claro activado');
      }
    },

    recordCompletedSession(modeKey, durationSeconds) {
      if (this.modules.stats && typeof this.modules.stats.recordSession === 'function') {
        this.modules.stats.recordSession(modeKey, durationSeconds);
      }
    },

    initModules() {
      this.elements.moduleContainers.forEach((container) => {
        const moduleName = container.dataset.module;
        const mod = this.modules[moduleName];
        if (mod && typeof mod.init === 'function') {
          mod.init(container, this);
        }
      });
    },

    setStatus(message) {
      if (this.elements.status) {
        this.elements.status.textContent = message;
      }
    },

    init() {
      this.cacheDOM();
      this.initTheme();
      this.initModules();
      this.setStatus('Hub inicializado');
    }
  };

  document.addEventListener('DOMContentLoaded', () => FocusHub.init());
})();
