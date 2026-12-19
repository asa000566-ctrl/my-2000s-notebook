const STORE_KEY = "my2000s_notebook_v2";
const defaultState = { theme: 0, font: 2, coverStyle: 0, pin: "", soundOn: true, alarmTune: "musicbox.wav", customTuneData: "", customTuneName: "", guideSeen: false, tasks: [], stars: [], diary: {} };
let state = Object.assign({}, defaultState, JSON.parse(localStorage.getItem(STORE_KEY) || "{}"));
let assetsList = { stickers: [], retros: [], hasCat: false };
let selectedTaskDay = new Date().getDay(), selectedJarDay = new Date().getDay(), jarPeriod = "day";
let diaryDateStr = new Date().toISOString().slice(0, 10), calMonthDate = new Date(), activeModalCtx = null, holdTimer = null;
function saveState() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
function showToast(msg) { const t = document.getElementById("toastTip"); t.textContent = msg; t.style.display = "block"; clearTimeout(t._tm); t._tm = setTimeout(() => t.style.display = "none", 2200); }
function playUiSound(type) {
  if (!state.soundOn) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    if (type === "star") { osc.frequency.setValueAtTime(1046, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(1568, ctx.currentTime + 0.18); g.gain.setValueAtTime(0.15, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25); }
    else { osc.frequency.setValueAtTime(420, ctx.currentTime); g.gain.setValueAtTime(0.06, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08); }
    osc.start(); osc.stop(ctx.currentTime + 0.26);
  } catch (e) {}
}
function applyAppearance() {
  document.body.className = `theme-${state.theme} font-${state.font}`;
  const cs = document.getElementById("coverScreen");
  cs.classList.remove("cover-style-0", "cover-style-1", "cover-style-2");
  cs.classList.add("cover-style-" + state.coverStyle);
  const isHome = document.querySelector(".tab-pane.active")?.id === "tab-home";
  document.getElementById("appShell").classList.toggle("lined-page", !isHome);
}
function openNotebook() {
  if (state.pin && document.getElementById("pinEntryInput").value !== state.pin) { showToast("Неверный ПИН-код 🔒"); return; }
  playUiSound("page"); document.getElementById("coverScreen").classList.add("opened");
  if (!state.guideSeen) setTimeout(startCatGuide, 650);
}
function lockNotebook() { playUiSound("page"); document.getElementById("pinEntryInput").value = ""; document.getElementById("coverScreen").classList.remove("opened"); }
function switchTab(tabId, titleText) {
  playUiSound("page");
  document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
  document.getElementById(tabId).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  const titleEl = document.getElementById("mainPageTitle");
  if (tabId === "tab-home") {
    const now = new Date();
    const days = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
    const months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
    titleEl.textContent = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]}`;
  } else { titleEl.textContent = titleText; }
  applyAppearance();
  if (tabId === "tab-home") renderHome();
  if (tabId === "tab-tasks") renderTasks();
  if (tabId === "tab-jar") { renderJarUI(); resizeJarCanvas(); }
  if (tabId === "tab-diary") renderDiary();
}
function renderHome() {
  const now = new Date(), todayDow = now.getDay(), tomorrowDow = (todayDow + 1) % 7;
  const todayTasks = state.tasks.filter(t => t.day === todayDow);
  const tomTasks = state.tasks.filter(t => t.day === tomorrowDow || t.repeat === "daily");
  document.getElementById("homeTodayList").innerHTML = todayTasks.length ? todayTasks.map(t => `<li>${t.time} — ${t.text}</li>`).join("") : "<li>Пока дел нет ✨</li>";
  document.getElementById("homeTomorrowList").innerHTML = tomTasks.length ? tomTasks.map(t => `<li>${t.time} — ${t.text}</li>`).join("") : "<li>Свободный день 🌸</li>";
  const daily = window.APP_DATA.getDailyData(now);
  document.getElementById("homeQuote").textContent = daily.quote;
  document.getElementById("homeFact").textContent = daily.fact;
  document.getElementById("homeHoliday").textContent = daily.holiday;
  const todayStr = now.toISOString().slice(0, 10);
  const todayStars = state.stars.filter(s => s.date === todayStr);
  const moodBox = document.getElementById("homeMoodText");
  if (!todayStars.length) { moodBox.innerHTML = "Настроение пока не отмечено 🌟<br><small>Брось звёздочку в баночку!</small>"; }
  else {
    const counts = {}; todayStars.forEach(s => counts[s.emotion] = (counts[s.emotion] || 0) + 1);
    const topId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const pct = Math.round((counts[topId] / todayStars.length) * 100);
    const emo = window.APP_DATA.emotions.find(e => e.id === topId) || window.APP_DATA.emotions[0];
    moodBox.innerHTML = `<b>${emo.name} — ${pct}%</b><br><span style="font-size:11.5px">${emo.phrases[todayStars.length % emo.phrases.length]}</span>`;
  }
}
function cancelHold() { clearTimeout(holdTimer); }
function renderTasks() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"], order = new Array(1, 2, 3, 4, 5, 6, 0);
  document.getElementById("taskWeekStrip").innerHTML = order.map(d => `<div class="day-pill ${d === selectedTaskDay ? 'active' : ''}" onclick="selectedTaskDay=${d};renderTasks()">${names[d]}</div>`).join("");
  const dayTasks = state.tasks.filter(t => t.day === selectedTaskDay || t.repeat === "daily");
  const hours = ["09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00","21:00"];
  const repMap = { once: "1 раз", daily: "Каждый день", weekly: "Раз в неделю", monthly: "Раз в месяц", yearly: "Раз в год" };
  let html = "";
  hours.forEach(h => {
    const slotTasks = dayTasks.filter(t => t.time.startsWith(h.slice(0, 2)));
    if (slotTasks.length || ["09:00","12:00","15:00","18:00"].includes(h)) {
      html += `<div class="time-row"><div class="time-label">${h}</div><div class="task-squares-wrap">` +
        slotTasks.map(t => `<div class="task-square" onpointerdown="startHoldTask('${t.id}')" onpointerup="cancelHold()" onpointerleave="cancelHold()"><div class="task-kao">${t.kao || "(◕‿◕)♡"}</div><div class="task-text">${t.text}</div><div class="task-meta">⏰ ${t.time} • ${repMap[t.repeat] || "1 раз"}</div></div>`).join("") + `</div></div>`;
    }
  });
  document.getElementById("taskTimeline").innerHTML = html;
}
function startHoldTask(id) {
  cancelHold();
  holdTimer = setTimeout(() => openModal("Действие со стикером", `<div style="display:flex;flex-direction:column;gap:8px"><button class="btn-ghost" onclick="editTaskModal('${id}')">✏️ Редактировать</button><button class="btn-ghost" onclick="repeatTaskModal('${id}')">🔁 Выбрать периодичность</button><button class="btn-primary" onclick="confirmDeleteTask('${id}')">🗑️ Удалить</button></div>`), 500);
}
function openAddTaskModal(editId) {
  const t = editId ? state.tasks.find(x => x.id === editId) : { text: "", time: "10:00", kao: "(◕‿◕)♡", repeat: "once" };
  const kaoOpts = window.APP_DATA.kaomojis.map(k => `<option value="${k}" ${t.kao === k ? "selected" : ""}>${k}</option>`).join("");
  openModal(editId ? "Редактировать дело" : "Новое дело", `<input id="mTaskText" class="input-field" placeholder="Напиши дело..." value="${t.text}"><input id="mTaskTime" type="time" class="input-field" value="${t.time}"><select id="mTaskKao" class="input-field">${kaoOpts}</select><select id="mTaskRep" class="input-field"><option value="once" ${t.repeat==="once"?"selected":""}>Единоразово</option><option value="daily" ${t.repeat==="daily"?"selected":""}>Каждый день</option><option value="weekly" ${t.repeat==="weekly"?"selected":""}>Раз в неделю</option><option value="monthly" ${t.repeat==="monthly"?"selected":""}>Раз в месяц</option><option value="yearly" ${t.repeat==="yearly"?"selected":""}>Раз в год</option></select><button class="btn-primary" style="width:100%" onclick="saveTaskForm('${editId || ""}')">Сохранить стикер ✨</button>`);
}
function editTaskModal(id) { closeModal(); openAddTaskModal(id); }
function repeatTaskModal(id) {
  const t = state.tasks.find(x => x.id === id);
  openModal("Периодичность повтора", `<select id="mOnlyRep" class="input-field"><option value="once" ${t.repeat==="once"?"selected":""}>Единоразово</option><option value="daily" ${t.repeat==="daily"?"selected":""}>Каждый день</option><option value="weekly" ${t.repeat==="weekly"?"selected":""}>Раз в неделю</option><option value="monthly" ${t.repeat==="monthly"?"selected":""}>Раз в месяц</option><option value="yearly" ${t.repeat==="yearly"?"selected":""}>Раз в год</option></select><button class="btn-primary" style="width:100%" onclick="state.tasks.find(x=>x.id==='${id}').repeat=document.getElementById('mOnlyRep').value;saveState();closeModal();renderTasks()">Применить</button>`);
}
function confirmDeleteTask(id) { openModal("Удалить это дело?", `<div style="display:flex;gap:10px"><button class="btn-primary" style="flex:1" onclick="state.tasks=state.tasks.filter(x=>x.id!=='${id}');saveState();closeModal();renderTasks();renderHome()">Да</button><button class="btn-ghost" style="flex:1" onclick="closeModal()">Нет</button></div>`); }
function saveTaskForm(editId) {
  const text = document.getElementById("mTaskText").value.trim(); if (!text) return;
  const item = { id: editId || ("t_" + Date.now()), day: selectedTaskDay, text, time: document.getElementById("mTaskTime").value || "10:00", kao: document.getElementById("mTaskKao").value, repeat: document.getElementById("mTaskRep").value };
  if (editId) state.tasks[state.tasks.findIndex(x => x.id === editId)] = item;
else { state.tasks.push(item); scheduleNativeAlarm(item); }
saveState(); closeModal(); renderTasks(); renderHome();
}
let jarEngine = null, jarStars = [];
window.addEventListener("deviceorientation", e => {
  if (!jarEngine || e.gamma === null || e.beta === null) return;
  jarEngine.gravity.x = Math.max(-1.2, Math.min(1.2, Math.sin((e.gamma * Math.PI) / 180) * 1.4));
  jarEngine.gravity.y = Math.max(-1.2, Math.min(1.2, Math.sin((e.beta * Math.PI) / 180) * 1.4));
});
function shakeJar() {
  playUiSound("star");
  if (!window.Matter) return;
  jarStars.forEach(s => Matter.Body.applyForce(s.body, s.body.position, { x: (Math.random() - 0.5) * 0.015, y: -0.012 - Math.random() * 0.01 }));
}
function setJarPeriod(p) { jarPeriod = p; renderJarUI(); }
function getFilteredStars() {
  const now = new Date();
  if (jarPeriod === "day") {
    const d = new Date(now); d.setDate(now.getDate() - ((now.getDay() - selectedJarDay + 7) % 7));
    return state.stars.filter(s => s.date === d.toISOString().slice(0, 10));
  }
  const cutoff = new Date(now.getTime() - (jarPeriod === "week" ? 7 : 30) * 86400000).toISOString().slice(0, 10);
  return state.stars.filter(s => s.date >= cutoff);
}
function initMatterJar() {
  if (!window.Matter || jarEngine) return;
  jarEngine = Matter.Engine.create();
  jarEngine.gravity.x = 0; jarEngine.gravity.y = 0.85;
  const opt = { isStatic: true, restitution: 0.3, friction: 0.4 };
  const walls = [
    Matter.Bodies.rectangle(105, 18, 120, 20, opt),
    Matter.Bodies.rectangle(105, 256, 170, 24, opt),
    Matter.Bodies.rectangle(14, 155, 24, 190, opt),
    Matter.Bodies.rectangle(196, 155, 24, 190, opt),
    Matter.Bodies.rectangle(46, 52, 65, 20, Object.assign({}, opt, { angle: -0.75 })),
    Matter.Bodies.rectangle(164, 52, 65, 20, Object.assign({}, opt, { angle: 0.75 })),
    Matter.Bodies.rectangle(36, 236, 55, 20, Object.assign({}, opt, { angle: 0.65 })),
    Matter.Bodies.rectangle(174, 236, 55, 20, Object.assign({}, opt, { angle: -0.65 }))
  ];
  Matter.Composite.add(jarEngine.world, walls);
}
function spawnMatterStar(color, x, y) {
  if (!window.Matter) return;
  initMatterJar();
  const body = Matter.Bodies.circle(x, y, 11.5, { restitution: 0.35, friction: 0.25, frictionAir: 0.02, density: 0.002 });
  Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.15);
  Matter.Composite.add(jarEngine.world, body);
  jarStars.push({ body, color });
}
function renderJarUI() {
  const names = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"], order = new Array(1, 2, 3, 4, 5, 6, 0);
  document.getElementById("jarWeekStrip").innerHTML = order.map(d => `<div class="day-pill ${d === selectedJarDay && jarPeriod === 'day' ? 'active' : ''}" onclick="jarPeriod='day';selectedJarDay=${d};renderJarUI()">${names[d]}</div>`).join("");
  document.querySelectorAll(".period-seg button").forEach(b => b.classList.toggle("active", b.dataset.p === jarPeriod));
  document.getElementById("starPaletteCol").innerHTML = window.APP_DATA.emotions.map(em => `<button class="star-btn" onpointerdown="startStarHold('${em.name}')" onpointerup="cancelHold()" onclick="dropStar('${em.id}')"><svg viewBox="0 0 24 24" width="32" height="32"><polygon points="12,2 15,9 22,9.5 16.8,14.2 18.4,21.5 12,17.6 5.6,21.5 7.2,14.2 2,9.5 9,9" fill="${em.color}" stroke="#fff" stroke-width="1.5"/></svg></button>`).join("");
  initMatterJar();
  if (jarEngine) { jarStars.forEach(s => Matter.Composite.remove(jarEngine.world, s.body)); jarStars = []; }
  const list = getFilteredStars();
  list.forEach((s, i) => {
    const em = window.APP_DATA.emotions.find(e => e.id === s.emotion) || window.APP_DATA.emotions[0];
    spawnMatterStar(em.color, 72 + (i % 5) * 16, 180 - Math.floor(i / 5) * 18);
  });
  updateJarStats(list);
}
function updateJarStats(list) {
  const statsEl = document.getElementById("moodStatsBox");
  if (!list.length) { statsEl.innerHTML = "Пока в баночке пусто ✨ Нажми на звёздочку справа!"; return; }
  const counts = {}; list.forEach(s => counts[s.emotion] = (counts[s.emotion] || 0) + 1);
  statsEl.innerHTML = window.APP_DATA.emotions.filter(e => counts[e.id]).map(e => `<span style="display:inline-block;margin:2px 8px 2px 0">● <b style="color:${e.color};text-shadow:0 0 1px #000">${e.name}</b>: ${Math.round((counts[e.id] / list.length) * 100)}%</span>`).join("");
}
function startStarHold(name) { cancelHold(); holdTimer = setTimeout(() => showToast("Эмоция: " + name), 380); }
function dropStar(emotionId) {
  playUiSound("star"); const now = new Date(), d = new Date(now);
  if (jarPeriod === "day") d.setDate(now.getDate() - ((now.getDay() - selectedJarDay + 7) % 7));
  state.stars.push({ date: d.toISOString().slice(0, 10), emotion: emotionId }); saveState();
  const em = window.APP_DATA.emotions.find(e => e.id === emotionId);
  spawnMatterStar(em.color, 105 + (Math.random() - 0.5) * 14, 52);
  updateJarStats(getFilteredStars());
}
function resizeJarCanvas() {
  const c = document.getElementById("jarCanvas"); if (!c) return;
  const ctx = c.getContext("2d");
  initMatterJar();
  function step() {
    if (jarEngine) Matter.Engine.update(jarEngine, 1000 / 60);
    ctx.clearRect(0, 0, 210, 265); ctx.save();
    ctx.beginPath(); ctx.moveTo(74, 28); ctx.lineTo(136, 28); ctx.quadraticCurveTo(140, 48, 168, 66); ctx.quadraticCurveTo(196, 95, 192, 185); ctx.quadraticCurveTo(188, 248, 138, 252); ctx.lineTo(72, 252); ctx.quadraticCurveTo(22, 248, 18, 185); ctx.quadraticCurveTo(14, 95, 42, 66); ctx.quadraticCurveTo(70, 48, 74, 28); ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.38)"; ctx.fill(); ctx.lineWidth = 3.5;
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#E76D8C"; ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(68, 16, 74, 12); ctx.strokeRect(68, 16, 74, 12); ctx.clip();
    jarStars.forEach(s => {
      const { x, y } = s.body.position;
      ctx.save(); ctx.translate(x, y); ctx.rotate(s.body.angle); ctx.beginPath();
      for (let p = 0; p < 10; p++) { const r = p % 2 === 0 ? 11.5 : 5.2, a = (Math.PI * p) / 5 - Math.PI / 2; ctx.lineTo(r * Math.cos(a), r * Math.sin(a)); }
      ctx.closePath(); ctx.fillStyle = s.color; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.restore();
    });
    ctx.restore(); requestAnimationFrame(step);
  }
  if (!c._running) { c._running = true; step(); }
}
function renderDiary() {
  const entry = ensureDiaryEntry(diaryDateStr);
  document.getElementById("diaryDateBadge").textContent = diaryDateStr.split("-").reverse().join(".");
  const ta = document.getElementById("diaryTextArea"); ta.value = entry.text || ""; autoGrowText(ta);
  const canvas = document.getElementById("diaryCanvas"); canvas.querySelectorAll(".scrap-item").forEach(el => el.remove());
  let maxBottom = ta.offsetHeight + 180;
  entry.items.forEach(item => {
    const el = document.createElement("div"); el.className = "scrap-item"; el.style.left = item.x + "px"; el.style.top = item.y + "px";
    if (item.type === "polaroid") el.innerHTML = `<div class="polaroid-card"><img src="${item.src}"><div class="polaroid-caption">${item.caption || ""}</div></div>`;
    else if (item.type === "sticker") el.innerHTML = `<img class="sticker-img-item" src="${item.src}">`;
    else if (item.type === "washi") el.innerHTML = `<div class="washi-strip"></div>`;
    bindScrapGestures(el, item); canvas.appendChild(el);
    if (item.y + 180 > maxBottom) maxBottom = item.y + 180;
  });
  canvas.style.minHeight = Math.max(460, maxBottom) + "px";
}
function autoGrowText(el) { el.style.height = "auto"; el.style.height = Math.max(120, el.scrollHeight) + "px"; ensureDiaryEntry(diaryDateStr).text = el.value; saveState(); }
function bindScrapGestures(el, item) {
  let sx = 0, sy = 0, ox = item.x, oy = item.y, moved = false;
  el.onpointerdown = e => { sx = e.clientX; sy = e.clientY; ox = item.x; oy = item.y; moved = false; el.setPointerCapture(e.pointerId); cancelHold(); holdTimer = setTimeout(() => { if (!moved) openScrapMenu(item); }, 500); };
  el.onpointermove = e => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.hypot(dx, dy) > 6) { moved = true; cancelHold(); }
    if (!moved || item.pinned) return;
    item.x = Math.max(0, Math.min(220, ox + dx)); item.y = Math.max(20, oy + dy);
    el.style.left = item.x + "px"; el.style.top = item.y + "px";
    const c = document.getElementById("diaryCanvas"); if (item.y + 180 > c.offsetHeight) c.style.minHeight = (item.y + 180) + "px";
  };
  el.onpointerup = () => { cancelHold(); if (moved && !item.pinned) { saveState(); renderDiary(); } };
}
function openScrapMenu(item) {
  const capBtn = item.type === "polaroid" ? `<button class="btn-ghost" onclick="editPolaroidCap('${item.id}')">✏️ Изменить надпись</button>` : "";
  openModal("Настройка элемента", `<div style="display:flex;flex-direction:column;gap:8px"><button class="btn-ghost" onclick="togglePinScrap('${item.id}')">${item.pinned ? "🔓 Открепить" : "📌 Закрепить"}</button>${capBtn}<button class="btn-primary" onclick="confirmDeleteScrap('${item.id}')">🗑️ Удалить</button></div>`);
}
function togglePinScrap(id) { const it = ensureDiaryEntry(diaryDateStr).items.find(x => x.id === id); if (it) { it.pinned = !it.pinned; showToast(it.pinned ? "Закреплено" : "Можно двигать"); saveState(); } closeModal(); }
function editPolaroidCap(id) { const it = ensureDiaryEntry(diaryDateStr).items.find(x => x.id === id); openModal("Подпись к фото", `<input id="mPolCap" class="input-field" value="${it.caption || ""}"><button class="btn-primary" style="width:100%" onclick="ensureDiaryEntry(diaryDateStr).items.find(x=>x.id==='${id}').caption=document.getElementById('mPolCap').value;saveState();closeModal();renderDiary()">Сохранить</button>`); }
function confirmDeleteScrap(id) { openModal("Удалить с листа?", `<div style="display:flex;gap:10px"><button class="btn-primary" style="flex:1" onclick="const e=ensureDiaryEntry(diaryDateStr);e.items=e.items.filter(x=>x.id!=='${id}');saveState();closeModal();renderDiary()">Да</button><button class="btn-ghost" style="flex:1" onclick="closeModal()">Нет</button></div>`); }
function openDiaryAddMenu() { openModal("Добавить на страницу", `<div style="display:flex;flex-direction:column;gap:8px"><button class="btn-ghost" onclick="closeModal();document.getElementById('diaryTextArea').focus()">✍️ Добавить надпись</button><button class="btn-ghost" onclick="closeModal();document.getElementById('galleryPhotoInput').click()">📷 Добавить фото</button><button class="btn-ghost" onclick="addRetroCard()">🎞️ Добавить ретро-карточку</button><button class="btn-ghost" onclick="openStickerPicker()">🌸 Добавить наклейку</button><button class="btn-ghost" onclick="addWashiTape()">🎀 Добавить скотч</button></div>`); }
function handleGalleryPhoto(inp) {
  const file = inp.files[0]; if (!file) return;
  const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"), sc = Math.min(1, 420 / Math.max(img.width, img.height)); c.width = img.width * sc; c.height = img.height * sc; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); ensureDiaryEntry(diaryDateStr).items.push({ id: "p_" + Date.now(), type: "polaroid", src: c.toDataURL("image/jpeg", 0.82), caption: "Любимый момент ✨", x: 35, y: 150, pinned: false }); saveState(); renderDiary(); }; img.src = r.result; }; r.readAsDataURL(file); inp.value = "";
}
function addRetroCard() { closeModal(); if (!assetsList.retros.length) { showToast("Ретро-карточки не найдены"); return; } const src = assetsList.retros[Math.floor(Math.random() * assetsList.retros.length)]; ensureDiaryEntry(diaryDateStr).items.push({ id: "r_" + Date.now(), type: "polaroid", src, caption: "Y2K вайб 💖", x: 45, y: 165, pinned: false }); saveState(); renderDiary(); }
function openStickerPicker() { if (!assetsList.stickers.length) { openModal("Наклейки", "<p>Загрузи файлы sticker_*.png!</p>"); return; } openModal("Выбери наклейку", `<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">${assetsList.stickers.map(s => `<img src="${s}" style="width:68px;height:68px;object-fit:contain;border:1px solid var(--line);border-radius:10px;padding:4px" onclick="addStickerToPage('${s}')">`).join("")}</div>`); }
function addStickerToPage(src) { closeModal(); ensureDiaryEntry(diaryDateStr).items.push({ id: "s_" + Date.now(), type: "sticker", src, x: 70, y: 180, pinned: false }); saveState(); renderDiary(); }
function addWashiTape() { closeModal(); ensureDiaryEntry(diaryDateStr).items.push({ id: "w_" + Date.now(), type: "washi", x: 50, y: 140, pinned: false }); saveState(); renderDiary(); }
function openDiaryCalendar() {
  const y = calMonthDate.getFullYear(), m = calMonthDate.getMonth(), mNames = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7, daysInM = new Date(y, m + 1, 0).getDate(); let cells = "";
  for (let i = 0; i < firstDow; i++) cells += "<div></div>";
  for (let d = 1; d <= daysInM; d++) { const ds = `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`, hasData = state.diary[ds] && (state.diary[ds].text || state.diary[ds].items.length); cells += `<button class="btn-ghost" style="padding:6px 2px;font-size:12px;${ds===diaryDateStr?'background:var(--accent);color:#fff':''}" onclick="diaryDateStr='${ds}';closeModal();renderDiary()">${d}${hasData?'★':''}</button>`; }
  openModal("Календарь дневника", `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><button class="btn-ghost" onclick="calMonthDate.setMonth(calMonthDate.getMonth()-1);openDiaryCalendar()">◀</button><b>${mNames[m]} ${y}</b><button class="btn-ghost" onclick="calMonthDate.setMonth(calMonthDate.getMonth()+1);openDiaryCalendar()">▶</button></div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">${cells}</div>`);
}
function renderSettings() {
  document.getElementById("themeGrid").innerHTML = window.APP_DATA.themes.map((th, i) => `<button class="theme-chip ${state.theme===i?'active':''}" onclick="state.theme=${i};saveState();applyAppearance();renderSettings()"><div class="swatch-dots">${th.colors.map(c=>`<span style="background:${c}"></span>`).join("")}</div><span>${th.name}</span></button>`).join("");
  document.getElementById("fontGrid").innerHTML = window.APP_DATA.fonts.map(f => `<button class="theme-chip ${state.font===f.id?'active':''}" style="font-family:${['Rubik Bubbles','Bad Script','Marck Script','Caveat'][f.id]}" onclick="state.font=${f.id};saveState();applyAppearance();renderSettings()">${f.name}</button>`).join("");
  document.getElementById("alarmTuneSelect").value = state.alarmTune; document.getElementById("coverStyleSelect").value = state.coverStyle; document.getElementById("soundToggleChk").checked = state.soundOn; document.getElementById("pinSetInput").value = state.pin;
}
function previewAlarmTune() { const src = state.alarmTune === "custom" && state.customTuneData ? state.customTuneData : ("sounds/" + state.alarmTune); new Audio(src).play().catch(() => showToast("Нажми ещё раз")); }
function handleCustomAudio(inp) { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { state.customTuneData = r.result; state.customTuneName = f.name; state.alarmTune = "custom"; saveState(); showToast("Мелодия загружена"); }; r.readAsDataURL(f); }
async function requestNativeAlarmPerms() { try { if (window.Capacitor?.Plugins?.LocalNotifications) { await window.Capacitor.Plugins.LocalNotifications.requestPermissions(); showToast("Разрешения запрошены ⏰"); } else showToast("Разрешения активны"); } catch (e) {} }
async function scheduleNativeAlarm(task) { try { if (!window.Capacitor?.Plugins?.LocalNotifications) return; const [hh, mm] = task.time.split(":").map(Number), at = new Date(); at.setHours(hh, mm, 0, 0); if (at < new Date()) at.setDate(at.getDate() + 1); await window.Capacitor.Plugins.LocalNotifications.schedule({ notifications: [{ id: Math.floor(Math.random()*90000)+1000, title: "My 2000s notebook ⏰", body: "Вот у тебя вот такое дело: " + task.text, schedule: { at, allowWhileIdle: true } }] }); } catch (e) {} }
const guideSteps = [
  { el: "#homeTodayList", tab: "tab-home", title: "Главная", text: "Мяу! Слева твои дела на сегодня и завтра — они подтягиваются сюда автоматически!" },
  { el: "#homeMoodText", tab: "tab-home", title: "Главная", text: "Этот стикер показывает твоё главное настроение дня в процентах и даёт милый совет 💕" },
  { el: "#homeQuote", tab: "tab-home", title: "Главная", text: "А справа каждый день обновляются мотивационная фраза, интересный факт и праздник дня 🎉" },
  { el: "#tab-tasks .btn-primary", tab: "tab-tasks", title: "Дела и привычки", text: "Нажми на «＋», чтобы приклеить новый квадратный стикер с делом и выбрать время будильника ⏰" },
  { el: "#taskTimeline", tab: "tab-tasks", title: "Дела и привычки", text: "Если зажать любой стикер дела пальцем, его можно отредактировать, поменять повтор или удалить!" },
  { el: "#starPaletteCol", tab: "tab-jar", title: "Баночка звёзд", text: "Нажми на цветную звёздочку справа, чтобы кинуть её в баночку. А если зажать — узнаешь название эмоции ✨" },
  { el: "#jarCanvas", tab: "tab-jar", title: "Баночка звёзд", text: "Переворачивай или встряхивай телефон — звёздочки внутри баночки будут пересыпаться по-настоящему!" },
  { el: "#tab-diary .diary-top-bar button:first-child", tab: "tab-diary", title: "Дневник", text: "Нажми на календарик «📅», чтобы открыть любую дату — хоть на полгода назад!" },
  { el: "#diaryMenuBtn", tab: "tab-diary", title: "Дневник", text: "А через три точки «⋮» можно вклеить фото Polaroid, ретро-карточку, стикер или скотч и двигать их по листу!" },
  { el: "#themeGrid", tab: "tab-settings", title: "Настройки", text: "Тут живут все 7 палитр, 4 шрифта, мелодии будильника и замочек. Нажми на меня сверху, если захочешь повторить экскурсию 🐾" }
];
let guideIdx = 0;
function startCatGuide() { guideIdx = 0; document.getElementById("guideOverlay").classList.add("active"); showGuideStep(); }
function closeCatGuide() { state.guideSeen = true; saveState(); document.getElementById("guideOverlay").classList.remove("active"); }
function nextGuideStep(dir) { guideIdx = Math.max(0, Math.min(guideSteps.length - 1, guideIdx + dir)); showGuideStep(); }
function showGuideStep() {
  const st = guideSteps[guideIdx]; switchTab(st.tab, st.title);
  setTimeout(() => {
    const target = document.querySelector(st.el), spot = document.getElementById("guideSpotlight"), arr = document.getElementById("guideArrow");
    if (target) {
      const r = target.getBoundingClientRect();
      spot.style.left = Math.max(6, r.left - 4) + "px"; spot.style.top = Math.max(6, r.top - 4) + "px";
      spot.style.width = (r.width + 8) + "px"; spot.style.height = (r.height + 8) + "px";
      if (arr) { arr.style.left = (r.left + r.width / 2 - 16) + "px"; arr.style.top = Math.min(window.innerHeight - 190, r.bottom + 6) + "px"; }
    }
    document.getElementById("guideText").textContent = `(${guideIdx + 1}/${guideSteps.length}) ` + st.text;
  }, 150);
}
function showGuideStep() { const st = guideSteps[guideIdx]; switchTab(st.tab, st.title); setTimeout(() => { const target = document.querySelector(st.el), spot = document.getElementById("guideSpotlight"); if (target) { const r = target.getBoundingClientRect(); spot.style.left = Math.max(6, r.left - 4) + "px"; spot.style.top = Math.max(6, r.top - 4) + "px"; spot.style.width = (r.width + 8) + "px"; spot.style.height = (r.height + 8) + "px"; } document.getElementById("guideText").textContent = st.text; }, 120); }
function openModal(title, html) { document.getElementById("modalTitle").textContent = title; document.getElementById("modalBody").innerHTML = html; document.getElementById("modalBackdrop").classList.add("open"); }
function closeModal() { document.getElementById("modalBackdrop").classList.remove("open"); }
window.addEventListener("DOMContentLoaded", async () => {
  try { const r = await fetch("assets.json"); if (r.ok) assetsList = await r.json(); } catch (e) {}
  if (assetsList.hasCat) { document.getElementById("settingsCatIcon").src = "cat.png"; document.getElementById("guideCatImg").src = "cat.png"; document.getElementById("coverCatBadge").src = "cat.png"; }
  if (!state.pin) document.getElementById("pinEntryWrap").style.display = "none";
  applyAppearance(); switchTab("tab-home", ""); renderSettings();
});
