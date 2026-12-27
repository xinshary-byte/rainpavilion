/* ============================================================
   Rain Pavilion 雨亭 — 人生经营 Dashboard（游戏主界面版）
   纯前端，无服务器，无追踪。所有数据只存在访客自己浏览器的
   localStorage 里，所以每个人打开看到的都是自己的 dashboard。
   ============================================================ */
(function () {
  "use strict";

  /* ---------------- 框架规则（写死，不可改） ---------------- */
  var XP_RULES = {
    dailyGoal: 10,   // 完成今日小目标
    milestone: 15,   // 点亮一个里程碑
    record: 5,       // 新增一条记录
    numericStep: 5,  // 数字型进度前进一次
    dailyNote: 5,    // 每日留话（每天第一句）
    stock: 5         // 新增一只持仓（按一条记录算）
  };
  // 等级曲线：从第 1 级开始，升到下一级所需的经验逐级增加，
  // 依次是 50、100、150、200、250……（每级比上一级多 50）。
  var LEVEL_FIRST_SPAN = 50;
  var LEVEL_SPAN_GROWTH = 50;

  // 每一级的称号（显示在状态栏）
  var LEVEL_TITLES = [
    "初到雨亭", "亭边新客", "慢养时光", "小有经营", "雨亭主人",
    "风雨不扰", "自成一景", "云深不知处", "亭亭如盖", "人生小满"
  ];

  var STORAGE_KEY = "rainpavilion.lifeDashboard.v1";

  /* ---------------- 纯逻辑（可独立测试） ---------------- */

  function levelFor(totalXp) {
    var level = 1, acc = 0, span = LEVEL_FIRST_SPAN;
    while (totalXp >= acc + span) {
      acc += span;
      level += 1;
      span += LEVEL_SPAN_GROWTH;
    }
    return {
      level: level,          // 当前等级
      into: totalXp - acc,   // 本级已攒
      span: span,            // 本级升下一级总共需要
      toNext: acc + span - totalXp // 离下一级还差
    };
  }

  function levelTitle(level) {
    if (level >= 1 && level <= LEVEL_TITLES.length) { return LEVEL_TITLES[level - 1]; }
    return "自在经营";
  }

  function computeXP(state) {
    var milestone = 0, record = 0, numeric = 0, i, b;
    for (i = 0; i < state.boards.length; i++) {
      b = state.boards[i];
      if (b.type === "milestone") {
        milestone += XP_RULES.milestone * b.items.filter(function (it) { return it.lit; }).length;
      } else if (b.type === "record") {
        record += XP_RULES.record * b.entries.length;
      } else if (b.type === "numeric") {
        numeric += XP_RULES.numericStep * (b.xpSteps || 0);
      }
    }
    var stock = XP_RULES.stock * (state.stocks ? state.stocks.length : 0);
    var dailyGoal = XP_RULES.dailyGoal * Object.keys(state.dailyGoal.doneDates || {}).length;
    var dailyNote = XP_RULES.dailyNote * state.notes.length;
    var sources = [
      { key: "dailyGoal", label: "完成今日小目标", xp: dailyGoal },
      { key: "milestone", label: "点亮里程碑", xp: milestone },
      { key: "record", label: "写下记录", xp: record },
      { key: "numeric", label: "数字进度前进", xp: numeric },
      { key: "dailyNote", label: "每日留话", xp: dailyNote },
      { key: "stock", label: "添持仓", xp: stock }
    ];
    var total = sources.reduce(function (sum, s) { return sum + s.xp; }, 0);
    return { total: Math.max(0, total), sources: sources };
  }

  // 数字型：把当前值改大算前进一步（+5），改小扣回一步（最低扣到这个板块的 0）
  function applyNumericUpdate(board, newValue) {
    var old = Number(board.current) || 0;
    var nv = Number(newValue) || 0;
    if (nv > old) {
      board.xpSteps = (board.xpSteps || 0) + 1;
    } else if (nv < old) {
      board.xpSteps = Math.max(0, (board.xpSteps || 0) - 1);
    }
    board.current = nv;
    return nv !== old;
  }

  function numericPercent(board) {
    var target = Number(board.target) || 0;
    var current = Number(board.current) || 0;
    if (target <= 0) { return 0; }
    var pct = (current / target) * 100;
    if (pct < 0) { pct = 0; }
    if (pct > 100) { pct = 100; }
    return Math.round(pct * 10) / 10;
  }

  function recordStats(board) {
    var days = {};
    board.entries.forEach(function (e) { days[e.date] = true; });
    return { days: Object.keys(days).length, count: board.entries.length };
  }

  // 连续记录天数：从今天（还没记就从昨天）往前数，连续有记录的天数
  function recordStreak(board) {
    var set = {};
    board.entries.forEach(function (e) { set[e.date] = true; });
    var d = new Date();
    if (!set[todayKey(d)]) { d.setDate(d.getDate() - 1); }
    var streak = 0;
    while (set[todayKey(d)]) {
      streak += 1;
      d.setDate(d.getDate() - 1);
    }
    return streak;
  }

  function boardXpContribution(board) {
    if (board.type === "milestone") {
      return XP_RULES.milestone * board.items.filter(function (it) { return it.lit; }).length;
    }
    if (board.type === "record") { return XP_RULES.record * board.entries.length; }
    if (board.type === "numeric") { return XP_RULES.numericStep * (board.xpSteps || 0); }
    return 0;
  }

  function stockTotals(stocks) {
    var value = 0, cost = 0;
    (stocks || []).forEach(function (s) {
      var sh = Number(s.shares) || 0;
      value += sh * (Number(s.price) || 0);
      cost += sh * (Number(s.cost) || 0);
    });
    return { value: value, cost: cost, pl: value - cost };
  }

  function defaultState() {
    return {
      boards: [],
      goals: { near: "", mid: "", far: "" },
      dailyGoal: { text: "", doneDates: {} },
      comfort: [],
      notes: [], // [{date:'YYYY-MM-DD', text:''}] 每天最多一条
      stocks: [] // [{id, symbol, shares, cost, price, createdAt}]
    };
  }

  function todayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function weekRange(ref) {
    var now = ref || new Date();
    var offset = (now.getDay() + 6) % 7; // 周一为一周开始
    var mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    var sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return { start: todayKey(mon), end: todayKey(sun) };
  }

  // 本周小结：只统计带日期的真实动作。数字型没有逐步日期，
  // 按「本周更新过的板块，它的步数经验」估算，并如实标注。
  function weeklySummary(state, ref) {
    var w = weekRange(ref);
    function inWeek(key) { return !!key && key >= w.start && key <= w.end; }
    var counts = { dailyGoal: 0, note: 0, record: 0, milestone: 0, numericBoards: 0, stock: 0 };
    var total = 0;
    var best = null; // {name, acts}
    state.boards.forEach(function (b) {
      var acts = 0, xp = 0;
      if (b.type === "record") {
        b.entries.forEach(function (e) {
          if (inWeek(e.date)) { acts += 1; xp += XP_RULES.record; counts.record += 1; }
        });
      } else if (b.type === "milestone") {
        b.items.forEach(function (it) {
          if (it.lit && it.litAt && inWeek(todayKey(new Date(it.litAt)))) {
            acts += 1; xp += XP_RULES.milestone; counts.milestone += 1;
          }
        });
      } else if (b.type === "numeric") {
        if (b.lastUpdate && inWeek(b.lastUpdate) && (b.xpSteps || 0) > 0) {
          acts += b.xpSteps; xp += XP_RULES.numericStep * b.xpSteps; counts.numericBoards += 1;
        }
      }
      total += xp;
      if (acts > 0 && (!best || acts > best.acts)) { best = { name: b.name, acts: acts }; }
    });
    Object.keys(state.dailyGoal.doneDates || {}).forEach(function (k) {
      if (inWeek(k)) { counts.dailyGoal += 1; total += XP_RULES.dailyGoal; }
    });
    state.notes.forEach(function (n) {
      if (inWeek(n.date)) { counts.note += 1; total += XP_RULES.dailyNote; }
    });
    (state.stocks || []).forEach(function (s) {
      if (s.createdAt && inWeek(todayKey(new Date(s.createdAt)))) {
        counts.stock += 1; total += XP_RULES.stock;
      }
    });
    return { total: total, counts: counts, best: best, start: w.start, end: w.end };
  }

  /* Node 环境下只导出纯逻辑用于自检，浏览器里 typeof document 检查后才初始化页面 */
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      XP_RULES: XP_RULES,
      LEVEL_TITLES: LEVEL_TITLES,
      levelFor: levelFor,
      levelTitle: levelTitle,
      computeXP: computeXP,
      applyNumericUpdate: applyNumericUpdate,
      numericPercent: numericPercent,
      recordStats: recordStats,
      recordStreak: recordStreak,
      boardXpContribution: boardXpContribution,
      stockTotals: stockTotals,
      defaultState: defaultState,
      todayKey: todayKey,
      weekRange: weekRange,
      weeklySummary: weeklySummary
    };
  }
  if (typeof document === "undefined") { return; }

  /* ---------------- 浏览器端 ---------------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtDate(key) {
    if (!key) { return ""; }
    var p = String(key).split("-");
    if (p.length !== 3) { return key; }
    return Number(p[1]) + "月" + Number(p[2]) + "日";
  }
  function truncate(s, n) {
    s = String(s || "");
    return s.length > n ? s.slice(0, n) + "…" : s;
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function validImg(src) {
    return typeof src === "string" &&
      (/^https?:\/\//i.test(src) || /^data:image\//i.test(src));
  }
  function fmtMoney(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    var sign = v < 0 ? "-$" : "$";
    var abs = Math.abs(v);
    var txt = abs >= 1000
      ? abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : abs.toFixed(2);
    return sign + txt;
  }
  function fmtSigned(n) {
    var v = Number(n) || 0;
    return (v > 0 ? "+" : "") + fmtMoney(v);
  }

  function normalize(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== "object") { return s; }
    if (Array.isArray(raw.boards)) {
      s.boards = raw.boards.filter(function (b) {
        return b && typeof b.name === "string" &&
          (b.type === "numeric" || b.type === "milestone" || b.type === "record");
      }).map(function (b) {
        b.goal = typeof b.goal === "string" ? b.goal : "";
        if (b.type === "numeric") {
          b.target = Number(b.target) || 0;
          b.current = Number(b.current) || 0;
          b.unit = typeof b.unit === "string" ? b.unit : "";
          b.xpSteps = Math.max(0, Number(b.xpSteps) || 0);
          b.lastUpdate = b.lastUpdate || null;
          b.items = []; b.entries = [];
        } else if (b.type === "milestone") {
          b.items = Array.isArray(b.items) ? b.items : [];
          b.entries = [];
        } else {
          b.entries = Array.isArray(b.entries) ? b.entries : [];
          b.items = [];
        }
        return b;
      });
    }
    if (raw.goals) {
      ["near", "mid", "far"].forEach(function (k) {
        if (typeof raw.goals[k] === "string") { s.goals[k] = raw.goals[k]; }
      });
    }
    if (raw.dailyGoal) {
      if (typeof raw.dailyGoal.text === "string") { s.dailyGoal.text = raw.dailyGoal.text; }
      if (raw.dailyGoal.doneDates && typeof raw.dailyGoal.doneDates === "object") {
        s.dailyGoal.doneDates = raw.dailyGoal.doneDates;
      }
    }
    if (Array.isArray(raw.comfort)) {
      s.comfort = raw.comfort.filter(function (x) { return typeof x === "string"; });
    }
    if (Array.isArray(raw.notes)) {
      s.notes = raw.notes.filter(function (n) {
        return n && typeof n.date === "string" && typeof n.text === "string";
      });
    }
    if (Array.isArray(raw.stocks)) {
      s.stocks = raw.stocks.filter(function (x) {
        return x && typeof x.symbol === "string" && x.symbol.trim() !== "";
      }).map(function (x) {
        return {
          id: typeof x.id === "string" ? x.id : uid(),
          symbol: x.symbol,
          shares: Number(x.shares) || 0,
          cost: Number(x.cost) || 0,
          price: Number(x.price) || 0,
          createdAt: Number(x.createdAt) || Date.now()
        };
      });
    }
    return s;
  }

  function load() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      return normalize(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return defaultState();
    }
  }

  var state = load();
  var comfortIdx = state.comfort.length ? Math.floor(Math.random() * state.comfort.length) : 0;
  var formState = { open: false, editingId: null, values: null };
  var goalEditing = null;
  var dailyEditing = false;
  var pendingImages = {}; // boardId -> dataURL（选好还没提交的本地图片）
  var activePanel = null;  // null | 'board' | 'form' | 'cottage' | 'weekly' | 'stocks'
  var openBoardId = null;
  var stockMsg = "";

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      window.alert("浏览器本地空间好像满了，这次可能没存上。可以删掉一些带大图的记录，再试一次。");
    }
  }

  function findBoard(id) {
    for (var i = 0; i < state.boards.length; i++) {
      if (state.boards[i].id === id) { return state.boards[i]; }
    }
    return null;
  }
  function findStock(id) {
    for (var i = 0; i < state.stocks.length; i++) {
      if (state.stocks[i].id === id) { return state.stocks[i]; }
    }
    return null;
  }

  /* ----- 雨亭小景（SVG 手绘，无外链图片）：小猫在亭子里，随等级长大、添装饰 ----- */
  function catInner(level) {
    var scarf = level >= 3
      ? '<path d="M70 100 Q100 114 130 100 L126 113 Q100 124 74 113 Z" fill="#c98a76"/>' +
        '<path d="M122 108 L132 128 L118 130 L114 112 Z" fill="#bd7f68"/>'
      : "";
    var flower = level >= 4
      ? '<g><circle cx="124" cy="24" r="5" fill="#e3a7b8"/><circle cx="133" cy="29" r="5" fill="#e3a7b8"/>' +
        '<circle cx="131" cy="19" r="5" fill="#eec3d0"/><circle cx="122" cy="31" r="5" fill="#eec3d0"/>' +
        '<circle cx="128" cy="26" r="3.4" fill="#c2a15a"/></g>'
      : "";
    return '' +
    '<ellipse cx="100" cy="152" rx="76" ry="12" fill="#4c6152" opacity="0.14"/>' +
    '<path class="tail" d="M146 140 C 176 140, 188 120, 180 100" fill="none" stroke="#d9c096" stroke-width="12" stroke-linecap="round"/>' +
    '<ellipse cx="100" cy="126" rx="47" ry="35" fill="url(#catBody)"/>' +
    '<path d="M74 108 q6 8 2 18 M126 108 q-6 8 -2 18" stroke="#bfa071" stroke-width="4" fill="none" opacity="0.4" stroke-linecap="round"/>' +
    '<path d="M73 54 L66 22 Q65 14 73 18 L95 36 Z" fill="url(#catBody)"/>' +
    '<path d="M127 54 L134 22 Q135 14 127 18 L105 36 Z" fill="url(#catBody)"/>' +
    '<path d="M74 46 L71 28 L86 38 Z" fill="#e3ac97" opacity="0.75"/>' +
    '<path d="M126 46 L129 28 L114 38 Z" fill="#e3ac97" opacity="0.75"/>' +
    '<circle cx="100" cy="76" r="35" fill="url(#catBody)"/>' +
    '<path d="M90 46 v10 M100 44 v11 M110 46 v10" stroke="#bfa071" stroke-width="3.5" opacity="0.45" stroke-linecap="round"/>' +
    '<g class="eyes-open"><ellipse cx="87" cy="78" rx="3.4" ry="4.8" fill="#33302a"/><ellipse cx="113" cy="78" rx="3.4" ry="4.8" fill="#33302a"/>' +
    '<circle cx="88.2" cy="76.2" r="1.2" fill="#fff"/><circle cx="114.2" cy="76.2" r="1.2" fill="#fff"/></g>' +
    '<g class="eyes-happy"><path d="M79 80 Q87 71 95 80" fill="none" stroke="#33302a" stroke-width="3.2" stroke-linecap="round"/>' +
    '<path d="M105 80 Q113 71 121 80" fill="none" stroke="#33302a" stroke-width="3.2" stroke-linecap="round"/></g>' +
    '<path d="M96.5 87 Q100 84.6 103.5 87 Q100 91 96.5 87 Z" fill="#d98d76"/>' +
    '<path d="M100 90 Q95.5 95 90.5 91 M100 90 Q104.5 95 109.5 91" fill="none" stroke="#8a6f52" stroke-width="2" stroke-linecap="round"/>' +
    '<ellipse cx="73" cy="90" rx="6.5" ry="3.6" fill="#e8a58e" opacity="0.55"/>' +
    '<ellipse cx="127" cy="90" rx="6.5" ry="3.6" fill="#e8a58e" opacity="0.55"/>' +
    '<path d="M64 84 L46 81 M65 91 L48 92 M136 84 L154 81 M135 91 L152 92" stroke="#a08b6d" stroke-width="1.6" opacity="0.55" stroke-linecap="round"/>' +
    scarf + flower +
    '<path class="heart" d="M158 40 C 152 29, 138 36, 158 55 C 178 36, 164 29, 158 40 Z" fill="#c98a76"/>' +
    '<path class="heart h2" d="M40 30 C 35.5 21.5, 25 26.5, 40 41 C 55 26.5, 44.5 21.5, 40 30 Z" fill="#d9a05a"/>';
  }

  function sceneSVG(level) {
    var tier = Math.min(5, Math.max(1, level));
    var catScale = 0.62 + (tier - 1) * 0.03;
    var deco = "";
    if (tier >= 2) { // 花丛
      deco += '<g>' +
        '<circle cx="36" cy="262" r="7" fill="#e3a7b8"/><circle cx="52" cy="268" r="5.5" fill="#d9b06a"/><circle cx="24" cy="270" r="5" fill="#c99a8a"/>' +
        '<circle cx="352" cy="266" r="6.5" fill="#e3a7b8"/><circle cx="368" cy="260" r="5" fill="#c99a8a"/><circle cx="338" cy="272" r="5" fill="#d9b06a"/>' +
        '<path d="M36 268 v10 M352 272 v8" stroke="#4c6152" stroke-width="2.5" stroke-linecap="round"/></g>';
    }
    if (tier >= 3) { // 灯笼
      deco += '<g><line x1="316" y1="88" x2="316" y2="102" stroke="#8a6f52" stroke-width="2"/>' +
        '<rect x="304" y="102" width="24" height="30" rx="9" fill="#e8b34b" opacity="0.92"/>' +
        '<rect x="310" y="98" width="12" height="4" rx="2" fill="#a2533f"/><rect x="310" y="132" width="12" height="4" rx="2" fill="#a2533f"/>' +
        '<line x1="316" y1="136" x2="316" y2="146" stroke="#a2533f" stroke-width="2"/></g>';
    }
    if (tier >= 4) { // 蝴蝶
      deco += '<g class="flutter"><ellipse cx="66" cy="120" rx="7" ry="4.5" fill="#b48ec9" transform="rotate(-24 66 120)"/>' +
        '<ellipse cx="79" cy="120" rx="7" ry="4.5" fill="#cdb0dd" transform="rotate(24 79 120)"/>' +
        '<rect x="71" y="114" width="3" height="12" rx="1.5" fill="#5d4a6b"/></g>';
    }
    if (tier >= 5) { // 月亮和星星
      deco += '<g><path d="M352 26 a17 17 0 1 0 12 29 a13.5 13.5 0 1 1 -12 -29 Z" fill="#e8cf8f"/>' +
        '<path class="twinkle" d="M52 34 l2.2 5.4 5.4 2.2 -5.4 2.2 -2.2 5.4 -2.2 -5.4 -5.4 -2.2 5.4 -2.2 Z" fill="#d9b06a"/>' +
        '<path class="twinkle" style="animation-delay:0.9s" d="M96 18 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" fill="#d9b06a"/>' +
        '<path class="twinkle" style="animation-delay:1.7s" d="M300 44 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" fill="#e8cf8f"/></g>';
    }
    var rain = "";
    [58, 128, 205, 282, 348].forEach(function (x, i) {
      rain += '<line class="rain-line" style="animation-delay:' + (i * 0.33) + 's" x1="' + x + '" y1="18" x2="' + (x - 5) + '" y2="40" stroke="#7d9b6d" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>';
    });
    return '<svg class="scene-svg" id="sceneSvg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="雨亭小景：亭子里的小猫">' +
      '<defs>' +
      '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f2ecda"/><stop offset="55%" stop-color="#e7ead6"/><stop offset="100%" stop-color="#dfe5cf"/></linearGradient>' +
      '<radialGradient id="catBody" cx="50%" cy="32%" r="80%"><stop offset="0%" stop-color="#f8efe0"/><stop offset="60%" stop-color="#eeddc2"/><stop offset="100%" stop-color="#e3cfa9"/></radialGradient>' +
      '</defs>' +
      '<rect width="400" height="300" fill="url(#sky)"/>' +
      '<path d="M0 168 Q90 128 190 158 T400 148 V300 H0 Z" fill="#b9c4a4" opacity="0.55"/>' +
      '<path d="M0 196 Q120 168 230 190 T400 184 V300 H0 Z" fill="#9db088" opacity="0.6"/>' +
      rain +
      // 亭子：双层檐、柱子、栏杆
      '<path d="M196 30 L252 62 L240 62 L196 42 L152 62 L140 62 Z" fill="#2f4234"/>' +
      '<path d="M118 96 L200 52 L282 96 L264 96 L200 66 L136 96 Z" fill="#4c6152"/>' +
      '<rect x="140" y="96" width="9" height="128" rx="3" fill="#8a5a4a"/>' +
      '<rect x="251" y="96" width="9" height="128" rx="3" fill="#8a5a4a"/>' +
      '<rect x="132" y="196" width="136" height="7" rx="3" fill="#8a5a4a" opacity="0.75"/>' +
      '<rect x="132" y="216" width="136" height="6" rx="3" fill="#8a5a4a" opacity="0.55"/>' +
      '<ellipse cx="200" cy="252" rx="168" ry="34" fill="#cdd6b8"/>' +
      '<path d="M120 268 q40 10 80 2 M216 272 q44 6 78 -4" stroke="#aebba0" stroke-width="5" fill="none" stroke-linecap="round" opacity="0.7"/>' +
      deco +
      '<g transform="translate(134,124) scale(' + catScale.toFixed(2) + ')"><g class="cat-anim">' + catInner(level) + '</g></g>' +
      '</svg>' +
      '<span class="scene-caption">亭子里的小猫陪着你，慢慢来。</span>';
  }

  /* ----- 经验反馈：小猫开心 + 浮条 ----- */
  var toastTimer = null;
  function celebrate(delta, label) {
    if (delta !== 0) {
      var toast = document.getElementById("toast");
      toast.textContent = (delta > 0 ? "+" + delta : "−" + Math.abs(delta)) + " 经验 · " + label;
      toast.classList.add("show");
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { toast.classList.remove("show"); }, 2400);
    }
    if (delta > 0) {
      var cat = document.getElementById("sceneSvg");
      if (cat) {
        cat.classList.remove("happy");
        void cat.getBoundingClientRect();
        cat.classList.add("happy");
        window.setTimeout(function () { cat.classList.remove("happy"); }, 1700);
      }
    }
  }

  // 所有会改经验值的操作都走这里：先算旧总经验，改完存好、重渲染，再报差值
  function commit(mutator, label) {
    var before = computeXP(state).total;
    mutator();
    save();
    renderAll();
    celebrate(computeXP(state).total - before, label);
  }

  /* ---------------- 渲染：主画面 ---------------- */

  var TYPE_META = {
    numeric:   { name: "数字型", badge: "", desc: "能定量的目标：填目标值和当前值，自动算进度。比如 GPA、副业收入、存款。" },
    milestone: { name: "里程碑型", badge: "board-badge--milestone", desc: "没法用数字衡量的：自己写几个节点，到了一个点亮一个。比如友谊、人脉、申请进度。" },
    record:    { name: "记录型", badge: "board-badge--record", desc: "靠日常积累的：写一句话、放一张图，攒记录天数。比如穿搭、生活小事。" }
  };

  var ICONS = {
    numeric: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20v-6M11 20V5M17 20v-9M3 20h18"/></svg>',
    milestone: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.8 5.9 6.5.8-4.8 4.4 1.3 6.4L12 17l-5.8 3.1 1.3-6.4L2.7 9.3l6.5-.8z"/></svg>',
    record: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 1 6.5 18H19v3H6.5A1.5 1.5 0 0 1 5 19.5z"/></svg>',
    stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5.5-5.5 3.5 3.5L20 7"/><path d="M14.5 7H20v5.5"/></svg>'
  };

  function renderStatus() {
    var xp = computeXP(state);
    var lv = levelFor(xp.total);
    var pct = lv.span > 0 ? Math.round((lv.into / lv.span) * 100) : 0;
    document.getElementById("statusLevel").innerHTML =
      '<span class="sb-level-num">第 ' + lv.level + ' 级</span>' +
      '<span class="sb-level-title">' + esc(levelTitle(lv.level)) + '</span>';
    document.getElementById("statusXpText").innerHTML =
      '人生经验值 <strong>' + xp.total + '</strong>';
    document.getElementById("statusNext").textContent =
      xp.total === 0 ? "还没有经验，去完成今天的小目标吧" : "离第 " + (lv.level + 1) + " 级还差 " + lv.toNext + " 点";
    document.getElementById("statusXpFill").style.width = pct + "%";
  }

  function renderScene() {
    var lv = levelFor(computeXP(state).total);
    document.getElementById("sceneBox").innerHTML = sceneSVG(lv.level);
  }

  function renderDailyRow() {
    var wrap = document.getElementById("dailyRow");
    var today = todayKey();
    var done = !!state.dailyGoal.doneDates[today];
    var text = state.dailyGoal.text;
    if (dailyEditing) {
      wrap.innerHTML =
        '<span class="daily-label">今日小目标</span>' +
        '<div class="inline-row"><input type="text" id="daily-text" value="' + esc(text) + '" placeholder="比如：背 20 个单词 / 散步十分钟">' +
        '<button type="button" class="btn btn-small btn-primary" data-action="daily-save-text">存好</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-action="daily-edit-cancel">取消</button></div>' +
        '<span class="daily-hint">完成 +10 经验</span>';
      var di = document.getElementById("daily-text");
      if (di) { di.focus(); }
      return;
    }
    wrap.innerHTML =
      '<span class="daily-label">今日小目标</span>' +
      '<label class="daily-check' + (done ? " done" : "") + '">' +
      '<input type="checkbox" data-action-change="daily-toggle"' + (done ? " checked" : "") + (text ? "" : " disabled") + '>' +
      '<span class="dc-text' + (text ? "" : " empty") + '">' + (text ? esc(text) : "还没定今天的小目标") + '</span></label>' +
      '<button type="button" class="icon-btn" data-action="daily-edit">' + (text ? "改一下" : "写一个") + '</button>' +
      '<span class="daily-hint">' + (done ? "今天完成了，+10 已记上" : "勾上完成，+10 经验") + '</span>';
  }

  function tileStatusHtml(b) {
    if (b.type === "numeric") {
      var pct = numericPercent(b);
      return '<span class="tile-status">' + pct + '%</span>' +
        '<span class="tile-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="tile-sub">' + esc(b.current) + ' / ' + esc(b.target) + esc(b.unit || "") + '</span>';
    }
    if (b.type === "milestone") {
      var lit = b.items.filter(function (it) { return it.lit; }).length;
      var total = b.items.length;
      var pct2 = total ? Math.round((lit / total) * 100) : 0;
      var badge = "";
      if (total > 0 && lit === total) { badge = '<span class="tile-badge">✿ 全亮了</span>'; }
      else if (total > 0 && lit / total >= 0.5) { badge = '<span class="tile-badge">★ 过半</span>'; }
      return badge +
        '<span class="tile-status">点亮 ' + lit + ' / ' + total + '</span>' +
        '<span class="tile-bar"><i style="width:' + pct2 + '%"></i></span>' +
        '<span class="tile-sub">' + (total ? "里程碑" : "还没加节点") + '</span>';
    }
    var st = recordStats(b);
    var streak = recordStreak(b);
    var main = streak >= 2 ? "连续 " + streak + " 天" : (st.days > 0 ? "已记 " + st.days + " 天" : "还没开始");
    return '<span class="tile-status">' + main + '</span>' +
      '<span class="tile-sub">' + st.count + ' 条记录</span>';
  }

  function renderTiles() {
    var grid = document.getElementById("tilesGrid");
    var html = "";
    // 固定股票格子
    var totals = stockTotals(state.stocks);
    var stockStatus, stockSub;
    if (state.stocks.length) {
      var cls = totals.pl > 0 ? " gain" : (totals.pl < 0 ? " loss" : "");
      var arrow = totals.pl > 0 ? "▲ " : (totals.pl < 0 ? "▼ " : "");
      stockStatus = '<span class="tile-status' + cls + '">' + arrow + fmtSigned(totals.pl) + '</span>';
      stockSub = '<span class="tile-sub">总市值 ' + fmtMoney(totals.value) + '</span>';
    } else {
      stockStatus = '<span class="tile-status">还没加持仓</span>';
      stockSub = '<span class="tile-sub">点开记录股票</span>';
    }
    html += '<button type="button" class="tile tile--stock" data-action="open-stocks">' +
      '<span class="tile-icon">' + ICONS.stock + '</span>' +
      '<span class="tile-name">股票</span>' + stockStatus + stockSub + '</button>';
    // 人生板块格子
    html += state.boards.map(function (b) {
      return '<button type="button" class="tile tile--' + b.type + '" data-action="open-board" data-board="' + b.id + '">' +
        '<span class="tile-icon">' + ICONS[b.type] + '</span>' +
        '<span class="tile-name">' + esc(b.name) + '</span>' +
        tileStatusHtml(b) + '</button>';
    }).join("");
    html += '<button type="button" class="tile tile--new" data-action="new-board">' +
      '<span class="tile-plus">＋</span><span class="tile-name">新建板块</span></button>';
    if (!state.boards.length) {
      html += '<div class="empty-boards"><p class="empty-title">板块区还空着</p>' +
        '<p>从一个起头想法开始，或者自己新建一个。数字我不会替你填，你确认保存了才算数。</p>' +
        '<div class="starter-row">' +
        '<button type="button" class="starter-btn" data-action="starter" data-name="学业" data-type="numeric" data-goal="把 GPA 一点点往上推">学业 · 数字型</button>' +
        '<button type="button" class="starter-btn" data-action="starter" data-name="副业" data-type="numeric" data-goal="让副业收入慢慢盖住日常开销">副业 · 数字型</button>' +
        '<button type="button" class="starter-btn" data-action="starter" data-name="朋友" data-type="milestone" data-goal="认真经营身边的友谊">朋友 · 里程碑型</button>' +
        '<button type="button" class="starter-btn" data-action="starter" data-name="日常" data-type="record" data-goal="把日子过成值得回头看的样子">日常 · 记录型</button>' +
        '</div><p class="empty-note">这些只是起头想法，点开是新建表单，你改好、保存，才会真的建起来。</p></div>';
    }
    grid.innerHTML = html;
  }

  /* ---------------- 渲染：弹层 ---------------- */

  function openPanel(name) {
    activePanel = name;
    document.getElementById("overlay").hidden = false;
    renderSheet();
  }
  function closePanel() {
    activePanel = null;
    openBoardId = null;
    formState = { open: false, editingId: null, values: null };
    document.getElementById("overlay").hidden = true;
    document.getElementById("sheetBody").innerHTML = "";
  }

  function renderSheet() {
    if (!activePanel) { return; }
    if (activePanel === "board") { renderBoardPanel(); }
    else if (activePanel === "cottage") { renderCottagePanel(); }
    else if (activePanel === "weekly") { renderWeeklyPanel(); }
    else if (activePanel === "stocks") { renderStocksPanel(); }
    // 'form' 由 renderBoardForm 自己渲染，renderAll 不覆盖它，免得冲掉正在填的内容
  }

  function boardRecent(b) {
    var i, best = null;
    if (b.type === "numeric") {
      if (b.lastUpdate) {
        return "把数字更新到了 " + b.current + (b.unit || "") + "（" + fmtDate(b.lastUpdate) + "）";
      }
      return "还没更新过数字";
    }
    if (b.type === "milestone") {
      for (i = 0; i < b.items.length; i++) {
        if (b.items[i].litAt && (!best || b.items[i].litAt > best.litAt)) { best = b.items[i]; }
      }
      if (best) { return "点亮了「" + truncate(best.text, 26) + "」"; }
      if (b.items.length) { return "新加了节点「" + truncate(b.items[b.items.length - 1].text, 26) + "」"; }
      return "还没有节点";
    }
    if (b.entries.length) {
      var e = b.entries[b.entries.length - 1];
      return fmtDate(e.date) + " · " + (e.text ? truncate(e.text, 30) : "一张图");
    }
    return "还没有记录";
  }

  function boardProgressHtml(b) {
    if (b.type === "numeric") {
      var pct = numericPercent(b);
      return '<div class="progress-line"><span>当前 <strong>' + esc(b.current) + esc(b.unit) + '</strong> · 目标 <strong>' + esc(b.target) + esc(b.unit) + '</strong></span><strong>' + pct + '%</strong></div>' +
        '<div class="progress-bar"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="inline-row"><input type="number" step="any" id="num-input-' + b.id + '" placeholder="填新的当前值" aria-label="新的当前值">' +
        '<button type="button" class="btn btn-small" data-action="num-update" data-board="' + b.id + '">更新</button></div>' +
        '<p class="more-note">数字往前走一次 +5 经验，调回去会扣回。</p>';
    }
    if (b.type === "milestone") {
      var lit = b.items.filter(function (it) { return it.lit; }).length;
      var pct2 = b.items.length ? Math.round((lit / b.items.length) * 100) : 0;
      var items = b.items.map(function (it) {
        return '<li class="ms-item' + (it.lit ? " lit" : "") + '">' +
          '<button type="button" class="ms-toggle" data-action="ms-toggle" data-board="' + b.id + '" data-item="' + it.id + '" aria-pressed="' + it.lit + '">' +
          '<span class="dot" aria-hidden="true"></span><span>' + esc(it.text) + '</span></button>' +
          '<button type="button" class="ms-del" data-action="ms-delete" data-board="' + b.id + '" data-item="' + it.id + '" aria-label="删除这个节点">×</button></li>';
      }).join("");
      return '<div class="progress-line"><span>点亮了 <strong>' + lit + ' / ' + b.items.length + '</strong> 个节点</span><strong>' + pct2 + '%</strong></div>' +
        '<div class="progress-bar"><div class="progress-fill progress-fill--milestone" style="width:' + pct2 + '%"></div></div>' +
        (b.items.length ? '<ul class="ms-list">' + items + '</ul>' : '<p class="more-note">还没有节点，在下面写第一个吧。点亮一个 +15 经验。</p>') +
        '<div class="inline-row"><input type="text" id="ms-input-' + b.id + '" placeholder="加一个新节点，比如：和老朋友深聊一次" aria-label="新节点">' +
        '<button type="button" class="btn btn-small" data-action="ms-add" data-board="' + b.id + '">添加</button></div>';
    }
    // record
    var st = recordStats(b);
    var streak = recordStreak(b);
    var entries = b.entries.slice().reverse().map(function (e) {
      return '<li class="entry-item"><button type="button" class="entry-del" data-action="rec-delete" data-board="' + b.id + '" data-entry="' + e.id + '" aria-label="删除这条记录">×</button>' +
        '<p class="entry-meta"><span>' + fmtDate(e.date) + '</span></p>' +
        (e.text ? '<p class="entry-text">' + esc(e.text) + '</p>' : '') +
        (validImg(e.img) ? '<img class="entry-img" src="' + esc(e.img) + '" alt="记录图片" loading="lazy">' : '') +
        '</li>';
    }).join("");
    return '<div class="progress-line"><span>已记录 <strong>' + st.days + '</strong> 天 · 共 <strong>' + st.count + '</strong> 条' +
      (streak >= 2 ? ' · 连续 <strong>' + streak + '</strong> 天' : '') + '</span><span>每条 +5 经验</span></div>' +
      (b.entries.length ? '<ul class="entry-list">' + entries + '</ul>' : '<p class="more-note">还没有记录，写下第一条吧。</p>') +
      '<label class="field"><span>新记录</span><textarea id="rec-text-' + b.id + '" rows="2" placeholder="今天发生了什么，写一句就好"></textarea></label>' +
      '<div class="inline-row"><input type="url" id="rec-url-' + b.id + '" placeholder="图片链接（可不填）" aria-label="图片链接">' +
      '<input type="file" id="rec-file-' + b.id + '" accept="image/*" aria-label="选一张本地图片" style="max-width:9.5rem"></div>' +
      '<p class="more-note" id="rec-file-note-' + b.id + '">也可以从相册选一张图，二选一就行。</p>' +
      '<button type="button" class="btn btn-small" data-action="rec-add" data-board="' + b.id + '">添加记录</button>';
  }

  function renderBoardPanel() {
    var body = document.getElementById("sheetBody");
    var b = openBoardId ? findBoard(openBoardId) : null;
    if (!b) { closePanel(); return; }
    var meta = TYPE_META[b.type];
    body.innerHTML =
      '<div class="board-top"><h3 class="sheet-title">' + esc(b.name) + '</h3>' +
      '<span class="board-badge ' + meta.badge + '">' + meta.name + '</span>' +
      '<span class="board-actions">' +
      '<button type="button" class="icon-btn" data-action="board-edit" data-board="' + b.id + '">编辑</button>' +
      '<button type="button" class="icon-btn danger" data-action="board-delete" data-board="' + b.id + '">删除</button>' +
      '</span></div>' +
      '<p class="board-goal">' + (b.goal ? esc(b.goal) : "还没写下目标，点编辑补上吧") + '</p>' +
      '<div class="detail-block">' + boardProgressHtml(b) + '</div>' +
      '<p class="board-recent">' + esc(boardRecent(b)) + '</p>';
  }

  function renderBoardForm() {
    var body = document.getElementById("sheetBody");
    var v = formState.values || { name: "", type: "numeric", goal: "", target: "", current: "", unit: "" };
    var editing = !!formState.editingId;
    var typeHtml;
    if (editing) {
      typeHtml = '<p class="type-fixed">记法：<strong>' + TYPE_META[v.type].name + '</strong>（建的时候定的，之后不能改。想换记法，可以删掉这个板块重新建。）</p>';
    } else {
      typeHtml = '<div class="type-choices">' + Object.keys(TYPE_META).map(function (k) {
        var m = TYPE_META[k];
        return '<label class="type-choice"><input type="radio" name="board-type" value="' + k + '"' + (v.type === k ? " checked" : "") + '>' +
          '<span class="tc-box"><span class="tc-name">' + m.name + '</span><span class="tc-desc">' + m.desc + '</span></span></label>';
      }).join("") + '</div>';
    }
    var numericHtml =
      '<div id="numericFields" style="' + (v.type === "numeric" ? "" : "display:none") + '">' +
      '<div class="form-3col">' +
      '<label class="field"><span>目标值</span><input type="number" step="any" id="bf-target" value="' + esc(v.target) + '" placeholder="比如 3.7"></label>' +
      (editing
        ? '<label class="field"><span>当前值</span><input type="text" value="' + esc(v.current) + '" disabled><span style="font-weight:400;letter-spacing:0">在板块里更新，会影响经验值</span></label>'
        : '<label class="field"><span>当前值（现在的起点）</span><input type="number" step="any" id="bf-current" value="' + esc(v.current) + '" placeholder="比如 3.2"></label>') +
      '<label class="field"><span>单位（可不填）</span><input type="text" id="bf-unit" value="' + esc(v.unit) + '" placeholder="比如 分 / 元 / 本"></label>' +
      '</div></div>';
    body.innerHTML =
      '<form class="board-form" id="boardForm">' +
      '<h3>' + (editing ? "编辑板块" : "新建板块") + '</h3>' +
      '<label class="field"><span>板块名字</span><input type="text" id="bf-name" value="' + esc(v.name) + '" placeholder="比如 学业 / 财富 / 人际 / 穿搭"></label>' +
      typeHtml +
      '<label class="field"><span>我的目标</span><input type="text" id="bf-goal" value="' + esc(v.goal) + '" placeholder="用一句话写下这个板块想去的地方"></label>' +
      numericHtml +
      '<div class="form-actions"><button type="submit" class="btn btn-primary">' + (editing ? "保存修改" : "建起来") + '</button>' +
      '<button type="button" class="btn btn-ghost" data-action="form-cancel">取消</button></div>' +
      '</form>';
    var nameInput = document.getElementById("bf-name");
    if (nameInput) { nameInput.focus(); }
  }

  function openBoardForm(values, editingId) {
    formState = { open: true, editingId: editingId || null, values: values };
    openPanel("form");
    renderBoardForm();
  }
  function cancelBoardForm() {
    var backTo = formState.editingId;
    formState = { open: false, editingId: null, values: null };
    if (backTo && findBoard(backTo)) {
      openBoardId = backTo;
      openPanel("board");
    } else {
      closePanel();
    }
  }

  function renderCottagePanel() {
    var body = document.getElementById("sheetBody");
    body.innerHTML =
      '<h3 class="sheet-title">治愈小屋</h3>' +
      '<p class="sheet-sub">目标放远一点，日子过近一点。这里是每天回来坐一坐的地方。</p>' +
      '<div class="sheet-section"><h4>三层目标</h4><p class="card-hint">不用一次想清楚，写下来，慢慢靠近。</p><div id="goalsWrap"></div></div>' +
      '<div class="sheet-section"><h4>安慰话</h4><p class="card-hint">把想听的话先存给自己，累的时候随机翻一句出来。</p><div id="comfortWrap"></div></div>' +
      '<div class="sheet-section"><h4>每日留话</h4><p class="card-hint">每天给自己留一句话。留了，经验值 +5。</p><div id="notesWrap"></div></div>' +
      '<p class="sheet-fine">这个页面没有账号、没有服务器、没有任何追踪。你写下的一切都保存在当前浏览器的本地存储（localStorage）里，换设备或清掉浏览器数据就找不回来了，重要的日子记得另外记一份。旧的品牌文章在 <a href="notes.html">品牌笔记</a> 里。</p>';
    renderGoals();
    renderComfort();
    renderNotes();
  }

  function renderGoals() {
    var wrap = document.getElementById("goalsWrap");
    if (!wrap) { return; }
    var rows = [
      { key: "near", label: "近期目标" },
      { key: "mid", label: "中期目标" },
      { key: "far", label: "终极目标" }
    ];
    wrap.innerHTML = rows.map(function (r) {
      var val = state.goals[r.key];
      var html = '<div class="goal-row"><span class="goal-label">' + r.label + '</span>' +
        '<span class="goal-text' + (val ? "" : " empty") + '">' + (val ? esc(val) : "还没写，点编辑写下吧") + '</span>' +
        '<button type="button" class="icon-btn" data-action="goal-edit" data-key="' + r.key + '">编辑</button></div>';
      if (goalEditing === r.key) {
        html += '<div class="goal-edit"><input type="text" id="goal-input-' + r.key + '" value="' + esc(val) + '" placeholder="写下这个目标">' +
          '<button type="button" class="btn btn-small btn-primary" data-action="goal-save" data-key="' + r.key + '">保存</button>' +
          '<button type="button" class="btn btn-small btn-ghost" data-action="goal-cancel">取消</button></div>';
      }
      return html;
    }).join("");
  }

  function renderComfort() {
    var wrap = document.getElementById("comfortWrap");
    if (!wrap) { return; }
    var has = state.comfort.length > 0;
    var line = has ? state.comfort[comfortIdx % state.comfort.length] : "";
    var list = state.comfort.map(function (c, i) {
      return '<li><span>' + esc(c) + '</span><button type="button" class="ms-del" data-action="comfort-delete" data-idx="' + i + '" aria-label="删掉这句">×</button></li>';
    }).join("");
    wrap.innerHTML =
      '<p class="comfort-line' + (has ? "" : " empty") + '">' + (has ? esc(line) : "还没有存过安慰话。在下面写一句给自己吧，下次累的时候翻出来看。") + '</p>' +
      (state.comfort.length > 1 ? '<button type="button" class="btn btn-small" data-action="comfort-next">换一句</button>' : '') +
      '<div class="inline-row" style="margin-top:0.9rem"><input type="text" id="comfort-input" placeholder="写一句想听的话，存给自己">' +
      '<button type="button" class="btn btn-small" data-action="comfort-add">存下来</button></div>' +
      (has ? '<ul class="comfort-list">' + list + '</ul>' : '');
  }

  function renderNotes() {
    var wrap = document.getElementById("notesWrap");
    if (!wrap) { return; }
    var today = todayKey();
    var todays = null;
    state.notes.forEach(function (n) { if (n.date === today) { todays = n; } });
    var list = state.notes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (n) {
      return '<li class="note-item"><button type="button" class="entry-del" data-action="note-delete" data-date="' + n.date + '" aria-label="删掉这天的留话">×</button>' +
        '<p class="entry-meta"><span>' + fmtDate(n.date) + (n.date === today ? " · 今天" : "") + '</span></p>' +
        '<p class="entry-text">' + esc(n.text) + '</p></li>';
    }).join("");
    wrap.innerHTML =
      '<label class="field"><span>今天（' + fmtDate(today) + '）</span>' +
      '<textarea id="note-text" rows="2" placeholder="今天想对自己说的一句话">' + esc(todays ? todays.text : "") + '</textarea></label>' +
      '<button type="button" class="btn btn-small" data-action="note-save">' + (todays ? "更新今天的留话" : "留下今天这句") + '</button>' +
      (state.notes.length ? '<ul class="note-list">' + list + '</ul>' : '<p class="more-note" style="margin-top:0.7rem">还没有留话，今天写下第一句，+5 经验。</p>');
  }

  function renderWeeklyPanel() {
    var body = document.getElementById("sheetBody");
    var wk = weeklySummary(state);
    var c = wk.counts;
    var lines = [];
    if (c.dailyGoal) { lines.push("<li>完成今日小目标 <strong>" + c.dailyGoal + "</strong> 次</li>"); }
    if (c.milestone) { lines.push("<li>点亮里程碑 <strong>" + c.milestone + "</strong> 个</li>"); }
    if (c.record) { lines.push("<li>写下记录 <strong>" + c.record + "</strong> 条</li>"); }
    if (c.note) { lines.push("<li>每日留话 <strong>" + c.note + "</strong> 句</li>"); }
    if (c.stock) { lines.push("<li>新增持仓 <strong>" + c.stock + "</strong> 只</li>"); }
    if (c.numericBoards) { lines.push("<li>有 <strong>" + c.numericBoards + "</strong> 个数字型板块往前走了（按板块步数估算）</li>"); }
    body.innerHTML =
      '<h3 class="sheet-title">本周小结</h3>' +
      '<p class="sheet-sub">' + fmtDate(wk.start) + " 到 " + fmtDate(wk.end) + "，这一周的你。</p>" +
      '<p class="week-total">+' + wk.total + ' <small>经验值</small></p>' +
      (lines.length ? '<ul class="week-lines">' + lines.join("") + '</ul>'
        : '<p class="sheet-sub">这周还没有留下动作。去完成今天的小目标，就是一个开始。</p>') +
      (wk.best ? '<p class="sheet-sub" style="margin-top:0.9rem">动得最多的板块是 <strong>' + esc(wk.best.name) + '</strong>，这周在它上面动了 ' + wk.best.acts + ' 次。</p>' : '') +
      '<p class="xp-rules">经验规则（写死在框架里，谁来都一样）：完成今日小目标 +10 · 点亮一个里程碑 +15 · 新增一条记录 +5 · 数字型进度前进一次 +5 · 每日留话 +5 · 新增一只持仓 +5。' +
      '等级从第 1 级开始，升到下一级需要的经验逐级变多：50、100、150、200……经验只来自你真实做过的事，取消点亮、删掉记录、把数字调回去、删掉持仓，都会把对应的经验扣回来。</p>';
  }

  function renderStocksPanel() {
    var body = document.getElementById("sheetBody");
    var totals = stockTotals(state.stocks);
    var plCls = totals.pl > 0 ? "gain" : (totals.pl < 0 ? "loss" : "");
    var plArrow = totals.pl > 0 ? "▲ " : (totals.pl < 0 ? "▼ " : "");
    var rows = state.stocks.map(function (s) {
      var pl = (Number(s.price) - Number(s.cost)) * (Number(s.shares) || 0);
      var cls = pl > 0 ? "gain" : (pl < 0 ? "loss" : "");
      var arrow = pl > 0 ? "▲ " : (pl < 0 ? "▼ " : "");
      return '<div class="stock-row">' +
        '<div class="stock-row-head"><span class="stock-symbol">' + esc(s.symbol) + '</span>' +
        '<span class="stock-meta">市值 ' + fmtMoney(s.shares * s.price) + '</span>' +
        '<span class="stock-pl ' + cls + '">' + arrow + fmtSigned(pl) + '</span>' +
        '<button type="button" class="ms-del" data-action="stock-delete" data-stock="' + s.id + '" aria-label="删除这只持仓">×</button></div>' +
        '<div class="stock-fields">' +
        '<label>股数<input type="number" step="any" id="stk-shares-' + s.id + '" value="' + esc(s.shares) + '"></label>' +
        '<label>成本价 $<input type="number" step="any" id="stk-cost-' + s.id + '" value="' + esc(s.cost) + '"></label>' +
        '<label>现价 $<input type="number" step="any" id="stk-price-' + s.id + '" value="' + esc(s.price) + '"></label>' +
        '<span><button type="button" class="btn btn-small" data-action="stock-save" data-stock="' + s.id + '">保存</button></span>' +
        '</div></div>';
    }).join("");
    body.innerHTML =
      '<h3 class="sheet-title">我的股票</h3>' +
      '<p class="sheet-sub">持仓记在这里，市值和盈亏自动算。价格先手填，想试的话可以点刷新价格，从公开源拉一次美股现价，拉不到就还是用你填的。</p>' +
      '<div class="stock-summary"><span>总市值 <strong>' + fmtMoney(totals.value) + '</strong></span>' +
      '<span>总成本 <strong>' + fmtMoney(totals.cost) + '</strong></span>' +
      '<span>总盈亏 <strong class="' + plCls + '">' + plArrow + fmtSigned(totals.pl) + '</strong></span>' +
      (state.stocks.length ? '<button type="button" class="btn btn-small" data-action="stock-refresh">刷新价格</button>' : '') +
      '</div>' +
      (state.stocks.length ? '<div class="stock-list">' + rows + '</div>'
        : '<p class="sheet-sub">还没有持仓。在下面加第一只吧，代码、股数、成本价、现价都你自己填。</p>') +
      '<div class="stock-add-form">' +
      '<div class="stock-add-grid">' +
      '<label>代码<input type="text" id="stk-new-symbol" placeholder="比如 AAPL" style="text-transform:uppercase"></label>' +
      '<label>股数<input type="number" step="any" id="stk-new-shares" placeholder="股数"></label>' +
      '<label>成本价 $<input type="number" step="any" id="stk-new-cost" placeholder="成本价"></label>' +
      '<label>现价 $<input type="number" step="any" id="stk-new-price" placeholder="现价"></label>' +
      '<span><button type="button" class="btn btn-primary btn-small" data-action="stock-add">加持仓</button></span>' +
      '</div>' +
      (stockMsg ? '<p class="stock-msg">' + esc(stockMsg) + '</p>' : '') +
      '<p class="xp-rules">经验说明：新增一只持仓按加一条记录算，+5 经验；改价格、改股数不加经验；删掉一只持仓会扣回那 5 分。</p>' +
      '</div>';
  }

  function renderAll() {
    renderStatus();
    renderScene();
    renderDailyRow();
    renderTiles();
    renderSheet();
  }

  /* ---------------- 操作 ---------------- */

  function saveBoardForm() {
    var name = document.getElementById("bf-name").value.trim();
    if (!name) { window.alert("先给板块起个名字吧。"); return; }
    var goal = document.getElementById("bf-goal").value.trim();
    var editingId = formState.editingId;
    var type;
    if (editingId) {
      var existing = findBoard(editingId);
      if (!existing) { closePanel(); return; }
      type = existing.type;
    } else {
      var checked = document.querySelector('input[name="board-type"]:checked');
      type = checked ? checked.value : "numeric";
    }
    var target = "", unit = "", current = "";
    if (type === "numeric") {
      target = parseFloat(document.getElementById("bf-target").value);
      if (isNaN(target)) { window.alert("数字型要填一个目标值，比如 3.7 或者 10000。"); return; }
      unit = document.getElementById("bf-unit").value.trim();
      if (!editingId) {
        current = parseFloat(document.getElementById("bf-current").value);
        if (isNaN(current)) { current = 0; }
      }
    }
    if (editingId) {
      commit(function () {
        var b = findBoard(editingId);
        b.name = name; b.goal = goal;
        if (b.type === "numeric") { b.target = target; b.unit = unit; }
      }, "板块改好了");
      formState = { open: false, editingId: null, values: null };
      openBoardId = editingId;
      openPanel("board");
    } else {
      var nb = {
        id: uid(), name: name, type: type, goal: goal, createdAt: Date.now(),
        target: type === "numeric" ? target : 0,
        current: type === "numeric" ? current : 0,
        unit: type === "numeric" ? unit : "",
        xpSteps: 0, lastUpdate: null, items: [], entries: []
      };
      commit(function () { state.boards.push(nb); }, "新板块建好了");
      formState = { open: false, editingId: null, values: null };
      openBoardId = nb.id;
      openPanel("board");
    }
  }

  // 试着从 Stooq 免费 CSV 接口拉美股现价。拉不到就安静地保留手填价，不报错。
  function refreshStockPrices() {
    if (!state.stocks.length || typeof fetch !== "function") { return; }
    stockMsg = "正在拉新价格……";
    renderStocksPanel();
    var symbols = state.stocks.map(function (s) { return s.symbol.toLowerCase() + ".us"; }).join(",");
    var url = "https://stooq.com/q/l/?s=" + encodeURIComponent(symbols) + "&f=sd2t2ohlcv&h&e=csv";
    fetch(url).then(function (res) { return res.text(); }).then(function (text) {
      var lines = String(text || "").trim().split(/\r?\n/);
      var prices = {};
      for (var i = 1; i < lines.length; i++) {
        var cols = lines[i].split(",");
        if (cols.length >= 7) {
          var close = parseFloat(cols[6]);
          if (!isNaN(close)) { prices[cols[0].trim().toUpperCase()] = close; }
        }
      }
      var updated = 0;
      state.stocks.forEach(function (s) {
        var p = prices[s.symbol.toUpperCase()];
        if (typeof p === "number" && p > 0) { s.price = p; updated += 1; }
      });
      stockMsg = updated > 0
        ? "价格刷新好了，" + updated + " 只用上了新价格。"
        : "这次没拉到新价格，先用你手填的价。";
      save();
      renderAll();
    }).catch(function () {
      stockMsg = "这次没拉到新价格，先用你手填的价。";
      renderStocksPanel();
    });
  }

  document.addEventListener("submit", function (ev) {
    if (ev.target && ev.target.id === "boardForm") {
      ev.preventDefault();
      saveBoardForm();
    }
  });

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t.name === "board-type") {
      var nf = document.getElementById("numericFields");
      if (nf) { nf.style.display = t.value === "numeric" ? "" : "none"; }
      return;
    }
    if (t.getAttribute && t.getAttribute("data-action-change") === "daily-toggle") {
      var today = todayKey();
      commit(function () {
        if (t.checked) { state.dailyGoal.doneDates[today] = true; }
        else { delete state.dailyGoal.doneDates[today]; }
      }, t.checked ? "今日小目标完成了" : "取消了今日小目标");
      return;
    }
    if (t.type === "file" && /^rec-file-/.test(t.id)) {
      var boardId = t.id.replace("rec-file-", "");
      var file = t.files && t.files[0];
      if (!file) { return; }
      if (file.size > 2.5 * 1024 * 1024) {
        window.alert("这张图有点大（超过 2.5MB），本地存不下。换一张小一点的，或者用图片链接。");
        t.value = "";
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        pendingImages[boardId] = String(reader.result);
        var note = document.getElementById("rec-file-note-" + boardId);
        if (note) { note.textContent = "图选好了，点「添加记录」就会存进来。"; }
      };
      reader.readAsDataURL(file);
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && activePanel) { closePanel(); }
  });

  document.getElementById("overlay").addEventListener("click", function (ev) {
    if (ev.target === this) { closePanel(); }
  });

  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!btn) { return; }
    var action = btn.getAttribute("data-action");
    var boardId = btn.getAttribute("data-board");
    var board = boardId ? findBoard(boardId) : null;
    var today = todayKey();

    switch (action) {
      case "new-board":
        openBoardForm({ name: "", type: "numeric", goal: "", target: "", current: "", unit: "" }, null);
        break;

      case "starter":
        openBoardForm({
          name: btn.getAttribute("data-name") || "",
          type: btn.getAttribute("data-type") || "numeric",
          goal: btn.getAttribute("data-goal") || "",
          target: "", current: "", unit: ""
        }, null);
        break;

      case "open-board":
        if (board) { openBoardId = board.id; openPanel("board"); }
        break;

      case "open-cottage":
        openPanel("cottage");
        break;

      case "open-weekly":
        openPanel("weekly");
        break;

      case "open-stocks":
        stockMsg = "";
        openPanel("stocks");
        break;

      case "close-panel":
        closePanel();
        break;

      case "form-cancel":
        cancelBoardForm();
        break;

      case "board-edit":
        if (board) {
          openBoardForm({
            name: board.name, type: board.type, goal: board.goal,
            target: board.type === "numeric" ? board.target : "",
            current: board.type === "numeric" ? board.current : "",
            unit: board.type === "numeric" ? board.unit : ""
          }, board.id);
        }
        break;

      case "board-delete":
        if (board) {
          var contrib = boardXpContribution(board);
          var msg = "确定要删掉板块「" + board.name + "」吗？里面的内容会一起删掉，没法恢复。" +
            (contrib > 0 ? "它带来的 " + contrib + " 点经验也会一起扣回。" : "");
          if (window.confirm(msg)) {
            commit(function () {
              state.boards = state.boards.filter(function (b) { return b.id !== board.id; });
            }, "删掉了一个板块");
            closePanel();
          }
        }
        break;

      case "num-update":
        if (board) {
          var input = document.getElementById("num-input-" + board.id);
          var val = parseFloat(input.value);
          if (isNaN(val)) { window.alert("先填一个数字吧。"); return; }
          if (val === board.current) { window.alert("和现在的数字一样，没有变化。"); return; }
          var goingUp = val > board.current;
          commit(function () {
            applyNumericUpdate(board, val);
            board.lastUpdate = today;
          }, goingUp ? "数字往前走了一步" : "数字调回去了");
        }
        break;

      case "ms-add":
        if (board) {
          var msInput = document.getElementById("ms-input-" + board.id);
          var msText = msInput.value.trim();
          if (!msText) { window.alert("先写下这个节点是什么吧。"); return; }
          commit(function () {
            board.items.push({ id: uid(), text: msText, lit: false, addedAt: Date.now(), litAt: null });
          }, "加了一个新节点");
        }
        break;

      case "ms-toggle":
        if (board) {
          var itemId = btn.getAttribute("data-item");
          var item = null;
          board.items.forEach(function (it) { if (it.id === itemId) { item = it; } });
          if (item) {
            var willLight = !item.lit;
            commit(function () {
              item.lit = willLight;
              item.litAt = willLight ? Date.now() : null;
            }, willLight ? "点亮了一个里程碑" : "取消点亮了一个里程碑");
          }
        }
        break;

      case "ms-delete":
        if (board) {
          var delId = btn.getAttribute("data-item");
          var delItem = null;
          board.items.forEach(function (it) { if (it.id === delId) { delItem = it; } });
          if (delItem) {
            commit(function () {
              board.items = board.items.filter(function (it) { return it.id !== delId; });
            }, delItem.lit ? "删掉了一个已点亮的里程碑" : "删掉了一个节点");
          }
        }
        break;

      case "rec-add":
        if (board) {
          var recText = document.getElementById("rec-text-" + board.id).value.trim();
          var recUrl = document.getElementById("rec-url-" + board.id).value.trim();
          var img = pendingImages[board.id] || "";
          if (recUrl) {
            if (!validImg(recUrl)) { window.alert("图片链接要以 http 开头才行，或者用下面的选图。"); return; }
            img = recUrl;
          }
          if (!recText && !img) { window.alert("写一句话，或者放一张图，记录点什么吧。"); return; }
          delete pendingImages[board.id];
          commit(function () {
            board.entries.push({ id: uid(), date: today, text: recText, img: img });
          }, "记下了一条新记录");
        }
        break;

      case "rec-delete":
        if (board) {
          var entryId = btn.getAttribute("data-entry");
          commit(function () {
            board.entries = board.entries.filter(function (e) { return e.id !== entryId; });
          }, "删掉了一条记录");
        }
        break;

      case "goal-edit":
        goalEditing = btn.getAttribute("data-key");
        renderGoals();
        var gi = document.getElementById("goal-input-" + goalEditing);
        if (gi) { gi.focus(); }
        break;

      case "goal-save": {
        var key = btn.getAttribute("data-key");
        var gInput = document.getElementById("goal-input-" + key);
        var gVal = gInput ? gInput.value.trim() : "";
        goalEditing = null;
        commit(function () { state.goals[key] = gVal; }, "目标存好了");
        break;
      }

      case "goal-cancel":
        goalEditing = null;
        renderGoals();
        break;

      case "daily-edit":
        dailyEditing = true;
        renderDailyRow();
        break;

      case "daily-edit-cancel":
        dailyEditing = false;
        renderDailyRow();
        break;

      case "daily-save-text": {
        var dInput = document.getElementById("daily-text");
        var dVal = dInput ? dInput.value.trim() : "";
        dailyEditing = false;
        commit(function () { state.dailyGoal.text = dVal; }, "今日小目标存好了");
        break;
      }

      case "comfort-next":
        if (state.comfort.length > 1) {
          comfortIdx = (comfortIdx + 1) % state.comfort.length;
          renderComfort();
        }
        break;

      case "comfort-add": {
        var cInput = document.getElementById("comfort-input");
        var cVal = cInput ? cInput.value.trim() : "";
        if (!cVal) { window.alert("先写一句话吧。"); return; }
        commit(function () {
          state.comfort.push(cVal);
          comfortIdx = state.comfort.length - 1;
        }, "存好了一句安慰话");
        break;
      }

      case "comfort-delete": {
        var idx = Number(btn.getAttribute("data-idx"));
        commit(function () {
          state.comfort.splice(idx, 1);
          if (comfortIdx >= state.comfort.length) { comfortIdx = 0; }
        }, "删掉了一句安慰话");
        break;
      }

      case "note-save": {
        var nInput = document.getElementById("note-text");
        var nVal = nInput ? nInput.value.trim() : "";
        if (!nVal) { window.alert("先写一句话吧。"); return; }
        var exists = state.notes.some(function (n) { return n.date === today; });
        commit(function () {
          if (exists) {
            state.notes.forEach(function (n) { if (n.date === today) { n.text = nVal; } });
          } else {
            state.notes.push({ date: today, text: nVal });
          }
        }, exists ? "今天的留话更新好了" : "今天的留话记下了");
        break;
      }

      case "note-delete": {
        var nDate = btn.getAttribute("data-date");
        commit(function () {
          state.notes = state.notes.filter(function (n) { return n.date !== nDate; });
        }, "删掉了一天的留话");
        break;
      }

      case "stock-add": {
        var sym = document.getElementById("stk-new-symbol").value.trim().toUpperCase();
        var shares = parseFloat(document.getElementById("stk-new-shares").value);
        var cost = parseFloat(document.getElementById("stk-new-cost").value);
        var price = parseFloat(document.getElementById("stk-new-price").value);
        if (!sym) { window.alert("先填股票代码吧，比如 AAPL。"); return; }
        if (isNaN(shares) || shares <= 0) { window.alert("股数要填一个大于 0 的数字。"); return; }
        if (isNaN(cost)) { cost = 0; }
        if (isNaN(price)) { price = cost; }
        stockMsg = "";
        commit(function () {
          state.stocks.push({ id: uid(), symbol: sym, shares: shares, cost: cost, price: price, createdAt: Date.now() });
        }, "添了一只持仓");
        break;
      }

      case "stock-save": {
        var st = findStock(btn.getAttribute("data-stock"));
        if (st) {
          var sh = parseFloat(document.getElementById("stk-shares-" + st.id).value);
          var co = parseFloat(document.getElementById("stk-cost-" + st.id).value);
          var pr = parseFloat(document.getElementById("stk-price-" + st.id).value);
          commit(function () {
            if (!isNaN(sh) && sh > 0) { st.shares = sh; }
            if (!isNaN(co)) { st.cost = co; }
            if (!isNaN(pr)) { st.price = pr; }
          }, "持仓改好了");
        }
        break;
      }

      case "stock-delete": {
        var delStock = findStock(btn.getAttribute("data-stock"));
        if (delStock) {
          if (window.confirm("删掉持仓「" + delStock.symbol + "」吗？它带来的 5 点经验会一起扣回。")) {
            commit(function () {
              state.stocks = state.stocks.filter(function (x) { return x.id !== delStock.id; });
            }, "删掉了一只持仓");
          }
        }
        break;
      }

      case "stock-refresh":
        refreshStockPrices();
        break;
    }
  });

  renderAll();
})();
