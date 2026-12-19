// 設問文の切り出し(同じ設問のまとまり単位)と、本文の固定の検査。
// 設定は tools/verify/harness-d5.js(1ページ目に、縦の欄が縦に3つ並ぶ設問「21 ⓐⓑⓒ」と、その右隣「20」を足す)。
// 用紙は 1000x1400、画像は2倍。まとまり 21 の欄は x=700〜780・y=950〜1330。

const SH = `document.getElementById("easysmarky-host").shadowRoot`;
const sleepLocal = (ms) => new Promise((r) => setTimeout(r, ms));

const OPEN_SHEET = `(async () => {
  const sh = ${SH};
  const wait = (fn, ms = 10000) => new Promise((res, rej) => {
    const t0 = Date.now();
    (function tick() {
      const v = fn();
      if (v) return res(v);
      if (Date.now() - t0 > ms) return rej(new Error("timeout"));
      setTimeout(tick, 50);
    })();
  });
  const item = await wait(() => sh.querySelector(".es-list-item"));
  item.click();
  await wait(() => sh.querySelector(".es-field-editor .es-preview-wrap"));
  const answerTab = [...sh.querySelectorAll(".es-viewer-tabs button")].find((b) => b.textContent === "解答用紙");
  if (answerTab) answerTab.click();
  await new Promise((r) => setTimeout(r, 600));
  return true;
})()`;

const chip = (id) => `(() => { ${SH}.querySelector('.es-strip-chip[data-field-id="${id}"]')?.click(); return true; })()`;

/** 設問の切り出しの状態(キャンバスの画素数・見出し・強調された枠のラベル) */
const QWIN = `(() => {
  const box = ${SH}.querySelector(".es-qwin");
  if (!box) return null;
  const canvas = box.querySelector("canvas");
  const rims = [...box.querySelectorAll(".es-qwin-rim")];
  const wrap = box.querySelector(".es-qwin-wrap");
  const wr = wrap.getBoundingClientRect();
  return {
    head: box.querySelector(".es-qwin-head").textContent,
    w: canvas.width, h: canvas.height,
    rimCount: rims.length,
    active: rims.filter((r) => r.classList.contains("active")).map((r) => r.textContent),
    shown: wr.width > 0 && wr.height > 0,
    ratioOk: Math.abs(wr.width / wr.height - canvas.width / canvas.height) < 0.02,
  };
})()`;

const VIEW = `(() => {
  const sh = ${SH};
  const s = sh.querySelector(".es-viewer-scroll");
  const c = sh.querySelector(".es-viewer-canvas");
  const rim = sh.querySelector(".es-rim.active");
  const sr = s.getBoundingClientRect();
  const rr = rim ? rim.getBoundingClientRect() : null;
  return {
    zoom: parseFloat(c.style.width) / 100,
    left: s.scrollLeft, top: s.scrollTop,
    atRight: Math.abs(s.scrollLeft + s.clientWidth - s.scrollWidth) <= 3,
    rimVisible: !!rr && rr.left >= sr.left - 1 && rr.right <= sr.right + 1 && rr.top >= sr.top - 1 && rr.bottom <= sr.bottom + 1,
    hold: !sh.querySelector(".es-viewer-hold").hidden,
    height: s.clientHeight,
  };
})()`;

const zoomButton = (label) =>
  `(() => { [...${SH}.querySelectorAll(".es-viewer-zoom button")].find((b) => b.textContent === "${label}").click(); return true; })()`;

