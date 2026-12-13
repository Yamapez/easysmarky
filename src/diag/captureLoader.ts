// スクショの部品(easysmarky.capture.js)を、押されたときだけ読み込む。
// 部品は html-to-image を含んで大きいので、本体のファイルには入れない。
import { diag } from "./log";

export interface CaptureOptions {
  /** 診断情報を事前入力したフォームの URL。入口が無効なら null */
  formUrl: () => string | null;
}

interface CaptureApi {
  run(shadow: ShadowRoot, opts: CaptureOptions): Promise<void>;
}

declare global {
  interface Window {
    __easysmarkyCapture?: CaptureApi;
    /** 検証用ハーネスが部品の場所を差し替えるときだけ使う */
    __easysmarkyCaptureUrl?: string;
  }
}

function loadScript(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = url;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("capture script failed to load"));
    document.head.appendChild(el);
  });
}

/** スクショを撮る。部品が読み込めなかったら例外(呼び出し側が利用者に知らせる) */
export async function runCapture(shadow: ShadowRoot, opts: CaptureOptions): Promise<void> {
  if (!window.__easysmarkyCapture) {
    await loadScript(window.__easysmarkyCaptureUrl ?? __EASYSMARKY_CAPTURE_URL__);
  }
  const api = window.__easysmarkyCapture;
  if (!api) throw new Error("capture api missing");
  diag("capture");
  await api.run(shadow, opts);
}
