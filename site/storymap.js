/* Story maps: a journey traced stop by stop on a real map.
   Every stop is already in the page (tools/build-storymaps.py). This script adds the
   travelling map (Leaflet, stored in vendor/leaflet, with OpenStreetMap tiles), the route
   that draws itself, and the Previous / Next controls. Nearby stops glide; distant stops
   dissolve to a view of both places, the line is drawn, and the map dissolves to the new
   stop. The map is never zoomed in flight: scaling its pictures mid-move is what looked rough. If the map library or its tiles
   cannot load, the drawn locator maps built into the page are used instead. Without
   scripts the stops are simply shown one after another. */
(() => {
  const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 600px)');
  const GLIDE = 1200; // milliseconds: a move between nearby stops
  const TRACE = 1100; // the line between distant stops
  const FADE = 480; // a dissolve (also in storymap.css, .route-ghost)
  const LOAD = 1200; // the longest wait for map pictures before dissolving anyway
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const ease = v => (1 - Math.cos(Math.PI * v)) / 2;
  const PIN = '<svg viewBox="0 0 26 36" aria-hidden="true"><path d="M13 1.5C6.6 1.5 1.5 6.5 1.5 12.8 1.5 21 13 34.5 13 34.5S24.5 21 24.5 12.8C24.5 6.5 19.4 1.5 13 1.5z"/><circle cx="13" cy="12.6" r="4.2"/></svg>';

  document.querySelectorAll('.route[data-route]').forEach(route => {
    const stops = [...route.querySelectorAll('.route-stop')];
    if (!stops.length) return;
    const prefix = route.dataset.route;
    const count = route.querySelector('.route-count');
    const prev = route.querySelector('.route-prev');
    const next = route.querySelector('.route-next');
    const all = route.querySelector('.route-all');
    const list = route.querySelector('.route-stops');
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
    let tiles = null;
    let run = 0; // each move takes a number; a later move makes an earlier one stop
    let ghost = null; // a still copy of the map, held over it while the next view loads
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
    let fresh = null; // the newest leg, the only one drawn when the map is close in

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

    const frame = { padding: [48, 48] };
    const wholeBounds = () => L.latLngBounds(points.filter(Boolean));
    // The whole route shows in the overview; close in, only the newest leg does.
    const setOverview = on => map.getPane('mapPane').classList.toggle('is-overview', on);
    const isOverview = () => map.getPane('mapPane').classList.contains('is-overview');
    const settle = index => {
      const walked = legsTo(index);
      traced.setLatLngs(flat(walked.slice(0, -1)));
      fresh.setLatLngs(walked.length ? walked[walked.length - 1].curve : []);
    };

    // Draw a leg from its start, a little on every frame.
    const trace = (curve, ms, id) => new Promise(done => {
      let began = 0;
      const draw = now => {
        if (id !== run) { done(); return; }
        began ||= now;
        const v = Math.min(1, (now - began) / ms);
        const at = ease(v) * (curve.length - 1);
        const i = Math.min(curve.length - 2, Math.floor(at));
        const f = at - i;
        fresh.setLatLngs([...curve.slice(0, i + 1),
          [curve[i][0] + (curve[i + 1][0] - curve[i][0]) * f, curve[i][1] + (curve[i + 1][1] - curve[i][1]) * f]]);
        if (v < 1) requestAnimationFrame(draw);
        else done();
      };
      requestAnimationFrame(draw);
    });

    // Change the view behind a still copy of the map, then let the copy fade away.
    const dissolve = async (change, id) => {
      if (!ghost) {
        map.stop();
        const pane = map.getPane('mapPane');
        ghost = pane.cloneNode(true);
        ghost.classList.add('route-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        pane.after(ghost);
        await Promise.race([Promise.allSettled([...ghost.querySelectorAll('img')].map(img => img.decode())), pause(150)]);
        if (id !== run) return;
      }
      change();
      if (tiles.isLoading()) await Promise.race([new Promise(done => tiles.once('load', done)), pause(LOAD)]);
      if (id !== run) return; // the next move takes over the copy
      const leaving = ghost;
      ghost = null;
      leaving.classList.add('is-leaving');
      setTimeout(() => leaving.remove(), FADE + 60);
      await pause(FADE);
    };

    const dropGhost = () => { ghost?.remove(); ghost = null; };

    const travel = async (index, animate) => {
      const from = shownIndex;
      shownIndex = index;
      run += 1;
      const id = run;
      const target = points[index];
      const zoom = Number(stops[index].dataset.zoom) || 12;
      const arrive = () => {
        if (target) map.setView(target, zoom, { animate: false });
        else map.fitBounds(wholeBounds(), { ...frame, animate: false }); // opening and closing cards: the whole journey
        setOverview(!target);
        settle(index);
        paintPins(index, false);
      };
      if (!animate || still.matches) { map.stop(); dropGhost(); arrive(); return; }

      const newest = legs.find(leg => leg.index === index);
      const onward = index === from + 1 && !!newest;
      if (target && !ghost && !isOverview() && map.getZoom() === zoom) {
        const size = map.getSize();
        const away = map.project(target, zoom).subtract(map.project(map.getCenter(), zoom));
        if (Math.abs(away.x) < size.x * 1.6 && Math.abs(away.y) < size.y * 1.6) {
          // Nearby: the map glides while the line is drawn. The same place again (a new
          // court date at the Town House): the map holds still and the pin answers.
          const sameplace = from >= 0 && from !== index && !!points[from] && keyOf(points[from]) === keyOf(target);
          paintPins(index, sameplace);
          if (away.distanceTo([0, 0]) > 1) map.panTo(target, { animate: true, duration: GLIDE / 1000 });
          if (onward) {
            traced.setLatLngs(flat(legsTo(index).slice(0, -1)));
            trace(newest.curve, GLIDE, id);
          } else settle(index);
          return;
        }
      }
      if (onward) {
        const both = L.latLngBounds(newest.curve);
        if (map.getBoundsZoom(both, false, L.point(96, 96)) < zoom - 1) {
          await dissolve(() => {
            traced.setLatLngs(flat(legsTo(index).slice(0, -1)));
            fresh.setLatLngs([]);
            setOverview(false);
            map.fitBounds(both, { ...frame, animate: false });
            paintPins(index, false);
          }, id);
          if (id !== run) return;
          await trace(newest.curve, TRACE, id);
          if (id !== run) return;
          await pause(260);
          if (id !== run) return;
        }
      }
      await dissolve(arrive, id);
    };

    const showWhole = animate => {
      run += 1;
      const change = () => {
        map.fitBounds(wholeBounds(), { ...frame, animate: false });
        setOverview(true);
        settle(shownIndex);
      };
      if (animate && !still.matches) dissolve(change, run);
      else { map.stop(); dropGhost(); change(); }
    };

    const removeStage = () => {
      if (!map) return;
      run += 1;
      dropGhost();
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
      // Glides start and stop gently (Leaflet's own pan starts at full speed).
      map._panAnim = new (L.PosAnimation.extend({ _easeOut: ease }))();
      map._panAnim.on({ step: map._onPanTransitionStep, end: map._onPanTransitionEnd }, map);
      tiles = L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
      let loaded = false;
      let failed = 0;
      tiles.on('tileload', () => { loaded = true; });
      tiles.on('tileerror', () => { failed += 1; if (!loaded && failed >= 4) removeStage(); });

      const line = { interactive: false, renderer: L.svg({ padding: .5 }), noClip: true, smoothFactor: 0 };
      L.polyline(flat(legs), { ...line, className: 'route-path-ahead' }).addTo(map);
      traced = L.polyline([], { ...line, className: 'route-path-done' }).addTo(map);
      fresh = L.polyline([], { ...line, className: 'route-path-fresh' }).addTo(map);
      points.forEach((point, index) => {
        if (!point) return;
        const key = keyOf(point);
        if (!pins.has(key)) {
          const marker = L.marker(point, { icon: L.divIcon({ className: 'route-pin', html: PIN, iconSize: [26, 36], iconAnchor: [13, 35] }),
            title: stops[index].dataset.label || '', alt: stops[index].dataset.label || '', keyboard: false }).addTo(map);
          marker.bindTooltip(stops[index].dataset.label || '', { direction: 'top', offset: [0, -34] });
          marker.on('click', () => {
            // A place may hold several stops: go to the next one there after the current stop.
            const here = pins.get(key).stops;
            show(here.find(i => i > current) ?? here[0]);
          });
          pins.set(key, { marker, stops: [] });
        }
        pins.get(key).stops.push(index);
      });
      map.fitBounds(wholeBounds(), { ...frame, animate: false });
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
          overview.addEventListener('click', () => showWhole(true));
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
        if (shownIndex < 0) return;
        if (isOverview()) showWhole(false);
        else travel(shownIndex, false);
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
      const was = current;
      current = Math.max(0, Math.min(stops.length - 1, index));
      if (current !== was) list.scrollTop = 0;
      stops.forEach((stop, i) => stop.classList.toggle('is-current', i === current));
      showMap(stops[current], animate);
      route.querySelectorAll('.route-prev').forEach(button => { button.disabled = current === 0; });
      route.querySelectorAll('.route-next').forEach(button => { button.disabled = current === stops.length - 1; });
      if (!route.classList.contains('is-listed')) count.textContent = `Stop ${current + 1} of ${stops.length}`;
    };

    const nameAll = () => {
      const on = route.classList.contains('is-listed');
      if (small.matches) all.textContent = on ? 'One at a time' : 'All stops';
      else all.textContent = on ? 'Show one stop at a time' : 'Show all stops';
    };
    small.addEventListener('change', nameAll);

    const listed = on => {
      route.classList.toggle('is-stepped', !on);
      route.classList.toggle('is-listed', on);
      all.setAttribute('aria-pressed', String(on));
      nameAll();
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
    // A card longer than its box says so, until the reader reaches the end.
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'route-more';
    more.textContent = 'More below';
    more.hidden = true;
    more.addEventListener('click', () => list.scrollBy({ top: list.clientHeight * .8, behavior: still.matches ? 'auto' : 'smooth' }));
    route.append(more);
    const cue = () => { more.hidden = list.scrollHeight - list.clientHeight - list.scrollTop < 24; };
    list.addEventListener('scroll', cue, { passive: true });
    const sized = new ResizeObserver(cue);
    [list, ...stops].forEach(box => sized.observe(box));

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