export async function run(ctx) {
  const { send, evalJs, setViewport, openHarness, check, URL_HARNESS, screenshot } = ctx;
  await send("Page.navigate", { url: "about:blank" });
  await sleepLocal(150);
  await setViewport(send, 1400, 900);
  await openHarness(send, `${URL_HARNESS}?scenario=d5`);
  await evalJs(send, OPEN_SHEET);

  // ---- 設問の切り出し: 同じまとまりの小問は同じ範囲を見る
  await evalJs(send, chip(21));
  await sleepLocal(700);
  const a = await evalJs(send, QWIN);
  await evalJs(send, chip(23));
  await sleepLocal(700);
  const c = await evalJs(send, QWIN);
  check("d5: 設問の切り出しが出て、見出しに「3問中1問目」が出る", !!a && a.shown && a.head.includes("3問中1問目"), a);
  check("d5: ⓐ と ⓒ で切り出しの大きさが同じ(下の小問でも設問文の頭が切れない)",
    !!a && !!c && a.w === c.w && a.h === c.h, { a, c });
  check("d5: 強調される枠は、いま選んでいる小問だけ(ⓐ → ⓒ)",
    !!a && !!c && a.rimCount === 3 && a.active.join() === "ⓐ" && c.active.join() === "ⓒ", { a: a?.active, c: c?.active });
  // 用紙 1000x1400・画像2倍。左端 690(欄の左 −1%)〜右端 820(右隣の欄の左端)、上下はそのページの欄全体の帯 372〜1358
  check("d5: 範囲の右端は右隣のまとまりの欄の手前、上下はページの欄全体の帯(列の途中から始まる欄でも上が切れない)",
    !!a && Math.abs(a.w - 260) <= 3 && Math.abs(a.h - 1972) <= 3, a);
  check("d5: 縦長の切り出しも縦横比を保って表示される", !!c && c.ratioOk, c);

  // ---- 本文側へ寄せる(自動)
  await openHarness(send, `${URL_HARNESS}?scenario=d5`);
  await evalJs(send, OPEN_SHEET);
  await evalJs(send, chip(21));
  await sleepLocal(900);
  const auto = await evalJs(send, VIEW);
  check("d5: 縦長の欄を選ぶと拡大して右端(本文側)へ寄り、欄は見えている",
    auto.zoom >= 2 && auto.atRight && auto.rimVisible && !auto.hold, auto);

  // ---- 固定: 手で拡大したら、同じページの設問へ移っても動かさない
  await evalJs(send, zoomButton("−"));
  await sleepLocal(300);
  await evalJs(send, `(() => { ${SH}.querySelector(".es-viewer-scroll").scrollTo(0, 300); return true; })()`);
  await sleepLocal(300);
  const held = await evalJs(send, VIEW);
  await evalJs(send, chip(22));
  await sleepLocal(900);
  const afterMove = await evalJs(send, VIEW);
  check("d5: 手で縮小すると「固定中」が出る", held.hold === true, held);
  check("d5: 固定中は、同じページの設問へ移っても倍率とスクロール位置が変わらない",
    Math.abs(afterMove.zoom - held.zoom) < 0.01 && Math.abs(afterMove.left - held.left) <= 1 && Math.abs(afterMove.top - held.top) <= 1,
    { held, afterMove });
  const activeNow = await evalJs(send, `(() => ${SH}.querySelector(".es-rim.active")?.dataset.fieldId)()`);
  check("d5: 固定中でも、選んだ設問の枠は強調される", activeNow === "22", activeNow);

  // ---- 解除: 「固定中 ✕」で選んでいる設問へ寄せ直す
  await evalJs(send, `(() => { ${SH}.querySelector(".es-viewer-hold").click(); return true; })()`);
  await sleepLocal(900);
  const released = await evalJs(send, VIEW);
  check("d5: 「固定中 ✕」で解除され、選んでいる設問へ寄る", released.hold === false && released.rimVisible, released);

  // 「全体」でも解除される
  await evalJs(send, zoomButton("＋"));
  await sleepLocal(200);
  await evalJs(send, zoomButton("全体"));
  await sleepLocal(300);
  const fit = await evalJs(send, VIEW);
  check("d5: 「全体」で固定が解け、倍率が 100% に戻る", fit.hold === false && fit.zoom === 1, fit);

  await openHarness(send, `${URL_HARNESS}?scenario=d5`);
  await evalJs(send, OPEN_SHEET);
  await evalJs(send, chip(22));
  await sleepLocal(900);
  await screenshot(send, "d5-desktop.png");

  // ---- スマホ幅では設問の切り出しは出さない(上の用紙ペインが本文側へ寄るため)
  await setViewport(send, 430, 900);
  await openHarness(send, `${URL_HARNESS}?scenario=d5`);
  await evalJs(send, OPEN_SHEET);
  const narrow = await evalJs(send, `(() => { const b = ${SH}.querySelector(".es-qwin"); return b ? getComputedStyle(b).display : "none"; })()`);
  check("d5: スマホ幅では設問の切り出しを出さない", narrow === "none", narrow);
}
