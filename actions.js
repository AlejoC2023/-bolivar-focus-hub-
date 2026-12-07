(() => {
  'use strict';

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
        init(container) {
          if (!container) return;
          container.dataset.initialized = 'true';
        }
      },
      notes: {
        init(container) {
          if (!container) return;
          container.dataset.initialized = 'true';
        }
      }
    },

    cacheDOM() {
      this.elements.status = document.getElementById('hub-status');
      this.elements.moduleContainers = document.querySelectorAll('[data-module]');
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
      this.initModules();
      this.setStatus('Hub inicializado (V1)');
    }
  };

  document.addEventListener('DOMContentLoaded', () => FocusHub.init());
})();
