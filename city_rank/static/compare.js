/* Compare page: three cities side by side.
 *
 * How it works
 *  - compare.html embeds a summary of every city (built by dashboard.build_compare_context).
 *  - Three custom dropdowns choose the cities (glass-styled, see createPicker); the
 *    choice is mirrored in the URL hash (#toronto,calgary,halifax) so a comparison
 *    can be shared or bookmarked.
 *  - Every section is a 3-column grid. Each "row" is a full-width label followed by
 *    one cell per city, so values line up like Apple's product comparison pages.
 *  - "Best" marks the strongest of the three cities on a measure (only when at
 *    least two cities have data and they are not all equal).
 *  - Charts are small multiples: one per city, with the SAME axis range across
 *    the three columns so heights can be compared by eye.
 *  - Under each chart row a "Show ... table" toggle button reveals the same numbers
 *    as a table, one column group per city (the charts' table equivalent).
 *  - "Copy link to this comparison" copies the URL with the three cities in it.
 */
(function () {
  "use strict";

  const C = window.CityRankCharts;
  const D = JSON.parse(document.getElementById("compare-data").textContent);
  const COLUMNS = 3;
  let pickers = [];   // one per column, built by setupPickers()

  // ---- Small utilities ---------------------------------------------------------------

  // Escape text before putting it into HTML.
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  const isNum = (v) => typeof v === "number" && !Number.isNaN(v);
  const fmtScore = (v) => (isNum(v) ? Math.round(v) : "—");
  const fmtRank = (v) => (isNum(v) ? "#" + v : "—");
  const BEST = '<span class="best">Best</span>';

  // Indexes of the best value(s). `higherIsBetter` true/false; null = never mark.
  function bestOf(values, higherIsBetter) {
    if (higherIsBetter === null || higherIsBetter === undefined) return new Set();
    const nums = values.filter(isNum);
    if (nums.length < 2 || nums.every((v) => v === nums[0])) return new Set();
    const target = higherIsBetter ? Math.max(...nums) : Math.min(...nums);
    return new Set(values.map((v, i) => (v === target ? i : -1)).filter((i) => i >= 0));
  }

  // One comparison row: a full-width label, then one cell per selected city.
  function row(label, cells, note) {
    const head = '<div class="cmp-label">' + esc(label) + (note ? ' <span class="cmp-note">' + esc(note) + "</span>" : "") + "</div>";
    return head + cells.map((html) => '<div class="cmp-cell">' + html + "</div>").join("");
  }

  // A row of numbers where the best gets a badge. `cells` is [{value, html}].
  function scoredRow(label, values, htmls, higherIsBetter, note) {
    const best = bestOf(values, higherIsBetter);
    return row(label, htmls.map((h, i) => (best.has(i) ? '<span class="is-best">' + h + "</span>" + BEST : h)), note);
  }

  // ---- Buttons and table toggles -------------------------------------------------------

  // Inline icons for the buttons built here. Same shapes as templates/macros.html.
  const ICONS = {
    chevron: '<path d="M6 9l6 6 6-6"/>',
    forward: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  };
  const icon = (name) => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>";

  // A "Show <what>" / "Hide <what>" toggle button revealing `body`: the same markup as
  // the disclosure() macro on the city pages. `key` lets render() keep it open when
  // the cities change (the sections are rebuilt from scratch).
  function disclosure(key, what, body) {
    return '<details class="disclosure" data-key="' + esc(key) + '"><summary class="btn btn-toggle">' + icon("chevron") +
      '<span class="when-closed">Show ' + esc(what) + '</span><span class="when-open">Hide ' + esc(what) + "</span></summary>" +
      '<div class="disclosure-body">' + body + "</div></details>";
  }

  // Number -> fixed-decimals text, or null (shown as "—") when there is no value.
  const fixed = (v, digits) => (isNum(v) ? v.toFixed(digits) : null);

  // A table with one column group per selected city: the table twin of a chart row.
  //   first   header of the row-label column, e.g. "Month"
  //   sub     sub-column headers, repeated under every city, e.g. ["High", "Low"]
  //   labels  one label per table row
  //   cell    cell(city, rowIndex) -> one value per sub-column (null = no data)
  function cityTable(first, sub, labels, cell, caption) {
    const list = cities();
    const cols = "<colgroup><col></colgroup>" + list.map(() => '<colgroup span="' + sub.length + '"></colgroup>').join("");
    const head1 = '<tr><th scope="col" rowspan="2">' + esc(first) + "</th>" + list.map((c) =>
      '<th scope="colgroup" colspan="' + sub.length + '" class="grp grp-head">' + esc(c.name) + "</th>").join("") + "</tr>";
    const head2 = "<tr>" + list.map(() => sub.map((s, k) =>
      '<th scope="col" class="num' + (k === 0 ? " grp" : "") + '">' + esc(s) + "</th>").join("")).join("") + "</tr>";
    const body = labels.map((label, r) => "<tr><td>" + esc(label) + "</td>" + list.map((c) => cell(c, r).map((v, k) =>
      '<td class="num' + (k === 0 ? " grp" : "") + '">' + esc(v ?? "—") + "</td>").join("")).join("") + "</tr>").join("");
    return '<div class="table-scroll"><table class="cmp-table">' + cols + "<thead>" + head1 + head2 + "</thead><tbody>" + body +
      "</tbody>" + (caption ? "<caption>" + esc(caption) + "</caption>" : "") + "</table></div>";
  }

  // ---- Which cities are selected -------------------------------------------------------

  // From the URL hash if valid; filled up with the top-ranked cities.
  function initialPicks() {
    const fromHash = decodeURIComponent(location.hash.slice(1)).split(",").filter((s) => s in D.cities);
    const picks = [...new Set(fromHash)];
    for (const slug of D.order) {
      if (picks.length >= COLUMNS) break;
      if (!picks.includes(slug)) picks.push(slug);
    }
    return picks.slice(0, COLUMNS);
  }

  let picks = initialPicks();
  const cities = () => picks.map((slug) => D.cities[slug]);

  // A city was picked in one column.
  function onPick(column, chosen) {
    const other = picks.indexOf(chosen);
    // Picking a city already shown in another column swaps the two columns.
    if (other !== -1 && other !== column) picks[other] = picks[column];
    picks[column] = chosen;
    history.replaceState(null, "", "#" + picks.join(","));
    render();
  }

  // Turn each .city-select box in the template into a working dropdown.
  function setupPickers() {
    pickers = Array.from(document.querySelectorAll(".city-select")).map(createPicker);
  }

  // ---- City picker: a custom glass dropdown --------------------------------------------
  //
  // An open native <select> is drawn by the browser and can't be styled, so this
  // follows the WAI-ARIA "select-only combobox" pattern instead: keyboard focus
  // stays on the box, the arrow keys move the highlighted city, Enter picks it,
  // Escape closes, and typing letters jumps to a city by name.
  //
  // The open list is attached to <body> rather than inside the sticky header card:
  // an element with backdrop-filter only lets its children blur what is inside it,
  // so inside the card the list could not blur the page behind it.
  function createPicker(box, column) {
    const valueEl = box.querySelector(".picker-value");
    const pop = document.createElement("div");
    pop.className = "picker-pop";
    pop.hidden = true;
    pop.innerHTML = '<ul class="picker-list" role="listbox" id="' + box.id + '-list" aria-label="' +
      esc(box.getAttribute("aria-label")) + '">' + D.order.map((slug, n) => {
        const c = D.cities[slug];
        return '<li role="option" id="' + box.id + "-opt-" + n + '" data-slug="' + esc(slug) + '" aria-selected="false">' +
          '<span class="picker-rank">' + esc(fmtRank(c.rank)) + '</span><span class="picker-name">' +
          esc(c.name + ", " + c.province) + "</span></li>";
      }).join("") + "</ul>";
    document.body.appendChild(pop);
    const list = pop.firstChild;
    const options = Array.from(list.children);
    let value = null;        // slug currently shown in this column
    let active = 0;          // index of the highlighted option while open
    let typed = "";          // letters typed in quick succession (type-ahead)
    let typedTimer = 0;

    const isOpen = () => !pop.hidden;

    // Highlight option n and keep it scrolled into view.
    function highlight(n) {
      active = Math.max(0, Math.min(options.length - 1, n));
      options.forEach((o, k) => o.classList.toggle("is-active", k === active));
      box.setAttribute("aria-activedescendant", options[active].id);
      options[active].scrollIntoView({ block: "nearest" });
    }

    // Position the list under the box (or above it when there is more room there).
    // It is position: fixed, so this re-runs on scroll and resize while open.
    function place() {
      const r = box.getBoundingClientRect();
      const width = Math.min(Math.max(r.width, 240), window.innerWidth - 16);  // phones: wider than the narrow column
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < 220 && above > below;
      pop.style.width = width + "px";
      pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + "px";
      pop.style.top = up ? "" : r.bottom + 6 + "px";
      pop.style.bottom = up ? window.innerHeight - r.top + 6 + "px" : "";
      list.style.maxHeight = Math.max(120, Math.min(360, (up ? above : below) - 6)) + "px";
    }

    function open() {
      if (isOpen()) return;
      pop.hidden = false;
      box.setAttribute("aria-expanded", "true");
      place();
      highlight(Math.max(0, D.order.indexOf(value)));
    }

    function close() {
      pop.hidden = true;
      box.setAttribute("aria-expanded", "false");
      box.removeAttribute("aria-activedescendant");
    }

    function choose(n) {
      close();
      if (options[n].dataset.slug !== value) onPick(column, options[n].dataset.slug);
    }

    // Jump to the next city whose name starts with the letters typed so far.
    function typeAhead(ch) {
      clearTimeout(typedTimer);
      typed += ch.toLowerCase();
      typedTimer = setTimeout(() => { typed = ""; }, 600);
      const start = typed.length === 1 ? active + 1 : active;   // repeat a letter to cycle through matches
      for (let k = 0; k < options.length; k++) {
        const n = (start + k) % options.length;
        if (D.cities[options[n].dataset.slug].name.toLowerCase().startsWith(typed)) { highlight(n); return; }
      }
    }

    box.addEventListener("click", () => (isOpen() ? close() : open()));
    box.addEventListener("blur", close);

    box.addEventListener("keydown", (e) => {
      const key = e.key;
      if (e.altKey && key === "ArrowUp" && isOpen()) { e.preventDefault(); choose(active); return; }
      if (key.length === 1 && key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
        open();
        typeAhead(key);
        return;
      }
      if (!isOpen()) {
        if (["ArrowDown", "ArrowUp", "Enter", " ", "Home", "End"].includes(key)) {
          e.preventDefault();
          open();
          if (key === "Home") highlight(0);
          if (key === "End") highlight(options.length - 1);
        }
        return;
      }
      const moves = { ArrowDown: active + 1, ArrowUp: active - 1, PageDown: active + 10, PageUp: active - 10,
                      Home: 0, End: options.length - 1 };
      if (key in moves) { e.preventDefault(); highlight(moves[key]); }
      else if (key === "Enter" || (key === " " && !typed)) { e.preventDefault(); choose(active); }
      else if (key === " ") { e.preventDefault(); typeAhead(" "); }       // space inside a typed name ("St. ...")
      else if (key === "Escape") { e.preventDefault(); close(); }
      else if (key === "Tab") close();
    });

    // Keep focus on the box when the list is clicked (otherwise blur would close it first).
    pop.addEventListener("mousedown", (e) => e.preventDefault());
    list.addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li) choose(options.indexOf(li));
    });
    list.addEventListener("mousemove", (e) => {
      const li = e.target.closest("li");
      if (li && options.indexOf(li) !== active) {
        active = options.indexOf(li);
        options.forEach((o, k) => o.classList.toggle("is-active", k === active));   // no scrolling under the mouse
        box.setAttribute("aria-activedescendant", li.id);
      }
    });
    window.addEventListener("scroll", () => { if (isOpen()) place(); }, { passive: true });
    window.addEventListener("resize", () => { if (isOpen()) place(); });

    // Show a city in this column (called on every render).
    function set(slug) {
      value = slug;
      const c = D.cities[slug];
      valueEl.textContent = fmtRank(c.rank) + "  " + c.name + ", " + c.province;
      options.forEach((o) => o.setAttribute("aria-selected", String(o.dataset.slug === slug)));
    }

    return { set };
  }

  // ---- Sections ---------------------------------------------------------------------------

  function renderHeader(list) {
    list.forEach((c, i) => {
      pickers[i].set(c.slug);
      document.getElementById("meta-" + i).innerHTML =
        '<div class="pick-name">' + esc(c.name) + "</div>" +
        '<div class="muted small">' + esc(c.region) + " · " + esc(c.province) + "</div>";
    });
  }

  function renderOverview(list) {
    const ranks = list.map((c) => c.rank);
    const scores = list.map((c) => c.overall);
    const pop = list.map((c) => c.metrics.population || {});
    document.getElementById("cmp-overview").innerHTML =
      scoredRow("Overall rank", ranks, ranks.map((r) => '<span class="cmp-big">' + fmtRank(r) + '</span><span class="muted small"> of ' + D.total_cities + "</span>"), false, "default weights") +
      scoredRow("Overall score", scores, list.map((c) =>
        '<span class="cmp-big">' + fmtScore(c.overall) + '</span><span class="muted small"> / 100</span>' +
        (isNum(c.coverage) && c.coverage < 0.999 ? '<div class="muted small">Some data missing (' + Math.round(c.coverage * 100) + "% of weight)</div>" : "")), true) +
      row("Population", pop.map((p) => esc(p.value || "—") + (p.period ? ' <span class="muted small">(' + esc(p.period) + ")</span>" : ""))) +
      // The city's name is in the column header, so the button text stays short;
      // the hidden name tells screen readers which of the three buttons this is.
      // (One wrapping <span>: bare text pieces would each become a flex item with a gap.)
      row("Full details", list.map((c) => '<a class="btn btn-sm" href="city/' + esc(c.slug) + '.html"><span><span class="visually-hidden">' +
        esc(c.name) + " </span>City page</span>" + icon("forward") + "</a>"));
  }

  function renderCategories(list) {
    document.getElementById("cmp-categories").innerHTML = D.categories.map((cat) => {
      const values = list.map((c) => (c.categories[cat.key] || {}).score);
      const htmls = list.map((c) => {
        const s = c.categories[cat.key] || {};
        return '<div class="bar"><div class="bar-track"><div class="bar-fill" style="width:' + (isNum(s.score) ? s.score.toFixed(1) : 0) + '%"></div></div>' +
          '<span class="bar-value">' + fmtScore(s.score) + "</span></div>" +
          '<div class="muted small">' + (isNum(s.rank) ? fmtRank(s.rank) + " of " + D.total_cities : "no data") + "</div>";
      });
      return scoredRow(cat.label, values, htmls, true);
    }).join("");
  }

  function renderNow(list) {
    const now = list.map((c) => c.now || {});
    document.getElementById("cmp-now").innerHTML =
      row("Temperature", now.map((n) => '<span class="cmp-big">' + esc(n.temp) + " °C</span><div class=\"muted small\">" + esc(n.conditions) + "</div>")) +
      row("Humidity", now.map((n) => esc(n.humidity) + "%")) +
      row("Wind", now.map((n) => esc(n.wind) + " km/h")) +
      scoredRow("Air quality (US AQI)", now.map((n) => Number(n.aqi)), now.map((n) => esc(n.aqi) + ' <span class="muted small">' + esc(n.aqi_label) + "</span>"), false);
  }

  function renderForecast(list) {
    document.getElementById("cmp-forecast").innerHTML = row("Next 7 days", list.map((c) => {
      if (!c.forecast || !c.forecast.length) return '<span class="muted">No forecast</span>';
      return '<ul class="mini-forecast">' + c.forecast.map((f) =>
        "<li><span>" + esc(f.date.slice(0, 3)) + '</span><span class="num">' + esc(f.high) + "° / " + esc(f.low) + '°</span><span class="muted small">' + esc(f.conditions) + "</span></li>").join("") + "</ul>";
    }), "high / low °C");
  }

  // Chart rows: the cells are empty <div>s that drawCharts() fills.
  function chartCells(prefix, emptyText) {
    return picks.map((_, i) => '<div class="mini-chart" id="' + prefix + "-" + i + '" data-empty="' + esc(emptyText) + '"></div>');
  }

  function renderClimate(list) {
    const metric = (key) => list.map((c) => (c.metrics[key] || {}).raw);
    const show = (key, unit) => list.map((c) => esc((c.metrics[key] || {}).value || "—") + ' <span class="muted small">' + unit + "</span>");
    // Table twin of the three monthly charts: every month the cities have data for.
    const months = [...new Set(list.flatMap((c) => c.monthly.month))].sort();
    const inMonth = (c, key, month, digits) => {
      const i = c.monthly.month.indexOf(month);
      return i < 0 ? null : fixed(c.monthly[key][i], digits);
    };
    const monthTable = months.length ? disclosure("climate", "monthly table", cityTable("Month", ["High", "Low", "Rain", "Snow"], months,
      (c, r) => [inMonth(c, "temp_max_c", months[r], 1), inMonth(c, "temp_min_c", months[r], 1),
                 inMonth(c, "rain_mm", months[r], 0), inMonth(c, "snowfall_cm", months[r], 0)],
      "High and low: average of the daily values, °C. Rain (mm) and snow (cm): monthly totals.")) : "";
    document.getElementById("cmp-climate").innerHTML =
      row("Average high and low, by month", chartCells("cmp-temp", "No climate data."), "°C") +
      row("Rain per month", chartCells("cmp-rain", "No climate data."), "mm") +
      row("Snow per month", chartCells("cmp-snow", "No climate data."), "cm") +
      monthTable +
      scoredRow("Extreme cold days (below −20 °C)", metric("cold_days"), show("cold_days", "days"), false) +
      scoredRow("Hot days (above 30 °C)", metric("hot_days"), show("hot_days", "days"), false) +
      scoredRow("Sunshine", metric("sunshine_hours"), show("sunshine_hours", "hours"), true);
  }

  function renderRank(list) {
    // Table twin of the rank charts: every ranked day, newest first.
    const dates = [...new Set(list.flatMap((c) => c.rank_history.date))].sort().reverse();
    const rankTable = dates.length ? disclosure("rank", "rank history", cityTable("Date", ["Rank", "Score"], dates, (c, r) => {
      const h = c.rank_history;
      const i = h.date.indexOf(dates[r]);
      return i < 0 ? [null, null] : [fmtRank(h.rank[i]), fmtScore(h.overall[i])];
    }, "Overall rank and score each day, with the default weights.")) : "";
    document.getElementById("cmp-rank").innerHTML =
      row("Daily rank (default weights)", chartCells("cmp-rank", "Rank history builds up day by day.")) + rankTable;
  }

  function renderTraffic(list) {
    const cong = list.map((c) => c.metrics.congestion_pct || {});
    // Table twin of the weekday charts (Monday-Friday for every city), when any city has samples.
    const hasTraffic = list.some((c) => c.traffic_weekday.morning_pct.concat(c.traffic_weekday.evening_pct).some(isNum));
    const pct = (v) => (isNum(v) ? v.toFixed(1) + "%" : null);
    const weekdays = list[0].traffic_weekday.weekday;
    const trafficTable = hasTraffic ? disclosure("traffic", "weekday table", cityTable("Weekday", ["Morning", "Evening"], weekdays,
      (c, r) => [pct(c.traffic_weekday.morning_pct[r]), pct(c.traffic_weekday.evening_pct[r])],
      "How much slower than free-flowing traffic, averaged over every sampled weekday.")) : "";
    document.getElementById("cmp-traffic").innerHTML =
      scoredRow("Rush-hour congestion (last 30 days)", cong.map((m) => m.raw),
        cong.map((m) => '<span class="cmp-big">' + esc(m.value || "—") + '</span><span class="muted small">% slower</span>'), false) +
      row("Average by weekday", chartCells("cmp-traffic", "No traffic samples yet."), "morning vs evening rush, %") +
      trafficTable +
      row("Days of data", list.map((c) => esc(c.traffic_days || 0)));
  }

  function renderMetrics(list) {
    document.getElementById("cmp-metrics").innerHTML = D.groups.map((group) => {
      const rows = group.keys.map((key) => {
        const meta = D.metrics[key];
        const entries = list.map((c) => c.metrics[key] || {});
        const htmls = entries.map((e) =>
          esc(e.value || "—") + ' <span class="muted small">' + esc(meta.unit) + "</span>" +
          (isNum(e.score) ? '<div class="muted small">score ' + Math.round(e.score) + (e.period ? " · " + esc(e.period) : "") + "</div>"
                          : (e.period ? '<div class="muted small">' + esc(e.period) + "</div>" : "")));
        const direction = meta.higher_is_better === null ? "" : (meta.higher_is_better ? "higher is better" : "lower is better");
        return scoredRow(meta.label, entries.map((e) => e.raw), htmls, meta.higher_is_better, direction);
      }).join("");
      return '<h3 class="cmp-group">' + esc(group.label) + "</h3>" + rows;
    }).join("");
  }

  // ---- Charts (small multiples with shared axes) -----------------------------------------

  // [min, max] over all non-null values of several arrays, or null if none.
  function extent(arrays) {
    const nums = arrays.flat().filter(isNum);
    return nums.length ? [Math.min(...nums), Math.max(...nums)] : null;
  }

  function miniLayout(t, yTitle, yRange) {
    const layout = C.baseLayout(t, yTitle);
    layout.height = 220;
    layout.margin = { l: 40, r: 8, t: 30, b: 30 };
    layout.font.size = 11;
    if (yRange) layout.yaxis.range = yRange;
    return layout;
  }

  const miniConfig = Object.assign({}, C.plotConfig, { displayModeBar: false });
  const monthDates = (months) => months.map((m) => m + "-01");   // "2026-03" -> a date Plotly understands

  function drawCharts() {
    if (typeof Plotly === "undefined") return;   // CDN blocked: the numbers are still on the page
    const t = C.theme();
    const list = cities();

    // Shared ranges so the three columns are directly comparable.
    const temp = extent(list.map((c) => c.monthly.temp_max_c.concat(c.monthly.temp_min_c)));
    const rain = extent(list.map((c) => c.monthly.rain_mm));
    const snow = extent(list.map((c) => c.monthly.snowfall_cm));
    const traffic = extent(list.map((c) => c.traffic_weekday.morning_pct.concat(c.traffic_weekday.evening_pct)));

    list.forEach((c, i) => {
      const m = c.monthly;
      const x = monthDates(m.month);

      // Average monthly high (orange) and low (blue).
      let el = document.getElementById("cmp-temp-" + i);
      C.resetEmpty(el);
      if (C.hasData(el, m.month)) {
        const layout = miniLayout(t, "°C", temp && [Math.floor(temp[0]) - 3, Math.ceil(temp[1]) + 3]);
        layout.showlegend = i === 0;               // one legend is enough for the row
        layout.legend = C.topLegend(t);
        layout.xaxis.tickformat = "%b";
        layout.xaxis.hoverformat = "%b %Y";
        Plotly.react(el, [
          { x, y: m.temp_max_c, name: "Avg high", type: "scatter", mode: "lines+markers", line: { color: t.s2, width: 2 },
            marker: { color: t.s2, size: 6 }, hovertemplate: "High %{y:.1f} °C<extra></extra>" },
          { x, y: m.temp_min_c, name: "Avg low", type: "scatter", mode: "lines+markers", line: { color: t.s1, width: 2 },
            marker: { color: t.s1, size: 6 }, hovertemplate: "Low %{y:.1f} °C<extra></extra>" },
        ], layout, miniConfig);
      }

      // Monthly rain and snow totals (separate charts: different units).
      [["cmp-rain-", m.rain_mm, rain, "mm", "Rain"], ["cmp-snow-", m.snowfall_cm, snow, "cm", "Snow"]].forEach(([prefix, ys, range, unit, label]) => {
        el = document.getElementById(prefix + i);
        C.resetEmpty(el);
        if (!C.hasData(el, m.month)) return;
        const layout = miniLayout(t, unit, range && [0, Math.max(1, range[1] * 1.1)]);
        layout.xaxis.tickformat = "%b";
        layout.xaxis.hoverformat = "%b %Y";
        layout.bargap = 0.2;
        Plotly.react(el, [{ x, y: ys, type: "bar", marker: { color: t.s1 },
          hovertemplate: label + " %{y:.0f} " + unit + "<extra></extra>" }], layout, miniConfig);
      });

      // Rank over time: #1 at the top, same 1..N scale for every column.
      el = document.getElementById("cmp-rank-" + i);
      C.resetEmpty(el);
      const h = c.rank_history;
      if (C.hasData(el, h.date.length >= 2 ? h.date : [])) {
        const layout = miniLayout(t, "Rank", [D.total_cities + 0.5, 0.5]);
        layout.yaxis.dtick = 5;
        layout.xaxis.tickformat = "%d %b";        // short labels fit the narrow columns
        layout.xaxis.nticks = 4;
        Plotly.react(el, [{ x: h.date, y: h.rank, customdata: h.overall, type: "scatter", mode: "lines+markers",
          line: { color: t.s1, width: 2 }, marker: { color: t.s1, size: 6 },
          hovertemplate: "Rank #%{y} · score %{customdata:.0f}<extra></extra>" }], layout, miniConfig);
      }

      // Traffic by weekday: morning (blue) vs evening (orange) bars.
      el = document.getElementById("cmp-traffic-" + i);
      C.resetEmpty(el);
      const w = c.traffic_weekday;
      if (C.hasData(el, w.morning_pct.concat(w.evening_pct))) {
        const layout = miniLayout(t, "%", traffic && [0, Math.max(1, traffic[1] * 1.15)]);
        layout.barmode = "group";
        layout.bargap = 0.25;
        layout.showlegend = i === 0;
        layout.legend = C.topLegend(t);
        const days = w.weekday.map((d) => d.slice(0, 3));
        Plotly.react(el, [
          { x: days, y: w.morning_pct, name: "Morning", type: "bar", marker: { color: t.s1 }, hovertemplate: "Morning %{y:.1f}%<extra></extra>" },
          { x: days, y: w.evening_pct, name: "Evening", type: "bar", marker: { color: t.s2 }, hovertemplate: "Evening %{y:.1f}%<extra></extra>" },
        ], layout, miniConfig);
      }
    });
  }

  // ---- "Copy link to this comparison" button ------------------------------------------------
  // Copies the page address with the three cities in the hash. When the clipboard
  // can't be used (old browser, permission blocked) it shows the link in a prompt
  // to copy by hand instead.
  function setupCopyLink() {
    const button = document.getElementById("copy-link");
    if (!button) return;
    const label = button.querySelector(".btn-label");
    const status = document.getElementById("copy-status");   // read out by screen readers
    const idle = label.textContent;
    let timer = 0;
    button.addEventListener("click", async () => {
      const url = location.href.split("#")[0] + "#" + picks.join(",");
      try {
        await navigator.clipboard.writeText(url);
      } catch (e) {
        window.prompt("Copy this link to share the comparison:", url);
        return;
      }
      // Confirm for 2 seconds: text + check mark + green, then back to normal.
      label.textContent = "Link copied ✓";
      status.textContent = "Link copied to the clipboard.";
      button.classList.add("is-done");
      clearTimeout(timer);
      timer = setTimeout(() => {
        label.textContent = idle;
        status.textContent = "";
        button.classList.remove("is-done");
      }, 2000);
    });
    button.hidden = false;   // hidden in the HTML so it never shows without JavaScript
  }

  // ---- Render everything for the current picks ---------------------------------------------
  function render() {
    // Remember which table toggles are open: every section is rebuilt below.
    const open = new Set(Array.from(document.querySelectorAll("details[data-key][open]"), (d) => d.dataset.key));
    const list = cities();
    renderHeader(list);
    renderOverview(list);
    renderCategories(list);
    renderNow(list);
    renderForecast(list);
    renderClimate(list);
    renderRank(list);
    renderTraffic(list);
    renderMetrics(list);
    document.querySelectorAll("details[data-key]").forEach((d) => { d.open = open.has(d.dataset.key); });
    drawCharts();
  }

  setupPickers();
  setupCopyLink();
  render();
  C.onThemeChange(drawCharts);
})();
