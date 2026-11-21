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
  const PIN = '<svg viewBox="0 0 26 36" aria-hidden="true"><path d="M13 1.5C6.6 1.5 1.5 6.5 1.5 12.8 1.5 21 13 34.5 13 34.5S24.5 21 24.5 12.8C24.5 6.5 19.4 1.5 13 1.5z"/><circle cx="13" cy="12.6" r="4.2"/></svg>';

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

    // Each move between two places is a leg, drawn as a gentle arc. A pair of places travelled
    // more than once (Boston and Bristol) gets a wider arc each time, so the trips stay apart.
    const legs = [];
    {
      const trips = new Map();
      let last = null;
      points.forEach((point, index) => {
        if (!point) return;
        if (last && keyOf(point) !== keyOf(last)) {
          const pair = [keyOf(last), keyOf(point)].sort().join('|');
          const n = trips.get(pair) || 0;
          trips.set(pair, n + 1);
          const bend = .13 + .07 * Math.floor(n / 2);
          const dLat = point[0] - last[0];
          const dLon = point[1] - last[1];
          const mid = [(last[0] + point[0]) / 2 + dLon * bend, (last[1] + point[1]) / 2 - dLat * bend];
          const curve = [];
          for (let s = 0; s <= 36; s += 1) {
            const v = s / 36;
            const u = 1 - v;
            curve.push([u * u * last[0] + 2 * u * v * mid[0] + v * v * point[0], u * u * last[1] + 2 * u * v * mid[1] + v * v * point[1]]);
          }
          legs.push({ index, curve });
        }
        last = point;
      });
    }
    const legsTo = index => legs.filter(leg => leg.index <= index);
    const flat = list => list.flatMap(leg => leg.curve);
    let fresh = null; // the newest leg, shown as a dotted trail

    const paintPins = (index, pulse) => {
      const here = keyOf(points[index]);
      pins.forEach((pin, key) => {
        const visited = pin.stops.some(i => i <= index);
        const element = pin.marker.getElement();
        if (!element) return;
        element.classList.toggle('is-visited', visited);
        element.classList.toggle('is-here', key === here);
        element.classList.remove('is-pulse');
        if (key === here && pulse) { void element.offsetWidth; element.classList.add('is-pulse'); }
        pin.marker.setZIndexOffset(key === here ? 1000 : visited ? 200 : 0);
      });
    };

    const travel = (index, animate) => {
      const from = shownIndex;
      shownIndex = index;
      cancelAnimationFrame(growing);
      const target = points[index];
      const moving = animate && !still.matches;
      // The same place again (a new court date at the Town House): the pin pulses instead of the map moving.
      paintPins(index, animate && from >= 0 && from !== index && !!target && keyOf(points[from]) === keyOf(target));
      const walked = legsTo(index);
      const newest = walked[walked.length - 1];
      const settle = () => {
        traced.setLatLngs(flat(walked.slice(0, -1)));
        fresh.setLatLngs(newest ? newest.curve : []);
      };
      if (!target) {
        // Opening and closing cards: show the whole journey.
        const whole = L.latLngBounds(points.filter(Boolean));
        if (moving) map.flyToBounds(whole, { padding: [36, 36], duration: FLIGHT });
        else map.fitBounds(whole, { padding: [36, 36], animate: false });
        settle();
        return;
      }
      const zoom = Number(stops[index].dataset.zoom) || 12;
      if (moving) map.flyTo(target, zoom, { duration: FLIGHT });
      else map.setView(target, zoom, { animate: false });
      if (!(moving && index === from + 1 && newest && newest.index === index)) { settle(); return; }
      // Lay the new leg down along its arc while the map travels.
      traced.setLatLngs(flat(walked.slice(0, -1)));
      const began = performance.now();
      const grow = now => {
        const v = Math.min(1, (now - began) / (FLIGHT * 1000));
        const eased = v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
        fresh.setLatLngs(newest.curve.slice(0, Math.max(2, Math.ceil(eased * newest.curve.length))));
        if (v < 1) growing = requestAnimationFrame(grow);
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
      L.polyline(flat(legs), { className: 'route-path-ahead', interactive: false }).addTo(map);
      traced = L.polyline([], { className: 'route-path-done', interactive: false }).addTo(map);
      fresh = L.polyline([], { className: 'route-path-fresh', interactive: false }).addTo(map);
      points.forEach((point, index) => {
        if (!point) return;
        const key = keyOf(point);
        if (!pins.has(key)) {
          const marker = L.marker(point, { icon: L.divIcon({ className: 'route-pin', html: PIN, iconSize: [26, 36], iconAnchor: [13, 35] }),
            title: stops[index].dataset.label || '', alt: stops[index].dataset.label || '', keyboard: false }).addTo(map);
          marker.bindTooltip(stops[index].dataset.label || '', { direction: 'top', offset: [0, -34] });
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
      const Shortcuts = L.Control.extend({
        options: { position: 'topleft' },
        onAdd() {
          const box = L.DomUtil.create('div', 'route-shortcuts');
          const overview = L.DomUtil.create('button', '', box);
          overview.type = 'button';
          overview.textContent = 'Map overview';
          const beginning = L.DomUtil.create('button', '', box);
          beginning.type = 'button';
          beginning.textContent = 'Back to beginning';
          L.DomEvent.disableClickPropagation(box);
          overview.addEventListener('click', () => {
            cancelAnimationFrame(growing);
            const walked = legsTo(shownIndex);
            traced.setLatLngs(flat(walked.slice(0, -1)));
            fresh.setLatLngs(walked.length ? walked[walked.length - 1].curve : []);
            const bounds = L.latLngBounds(whole);
            if (still.matches) map.fitBounds(bounds, { padding: [36, 36], animate: false });
            else map.flyToBounds(bounds, { padding: [36, 36], duration: 1.2 });
          });
          beginning.addEventListener('click', () => show(0));
          return box;
        }
      });
      map.addControl(new Shortcuts());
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
    const tab = (cls, label, glyph, by) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `route-tab ${cls}`;
      button.setAttribute('aria-label', label);
      button.innerHTML = `<span aria-hidden="true">${glyph}</span>`;
      button.addEventListener('click', () => step(by, false));
      route.append(button);
      return button;
    };
    const step = (by, fromEnd) => {
      show(current + by);
      route.querySelector('.route-stops').scrollTop = 0;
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
    tab('route-tab-prev route-prev', 'Previous stop', '&#8249;', -1);
    tab('route-tab-next route-next', 'Next stop', '&#8250;', 1);
    buildStage();
    listed(false);
    fromHash(false);
    window.addEventListener('hashchange', () => fromHash(true));
  });
})();
