(() => {
  const $ = id => document.getElementById(id);
  const SYM = { "+": "+", "-": "\u2212", "*": "\u00d7", "/": "\u00f7" };
  const MAX_DIGITS = 15;

  const exprEl = $("expr"), valueEl = $("value"), keysEl = $("keys");
  const listEl = $("historyList"), emptyEl = $("historyEmpty"), themeBtn = $("themeBtn");
  const drawer = $("drawer"), historyBtn = $("historyBtn");
  let pop = false;

  // ---------- storage ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("calc:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("calc:" + k, JSON.stringify(v)); } catch {} },
  };

  // ---------- state ----------
  // cur: text being typed/shown, prev: left operand, op: pending operator
  // overwrite: next digit replaces cur, done: last action was "="
  let s;
  const fresh = () => ({ cur: "0", prev: null, op: null, overwrite: false, done: false, error: "", expr: "" });
  s = fresh();
  let history = store.get("history", []);

  // ---------- number helpers ----------
  const clean = n => +n.toPrecision(12);               // removes 0.1 + 0.2 = 0.30000000000000004
  const toStr = n => String(clean(n));
  function pretty(str) {                               // 1234567.8 -> 1,234,567.8
    if (str.includes("e")) return str;
    const neg = str.startsWith("-") ? "-" : "";
    const [int, frac] = str.replace("-", "").split(".");
    return neg + Number(int).toLocaleString("en-US") + (frac !== undefined ? "." + frac : "");
  }
  const fmt = n => pretty(toStr(n));

  function calc(a, op, b) {
    switch (op) {
      case "+": return clean(a + b);
      case "-": return clean(a - b);
      case "*": return clean(a * b);
      case "/": return b === 0 ? null : clean(a / b);
    }
  }
  const fail = msg => { s = fresh(); s.error = msg; s.overwrite = true; };

  // ---------- actions ----------
  function startNewIfDone() {
    if (s.done) { s.expr = ""; s.done = false; }
  }
  function digit(d) {
    if (s.error) s = fresh();
    if (s.overwrite) { startNewIfDone(); s.cur = "0"; s.overwrite = false; }
    if (s.cur === "0") s.cur = d;
    else if (s.cur.replace(/[-.]/g, "").length < MAX_DIGITS) s.cur += d;
  }
  function dot() {
    if (s.error) s = fresh();
    if (s.overwrite) { startNewIfDone(); s.cur = "0"; s.overwrite = false; }
    if (!s.cur.includes(".")) s.cur += ".";
  }
  function operator(o) {
    if (s.error) return;
    if (s.op && s.overwrite && !s.done) {              // changed their mind: 5 + then -
      s.op = o; s.expr = `${fmt(s.prev)} ${SYM[o]}`; return;
    }
    if (s.op && !s.overwrite) {                        // chaining: 2 + 3 then * -> 5 *
      const r = calc(s.prev, s.op, +s.cur);
      if (r === null) return fail("Cannot divide by 0");
      s.prev = r;
    } else {
      s.prev = +s.cur;
    }
    s.op = o; s.overwrite = true; s.done = false;
    s.cur = toStr(s.prev);
    s.expr = `${fmt(s.prev)} ${SYM[o]}`;
  }
  function equals() {
    if (s.error || !s.op) return;
    const a = s.prev, b = +s.cur, op = s.op;
    const r = calc(a, op, b);
    if (r === null) return fail("Cannot divide by 0");
    const text = `${fmt(a)} ${SYM[op]} ${fmt(b)}`;
    addHistory(text, toStr(r));
    s.expr = text + " =";
    s.cur = toStr(r); s.prev = null; s.op = null; s.overwrite = true; s.done = true; pop = true;
  }
  function percent() {
    if (s.error) return;
    s.cur = toStr(+s.cur / 100);
  }
  function negate() {
    if (s.error || s.cur === "0") return;
    s.cur = s.cur.startsWith("-") ? s.cur.slice(1) : "-" + s.cur;
  }
  function back() {
    if (s.error) { s = fresh(); return; }
    if (s.overwrite) return;
    s.cur = s.cur.length > 1 && !(s.cur.length === 2 && s.cur[0] === "-") ? s.cur.slice(0, -1) : "0";
  }
  function clear() { s = fresh(); }

  const actions = { digit, dot, op: operator, equals, percent, negate, back, clear };

  // ---------- render ----------
  function render() {
    valueEl.className = "value";
    if (s.error) {
      valueEl.textContent = s.error; valueEl.classList.add("err"); exprEl.textContent = "";
    } else {
      const text = pretty(s.cur);
      valueEl.textContent = text;
      if (text.length > 14) valueEl.classList.add("sm");
      else if (text.length > 9) valueEl.classList.add("md");
      exprEl.textContent = s.expr;
      if (pop) valueEl.classList.add("pop");
    }
    pop = false;
    keysEl.querySelectorAll(".op").forEach(b =>
      b.classList.toggle("active-op", !!s.op && s.overwrite && !s.done && b.dataset.value === s.op));
  }

  // ---------- history ----------
  function addHistory(expr, res) {
    history.unshift({ expr, res });
    history = history.slice(0, 30);
    store.set("history", history);
    renderHistory();
  }
  function renderHistory() {
    listEl.innerHTML = history.map((h, i) =>
      `<li><button class="h-item" data-i="${i}" aria-label="Reuse ${h.res}"><span class="h-expr">${h.expr} =</span><span class="h-res">${pretty(h.res)}</span></button></li>`
    ).join("");
    emptyEl.hidden = history.length > 0;
  }
  listEl.addEventListener("click", e => {
    const b = e.target.closest(".h-item");
    if (!b) return;
    s = fresh(); s.cur = history[+b.dataset.i].res; s.overwrite = true;
    setDrawer(false);
    render();
  });
  $("clearHistory").addEventListener("click", () => { history = []; store.set("history", history); renderHistory(); });

  // ---------- history drawer ----------
  function setDrawer(open) {
    drawer.classList.toggle("open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    historyBtn.setAttribute("aria-expanded", String(open));
  }
  historyBtn.addEventListener("click", () => setDrawer(!drawer.classList.contains("open")));
  $("closeHistory").addEventListener("click", () => setDrawer(false));

  // ---------- events ----------
  keysEl.addEventListener("click", e => {
    const b = e.target.closest(".key");
    if (!b) return;
    actions[b.dataset.action](b.dataset.value);
    render();
  });

  // Keyboard support: reuses the on-screen buttons so behaviour is identical
  const KEYMAP = { x: "*", X: "*", ",": ".", "=": "Enter", Delete: "Escape", c: "Escape", C: "Escape" };
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape" && drawer.classList.contains("open")) { setDrawer(false); return; }
    const k = KEYMAP[e.key] || e.key;
    const btn = keysEl.querySelector(`[data-key="${k}"]`);
    if (!btn) return;
    e.preventDefault();                                // stops "/" quick-find and Enter re-clicking a focused button
    btn.click();
    btn.classList.add("press");
    setTimeout(() => btn.classList.remove("press"), 120);
  });

  // Copy result
  let toastTimer;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
  }
  $("screen").addEventListener("click", async () => {
    if (s.error) return;
    try { await navigator.clipboard.writeText(s.cur); toast("Copied " + pretty(s.cur)); }
    catch { toast("Copy not available here"); }
  });

  // Theme
  function setTheme(t) {
    document.documentElement.dataset.theme = t; store.set("theme", t);
    themeBtn.textContent = t === "dark" ? "\u2600" : "\u263E";
    themeBtn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
  setTheme(store.get("theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  themeBtn.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

  renderHistory();
  render();
})();
