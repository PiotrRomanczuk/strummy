// What the card shows for a state: window.KartaView(component) -> the template's values. Kept out of the .dc.html
// so the page stays readable; the component owns the state and the clock.
(function () {
  var K = window.Karta;
  var KICK = { one_and_three: "stopa na 1 i 3", four_on_the_floor: "stopa na każdą ćwierćnutę", syncopated: "stopa synkopowana" };
  var SNARE = { backbeat: "werbel na 2 i 4", half_time: "werbel na 3" };
  var DRUMS = [["Hi-hat", "Hi-hat"], ["Werbel", "Werbel"], ["Stopa", "Stopa"]];
  var STRUM = { d: "↓", u: "↑", m: "×", "": "" };
  var NEXT_MARK = { d: "u", u: "m", m: "", "": "d" };

  var VALUES = { eighths: "ósemkami", quarters: "ćwierćnutami", sixteenths: "szesnastkami" };
  function cymbal(text) {
    var m = /^(.+) (eighths|quarters|sixteenths)$/.exec(text || "");
    return m ? m[1].toLowerCase() + " " + VALUES[m[2]] : text;
  }

  function opt(on, extra) { return "opt" + (on ? " on" : "") + (extra ? " " + extra : ""); }

  function cells(slot, text, kind) {
    return K.COUNT.map(function (_, i) {
      return { txt: text(i), cls: "c " + kind + (i % 4 === 0 ? " beat" : "") + (i === slot ? " cur" : "") };
    });
  }

  function bassCells(notes, slot) {
    var out = [], at = 0;
    (notes || []).forEach(function (n) {
      if (n[0] < at) return;
      for (; at < n[0]; at++) out.push({ txt: "", cls: "c note" + (at % 4 === 0 ? " beat" : "") + (at === slot ? " cur" : ""), style: {} });
      var span = Math.max(1, Math.min(n[1], 16 - at));
      var isCur = slot >= at && slot < at + span;
      out.push({ txt: n[2].replace(/-?\d+$/, ""), title: n[3], cls: "c note on" + (at % 4 === 0 ? " beat" : "") + (isCur ? " cur" : ""), style: { gridColumn: "span " + span } });
      at += span;
    });
    for (; at < 16; at++) out.push({ txt: "", cls: "c note" + (at % 4 === 0 ? " beat" : "") + (at === slot ? " cur" : ""), style: {} });
    return out;
  }

  window.KartaView = function (cmp) {
    var S = window.SONG, st = cmp.state, M = cmp.model();
    var isTeacher = st.view === "teacher", hasAnalysis = st.data !== "none", hasParts = st.data === "full";
    var blocked = st.rec === "blocked", src = blocked ? "synth" : st.src;
    var t = Math.max(0, Math.min(st.t, S.duration));
    var pos = K.position(M, t), bar = pos.bar, slot = pos.slot;
    var part = hasParts ? M.parts[pos.part] : null;
    var page0 = Math.floor(bar / 16) * 16;
    var range = part ? [part.firstBar, part.firstBar + part.bars] : [page0, Math.min(M.bars.length, page0 + 16)];
    // approval goes by group: parts of one kind built on the same loop (songlab may letter equal choruses apart)
    var okSet = st.groups || M.parts.reduce(function (a, p) { if (p.kind === "intro" || p.kind === "verse") a[p.group] = true; return a; }, {});
    var approved = function (p) { return !!okSet[p.group]; };
    var partOk = part ? approved(part) : true;
    var capo = st.capo ? S.capo : null;
    var shapeOf = function (c) { return capo && capo.shapes[c] ? capo.shapes[c] : c; };

    var cur = K.chordOf(M, st.edits, bar, pos.half), nxt = K.nextChange(M, st.edits, bar, pos.half);

    // chords of this part (or page) for the diagrams, current first-seen order
    var used = [];
    for (var b = range[0]; b < range[1]; b++) [0, 1].forEach(function (h) { var c = K.chordOf(M, st.edits, b, h); if (c !== "N" && used.indexOf(c) < 0) used.push(c); });
    if (!hasAnalysis) used = ["Am", "F", "C", "G"];
    var shapes = used.map(function (c) {
      var d = K.diagram(shapeOf(c));
      if (!d) return null;
      d.sounds = capo && shapeOf(c) !== c ? "brzmi " + c : "";
      d.cls = "shape" + (hasAnalysis && c === cur ? " now" : "") + (!partOk && !isTeacher ? " unsure" : "");
      return d;
    }).filter(Boolean);

    // parts strip and timeline
    var parts = (hasParts ? M.parts : [{ i: 0, name: "Cały utwór", kind: "intro", start: 0, end: S.duration, label: "-", group: "-" }]).map(function (p, k) {
      var isOn = hasParts ? k === pos.part : true, ok = hasParts ? approved(p) : true;
      return {
        name: p.name, time: K.fmt(p.start), mark: isTeacher && hasParts ? (ok ? "akordy ✓" : "akordy ?") : "",
        markCls: ok ? "pmark ok" : "pmark", cls: "part " + p.kind + (isOn ? " on" : ""),
        style: { flexGrow: Math.max(0.5, p.end - p.start) },
        seek: function () { cmp.seekPart(k); },
      };
    });
    var lp = hasParts && st.loop ? M.parts[st.loopPart] : null;
    var ticks = M.bars.map(function (B) { return { style: { left: (B.start / S.duration * 100) + "%" }, cls: B.b % 4 === 0 ? "tick four" : "tick" }; });

    // bars of the part
    var bars = [];
    for (var bb = range[0]; bb < range[1]; bb++) {
      var h0 = K.chordOf(M, st.edits, bb, 0), h1 = K.chordOf(M, st.edits, bb, 1), prev = bb > range[0] ? K.chordOf(M, st.edits, bb - 1, 1) : null;
      var names = h0 === h1 ? [{ n: K.chordName(shapeOf(h0)), style: { left: "0%" } }] : [{ n: K.chordName(shapeOf(h0)), style: { left: "0%" } }, { n: K.chordName(shapeOf(h1)), style: { left: "50%" } }];
      var isRepeat = h0 === h1 && h0 === prev;
      (function (barNo) {
        bars.push({
          n: barNo + 1, chords: names, deg: isTeacher && part ? part.roman[barNo - part.firstBar] || "" : "",
          cls: "bar" + (barNo === bar ? " now" : "") + (isRepeat ? " rep" : "") + (st.edits[barNo] ? " fixed" : "") + (!partOk && !isTeacher ? " unsure" : "") + (st.editChords ? " editing" : ""),
          isNow: barNo === bar && slot >= 0, headStyle: { left: (Math.max(0, slot) / 16 * 100) + "%" },
          onClick: function () { st.editChords ? cmp.cycleChord(barNo) : cmp.seek(M.bars[barNo].start + 0.01); },
        });
      })(bb);
    }

    // the rhythm grid of the current bar
    var strum = st.strum || K.strumFromRule(S.strum.pattern);
    var weak = S.strum.pattern.split("").map(function (c) { return c === "x"; });
    var inBar = {};
    [0, 1].forEach(function (h) { var c = K.chordOf(M, st.edits, bar, h); if (h === 0 || c !== K.chordOf(M, st.edits, bar, 0)) inBar[h * 8] = K.chordName(shapeOf(c)); });
    var rows = [
      { label: "", cells: cells(slot, function (i) { return K.COUNT[i]; }, "count"), isPlain: true },
      { label: "Akord", cells: cells(slot, function (i) { return inBar[i] || ""; }, "name"), isPlain: true },
    ];
    var strumRow = K.COUNT.map(function (_, i) {
      return { txt: STRUM[strum[i]], cls: "c strum" + (i % 4 === 0 ? " beat" : "") + (i === slot ? " cur" : "") + (weak[i] ? " weak" : "") + (st.editStrum ? " edit" : ""),
        onClick: function () { if (st.editStrum) cmp.cycleStrum(i, strum); }, label: "Szesnastka " + K.COUNT[i] + ": " + (STRUM[strum[i]] || "pauza") };
    });
    var teacherRows = [], groove = "";
    if (isTeacher && part) {
      var barIn = bar - part.firstBar;
      if (part.bass) teacherRows.push({ label: "Bas", cells: bassCells(part.bass.bars[barIn], slot) });
      if (part.drums) {
        DRUMS.forEach(function (d) {
          var p = part.drums.patterns[d[0]];
          if (p) teacherRows.push({ label: d[1], cells: p.split("").map(function (c, i) {
            return { txt: c === "X" ? "●" : c === "x" ? "•" : "", cls: "c hit" + (i % 4 === 0 ? " beat" : "") + (i === slot ? " cur" : ""), style: {} };
          }) });
        });
        groove = [KICK[part.drums.kick], SNARE[part.drums.snare], cymbal(part.drums.cymbal)].filter(Boolean).join(" · ");
      }
    }

    var bpmNow = Math.round(M.bpm * (src === "synth" ? st.synth / 100 : st.rate));
    var approvedGroup = part ? M.parts.filter(function (p) { return p.group === part.group; }) : [];
    var facts = [
      { label: "Tonacja", value: hasAnalysis ? M.keyName : "—" },
      { label: "Tempo", value: hasAnalysis ? M.bpm + " BPM" : "—" },
      { label: "Metrum", value: S.beats_per_bar + "/4" },
      { label: "Długość", value: K.fmt(S.duration) },
      { label: "Kapodaster", value: st.capo ? S.capo.fret + ". próg" : "bez" },
    ];
    if (hasParts) facts.splice(4, 0, { label: "Części", value: String(M.parts.length) });
    var link = "strummy.online/dashboard/songs/ccr-rain/karta?" + (part ? "czesc=" + part.slug + "&" : "") + (st.loop ? "petla=1&" : "") + "tempo=" + Math.round((src === "synth" ? st.synth / 100 : st.rate) * 100) + (src === "synth" ? "&podklad=1" : "");

    return {
      ready: true, rootCls: "theme-strummy root" + (st.theme === "dark" ? " theme-dark" : ""),
      mock: [
        { label: "Widok", opts: [["student", "Uczeń"], ["teacher", "Nauczyciel"]].map(function (o) { return { label: o[1], cls: opt(st.view === o[0]), set: function () { cmp.setState({ view: o[0], editChords: false, editStrum: false }); } }; }) },
        { label: "Nagranie", opts: [["ok", "Działa"], ["blocked", "Zablokowane (150)"]].map(function (o) { return { label: o[1], cls: opt(st.rec === o[0]), set: function () { cmp.setState({ rec: o[0] }); } }; }) },
        { label: "Dane", opts: [["full", "Pełna analiza"], ["noparts", "Bez części"], ["none", "Bez analizy"]].map(function (o) { return { label: o[1], cls: opt(st.data === o[0]), set: function () { cmp.setState({ data: o[0], loop: false }); } }; }) },
        { label: "Motyw", opts: [["light", "Jasny"], ["dark", "Ciemny"]].map(function (o) { return { label: o[1], cls: opt(st.theme === o[0]), set: function () { cmp.setState({ theme: o[0] }); } }; }) },
      ],
      isTeacher: isTeacher, isStudent: !isTeacher, hasAnalysis: hasAnalysis, noAnalysis: !hasAnalysis, hasParts: hasParts,
      noParts: hasAnalysis && !hasParts, title: S.title, artist: S.artist, facts: facts,
      sourceNote: "Analiza nagrania · songlab · " + S.analysed_on.split("-").reverse().join("."),
      capoOffer: isTeacher && hasAnalysis && S.capo && !st.capo, capoOn: isTeacher && st.capo,
      capoText: "Analiza proponuje kapodaster na " + S.capo.fret + ". progu: " + ["Am", "F", "C", "G"].map(function (c) { return S.capo.shapes[c]; }).join(" · ") + " zamiast Am · F · C · G, bez barré.",
      toggleCapo: function () { cmp.setState({ capo: !st.capo }); },
      // transport
      playing: st.playing, paused: !st.playing, toggle: function () { cmp.toggle(); },
      timeText: K.fmt1(t), durText: K.fmt(S.duration),
      whereText: !hasAnalysis ? "" : (part ? part.name : "Cały utwór") + " · takt " + (bar + 1),
      isVideo: src === "video", isSynth: src === "synth",
      rates: [0.5, 0.75, 1].map(function (r) { return { label: Math.round(r * 100) + "%", cls: opt(st.rate === r), set: function () { cmp.setState({ rate: r }); } }; }),
      synth: st.synth, setSynth: function (e) { cmp.setState({ synth: Number(e.target.value) }); }, bpmNow: bpmNow + " BPM",
      sources: [["video", "Nagranie"], ["synth", "Podkład"]].map(function (o) {
        return { label: o[1], cls: opt(src === o[0], blocked && o[0] === "video" ? "off" : ""), set: function () { if (!(blocked && o[0] === "video")) cmp.setState({ src: o[0] }); } };
      }),
      loopCls: opt(st.loop), toggleLoop: function () { cmp.setState({ loop: !st.loop, loopPart: pos.part }); },
      linkCls: opt(st.linkOpen), toggleLink: function () { cmp.setState({ linkOpen: !st.linkOpen, copied: false }); },
      linkOpen: isTeacher && st.linkOpen && hasAnalysis, link: link,
      copyLabel: st.copied ? "Skopiowano" : "Kopiuj link", copy: function () { cmp.setState({ copied: true }); },
      linkHint: "Zadanie domowe otworzy kartę na tej części, z pętlą i tempem jak teraz.",
      // video
      isBlocked: blocked, notBlocked: !blocked, ytId: S.youtube_id,
      openYt: "https://www.youtube.com/watch?v=" + S.youtube_id,
      // now
      nowLabel: !hasAnalysis ? "Chwyty z opisu piosenki" : "Teraz · " + (part ? part.name : "takt " + (bar + 1)),
      chord: K.chordName(shapeOf(cur)), chordSounds: capo && shapeOf(cur) !== cur && cur !== "N" ? "brzmi " + cur : "",
      nextChord: nxt ? K.chordName(shapeOf(nxt.chord)) : "—", nextIn: nxt ? K.inBars(nxt.bars) : "koniec",
      unsureNow: !isTeacher && !partOk, shapes: shapes,
      strings: [0, 1, 2, 3, 4, 5].map(function (i) { return { style: { left: i * 20 + "%" } }; }),
      frets: [1, 2, 3, 4].map(function (i) { return { style: { top: i * 25 + "%" } }; }),
      // map
      parts: parts, ticks: ticks, headStyle: { left: (t / S.duration * 100) + "%" },
      hasLoop: !!lp, loopStyle: lp ? { left: (lp.start / S.duration * 100) + "%", width: ((lp.end - lp.start) / S.duration * 100) + "%" } : {},
      onLine: function (e) { var r = e.currentTarget.getBoundingClientRect(); cmp.seek(Math.max(0, Math.min(S.duration, (e.clientX - r.left) / r.width * S.duration))); },
      // chords of the part
      chartTitle: part ? part.name : "Takty " + (range[0] + 1) + "–" + range[1] + " z " + M.bars.length,
      chartRange: part ? "takty " + (part.firstBar + 1) + "–" + (part.firstBar + part.bars) + " · " + K.fmt(part.start) + "–" + K.fmt(part.end) : "bez podziału na części",
      loopText: part && part.loop.length > 1 ? "Układ " + part.loop.join("–") + " ×" + Math.floor(part.bars / part.loop.length) : part ? "Układ " + part.loop.join("–") : "",
      bars: bars,
      showApprove: isTeacher && !!part && !partOk && !st.editChords, showApproved: isTeacher && !!part && partOk && !st.editChords,
      editingChords: isTeacher && st.editChords,
      approveText: approvedGroup.length > 1 ? "Zatwierdzasz " + approvedGroup.length + " części z tym samym układem: " + approvedGroup.map(function (p) { return p.name; }).join(", ") + "." : "Zatwierdzasz tę część.",
      approve: function () { var a = Object.assign({}, okSet); a[part.group] = true; cmp.setState({ groups: a }); },
      unapprove: function () { var a = Object.assign({}, okSet); delete a[part.group]; cmp.setState({ groups: a }); },
      startEdit: function () { cmp.setState({ editChords: true }); }, endEdit: function () { cmp.setState({ editChords: false }); },
      studentUnsure: !isTeacher && !!part && !partOk,
      // rhythm
      barNo: bar + 1, rows: rows, strumRow: strumRow, teacherRows: teacherRows, groove: groove,
      hasGroove: !!groove, strumByTeacher: !!st.strum,
      strumNote: st.strum ? (isTeacher ? "Bicie poprawione przez Ciebie — uczeń widzi tę wersję." : "Bicie od nauczyciela.")
        : (isTeacher ? "Uderzenia z nagrania, kierunek z zasady: ↓ na ósemkach, ↑ pomiędzy. Kierunku ręki analiza nie słyszy — popraw, jeśli grasz inaczej." : "Kierunek ręki według zasady: ↓ na ósemkach, ↑ pomiędzy."),
      editStrumCls: opt(st.editStrum), toggleEditStrum: function () { cmp.setState({ editStrum: !st.editStrum }); },
      resetStrum: function () { cmp.setState({ strum: null }); }, showResetStrum: isTeacher && !!st.strum,
      teacherNoParts: isTeacher && hasAnalysis && !hasParts,
    };
  };
  window.KartaView.NEXT_MARK = NEXT_MARK;
})();
