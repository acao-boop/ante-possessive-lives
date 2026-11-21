/* Story maps: one stop at a time, with the map following the stop.
   Every stop is in the page already (tools/build-storymaps.py); without this script
   they are simply shown one after another. */
(() => {
  document.querySelectorAll('.route[data-route]').forEach(route => {
    const stops = [...route.querySelectorAll('.route-stop')];
    if (!stops.length) return;
    const prefix = route.dataset.route;
    const count = route.querySelector('.route-count');
    const prev = route.querySelector('.route-prev');
    const next = route.querySelector('.route-next');
    const all = route.querySelector('.route-all');
    const views = [...route.querySelectorAll('.route-view-wrap')];
    const places = [...route.querySelectorAll('.route-place')];
    let current = 0;
    let watcher = null;

    const showMap = stop => {
      views.forEach(view => view.classList.toggle('is-current', view.dataset.view === stop.dataset.view));
      places.forEach(place => place.classList.toggle('is-active',
        !!stop.dataset.place && place.dataset.place === stop.dataset.place && place.closest('.route-view-wrap').dataset.view === stop.dataset.view));
    };

    const show = (index, { announce = true } = {}) => {
      current = Math.max(0, Math.min(stops.length - 1, index));
      stops.forEach((stop, i) => stop.classList.toggle('is-current', i === current));
      showMap(stops[current]);
      [prev, route.querySelector('.route-bar-end .route-prev')].forEach(button => { if (button) button.disabled = current === 0; });
      [next, route.querySelector('.route-bar-end .route-next')].forEach(button => { if (button) button.disabled = current === stops.length - 1; });
      if (announce) count.textContent = `Stop ${current + 1} of ${stops.length}`;
    };

    const listed = on => {
      route.classList.toggle('is-stepped', !on);
      route.classList.toggle('is-listed', on);
      all.setAttribute('aria-pressed', String(on));
      all.textContent = on ? 'Show one stop at a time' : 'Show all stops';
      watcher?.disconnect();
      watcher = null;
      if (on) {
        count.textContent = `${stops.length} stops`;
        if ('IntersectionObserver' in window) {
          watcher = new IntersectionObserver(entries => {
            const seen = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (seen) showMap(seen.target);
          }, { rootMargin: '-30% 0px -55% 0px' });
          stops.forEach(stop => watcher.observe(stop));
        }
        showMap(stops[current]);
      } else {
        show(current);
      }
    };

    // A second Previous / Next under the stop, so a long stop does not strand the reader.
    const end = document.createElement('div');
    end.className = 'route-bar route-bar-end';
    const endButtons = document.createElement('div');
    endButtons.className = 'route-buttons';
    const prevEnd = prev.cloneNode(true);
    const nextEnd = next.cloneNode(true);
    endButtons.append(prevEnd, nextEnd);
    end.append(endButtons);
    route.append(end);
    const step = (by, fromEnd) => {
      show(current + by);
      if (fromEnd) {
        route.scrollIntoView({ block: 'start' });
        (by > 0 && !next.disabled ? next : by < 0 && !prev.disabled ? prev : all).focus({ preventScroll: true });
      }
    };
    prev.addEventListener('click', () => step(-1, false));
    next.addEventListener('click', () => step(1, false));
    prevEnd.addEventListener('click', () => step(-1, true));
    nextEnd.addEventListener('click', () => step(1, true));
    all.addEventListener('click', () => {
      const on = !route.classList.contains('is-listed');
      listed(on);
      if (on) stops[current].scrollIntoView({ block: 'start' });
      else route.scrollIntoView({ block: 'start' });
    });
    route.addEventListener('keydown', event => {
      if (route.classList.contains('is-listed') || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight') { show(current + 1); event.preventDefault(); }
      if (event.key === 'ArrowLeft') { show(current - 1); event.preventDefault(); }
    });

    // A link straight to a stop (#jp-stop-5) opens that stop.
    const fromHash = () => {
      const match = location.hash.match(new RegExp(`^#${prefix}-stop-(\\d+)$`));
      if (!match) return false;
      if (!route.classList.contains('is-listed')) show(Number(match[1]) - 1);
      return true;
    };

    listed(false);
    show(current, { announce: true });
    fromHash();
    window.addEventListener('hashchange', fromHash);
  });
})();
