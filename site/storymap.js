/* Story maps: a journey traced stop by stop on a real map.
   Every stop is already in the page (tools/build-storymaps.py). This script adds the
   travelling map (Leaflet, stored in vendor/leaflet, with OpenStreetMap tiles), the route
   that draws itself, and the Previous / Next controls. If the map library or its tiles
   cannot load, the drawn locator maps built into the page are used instead. Without
   scripts the stops are simply shown one after another. */
(() => {
  const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const FLIGHT = 1.8; // seconds

  document.querySelectorAll('.route[data-route]').forEach(route => {
    const stops = [...route.querySelectorAll('.route-stop')];
    if (!stops.length) return;
    const prefix = route.dataset.route;
    const count = route.querySelector('.route-count');
    const prev = route.querySelector('.route-prev');
    const next = route.querySelector('.route-next');
    const all = route.querySelector('.route-all');
    const mapBox = route.querySelector('.route-map');
    const views = [...route.querySelectorAll('.route-view-wrap')];
    const places = [...route.querySelectorAll('.route-place')];
    let current = 0;
    let watcher = null;

    /* ---------- the travelling map ---------- */
    const points = stops.map(stop => stop.dataset.lat ? [Number(stop.dataset.lat), Number(stop.dataset.lon)] : null);
    const keyOf = point => point ? point.join(',') : '';
    let map = null;
    let traced = null;
    let shownIndex = -1;
    let growing = 0;
    const pins = new Map(); // place -> { marker, stops: [indexes] }

    // The path walked up to and including a stop, without repeats of the same place in a row.
    const pathTo = index => {
      const path = [];
      for (let i = 0; i <= index; i += 1) {
        const point = points[i];
        if (point && keyOf(point) !== keyOf(path[path.length - 1])) path.push(point);
      }
      return path;
    };

    const paintPins = index => {
      const here = keyOf(points[index]);
      pins.forEach((pin, key) => {
        const visited = pin.stops.some(i => i <= index);
        const element = pin.marker.getElement();
        if (!element) return;
        element.classList.toggle('is-visited', visited);
        element.classList.toggle('is-here', key === here);
        if (key === here) pin.marker.bringToFront();
      });
    };

    const travel = (index, animate) => {
      const from = shownIndex;
      shownIndex = index;
      cancelAnimationFrame(growing);
      const target = points[index];
      const moving = animate && !still.matches;
      paintPins(index);
      if (!target) {
        // Opening and closing cards: show the whole journey.
        const whole = L.latLngBounds(points.filter(Boolean));
        if (moving) map.flyToBounds(whole, { padding: [36, 36], duration: FLIGHT });
        else map.fitBounds(whole, { padding: [36, 36], animate: false });
        traced.setLatLngs(pathTo(index));
        return;
      }
      const zoom = Number(stops[index].dataset.zoom) || 12;
      const done = pathTo(index);
      const before = from >= 0 ? pathTo(from) : [];
      const oneStepOn = moving && index === from + 1 && done.length === before.length + 1 && before.length > 0;
      if (moving) map.flyTo(target, zoom, { duration: FLIGHT });
      else map.setView(target, zoom, { animate: false });
      if (!oneStepOn) { traced.setLatLngs(done); return; }
      // Draw the new leg of the route while the map travels.
      const start = before[before.length - 1];
      const began = performance.now();
      const grow = now => {
        const t = Math.min(1, (now - began) / (FLIGHT * 1000));
        const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        traced.setLatLngs([...before, [start[0] + (target[0] - start[0]) * eased, start[1] + (target[1] - start[1]) * eased]]);
        if (t < 1) growing = requestAnimationFrame(grow);
      };
      growing = requestAnimationFrame(grow);
    };

    const removeStage = () => {
      if (!map) return;
      cancelAnimationFrame(growing);
      map.remove();
      map = null;
      route.querySelector('.route-stage')?.remove();
      route.classList.remove('has-stage');
      showMap(stops[current]);
    };

    const buildStage = () => {
      if (!window.L || !points.some(Boolean)) return;
      const stage = document.createElement('div');
      stage.className = 'route-stage';
      stage.setAttribute('aria-label', 'Map of the journey. The stops are listed beside it.');
      mapBox.prepend(stage);
      mapBox.removeAttribute('aria-hidden');
      route.classList.add('has-stage');
      const touch = matchMedia('(pointer: coarse)').matches;
      map = L.map(stage, { scrollWheelZoom: false, dragging: !touch, zoomSnap: .5, zoomAnimation: !still.matches, fadeAnimation: !still.matches });
      map.attributionControl.setPrefix(false);
      const tiles = L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
      let loaded = false;
      let failed = 0;
      tiles.on('tileload', () => { loaded = true; });
      tiles.on('tileerror', () => { failed += 1; if (!loaded && failed >= 4) removeStage(); });

      const whole = points.filter(Boolean);
      L.polyline(pathTo(stops.length - 1), { className: 'route-path-ahead', interactive: false }).addTo(map);
      traced = L.polyline([], { className: 'route-path-done', interactive: false }).addTo(map);
      points.forEach((point, index) => {
        if (!point) return;
        const key = keyOf(point);
        if (!pins.has(key)) {
          const marker = L.circleMarker(point, { className: 'route-pin', radius: 7 }).addTo(map);
          marker.bindTooltip(stops[index].dataset.label || '', { direction: 'top', offset: [0, -8] });
          marker.on('click', () => {
            // A place may hold several stops: go to the next one there after the current stop.
            const list = pins.get(key).stops;
            show(list.find(i => i > current) ?? list[0]);
          });
          pins.set(key, { marker, stops: [] });
        }
        pins.get(key).stops.push(index);
      });
      map.fitBounds(L.latLngBounds(whole), { padding: [36, 36], animate: false });
      // Keep the stop framed when the map's box changes size (first layout, rotation, mode switch).
      let lastSize = '';
      new ResizeObserver(() => {
        if (!map) return;
        const size = `${stage.clientWidth}x${stage.clientHeight}`;
        if (size === lastSize) return;
        lastSize = size;
        map.invalidateSize({ animate: false });
        if (shownIndex >= 0) travel(shownIndex, false);
      }).observe(stage);
    };

    /* ---------- which stop is showing ---------- */
    const showMap = (stop, animate = true) => {
      if (map) { travel(stops.indexOf(stop), animate); return; }
      views.forEach(view => view.classList.toggle('is-current', view.dataset.view === stop.dataset.view));
      places.forEach(place => place.classList.toggle('is-active',
        !!stop.dataset.place && place.dataset.place === stop.dataset.place && place.closest('.route-view-wrap').dataset.view === stop.dataset.view));
    };

    const show = (index, { animate = true } = {}) => {
      current = Math.max(0, Math.min(stops.length - 1, index));
      stops.forEach((stop, i) => stop.classList.toggle('is-current', i === current));
      showMap(stops[current], animate);
      route.querySelectorAll('.route-prev').forEach(button => { button.disabled = current === 0; });
      route.querySelectorAll('.route-next').forEach(button => { button.disabled = current === stops.length - 1; });
      if (!route.classList.contains('is-listed')) count.textContent = `Stop ${current + 1} of ${stops.length}`;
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
            if (!seen) return;
            current = stops.indexOf(seen.target);
            showMap(seen.target);
          }, { rootMargin: '-30% 0px -55% 0px' });
          stops.forEach(stop => watcher.observe(stop));
        }
      } else {
        show(current, { animate: false });
      }
      map?.invalidateSize({ animate: false });
    };

    /* ---------- controls ---------- */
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
      if (event.target.closest('.route-stage')) return; // arrow keys move the map when it has focus
      if (event.key === 'ArrowRight') { show(current + 1); event.preventDefault(); }
      if (event.key === 'ArrowLeft') { show(current - 1); event.preventDefault(); }
    });

    // A link straight to a stop (#jp-stop-5) opens that stop.
    const fromHash = animate => {
      const match = location.hash.match(new RegExp(`^#${prefix}-stop-(\\d+)$`));
      if (!match) return false;
      if (!route.classList.contains('is-listed')) show(Number(match[1]) - 1, { animate });
      return true;
    };

    route.classList.add('is-stepped');
    buildStage();
    listed(false);
    fromHash(false);
    window.addEventListener('hashchange', () => fromHash(true));
  });
})();
