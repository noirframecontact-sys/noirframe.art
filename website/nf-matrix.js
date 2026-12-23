(function (global) {
  var MENU_DISHES = [
    "春卷", "炸馄饨", "锅贴", "蒸饺", "小笼包",
    "酸辣汤", "馄饨汤", "玉米汤", "蛋花汤",
    "扬州炒饭", "鸡肉炒饭", "牛肉炒面", "海鲜炒面",
    "宫保鸡丁", "咕咾肉", "左宗棠鸡", "芝麻鸡", "柠檬鸡",
    "麻婆豆腐", "鱼香茄子", "青椒牛肉", "木须肉",
    "糖醋排骨", "京酱肉丝", "宫保虾仁", "西兰花炒虾",
    "米饭", "炒面", "河粉", "馒头",
    "可乐", "茉莉花茶", "青岛啤酒", "幸运饼"
  ];

  var MENU_CHARS = uniqueChars(
    MENU_DISHES.join("") +
    "菜单外卖快餐套餐加辣甜酸咸鲜香脆嫩滑鸡鸭鱼虾蟹牛猪肉豆腐青菜蘑菇白菜萝卜洋葱土豆玉米豌豆米面粉饺汤茶酒水油盐糖醋葱蒜姜"
  );

  var DISH_NUMBERS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
  var TITLE = "NOIR FRAME";
  var TITLE_LETTERS = ["N", "O", "I", "R", "F", "R", "A", "M", "E"];

  var FALL_SPEED = 84;
  var TRAIL_LENGTH = 18;
  var MUTATE_MS = 160;
  var FADE_AT = 20;
  var FADE_DUR = 2.2;
  var ASSEMBLE_AT = FADE_AT + FADE_DUR;
  var ASSEMBLE_DUR = 3.2;
  var CHAOS_DUR = ASSEMBLE_DUR - 1;
  var TV_OFF_AT = 28.6;
  var TV_OFF_DUR = 1.4;
  var SEQUENCE_END = 30;

  var root = null;
  var canvas = null;
  var ctx = null;
  var snapshot = document.createElement("canvas");
  var snapCtx = snapshot.getContext("2d");
  var columns = [];
  var titleDrops = [];
  var particles = [];
  var fontSize = 18;
  var width = 0;
  var height = 0;
  var dpr = 1;
  var lastTs = 0;
  var startedAt = 0;
  var phase = "rain";
  var assembled = false;
  var tvCaptured = false;
  var running = false;
  var rafId = 0;
  var onComplete = null;
  var soundtrack = new Audio("audio/matrix/Concrete%20Morning.mp3");
  soundtrack.preload = "auto";
  soundtrack.loop = false;
  soundtrack.volume = 0.25;

  function uniqueChars(text) {
    var seen = {};
    var out = [];
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (!seen[ch]) {
        seen[ch] = true;
        out.push(ch);
      }
    }
    return out;
  }

  function pickGlyph() {
    if (Math.random() < 0.08) {
      return DISH_NUMBERS[(Math.random() * DISH_NUMBERS.length) | 0];
    }
    return MENU_CHARS[(Math.random() * MENU_CHARS.length) | 0];
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function makeColumn(index, startHigh) {
    return {
      x: index,
      y: startHigh ? -Math.random() * height : Math.random() * height,
      speed: FALL_SPEED,
      size: fontSize,
      fade: 1,
      glyphs: [],
      length: TRAIL_LENGTH,
      mutateAt: 0
    };
  }

  function fillGlyphs(column) {
    column.glyphs = [];
    for (var i = 0; i < column.length; i += 1) {
      column.glyphs.push(pickGlyph());
    }
  }

  function makeTitleDrop(letter, startHigh) {
    return {
      ch: letter,
      x: Math.random() * Math.max(40, width - 40),
      y: startHigh ? -Math.random() * height * 0.8 : Math.random() * height,
      speed: FALL_SPEED,
      size: fontSize
    };
  }

  function spawnTitleDrops() {
    titleDrops = [];
    for (var copy = 0; copy < 3; copy += 1) {
      for (var i = 0; i < TITLE_LETTERS.length; i += 1) {
        titleDrops.push(makeTitleDrop(TITLE_LETTERS[i], false));
      }
    }
  }

  function titleLayout() {
    var size = width < 720 ? Math.max(28, width * 0.07) : Math.min(84, width * 0.075);
    ctx.font = "700 " + size + "px 'Share Tech Mono', monospace";
    var tracking = size * 0.18;
    var widths = [];
    var total = 0;
    for (var i = 0; i < TITLE.length; i += 1) {
      var w = TITLE.charAt(i) === " " ? size * 0.45 : ctx.measureText(TITLE.charAt(i)).width;
      widths.push(w);
      total += w + (i < TITLE.length - 1 ? tracking : 0);
    }
    var x = (width - total) / 2;
    var y = height * 0.52;
    var slots = [];
    for (var n = 0; n < TITLE.length; n += 1) {
      if (TITLE.charAt(n) !== " ") {
        slots.push({ ch: TITLE.charAt(n), x: x, y: y, size: size });
      }
      x += widths[n] + tracking;
    }
    return slots;
  }

  function collectParticles() {
    var needed = TITLE_LETTERS.slice();
    var chosen = [];
    var leftovers = [];

    titleDrops.forEach(function (drop) {
      var idx = needed.indexOf(drop.ch);
      if (idx !== -1 && drop.y > 20 && drop.y < height - 20) {
        needed.splice(idx, 1);
        chosen.push({
          ch: drop.ch,
          x: drop.x,
          y: drop.y,
          size: drop.size,
          tx: drop.x,
          ty: drop.y,
          tsize: drop.size,
          keep: true
        });
      } else {
        leftovers.push(drop);
      }
    });

    needed.forEach(function (letter) {
      chosen.push({
        ch: letter,
        x: width * (0.2 + Math.random() * 0.6),
        y: height * (0.2 + Math.random() * 0.6),
        size: fontSize,
        tx: 0,
        ty: 0,
        tsize: fontSize,
        keep: true
      });
    });

    leftovers.forEach(function (drop) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 28 + Math.random() * 16;
      chosen.push({
        ch: drop.ch,
        x: drop.x,
        y: drop.y,
        size: drop.size,
        tx: drop.x,
        ty: drop.y,
        tsize: drop.size,
        keep: false,
        vx: 0,
        vy: FALL_SPEED,
        txv: Math.cos(angle) * speed,
        tyv: Math.sin(angle) * speed
      });
    });

    var slots = titleLayout();
    var used = {};
    chosen.forEach(function (particle) {
      if (!particle.keep) {
        return;
      }
      for (var i = 0; i < slots.length; i += 1) {
        if (!used[i] && slots[i].ch === particle.ch) {
          used[i] = true;
          particle.tx = slots[i].x;
          particle.ty = slots[i].y;
          particle.tsize = slots[i].size;
          particle.sx = particle.x;
          particle.sy = particle.y;
          particle.ssize = particle.size;
          return;
        }
      }
    });

    particles = chosen;
  }

  function resize() {
    if (!root || !canvas || !ctx) {
      return;
    }

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = root.clientWidth || window.innerWidth;
    height = root.clientHeight || window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontSize = width < 720 ? 15 : 18;
    var count = Math.ceil(width / (fontSize * 0.92));
    columns = [];
    for (var i = 0; i < count; i += 1) {
      var column = makeColumn(i, false);
      fillGlyphs(column);
      columns.push(column);
    }

    if (phase === "rain" || phase === "fade") {
      spawnTitleDrops();
    } else if (particles.length) {
      collectParticles();
    }

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
  }

  function drawGlyph(text, x, y, size, color, glow, latin) {
    ctx.font = latin
      ? "700 " + size + "px 'Share Tech Mono', monospace"
      : "700 " + size + "px 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = color;
    if (glow) {
      ctx.shadowColor = "rgba(180, 255, 190, 0.95)";
      ctx.shadowBlur = 12;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillText(text, x, y, latin ? size * 1.1 : fontSize * 0.92);
    ctx.shadowBlur = 0;
  }

  function drawRain(dt, ts, rainAlpha) {
    if (rainAlpha <= 0) {
      return;
    }

    for (var i = 0; i < columns.length; i += 1) {
      var column = columns[i];
      var x = column.x * fontSize * 0.92;
      var headY = column.y;

      if (ts > column.mutateAt) {
        var slot = (Math.random() * column.glyphs.length) | 0;
        column.glyphs[slot] = pickGlyph();
        column.mutateAt = ts + MUTATE_MS;
      }

      for (var t = column.length - 1; t >= 0; t -= 1) {
        var y = headY - t * column.size * 0.96;
        if (y < -column.size || y > height + column.size) {
          continue;
        }

        var glyph = column.glyphs[t];
        var alpha = column.fade * rainAlpha;
        if (t === 0) {
          drawGlyph(glyph, x, y, column.size, "rgba(220, 255, 220, " + alpha + ")", true, false);
        } else if (t === 1) {
          drawGlyph(glyph, x, y, column.size, "rgba(90, 255, 120, " + (0.92 * alpha) + ")", false, false);
        } else {
          var trail = Math.max(0.08, 1 - t / column.length);
          var green = Math.floor(70 + trail * 150);
          drawGlyph(
            glyph,
            x,
            y,
            column.size,
            "rgba(0, " + green + ", 28, " + (trail * 0.85 * alpha) + ")",
            false,
            false
          );
        }
      }

      column.y += column.speed * dt;
      if (column.y - column.length * column.size > height) {
        columns[i] = makeColumn(column.x, true);
        fillGlyphs(columns[i]);
      }
    }
  }

  function drawTitleDrops(dt, alpha, falling) {
    for (var i = 0; i < titleDrops.length; i += 1) {
      var drop = titleDrops[i];
      if (falling) {
        drop.y += drop.speed * dt;
        if (drop.y > height + 30) {
          titleDrops[i] = makeTitleDrop(drop.ch, true);
          drop = titleDrops[i];
        }
      }
      drawGlyph(
        drop.ch,
        drop.x,
        drop.y,
        drop.size,
        "rgba(210, 255, 214, " + alpha + ")",
        true,
        true
      );
    }
  }

  function drawParticles(elapsed, dt) {
    var assembleT = clamp((elapsed - ASSEMBLE_AT) / ASSEMBLE_DUR, 0, 1);
    var eased = assembleT;

    if (elapsed >= FADE_AT + FADE_DUR) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
    }

    for (var i = 0; i < particles.length; i += 1) {
      var p = particles[i];
      if (!p.keep) {
        var chaosT = clamp((elapsed - ASSEMBLE_AT) / CHAOS_DUR, 0, 1);
        if (chaosT >= 1) {
          continue;
        }
        var turn = 1 - Math.pow(0.18, dt);
        p.vx += (p.txv - p.vx) * turn;
        p.vy += (p.tyv - p.vy) * turn;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        var fade = chaosT * chaosT * (3 - 2 * chaosT);
        drawGlyph(
          p.ch,
          p.x,
          p.y,
          p.size,
          "rgba(220, 255, 220, " + (1 - fade) + ")",
          true,
          true
        );
        continue;
      }

      var x = p.sx + (p.tx - p.sx) * eased;
      var y = p.sy + (p.ty - p.sy) * eased;
      var size = p.ssize + (p.tsize - p.ssize) * eased;
      drawGlyph(p.ch, x, y, size, "rgba(220, 255, 220, 1)", true, true);
    }

    if (assembleT >= 1) {
      assembled = true;
    }
  }

  function currentPhase(elapsed) {
    if (elapsed < FADE_AT) {
      return "rain";
    }
    if (elapsed < FADE_AT + FADE_DUR) {
      return "fade";
    }
    if (elapsed < ASSEMBLE_AT + ASSEMBLE_DUR) {
      return "assemble";
    }
    if (elapsed < TV_OFF_AT) {
      return "title";
    }
    if (elapsed < SEQUENCE_END) {
      return "tvoff";
    }
    return "off";
  }

  function captureFrame() {
    snapshot.width = canvas.width;
    snapshot.height = canvas.height;
    snapCtx.setTransform(1, 0, 0, 1, 0, 0);
    snapCtx.drawImage(canvas, 0, 0);
    tvCaptured = true;
  }

  function drawTvOff(elapsed) {
    var t = clamp((elapsed - TV_OFF_AT) / TV_OFF_DUR, 0, 1);
    var scaleX = 1;
    var scaleY = 1;
    var flash = 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);

    if (t < 0.42) {
      scaleY = 1 - (t / 0.42) * 0.985;
    } else if (t < 0.72) {
      scaleY = 0.015;
      scaleX = 1 - ((t - 0.42) / 0.3) * 0.985;
    } else if (t < 0.84) {
      scaleX = 0.015;
      scaleY = 0.015;
      flash = (t - 0.72) / 0.12;
    } else {
      flash = 1 - (t - 0.84) / 0.16;
    }

    if (t < 0.84 && tvCaptured) {
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(Math.max(scaleX, 0.012), Math.max(scaleY, 0.012));
      ctx.drawImage(snapshot, -width / 2, -height / 2, width, height);
      ctx.restore();

      ctx.fillStyle = "rgba(235, 255, 240, " + (0.35 + (1 - Math.max(scaleX, scaleY)) * 0.55) + ")";
      if (t < 0.42) {
        ctx.fillRect(0, height / 2 - 1.2, width, 2.4);
      } else {
        var lineW = Math.max(8, width * scaleX);
        ctx.fillRect((width - lineW) / 2, height / 2 - 1.4, lineW, 2.8);
      }
    }

    if (flash > 0) {
      ctx.fillStyle = "rgba(255, 255, 255, " + clamp(flash, 0, 1) + ")";
      ctx.fillRect(0, 0, width, height);
    }

    if (t >= 0.92) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
    }
  }

  function step(ts) {
    if (!running) {
      return;
    }
    if (!startedAt) {
      startedAt = ts;
    }
    var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    var elapsed = (ts - startedAt) / 1000;
    var nextPhase = currentPhase(elapsed);

    if ((phase === "rain" || phase === "fade") && nextPhase !== "rain" && nextPhase !== "fade" && !particles.length) {
      collectParticles();
    }
    phase = nextPhase;

    var rainAlpha = 1;
    if (elapsed >= FADE_AT) {
      rainAlpha = 1 - clamp((elapsed - FADE_AT) / FADE_DUR, 0, 1);
    }

    if (phase === "rain" || phase === "fade") {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      drawRain(dt, ts, rainAlpha);
      drawTitleDrops(dt, 0.82 + 0.18 * (1 - rainAlpha), true);
    } else if (phase === "assemble" || phase === "title") {
      if (!particles.length) {
        collectParticles();
      }
      drawParticles(elapsed, dt);
    } else if (phase === "tvoff") {
      if (!tvCaptured) {
        if (!particles.length) {
          collectParticles();
        }
        drawParticles(Math.min(elapsed, TV_OFF_AT), dt);
        captureFrame();
      }
      drawTvOff(elapsed);
    } else {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
    }

    if (root) {
      root.classList.toggle("is-off", phase === "off" || (phase === "tvoff" && elapsed >= SEQUENCE_END - 0.12));
    }

    global.matrixSequence = {
      elapsed: elapsed,
      phase: phase,
      rainAlpha: rainAlpha,
      assembled: assembled,
      title: TITLE
    };

    if (phase === "off") {
      var done = onComplete;
      stop();
      if (done) {
        done();
      }
      return;
    }

    rafId = global.requestAnimationFrame(step);
  }

  function ensureRoot(container) {
    root = container;
    root.classList.add("nf-matrix");
    root.innerHTML =
      '<canvas aria-label="Sekwencja Matrix: spadające znaki, potem napis NOIR FRAME"></canvas>' +
      '<div class="nf-matrix__crt" aria-hidden="true"></div>' +
      '<div class="nf-matrix__vignette" aria-hidden="true"></div>' +
      '<div class="nf-matrix__phosphor" aria-hidden="true"></div>';
    canvas = root.querySelector("canvas");
    ctx = canvas.getContext("2d", { alpha: false });
  }

  function start(container, options) {
    stop();
    ensureRoot(container);
    onComplete = options && options.onComplete ? options.onComplete : null;
    phase = "rain";
    assembled = false;
    particles = [];
    tvCaptured = false;
    startedAt = 0;
    lastTs = 0;
    running = true;
    root.classList.remove("is-off");
    resize();
    soundtrack.pause();
    soundtrack.currentTime = 0;
    soundtrack.loop = false;
    soundtrack.volume = 0.25;
    soundtrack.play().catch(function () {});
    rafId = global.requestAnimationFrame(step);
    global.addEventListener("resize", resize);
  }

  function stop() {
    running = false;
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    global.removeEventListener("resize", resize);
    soundtrack.pause();
    soundtrack.currentTime = 0;
    onComplete = null;
  }

  global.NfMatrix = {
    start: start,
    stop: stop
  };
})(window);
