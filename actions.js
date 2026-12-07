(() => {
  'use strict';

  const FocusHub = {
    elements: {},
    modules: {
      timer: {
        init(container) {
          if (!container) return;
          container.dataset.initialized = 'true';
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
          mod.init(container);
        }
      });
    },

    init() {
      this.cacheDOM();
      this.initModules();
      if (this.elements.status) {
        this.elements.status.textContent = 'Hub inicializado (V1)';
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => FocusHub.init());
})();
