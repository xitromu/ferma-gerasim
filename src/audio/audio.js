/* F.Audio — звук и голос «Фермы Герасима» (M4-B + M7-VOICE).
 * Голос Герасима: только записанные клипы FERMA_VOICE (Silero eugene, натурально).
 * Пират: только собачьи клипы FERMA_DOG (CC0). Синтез речи браузера не используется.
 * speak(text): точный клип из манифеста → иначе речевой план F.VoicePlan (последовательность
 * клипов на том же голосовом канале; после ended — следующий). Ошибки и пропуски — тихие.
 */
(function (w) {
  "use strict";

  var F = w.Ferma = w.Ferma || {};

  var config = {
    getSettings: null,
    audioFactory: null,
    contextFactory: null
  };

  var st = {
    unlocked: false,
    enabled: null,      // null = следовать настройкам
    voiceOverride: null,
    soundOverride: null,
    voiceAudio: null,
    dogAudio: null,
    playing: { voice: null, dog: null },
    queue: [],          // голосовая очередь клипов; queue[0] играет сейчас
    queueOpts: null,
    handlers: { voice: null, dog: null },
    audioCtx: null,
    lastError: null
  };

  var SFX = {
    correct: [[660, 0, 0.14, 0.06, "sine"], [880, 0.12, 0.18, 0.06, "sine"]],
    coin: [[1320, 0, 0.09, 0.05, "triangle"], [1760, 0.08, 0.12, 0.05, "triangle"]],
    soft: [[330, 0, 0.18, 0.05, "sine"]],
    prize: [[523, 0, 0.14, 0.06, "sine"], [659, 0.12, 0.14, 0.06, "sine"], [784, 0.24, 0.22, 0.06, "sine"]],
    buy: [[523, 0, 0.12, 0.055, "sine"], [784, 0.1, 0.16, 0.055, "sine"]]
  };

  function resolved(value) {
    try {
      if (typeof Promise === "function") return Promise.resolve(value);
    } catch (e) {}
    return {
      ok: !!(value && value.ok),
      result: value,
      then: function (onOk) {
        if (typeof onOk === "function") {
          try { onOk(value); } catch (e1) {}
        }
        return this;
      },
      "catch": function () { return this; }
    };
  }

  function settings() {
    try {
      if (typeof config.getSettings === "function") {
        var s = config.getSettings();
        if (s && typeof s === "object") return s;
      }
    } catch (e) {}
    try {
      if (F.App && F.App._state && F.App._state.settings && typeof F.App._state.settings === "object") {
        return F.App._state.settings;
      }
    } catch (e2) {}
    return null;
  }

  function isEnabled() {
    if (st.enabled !== null) return !!st.enabled;
    var s = settings();
    return !(s && s.enabled === false);
  }

  function voiceOn() {
    if (!isEnabled()) return false;
    if (st.voiceOverride !== null) return !!st.voiceOverride;
    var s = settings();
    return !(s && s.voice === false);
  }

  function soundOn() {
    if (!isEnabled()) return false;
    if (st.soundOverride !== null) return !!st.soundOverride;
    var s = settings();
    return !(s && s.sound === false);
  }

  function voiceData() {
    var v = w.FERMA_VOICE;
    return v && typeof v === "object" && v.clips && typeof v.clips === "object" ? v : null;
  }

  function dogData() {
    var d = w.FERMA_DOG;
    return d && typeof d === "object" && d.clips && typeof d.clips === "object" ? d : null;
  }

  function has(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function resolveClip(data, keyOrText) {
    if (!data || keyOrText == null) return null;
    var key = String(keyOrText);
    if (has(data.clips, key)) return { key: key, src: data.clips[key] };
    if (key === "") return null;
    var man = data.manifest;
    if (man && typeof man === "object") {
      if (has(man, key) && has(data.clips, key)) return { key: key, src: data.clips[key] };
      for (var mk in man) {
        if (!has(man, mk)) continue;
        var e = man[mk];
        if (!e) continue;
        if ((e.situation === key || e.id === key || e.text === key) && has(data.clips, mk)) {
          return { key: mk, src: data.clips[mk] };
        }
      }
    }
    return null;
  }

  function makeAudio() {
    try {
      if (typeof config.audioFactory === "function") return config.audioFactory();
      if (typeof w.Audio === "function") return new w.Audio();
    } catch (e) {
      st.lastError = "audio-init: " + String(e);
    }
    return null;
  }

  function cleanupHandler(ch) {
    var h = st.handlers[ch];
    if (!h) return;
    st.handlers[ch] = null;
    try {
      if (h.el && typeof h.el.removeEventListener === "function") {
        h.el.removeEventListener("ended", h.fn);
        h.el.removeEventListener("error", h.fn);
      }
    } catch (e) {}
  }

  // остановить канал, не трогая голосовую очередь
  function haltChannel(ch) {
    cleanupHandler(ch);
    st.playing[ch] = null;
    var el = st[ch + "Audio"];
    if (!el) return;
    try { if (typeof el.pause === "function") el.pause(); } catch (e) {}
    try { el.currentTime = 0; } catch (e2) {}
  }

  function stopChannel(ch) {
    if (ch === "voice") {
      st.queue = [];
      st.queueOpts = null;
    }
    haltChannel(ch);
  }

  function startClip(ch, clip, opts, onDone) {
    opts = opts || {};
    var el = null;
    try {
      el = st[ch + "Audio"];
      if (!el) {
        el = makeAudio();
        if (el) st[ch + "Audio"] = el;
      }
    } catch (e0) {
      el = null;
    }
    if (!el) return { ok: false, key: clip.key, reason: "no-audio" };

    cleanupHandler(ch);
    try { if (typeof el.pause === "function") el.pause(); } catch (e1) {}
    try { el.currentTime = 0; } catch (e2) {}
    try {
      el.src = clip.src;
    } catch (e3) {
      st.lastError = "src: " + String(e3);
      return { ok: false, key: clip.key, reason: "no-src" };
    }
    try {
      var vol = 1;
      if (typeof opts.volume === "number" && isFinite(opts.volume)) {
        vol = Math.max(0, Math.min(1, opts.volume));
      }
      var s = settings();
      var sv = s && ch === "voice" ? s.voiceVolume : (s ? s.soundVolume : null);
      if (typeof sv === "number" && isFinite(sv)) vol *= Math.max(0, Math.min(1, sv));
      el.volume = vol;
    } catch (e4) {}

    st.playing[ch] = clip.key;
    if (typeof el.addEventListener === "function") {
      var finished = false;
      var done = function () {
        if (finished) return;
        finished = true;
        cleanupHandler(ch);
        if (st.playing[ch] === clip.key) st.playing[ch] = null;
        if (typeof onDone === "function") {
          try { onDone(clip); } catch (e5) {}
        }
      };
      st.handlers[ch] = { el: el, fn: done };
      try {
        el.addEventListener("ended", done);
        el.addEventListener("error", done);
      } catch (e6) {
        st.handlers[ch] = null;
      }
    }

    if (typeof el.play !== "function") return { ok: false, key: clip.key, reason: "no-play" };
    try {
      var ret = el.play();
      if (ret && typeof ret.then === "function") {
        ret.then(function () {}, function (err) {
          cleanupHandler(ch);
          if (st.playing[ch] === clip.key) st.playing[ch] = null;
          st.lastError = "play: " + String(err || "rejected");
          if (ch === "voice") st.queue = [];
        });
      }
    } catch (e7) {
      cleanupHandler(ch);
      if (st.playing[ch] === clip.key) st.playing[ch] = null;
      st.lastError = "play: " + String(e7);
      return { ok: false, key: clip.key, reason: "play-error" };
    }
    return { ok: true, key: clip.key };
  }

  function startVoiceClips(clips, opts, append) {
    if (!clips || !clips.length) return { ok: false, skipped: true, reason: "empty-plan" };
    if (!voiceOn()) return { ok: false, skipped: true, key: clips[0].key, reason: "disabled" };
    if (append && st.queue.length) {
      for (var i = 0; i < clips.length; i++) st.queue.push(clips[i]);
      return { ok: true, queued: true, count: clips.length, key: clips[0].key };
    }
    st.queue = clips.slice();
    st.queueOpts = opts || null;
    haltChannel("voice");
    var first = st.queue[0];

    function advance(c) {
      if (!st.queue.length || st.queue[0] !== c) return;
      st.queue.shift();
      startHead();
    }
    function startHead() {
      if (!st.queue.length) {
        st.playing.voice = null;
        return { ok: true, done: true };
      }
      var clip = st.queue[0];
      var r = startClip("voice", clip, st.queueOpts, advance);
      if (!r.ok) st.queue = [];
      return r;
    }
    var res = startHead();
    if (!res.ok) return { ok: false, key: first.key, reason: res.reason };
    return { ok: true, count: clips.length, key: first.key };
  }

  function getAudioCtx() {
    if (st.audioCtx) return st.audioCtx;
    try {
      if (typeof config.contextFactory === "function") {
        st.audioCtx = config.contextFactory();
        return st.audioCtx;
      }
      var AC = w.AudioContext || w.webkitAudioContext;
      if (typeof AC !== "function") return null;
      st.audioCtx = new AC();
      return st.audioCtx;
    } catch (e) {
      st.audioCtx = null;
      st.lastError = "ctx: " + String(e);
      return null;
    }
  }

  function tone(ctx, freq, start, dur, vol, type) {
    var t0 = ctx.currentTime + (start || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    var g = vol || 0.06;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(g, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.15));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + (dur || 0.15) + 0.04);
  }

  function unlock() {
    try {
      st.unlocked = true;
      var ctx = getAudioCtx();
      if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
        var p = ctx.resume();
        if (p && typeof p.catch === "function") {
          p.catch(function (e) { st.lastError = "resume: " + String(e || ""); });
        }
      }
      return true;
    } catch (e) {
      st.lastError = "unlock: " + String(e);
      return false;
    }
  }

  function playVoice(keyOrSituation, opts) {
    try {
      if (!voiceOn()) return resolved({ ok: false, skipped: true, key: keyOrSituation, reason: "disabled" });
      var data = voiceData();
      if (!data) return resolved({ ok: false, skipped: true, key: keyOrSituation, reason: "no-voice-data" });
      var clip = resolveClip(data, keyOrSituation);
      if (!clip) return resolved({ ok: false, skipped: true, key: keyOrSituation, reason: "not-found" });
      return resolved(startVoiceClips([clip], opts, false));
    } catch (e) {
      st.lastError = "playVoice: " + String(e);
      return resolved({ ok: false, reason: "error" });
    }
  }

  function planClips(text, data) {
    if (!F.VoicePlan || typeof F.VoicePlan.plan !== "function") return null;
    var plan = null;
    try { plan = F.VoicePlan.plan(text, data); } catch (e) { plan = null; }
    if (!plan || !plan.tokens || !plan.tokens.length) return null;
    var clips = [];
    for (var i = 0; i < plan.tokens.length; i++) {
      var tk = plan.tokens[i];
      if (!tk || !tk.key) continue;
      if (!has(data.clips, tk.key)) continue;
      clips.push({ key: tk.key, src: data.clips[tk.key] });
    }
    return { plan: plan, clips: clips };
  }

  function playPlan(planOrText, opts) {
    try {
      if (!voiceOn()) return resolved({ ok: false, skipped: true, reason: "disabled" });
      var data = voiceData();
      if (!data) return resolved({ ok: false, skipped: true, reason: "no-voice-data" });
      var text = planOrText;
      if (planOrText && typeof planOrText === "object" && planOrText.source != null) text = planOrText.source;
      if (text == null) return resolved({ ok: false, skipped: true, reason: "empty" });
      var pc = planClips(text, data);
      if (!pc || !pc.clips.length) return resolved({ ok: false, skipped: true, key: String(text), reason: "not-found" });
      var res = startVoiceClips(pc.clips, opts, !!(opts && opts.queue));
      res.plan = true;
      res.keys = [];
      for (var j = 0; j < pc.clips.length; j++) res.keys.push(pc.clips[j].key);
      res.tokens = pc.plan.tokens.length;
      res.missing = pc.plan.missing;
      res.spoken = pc.plan.spoken;
      return resolved(res);
    } catch (e) {
      st.lastError = "playPlan: " + String(e);
      return resolved({ ok: false, reason: "error" });
    }
  }

  function speak(keyOrText, opts) {
    try {
      if (keyOrText == null) return resolved({ ok: false, skipped: true, reason: "empty" });
      if (!voiceOn()) return resolved({ ok: false, skipped: true, key: keyOrText, reason: "disabled" });
      var data = voiceData();
      if (!data) return resolved({ ok: false, skipped: true, reason: "no-voice-data" });
      var append = !!(opts && opts.queue);
      var clip = resolveClip(data, keyOrText);
      if (clip) {
        return resolved(startVoiceClips([clip], opts, append));
      }
      var pc = planClips(keyOrText, data);
      if (!pc || !pc.clips.length) {
        return resolved({ ok: false, skipped: true, key: String(keyOrText), reason: "not-found" });
      }
      // случайный/чужой текст с одним случайно совпавшим словом не озвучиваем
      if (typeof pc.plan.coverage === "number" && pc.plan.coverage < 0.5) {
        return resolved({ ok: false, skipped: true, key: String(keyOrText), reason: "not-found" });
      }
      var res = startVoiceClips(pc.clips, opts, append);
      res.plan = true;
      res.keys = [];
      for (var j = 0; j < pc.clips.length; j++) res.keys.push(pc.clips[j].key);
      res.tokens = pc.plan.tokens.length;
      res.missing = pc.plan.missing;
      res.spoken = pc.plan.spoken;
      return resolved(res);
    } catch (e) {
      st.lastError = "speak: " + String(e);
      return resolved({ ok: false, reason: "error" });
    }
  }

  function playDog(key, opts) {
    try {
      if (!soundOn()) return resolved({ ok: false, skipped: true, key: key, reason: "disabled" });
      var data = dogData();
      if (!data) return resolved({ ok: false, skipped: true, key: key, reason: "no-dog-data" });
      var clip = resolveClip(data, key);
      if (!clip) return resolved({ ok: false, skipped: true, key: key, reason: "not-found" });
      haltChannel("dog");
      return resolved(startClip("dog", clip, opts, null));
    } catch (e) {
      st.lastError = "playDog: " + String(e);
      return resolved({ ok: false, reason: "error" });
    }
  }

  function playSfx(name, opts) {
    try {
      if (!soundOn()) return false;
      var seq = SFX[name];
      if (!seq) return false;
      if (!st.unlocked) unlock();
      var ctx = getAudioCtx();
      if (!ctx) return false;
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        try {
          var p = ctx.resume();
          if (p && typeof p.catch === "function") p.catch(function () {});
        } catch (e0) {}
      }
      var vol = opts && typeof opts.volume === "number" && isFinite(opts.volume) ? Math.max(0, Math.min(1, opts.volume)) : 1;
      var s = settings();
      if (s && typeof s.soundVolume === "number" && isFinite(s.soundVolume)) {
        vol *= Math.max(0, Math.min(1, s.soundVolume));
      }
      for (var i = 0; i < seq.length; i++) {
        var n = seq[i];
        tone(ctx, n[0], n[1], n[2], n[3] * vol, n[4]);
      }
      return true;
    } catch (e) {
      st.lastError = "sfx: " + String(e);
      return false;
    }
  }

  function stopVoice() {
    try { stopChannel("voice"); } catch (e) {}
  }

  function stopDog() {
    try { stopChannel("dog"); } catch (e) {}
  }

  function stopAll() {
    stopVoice();
    stopDog();
  }

  function setEnabled(on) {
    st.enabled = on == null ? null : !!on;
    if (st.enabled === false) stopAll();
    return api;
  }

  function setVoice(on) {
    st.voiceOverride = on == null ? null : !!on;
    if (st.voiceOverride === false) stopVoice();
    return api;
  }

  function setSound(on) {
    st.soundOverride = on == null ? null : !!on;
    if (st.soundOverride === false) stopDog();
    return api;
  }

  function mute(on) {
    return setEnabled(!(on === undefined ? true : !!on));
  }

  function init(opts) {
    opts = opts || {};
    if ("getSettings" in opts) {
      config.getSettings = typeof opts.getSettings === "function" ? opts.getSettings : null;
    }
    if ("audioFactory" in opts) {
      var nextFactory = typeof opts.audioFactory === "function" ? opts.audioFactory : null;
      if (nextFactory !== config.audioFactory) {
        stopAll();
        st.voiceAudio = null;
        st.dogAudio = null;
      }
      config.audioFactory = nextFactory;
    }
    if ("contextFactory" in opts) {
      var nextCtx = typeof opts.contextFactory === "function" ? opts.contextFactory : null;
      if (nextCtx !== config.contextFactory) st.audioCtx = null;
      config.contextFactory = nextCtx;
    }
    return api;
  }

  function hasVoice(key) {
    return !!resolveClip(voiceData(), key);
  }

  function hasDog(key) {
    return !!resolveClip(dogData(), key);
  }

  function keysOf(data) {
    if (!data) return [];
    var out = [];
    for (var k in data.clips) {
      if (has(data.clips, k)) out.push(k);
    }
    return out;
  }

  function getState() {
    var v = voiceData();
    var d = dogData();
    return {
      unlocked: st.unlocked,
      enabled: isEnabled(),
      voice: voiceOn(),
      sound: soundOn(),
      playingVoice: st.playing.voice,
      playingDog: st.playing.dog,
      currentVoice: st.playing.voice,
      currentDog: st.playing.dog,
      queueLen: st.queue.length,
      speaking: st.queue.length > 0,
      voiceClips: keysOf(v).length,
      dogClips: keysOf(d).length,
      hasVoiceElement: !!st.voiceAudio,
      hasDogElement: !!st.dogAudio,
      lastError: st.lastError
    };
  }

  var api = {
    version: "m7-voice-1",
    init: init,
    unlock: unlock,
    playVoice: playVoice,
    speak: speak,
    playPlan: playPlan,
    playDog: playDog,
    playSfx: playSfx,
    stopVoice: stopVoice,
    stopDog: stopDog,
    stopAll: stopAll,
    setEnabled: setEnabled,
    setVoice: setVoice,
    setSound: setSound,
    mute: mute,
    hasVoice: hasVoice,
    hasDog: hasDog,
    getState: getState
  };

  F.Audio = api;
})(window);
