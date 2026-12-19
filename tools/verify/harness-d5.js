// シナリオ d5(設問文の切り出し・本文の固定)の設定。?scenario=d5 のときだけ使われる。
// 検査は tools/verify/checks/d5.mjs。1ページ目(用紙 1000x1400)に、縦書きの欄が縦に3つ並ぶ設問のまとまりと、
// その右隣のまとまり(設問文の右端の目印)を足す。ほかのページ・設問は従来のまま。
(() => {
  window.__esScenarios = window.__esScenarios || {};
  const params = new URLSearchParams(location.search);
  if (params.get("scenario") !== "d5") {
    window.__esScenarios.d5 = {};
    return;
  }
  // part1 だけ違う2つのまとまり。「21」は ⓐⓑⓒ の3問、「20」は右隣(欄の左端が 820)
  const g = (id, part3, rim, fill, part1) => ({ id, page: 1, part1, part2: "", part3, rim, fill });
  window.__esScenarios.d5 = {
    extraRims: [
      g(21, "ⓐ", [700, 950, 80, 120], "#ffe3e3", "21"),
      g(22, "ⓑ", [700, 1080, 80, 120], "#e3ffe8", "21"),
      g(23, "ⓒ", [700, 1210, 80, 120], "#e3e9ff", "21"),
      g(24, "ⓐ", [820, 960, 80, 300], "#f2e3ff", "20"),
    ],
  };
})();
