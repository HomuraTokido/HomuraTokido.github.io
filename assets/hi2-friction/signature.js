// Only the visible letters change. There is no storage or listener outside the signature.
if (!customElements.get('homura-signature')) {
  customElements.define('homura-signature', class extends HTMLElement {
    constructor() {
      super();
      this.addEventListener('click', (event) => {
        const key = event.target.closest('button');
        if (!key) return;
        const locked = key.getAttribute('aria-pressed') !== 'true';
        key.setAttribute('aria-pressed', String(locked));
        // A quick tap can fire click while the blog's key is still travelling.
        if (key.dataset.pressPhase !== 'travel') {
          key.toggleAttribute('data-latched', locked);
          return;
        }
        const observer = new MutationObserver(() => {
          if (key.dataset.pressPhase === 'travel') return;
          observer.disconnect();
          key.toggleAttribute('data-latched', key.getAttribute('aria-pressed') === 'true');
        });
        observer.observe(key, { attributes: true, attributeFilter: ['data-press-phase'] });
      });
    }
  });
}
