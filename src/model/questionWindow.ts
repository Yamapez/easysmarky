import type { BaseSheetField } from "../api/types";
import type { SheetRect } from "./readingWindow";
import type { SheetSize } from "./sheetGeometry";

type Rim = [number, number, number, number];

/**
 * 設問文の切り出しの余白。用紙の幅・高さに対する割合。
 * 国語の設問文は、解答欄の列の**右**(縦書きの欄)または**上**(横書きの欄)に印字されている(実機で確認)。
 * 値は実機の用紙で確かめながら調整する。合わなくても、切り出しは見る補助で保存には影響しない。
 */
export const QUESTION_WINDOW = {
  /** 欄の外側(設問文と反対側)に足す余白 */
  behind: 0.01,
  /** 設問文の側に、隣のまとまりが無いときに広げる上限 */
  reach: 0.12,
  /** 設問文の側に、隣のまとまりがあるときの上限(隣の手前まで広げるが、これ以上は広げない) */
  reachMax: 0.5,
  /** 帯の上下(縦書き)・左右(横書き)に足す余白 */
  band: 0.02,
} as const;

/** 設問のまとまりの見出し部分。「11 ⓐ」→「11」。part が1つだけなら空(小問のない設問) */
export function fieldGroupName(raw: Pick<BaseSheetField, "part1" | "part2" | "part3">): string {
  const parts = [raw.part1, raw.part2, raw.part3].filter((p): p is string => p != null && p !== "");
  return parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
}

/**
 * 同じページで同じ設問文を共有する設問のまとまりの鍵。
 * 見出しがあれば「ページ + 見出し」、無ければその設問だけ(id)。
 */
export function fieldGroupKey(raw: Pick<BaseSheetField, "id" | "page" | "part1" | "part2" | "part3">): string {
  const name = fieldGroupName(raw);
  return name ? `${raw.page}|${name}` : `id:${raw.id}`;
}

function bbox(rims: Rim[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y, w, h] of rims) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + w);
    y1 = Math.max(y1, y + h);
  }
  return { x0, y0, x1, y1 };
}

/**
 * 設問のまとまり(groupRims)の設問文が入る範囲を求める。小問ごとではなくまとまり単位なので、
 * 縦に並んだ ⓐ〜ⓔ のどれを選んでも同じ範囲になる(下の欄でも設問文の頭が切れない)。
 *
 * - 縦長の欄(縦書き): 設問文は右。左端は欄の左、右端は「縦の範囲が重なる右隣のまとまりの左端」。
 *   上下は、まとまりではなく**そのページの欄全体の帯**にする(設問文は列の上端から始まり、
 *   欄は列の途中から始まることがあるため)
 * - 横長の欄: 設問文は上。上端は「横の範囲が重なる上のまとまりの下端」。左右はページの欄全体の帯
 *
 * otherRims は同じページの別のまとまりの欄。戻り値は用紙の内側に収まる。
 */
export function questionWindowRect(groupRims: Rim[], otherRims: Rim[], sheet: SheetSize): SheetRect | null {
  if (groupRims.length === 0 || !(sheet.width > 0) || !(sheet.height > 0)) return null;
  const q = QUESTION_WINDOW;
  const g = bbox(groupRims);
  const band = bbox([...groupRims, ...otherRims]);
  // 向きは、まとまり全体の外接矩形ではなく欄ごとの縦横で決める(短い縦の欄が横に並ぶ設問も縦書き)
  const tall = groupRims.filter(([, , w, h]) => h > w).length;
  const vertical = tall * 2 >= groupRims.length;

  let x0: number;
  let y0: number;
  let x1: number;
  let y1: number;
  if (vertical) {
    x0 = g.x0 - q.behind * sheet.width;
    const neighbours = otherRims.filter(([x, y, , h]) => x >= g.x1 - 1 && y < g.y1 && y + h > g.y0);
    const nearest = neighbours.length > 0 ? Math.min(...neighbours.map((r) => r[0])) : null;
    x1 = nearest != null ? Math.min(nearest, g.x1 + q.reachMax * sheet.width) : g.x1 + q.reach * sheet.width;
    y0 = band.y0 - q.band * sheet.height;
    y1 = band.y1 + q.band * sheet.height;
  } else {
    y1 = g.y1 + q.behind * sheet.height;
    const neighbours = otherRims.filter(([x, y, w, h]) => y + h <= g.y0 + 1 && x < g.x1 && x + w > g.x0);
    const nearest = neighbours.length > 0 ? Math.max(...neighbours.map((r) => r[1] + r[3])) : null;
    y0 = nearest != null ? Math.max(nearest, g.y0 - q.reachMax * sheet.height) : g.y0 - q.reach * sheet.height;
    x0 = band.x0 - q.band * sheet.width;
    x1 = band.x1 + q.band * sheet.width;
  }
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(sheet.width, x1);
  y1 = Math.min(sheet.height, y1);
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
