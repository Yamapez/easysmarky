// 不具合の報告に添える診断ログ。メモリの上だけに置き、localStorage にも外部にも自動では送らない。
// 「ご意見・不具合の報告」を開いたときに、本人が確かめられる形でフォームの事前入力に使う(feedback.ts)。
//
// 入れない物: 答えの文字・生徒コード・ID(sheet など)・学校の接頭辞・トークン。
// 取り違えを型で防ぐため、記録の関数は文字列を受け取らない(種別の列挙と数値だけ)。
// 例外は例外メッセージ(`diagError`)で、長さを切り、数字の並びを伏せる。

export type DiagKind =
  | "open" // オーバーレイを開いた
  | "screen:list" // 回の一覧
  | "screen:form" // 入力画面
  | "screen:settings" // 設定を開いた
  | "save:start"
  | "save:ok"
  | "save:blocked" // ガードで送らなかった(手書き・他所の変更・同意のあと増加)
  | "save:conflict"
  | "save:fail"
  | "api:fail"
  | "capture"; // スクショを撮った

const MAX_ENTRIES = 100;
const MAX_ERROR_LENGTH = 80;

interface Entry {
  /** 開いてからの経過秒 */
  t: number;
  /** 種別と、あれば数値(HTTP ステータスなど)と短い印 */
  text: string;
}

const startedAt = Date.now();
const entries: Entry[] = [];

function push(text: string): void {
  entries.push({ t: Math.round((Date.now() - startedAt) / 1000), text });
  if (entries.length > MAX_ENTRIES) entries.shift();
}

/** 種別と、あれば数値を1件記録する */
export function diag(kind: DiagKind, num?: number): void {
  push(num === undefined ? kind : `${kind}:${num}`);
}

/**
 * API の失敗を記録する。パスだけを残す: クエリは捨て、数字を含む区間は `:n` に、
 * 英小文字・数字・_ 以外は `?` に置き換える(学校の接頭辞や ID を残さないため)。
 */
export function diagApiFail(method: "GET" | "POST", path: string, status: number): void {
  const clean = path
    .split("?")[0]
    .split("/")
    .map((seg) => (/\d/.test(seg) ? ":n" : seg.replace(/[^a-z_]/g, "?")))
    .join("/");
  push(`api:fail:${method} ${clean} ${status}`);
}

/** 例外の記録。メッセージは短く切り、数字の並びは伏せる */
export function diagError(err: unknown): void {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : "non-error";
  push(`err:${msg.replace(/\d+/g, "#").replace(/\s+/g, " ").slice(0, MAX_ERROR_LENGTH)}`);
}

let installed = false;
/** easysmarky 由来の未処理の例外だけを記録する。二重に呼んでも1回だけ入れる */
export function installDiagHandlers(): void {
  if (installed) return;
  installed = true;
  const ours = (stack: string | undefined): boolean => !!stack && /easysmarky/.test(stack);
  window.addEventListener("error", (event) => {
    if (event.error instanceof Error && ours(event.error.stack)) diagError(event.error);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    if (reason instanceof Error && ours(reason.stack)) diagError(reason);
  });
}

/** 配布の種類。入口(main / userscript / app)が起動時に1回決める */
export type DiagSource = "bookmarklet" | "userscript" | "app";
let source: DiagSource | null = null;
export function setDiagSource(s: DiagSource): void {
  source = s;
}

/** 端末の大まかな種類。UA の全文は入れない(個人を絞り込みやすくなるため) */
function describeDevice(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "?";
  const browser = /Firefox\//.test(ua)
    ? "Firefox"
    : /Edg\//.test(ua)
      ? "Edge"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "?";
  return `${os} ${browser} ${window.innerWidth}x${window.innerHeight}`;
}

/**
 * フォームの事前入力に使う診断情報。エンコード後の長さが maxEncoded に収まるまで、
 * 古いログから削る(新しいものを残す)。
 */
export function buildDiagSummary(maxEncoded: number): string {
  const head = [`版: ${__EASYSMARKY_VERSION__}`, `種類: ${source ?? "?"}`, `端末: ${describeDevice()}`, "記録(秒:出来事):"];
  const lines = entries.map((e) => `${e.t}s ${e.text}`);
  const compose = (from: number): string => [...head, ...lines.slice(from)].join("\n");
  let from = 0;
  while (from < lines.length && encodeURIComponent(compose(from)).length > maxEncoded) from += 1;
  return compose(from);
}
