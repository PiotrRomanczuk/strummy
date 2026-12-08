// Pure helpers of the song-card mock: window.SONG (songlab analysis of one recording) -> what the card shows.
(function () {
  var NAMES = { intro: "Wstęp", verse: "Zwrotka", chorus: "Refren", bridge: "Bridge", solo: "Solo", inst: "Instrumental", "break": "Przerwa", outro: "Zakończenie" };
  var KIND = { intro: "intro", verse: "verse", chorus: "chorus", bridge: "bridge", solo: "solo", outro: "outro" };
  var COUNT = "1 e i a 2 e i a 3 e i a 4 e i a".split(" ");
  // Open shapes, low E first ("x" muted, "0" open); barre = fret of a full barre.
  var SHAPES = {
    C: { f: "x32010" }, G: { f: "320003" }, Am: { f: "x02210" }, F: { f: "133211", barre: 1 },
    Em: { f: "022000" }, D: { f: "xx0232" }, E: { f: "022100" }, A: { f: "x02220" }, Dm: { f: "xx0231" },
  };

  function fmt(t) { var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + (s < 10 ? "0" : "") + s; }
  function fmt1(t) { var m = Math.floor(t / 60), s = (t % 60).toFixed(1); return m + ":" + (s.length < 4 ? "0" : "") + s; }
  function chordName(c) { return !c || c === "N" ? "–" : c; }

  function model(S) {
    var seen = {}, total = {};
    S.parts.forEach(function (p) { total[p.name] = (total[p.name] || 0) + 1; });
    var parts = S.parts.map(function (p, i) {
      seen[p.name] = (seen[p.name] || 0) + 1;
      var base = NAMES[p.name] || "Część " + p.label;
      return {
        i: i, n: p.n, label: p.label, kind: KIND[p.name] || "intro",
        name: base + (total[p.name] > 1 ? " " + seen[p.name] : ""), slug: (p.name || "czesc") + "-" + seen[p.name],
        start: i === 0 ? 0 : p.start, end: p.end, firstBar: p.first_bar - 1, bars: p.bars,
        chords: p.chords, roman: p.roman, loop: p.loop, bass: p.bass, drums: p.drums,
        group: (p.name || p.label) + ":" + p.loop.join("-"),
      };
    });
    var bars = S.downbeats.map(function (start, b) {
      return { b: b, start: start, end: b + 1 < S.downbeats.length ? S.downbeats[b + 1] : S.duration, halves: S.chords[b] || ["N", "N"] };
    });
    var vocab = S.vocabulary.map(function (v) { return v.chord; });
    return { parts: parts, bars: bars, vocab: vocab, bpm: Math.round(S.bpm), keyName: keyName(S.key) };
  }

  function keyName(k) { return k.tonic + (k.scale === "major" ? "-dur" : "-moll"); }

  function indexAt(list, t) { var found = 0; for (var k = 0; k < list.length; k++) if (list[k].start <= t) found = k; return found; }

  function position(M, t) {
    var bar = indexAt(M.bars, t), B = M.bars[bar];
    var slot = Math.max(0, Math.min(15, Math.floor((t - B.start) / (B.end - B.start) * 16)));
    var before = t < M.bars[0].start;
    return { bar: bar, slot: before ? -1 : slot, part: indexAt(M.parts, t), half: slot < 8 ? 0 : 1 };
  }

  // The chord sounding at a bar half, after the teacher's corrections.
  function chordOf(M, edits, bar, half) {
    var e = edits[bar];
    if (e) return e;
    return M.bars[bar] ? M.bars[bar].halves[half] : "N";
  }

  function nextChange(M, edits, bar, half) {
    var cur = chordOf(M, edits, bar, half);
    for (var b = bar; b < M.bars.length; b++) for (var h = b === bar ? half + 1 : 0; h < 2; h++) {
      var c = chordOf(M, edits, b, h);
      if (c !== cur && c !== "N") return { chord: c, bars: b - bar };
    }
    return null;
  }

  function inBars(n) { return n === 0 ? "w tym takcie" : n === 1 ? "za takt" : n < 5 ? "za " + n + " takty" : "za " + n + " taktów"; }

  // songlab's guitar pattern ("X" strong, "x" weak, "." none) with the default direction rule: down on the
  // eighths, up on the sixteenths between — songlab hears where the hand hits, not which way it moves.
  function strumFromRule(pattern) {
    return pattern.split("").map(function (c, i) { return c === "." ? "" : i % 2 === 0 ? "d" : "u"; });
  }

  function diagram(name) {
    var shape = SHAPES[name];
    if (!shape) return null;
    var frets = shape.f.split(""), top = [], dots = [];
    frets.forEach(function (f, i) {
      var left = i * 20 + "%";
      if (f === "x") top.push({ txt: "×", style: { left: left } });
      else if (f === "0") top.push({ txt: "○", style: { left: left } });
      else if (!(shape.barre && Number(f) === shape.barre)) dots.push({ style: { left: left, top: (Number(f) - 0.5) * 25 + "%" } });
    });
    var barre = shape.barre ? [{ style: { top: (shape.barre - 0.5) * 25 + "%" } }] : [];
    return { name: name, top: top, dots: dots, barre: barre, frets: shape.f.split("").join(" "), isBarre: !!shape.barre };
  }

  window.Karta = { COUNT: COUNT, model: model, position: position, chordOf: chordOf, nextChange: nextChange, inBars: inBars,
    strumFromRule: strumFromRule, diagram: diagram, fmt: fmt, fmt1: fmt1, chordName: chordName };
})();
