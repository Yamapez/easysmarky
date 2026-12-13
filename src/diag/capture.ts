// スクショの部品(easysmarky.capture.js)。設定の「スクショを撮る」が、押されたときだけ読み込む。
// オーバーレイの画面を画像にし、プレビューと「画像を保存」を出す。Smarky へも外部へも、何も送らない。
// 画像は本人が保存して、意見フォームに添付する。
import { toPng } from "html-to-image";
import type { CaptureOptions } from "./captureLoader";

const MASK_ATTR = "data-es-capture-mask";
/** 答えが写りうる所を伏せる。入力欄・解答欄の描画・用紙の画像・選んだ記号 */
const MASK_CSS = `
.es-textarea, .es-preview-overlay, .es-rim-text, .es-crop, .es-viewer-img, .es-viewer-canvas { visibility: hidden !important; }
.es-choice-btn { color: transparent !important; background: #fff !important; border-color: #c9d1d6 !important; }
`;

async function snapshot(shadow: ShadowRoot, hideAnswers: boolean): Promise<string> {
  const root = shadow.querySelector<HTMLElement>(".es-root");
  if (!root) throw new Error("overlay root not found");
  let mask: HTMLStyleElement | null = null;
  if (hideAnswers) {
    mask = document.createElement("style");
    mask.setAttribute(MASK_ATTR, "");
    mask.textContent = MASK_CSS;
    shadow.appendChild(mask);
  }
  try {
    const rect = root.getBoundingClientRect();
    return await toPng(root, {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      // 外部のフォントを取りに行かない(通信を増やさず、フォント CSS の読み込みで失敗しないため)
      skipFonts: true,
      cacheBust: false,
    });
  } finally {
    mask?.remove();
  }
}

function button(text: string, primary: boolean): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.style.cssText = primary
    ? "border:none;background:#1767A0;color:#fff;border-radius:6px;padding:8px 16px;font-size:14px;min-height:40px;font-family:inherit;"
    : "border:1px solid #1767A0;background:#fff;color:#1767A0;border-radius:6px;padding:8px 16px;font-size:14px;min-height:40px;font-family:inherit;";
  return b;
}

async function run(shadow: ShadowRoot, opts: CaptureOptions): Promise<void> {
  // 設定ダイアログは呼び出し側が閉じてある。プレビューは撮ったあとに作る
  let hide = true;
  let dataUrl = await snapshot(shadow, hide);

  const wrap = document.createElement("div");
  wrap.className = "es-capture";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", "スクショ");
  wrap.style.cssText =
    "position:fixed;inset:0;z-index:2147483002;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,30,36,0.55);";
  const box = document.createElement("div");
  box.style.cssText =
    "width:100%;max-width:460px;max-height:100%;overflow:auto;background:#fff;border-radius:10px;padding:16px;font-size:14px;color:#1d2b33;line-height:1.6;box-sizing:border-box;";

  const title = document.createElement("div");
  title.textContent = "スクショ";
  title.style.cssText = "font-size:16px;font-weight:700;margin-bottom:8px;";

  const img = document.createElement("img");
  img.alt = "撮った画面";
  img.src = dataUrl;
  img.style.cssText = "display:block;max-width:100%;max-height:50vh;margin:0 auto;border:1px solid #c9d1d6;";

  const hideRow = document.createElement("label");
  hideRow.style.cssText = "display:flex;align-items:center;gap:10px;min-height:44px;font-weight:600;cursor:pointer;margin-top:8px;";
  const hideBox = document.createElement("input");
  hideBox.type = "checkbox";
  hideBox.checked = true;
  hideBox.style.cssText = "width:20px;height:20px;margin:0;flex:none;";
  const hideText = document.createElement("span");
  hideText.textContent = "答えと用紙の画像を伏せる";
  hideRow.append(hideBox, hideText);
  const err = document.createElement("p");
  err.setAttribute("role", "alert");
  err.style.cssText = "margin:4px 0 0;font-size:13px;color:#a02622;";
  hideBox.addEventListener("change", async () => {
    hideBox.disabled = true;
    err.textContent = "";
    try {
      // 設定が閉じ、このプレビューが重なっている状態で撮り直す。プレビューは画面の外に出して写さない
      wrap.style.display = "none";
      // 撮れたときだけ状態を進める。失敗したら、画像と同じ(前の)状態にチェックを戻す
      const next = hideBox.checked;
      dataUrl = await snapshot(shadow, next);
      hide = next;
      img.src = dataUrl;
    } catch {
      hideBox.checked = hide;
      err.textContent = "撮り直せませんでした。";
    } finally {
      wrap.style.display = "flex";
      hideBox.disabled = false;
    }
  });

  const note = document.createElement("p");
  note.style.cssText = "margin:8px 0 0;font-size:13px;color:#5b666c;";
  note.textContent =
    "画像を保存して、意見のフォームの「スクショ」欄に添付してください。画像はこの端末に保存されるだけで、自動では送られません。伏せていない場合は、答えが写っていないか確かめてから添付してください。";

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:12px;";
  const closeBtn = button("閉じる", false);
  closeBtn.addEventListener("click", () => wrap.remove());
  const save = document.createElement("a");
  save.textContent = "画像を保存";
  save.setAttribute("role", "button");
  save.style.cssText =
    "display:inline-block;border:none;background:#1767A0;color:#fff;border-radius:6px;padding:0 16px;font-size:14px;min-height:40px;line-height:40px;text-decoration:none;";
  save.addEventListener("click", () => {
    save.href = dataUrl;
    save.download = `easysmarky-screenshot-${Date.now()}.png`;
  });
  const formUrl = opts.formUrl();
  actions.append(closeBtn);
  if (formUrl) {
    const open = document.createElement("a");
    open.textContent = "フォームを開く";
    open.href = formUrl;
    open.target = "_blank";
    open.rel = "noopener noreferrer";
    open.style.cssText =
      "display:inline-block;border:1px solid #1767A0;color:#1767A0;border-radius:6px;padding:0 16px;font-size:14px;min-height:40px;line-height:40px;text-decoration:none;background:#fff;";
    actions.append(open);
  }
  actions.append(save);

  wrap.addEventListener("click", (event) => {
    if (event.target === wrap) wrap.remove();
  });
  box.append(title, img, hideRow, err, note, actions);
  wrap.appendChild(box);
  shadow.appendChild(wrap);
}

window.__easysmarkyCapture = { run };
