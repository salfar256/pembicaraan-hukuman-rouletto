/* Kartu Bicara & Roulette Hukuman
 * Logika game: setup pemain, undian kartu, timer, voting, roulette hukuman.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const STORE_KEY = "kartu-bicara-state-v1";

  // ---------- State ----------
  const defaultSettings = () => ({
    duration: 120, prep: 10, pass: 1, redRound: 3,
    cats: Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, true])),
    mixed: false, pengasuhPenalty: true, mercy: true,
  });

  let state = {
    players: [],
    settings: defaultSettings(),
    turn: 0,
    round: 1,
    usedTopics: [],
    usedPenalties: [],
    history: [],
    started: false,
  };

  let phase = "draw";       // draw | ready | prep | talk | vote | result | roulette
  let currentTopic = null;
  let votes = {};           // index pemain -> "ok" | "bad"
  let stoppedEarly = false;
  let timer = null;
  let soundOn = true;
  let wheel = { segments: [], rot: 0, spinning: false };

  // ---------- Penyimpanan ----------
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* abaikan */ }
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function clearSave() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* abaikan */ }
  }

  // ---------- Suara ----------
  let audioCtx = null;
  function beep(freq = 880, dur = 0.12, type = "sine", vol = 0.15) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* abaikan */ }
  }
  const fanfare = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, "triangle"), i * 120));
  const buzzer = () => { beep(180, 0.5, "sawtooth", 0.12); };

  // ---------- Util ----------
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cur = () => state.players[state.turn];

  // =====================================================
  // SETUP
  // =====================================================
  function renderPlayers() {
    const ul = $("playerList");
    ul.innerHTML = state.players.map((p, i) => `
      <li><span class="num">${i + 1}.</span> ${p.pengasuh ? "⭐ " : ""}${esc(p.name)}
        <button data-up="${i}" title="Naikkan">↑</button>
        <button data-del="${i}" title="Hapus">✕</button></li>`).join("");
    $("btnStart").disabled = state.players.length < 2;
  }

  function renderCatToggles() {
    $("catToggles").innerHTML = Object.entries(CATEGORIES).map(([k, c]) => {
      const n = TOPICS.filter((t) => t.cat === k).length;
      return `<button class="chip ${state.settings.cats[k] ? "on" : ""}" style="--c:${c.color}" data-cat="${k}">${c.emoji} ${c.name} (${n})</button>`;
    }).join("");
  }

  function readSettings() {
    const s = state.settings;
    s.duration = +$("setDuration").value;
    s.prep = +$("setPrep").value;
    s.pass = +$("setPass").value;
    s.redRound = +$("setRedRound").value;
    s.mixed = $("setMixed").checked;
    s.pengasuhPenalty = $("setPengasuhPenalty").checked;
    s.mercy = $("setMercy").checked;
  }

  function writeSettings() {
    const s = state.settings;
    $("setDuration").value = s.duration;
    $("setPrep").value = s.prep;
    $("setPass").value = s.pass;
    $("setRedRound").value = s.redRound;
    $("setMixed").checked = s.mixed;
    $("setPengasuhPenalty").checked = s.pengasuhPenalty;
    $("setMercy").checked = s.mercy;
  }

  $("formPlayer").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("inputPlayer").value.trim();
    if (!name) return;
    state.players.push({ name, pengasuh: $("inputPengasuh").checked });
    $("inputPlayer").value = "";
    $("inputPengasuh").checked = false;
    $("inputPlayer").focus();
    renderPlayers();
  });

  $("playerList").addEventListener("click", (e) => {
    const del = e.target.dataset.del, up = e.target.dataset.up;
    if (del !== undefined) state.players.splice(+del, 1);
    if (up !== undefined && +up > 0) {
      const i = +up; [state.players[i - 1], state.players[i]] = [state.players[i], state.players[i - 1]];
    }
    renderPlayers();
  });

  $("catToggles").addEventListener("click", (e) => {
    const k = e.target.closest("[data-cat]")?.dataset.cat;
    if (!k) return;
    state.settings.cats[k] = !state.settings.cats[k];
    if (!Object.values(state.settings.cats).some(Boolean)) state.settings.cats[k] = true; // minimal 1
    renderCatToggles();
  });

  $("btnStart").addEventListener("click", () => {
    readSettings();
    state.players.forEach((p) => Object.assign(p, { pass: state.settings.pass, ok: 0, fail: 0, streak: 0 }));
    Object.assign(state, { turn: 0, round: 1, usedTopics: [], usedPenalties: [], history: [], started: true });
    enterGame();
  });

  $("btnResume").addEventListener("click", () => {
    const saved = load();
    if (saved) { state = saved; enterGame(); }
  });

  $("btnReset").addEventListener("click", () => {
    if (!confirm("Akhiri permainan dan kembali ke pengaturan?")) return;
    stopTimer();
    state.started = false;
    clearSave();
    $("game").classList.add("hidden");
    $("setup").classList.remove("hidden");
    $("btnReset").classList.add("hidden");
    $("btnResume").classList.add("hidden");
    renderPlayers();
  });

  $("btnRules").addEventListener("click", () => $("rulesDialog").showModal());
  $("btnSound").addEventListener("click", () => {
    soundOn = !soundOn;
    $("btnSound").textContent = soundOn ? "🔊" : "🔇";
  });

  // =====================================================
  // GAME
  // =====================================================
  function enterGame() {
    $("setup").classList.add("hidden");
    $("game").classList.remove("hidden");
    $("btnReset").classList.remove("hidden");
    save();
    newTurn();
  }

  function topicPool() {
    const s = state.settings;
    return TOPICS.filter((t) =>
      s.cats[t.cat] &&
      !(t.cat === "merah" && state.round < s.redRound) &&
      !(s.mixed && t.mix));
  }

  function drawTopic() {
    let pool = topicPool();
    let fresh = pool.filter((t) => !state.usedTopics.includes(t.id));
    if (!fresh.length) {
      // semua kartu sudah keluar → kocok ulang
      const ids = new Set(pool.map((t) => t.id));
      state.usedTopics = state.usedTopics.filter((id) => !ids.has(id));
      fresh = pool;
    }
    const t = fresh[Math.floor(Math.random() * fresh.length)];
    state.usedTopics.push(t.id);
    return t;
  }

  function renderHeader() {
    $("roundLabel").textContent = `Putaran ${state.round}`;
    const pool = topicPool();
    const left = pool.filter((t) => !state.usedTopics.includes(t.id)).length;
    $("deckLabel").textContent = `Sisa kartu: ${left}/${pool.length}`;
    const p = cur();
    $("currentName").textContent = (p.pengasuh ? "⭐ " : "") + p.name;
  }

  function renderScores() {
    $("scoreList").innerHTML = state.players.map((p, i) => `
      <li class="${i === state.turn ? "active" : ""}">
        <span>${p.pengasuh ? "⭐ " : ""}${esc(p.name)}</span>
        <span class="stats">✅ ${p.ok} · ❌ ${p.fail} · 🎫 ${p.pass}</span>
      </li>`).join("");
    const hl = $("historyList");
    hl.innerHTML = state.history.map((h) => `<li>${h}</li>`).join("");
    hl.scrollTop = hl.scrollHeight;
  }

  function setActions(buttons) {
    const box = $("actions");
    box.innerHTML = "";
    buttons.forEach(([label, cls, fn, disabled]) => {
      const b = document.createElement("button");
      b.className = cls; b.innerHTML = label; b.disabled = !!disabled;
      b.addEventListener("click", fn);
      box.appendChild(b);
    });
  }

  function show(id, on) { $(id).classList.toggle("hidden", !on); }

  function newTurn() {
    stopTimer();
    phase = "draw";
    currentTopic = null;
    votes = {};
    stoppedEarly = false;
    $("card").classList.remove("flipped");
    show("cardWrap", true);
    show("timerBox", false);
    show("voteBox", false);
    show("rouletteBox", false);
    renderHeader();
    renderScores();
    setActions([["🃏 Ambil Kartu", "primary big", onDraw]]);
  }

  function onDraw() {
    currentTopic = drawTopic();
    const c = CATEGORIES[currentTopic.cat];
    $("card").style.setProperty("--c", c.color);
    $("cardCat").textContent = `${c.emoji} ${c.name}`;
    $("cardText").textContent = currentTopic.text;
    $("cardNo").textContent = `#${currentTopic.id}`;
    $("card").classList.remove("flipped");
    void $("card").offsetWidth;
    $("card").classList.add("flipped");
    beep(660, 0.1, "triangle");
    phase = "ready";
    renderHeader();
    save();
    const p = cur();
    setActions([
      ["▶ Mulai Bicara", "primary big", startPrep],
      [`🎫 Pakai Kartu Pass (${p.pass})`, "neutral", usePass, p.pass <= 0],
    ]);
  }

  function usePass() {
    const p = cur();
    if (p.pass <= 0) return;
    p.pass--;
    log(`<b>${esc(p.name)}</b> memakai Kartu Pass pada kartu #${currentTopic.id}`);
    renderScores();
    save();
    setTimeout(onDraw, 150); // ambil kartu baru untuk pemain yang sama
  }

  // ---------- Timer ----------
  const CIRC = 2 * Math.PI * 52;
  function runTimer(seconds, label, onDone) {
    stopTimer();
    show("timerBox", true);
    $("ringFg").style.strokeDasharray = CIRC;
    $("timerPhase").textContent = label;
    const end = Date.now() + seconds * 1000;
    let lastShown = -1;
    const tick = () => {
      const msLeft = Math.max(0, end - Date.now());
      const s = Math.ceil(msLeft / 1000);
      $("ringFg").style.strokeDashoffset = CIRC * (1 - msLeft / (seconds * 1000));
      $("timerText").textContent = fmt(s);
      const warn = phase === "talk" && s <= 10;
      $("timerBox").classList.toggle("warn", warn);
      if (s !== lastShown) {
        if (phase === "prep" && s <= 3 && s > 0) beep(520, 0.08);
        if (phase === "talk" && s <= 5 && s > 0) beep(880, 0.08);
        lastShown = s;
      }
      if (msLeft <= 0) { stopTimer(); onDone(); }
    };
    tick();
    timer = setInterval(tick, 200);
  }
  function stopTimer() { if (timer) clearInterval(timer); timer = null; }

  function startPrep() {
    if (state.settings.prep <= 0) return startTalk();
    phase = "prep";
    setActions([["⏩ Langsung Mulai", "primary", startTalk]]);
    runTimer(state.settings.prep, "Berpikir", startTalk);
  }

  function startTalk() {
    phase = "talk";
    beep(1046, 0.25, "triangle");
    setActions([
      ["⏹ Berhenti (sebelum waktu)", "neutral", () => { stoppedEarly = true; endTalk(); }],
      ["❌ Langsung Gagal", "bad", () => { stopTimer(); decide(false, "dinyatakan gagal saat bicara"); }],
    ]);
    runTimer(state.settings.duration, "Bicara", () => { fanfare(); endTalk(); });
  }

  function endTalk() {
    stopTimer();
    phase = "vote";
    show("timerBox", false);
    show("voteBox", true);
    renderVotes();
  }

  // ---------- Voting ----------
  function renderVotes() {
    const voters = state.players.map((p, i) => ({ p, i })).filter(({ i }) => i !== state.turn);
    $("voteList").innerHTML = voters.map(({ p, i }) => {
      const v = votes[i];
      const cls = v === "ok" ? "v-ok" : v === "bad" ? "v-bad" : "";
      const tag = v === "ok" ? "✅" : v === "bad" ? "❌" : "·";
      return `<li><button class="${cls}" data-voter="${i}">${tag} ${esc(p.name)}</button></li>`;
    }).join("");

    const ok = Object.values(votes).filter((v) => v === "ok").length;
    const bad = Object.values(votes).filter((v) => v === "bad").length;
    const half = voters.length / 2;
    let verdict = "";
    if (bad > half) verdict = "Mayoritas: <span style='color:#ff7b82'>GAGAL</span>";
    else if (ok >= half && ok > 0) verdict = "Mayoritas: <span style='color:#6fe0a0'>LULUS</span>";
    else verdict = "Belum ada mayoritas";
    $("voteSummary").innerHTML = `${stoppedEarly ? "⚠️ Berhenti sebelum waktu habis.<br>" : ""}✅ ${ok} · ❌ ${bad} — ${verdict}`;

    setActions([
      ["✅ Lulus", "ok big", () => decide(true)],
      ["❌ Gagal → Roulette", "bad big", () => decide(false, stoppedEarly ? "berhenti sebelum waktu" : "")],
    ]);
  }

  $("voteList").addEventListener("click", (e) => {
    const i = e.target.closest("[data-voter]")?.dataset.voter;
    if (i === undefined) return;
    votes[i] = votes[i] === undefined ? "ok" : votes[i] === "ok" ? "bad" : undefined;
    if (votes[i] === undefined) delete votes[i];
    beep(votes[i] === "bad" ? 300 : 700, 0.06);
    renderVotes();
  });

  // ---------- Keputusan ----------
  function decide(passed, note = "") {
    const p = cur();
    show("voteBox", false);
    show("timerBox", false);
    if (passed) {
      p.ok++; p.streak = 0;
      log(`<b>${esc(p.name)}</b> ✅ lulus — "${esc(currentTopic.text)}"`);
      fanfare(); confetti();
      phase = "result";
      renderScores(); save();
      setActions([["Giliran Berikutnya ➜", "primary big", nextTurn]]);
    } else {
      p.fail++; p.streak = (p.streak || 0) + 1;
      log(`<b>${esc(p.name)}</b> ❌ gagal${note ? " (" + esc(note) + ")" : ""} — "${esc(currentTopic.text)}"`);
      buzzer();
      renderScores(); save();
      openRoulette();
    }
  }

  function nextTurn() {
    state.turn = (state.turn + 1) % state.players.length;
    if (state.turn === 0) state.round++;
    save();
    newTurn();
  }

  function log(html) {
    state.history.push(html);
    if (state.history.length > 200) state.history.shift();
  }

  // =====================================================
  // ROULETTE
  // =====================================================
  function penaltyPool() {
    const p = cur(), s = state.settings;
    let pool, title;
    if (p.pengasuh && s.pengasuhPenalty) {
      pool = PENALTIES.filter((x) => x.group === "pengasuh");
      title = "🌟 Roulette Hukuman Pengasuh";
    } else if (s.mercy && p.streak >= 2) {
      pool = PENALTIES.filter((x) => x.group === "hangat");
      title = "💛 Keringanan: Roulette Hukuman Hangat";
    } else {
      pool = PENALTIES.filter((x) => x.group !== "pengasuh");
      title = "🎡 Roulette Hukuman";
    }
    if (s.mixed) pool = pool.filter((x) => !x.mix);
    return { pool, title };
  }

  function openRoulette() {
    phase = "roulette";
    show("cardWrap", false);
    show("rouletteBox", true);
    show("penaltyResult", false);
    const { pool, title } = penaltyPool();
    $("rouletteTitle").textContent = title;
    // pilih maksimal 8 hukuman, utamakan yang belum keluar
    const fresh = shuffle(pool.filter((x) => !state.usedPenalties.includes(x.id)));
    const used = shuffle(pool.filter((x) => state.usedPenalties.includes(x.id)));
    wheel.segments = fresh.concat(used).slice(0, Math.min(8, pool.length));
    wheel.rot = Math.random() * Math.PI * 2;
    drawWheel();
    setActions([["🎡 PUTAR!", "primary big", spin]]);
  }

  function wrapText(ctx, text, maxW, maxLines) {
    const words = text.split(" ");
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line); line = w;
        if (lines.length === maxLines) break;
      } else line = test;
    }
    if (lines.length < maxLines && line) lines.push(line);
    if (lines.length === maxLines && words.join(" ") !== lines.join(" ")) {
      let last = lines[maxLines - 1];
      while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
    return lines;
  }

  function drawWheel(highlight = -1) {
    const cv = $("wheel"), ctx = cv.getContext("2d");
    const W = cv.width, R = W / 2 - 8, cx = W / 2, cy = W / 2;
    const n = wheel.segments.length, seg = (Math.PI * 2) / n;
    ctx.clearRect(0, 0, W, W);
    // bingkai
    ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2); ctx.fillStyle = "#f5b301"; ctx.fill();
    wheel.segments.forEach((s, i) => {
      const a0 = wheel.rot + i * seg, a1 = a0 + seg;
      const g = PENALTY_GROUPS[s.group];
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
      ctx.fillStyle = g.color;
      ctx.fill();
      if (i % 2) { ctx.fillStyle = "rgba(255,255,255,.14)"; ctx.fill(); }
      if (highlight >= 0 && i !== highlight) { ctx.fillStyle = "rgba(10,16,28,.6)"; ctx.fill(); }
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
      // teks
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(a0 + seg / 2);
      ctx.fillStyle = "#fff"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.font = "700 14px 'Plus Jakarta Sans', sans-serif";
      const maxW = R - 95;
      const lines = wrapText(ctx, s.text, maxW, n > 6 ? 2 : 3);
      const lh = 16, startY = -((lines.length - 1) * lh) / 2;
      lines.forEach((l, k) => ctx.fillText(l, R - 16, startY + k * lh));
      ctx.font = "22px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(g.emoji, 58, 0);
      ctx.restore();
    });
    // tengah
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fillStyle = "#0f1a2b"; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = "#f5b301"; ctx.stroke();
    ctx.fillStyle = "#f5b301"; ctx.font = "800 22px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("?", cx, cy + 1);
  }

  function spin() {
    if (wheel.spinning) return;
    wheel.spinning = true;
    setActions([["Memutar…", "neutral", () => {}, true]]);
    const n = wheel.segments.length, seg = (Math.PI * 2) / n;
    // utamakan hukuman yang belum pernah keluar
    const freshIdx = wheel.segments.map((x, i) => i).filter((i) => !state.usedPenalties.includes(wheel.segments[i].id));
    const cands = freshIdx.length ? freshIdx : wheel.segments.map((x, i) => i);
    const pick = cands[Math.floor(Math.random() * cands.length)];
    const jitter = (Math.random() - 0.5) * seg * 0.7;
    const target = -Math.PI / 2 - (pick + 0.5) * seg + jitter;
    const start = wheel.rot;
    let delta = (target - start) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;
    const total = delta + Math.PI * 2 * (5 + Math.floor(Math.random() * 3));
    const dur = 4800, t0 = performance.now();
    let lastSeg = -1;
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      wheel.rot = start + total * ease(t);
      drawWheel();
      // bunyi "tik" tiap melewati segmen
      const top = ((-Math.PI / 2 - wheel.rot) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2);
      const segNow = Math.floor(top / seg);
      if (segNow !== lastSeg) { beep(1200, 0.03, "square", 0.05); lastSeg = segNow; }
      if (t < 1) requestAnimationFrame(frame);
      else finishSpin(pick);
    };
    requestAnimationFrame(frame);
  }

  function finishSpin(pick) {
    wheel.spinning = false;
    const s = wheel.segments[pick];
    drawWheel(pick);
    state.usedPenalties.push(s.id);
    const g = PENALTY_GROUPS[s.group];
    const box = $("penaltyResult");
    box.style.setProperty("--c", g.color);
    box.innerHTML = `<span class="grp">${g.emoji} ${g.name}</span>${esc(s.text)}`;
    show("penaltyResult", true);
    fanfare();
    log(`&nbsp;&nbsp;↳ hukuman: ${esc(s.text)}`);
    renderScores(); save();
    setActions([
      ["✔ Hukuman Selesai → Giliran Berikutnya", "primary big", nextTurn],
      ["🔁 Putar Ulang", "ghost", () => { state.usedPenalties.pop(); openRoulette(); }],
    ]);
  }

  // ---------- Konfeti ----------
  function confetti() {
    const colors = ["#f5b301", "#2e9e5b", "#2f6fd1", "#e14b7a", "#7b48c8", "#e2701d"];
    for (let i = 0; i < 60; i++) {
      const d = document.createElement("div");
      d.className = "confetti";
      d.style.left = Math.random() * 100 + "vw";
      d.style.background = colors[i % colors.length];
      d.style.animationDuration = 1.8 + Math.random() * 1.8 + "s";
      d.style.animationDelay = Math.random() * 0.4 + "s";
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 4200);
    }
  }

  // ---------- Init ----------
  function init() {
    const saved = load();
    if (saved && saved.started && saved.players?.length >= 2) {
      $("btnResume").classList.remove("hidden");
      state.players = saved.players.map(({ name, pengasuh }) => ({ name, pengasuh }));
      state.settings = Object.assign(defaultSettings(), saved.settings);
    }
    writeSettings();
    renderPlayers();
    renderCatToggles();
  }
  init();
})();
