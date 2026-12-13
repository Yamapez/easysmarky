// 意見・不具合の報告フォーム(Google フォーム)への入口。
// フォームの公開 URL と、診断情報を入れる欄の entry ID は、フォームを作ったあとにここへ入れる。
// どちらかが空のあいだは、設定ダイアログに入口を出さない(仮のリンクを配らないため)。
import { buildDiagSummary } from "./log";

/** フォームの公開 URL。例: https://docs.google.com/forms/d/e/XXXX/viewform */
export const FEEDBACK_FORM_URL = "";
/** 診断情報の欄の entry ID。フォームの「事前入力した URL を取得」で出る `entry.123456789` */
export const FEEDBACK_DIAG_ENTRY = "";

/** 診断情報を URL にエンコードしたあとの上限。長いと開けなくなるサーバーがあるため控えめにする */
const MAX_ENCODED_SUMMARY = 1500;

declare global {
  interface Window {
    /** 検証用ハーネスがフォームの場所を差し替えるときだけ使う */
    __easysmarkyFeedbackForm?: { url: string; entry: string };
  }
}

function target(): { url: string; entry: string } {
  return window.__easysmarkyFeedbackForm ?? { url: FEEDBACK_FORM_URL, entry: FEEDBACK_DIAG_ENTRY };
}

export function feedbackAvailable(): boolean {
  const t = target();
  return t.url !== "" && t.entry !== "";
}

/** 診断情報を事前入力した、フォームの URL。入口が無効なら null */
export function feedbackUrl(): string | null {
  if (!feedbackAvailable()) return null;
  const t = target();
  const params = `usp=pp_url&${encodeURIComponent(t.entry)}=${encodeURIComponent(buildDiagSummary(MAX_ENCODED_SUMMARY))}`;
  return `${t.url}${t.url.includes("?") ? "&" : "?"}${params}`;
}
