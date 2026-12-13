export interface StripItem {
  id: number;
  page: number;
  label: string;
  /** 同じ大問・小問が続くあいだ見出しに出す前置き(例「問1 (1)」)。無ければ見出しは出さない */
  group?: string;
  /** チップに表示する短い名前(例「ア」)。無ければ label。label は読み上げ・ツールチップに使う */
  short?: string;
  /** easysmarkyでは編集できない設問。選べるが入力欄は出ない */
  locked: boolean;
}

export interface QuestionStripOptions {
  items: StripItem[];
  isFilled: (fieldId: number) => boolean;
  /** 入力が解答欄からはみ出している設問(保存は止めない。チップに印を付けて知らせる) */
  isOver?: (fieldId: number) => boolean;
  onSelect: (fieldId: number) => void;
}

export interface QuestionStripHandle {
  element: HTMLElement;
  /** 選択中の設問を変える。チップが見えるところまで横スクロールする */
  setActive: (fieldId: number | null) => void;
  /** 入力状況が変わったときにドットを塗り直す */
  refresh: () => void;
}

/**
 * 画面下部の設問ストリップ。ページ区切り付きで全設問を並べ、目次と進捗を兼ねる。
 */
export function createQuestionStrip(opts: QuestionStripOptions): QuestionStripHandle {
  const el = document.createElement("div");
  el.className = "es-strip";

  const chips = new Map<number, HTMLButtonElement>();
  let activeId: number | null = null;

  let lastPage: number | null = null;
  let lastGroup: string | null = null;
  // ページが1つだけのときは「1ページ」の見出しは要らない
  const multiPage = new Set(opts.items.map((item) => item.page)).size > 1;
  for (const item of opts.items) {
    const newPage = item.page !== lastPage;
    if (newPage && multiPage) {
      const pageLabel = document.createElement("span");
      pageLabel.className = "es-strip-page";
      pageLabel.textContent = `${item.page}ページ`;
      el.appendChild(pageLabel);
    }
    if (newPage) lastPage = item.page;
    // 前置きが変わったとき(ページが変わったときも)だけ見出しを出す。チップは違う部分だけにする
    const group = item.group ?? "";
    if (group && (newPage || group !== lastGroup)) {
      const groupLabel = document.createElement("span");
      groupLabel.className = "es-strip-group";
      groupLabel.textContent = group;
      el.appendChild(groupLabel);
    }
    lastGroup = group;

    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "es-strip-chip";
    chip.dataset.fieldId = String(item.id);
    const fullName = item.locked ? `${item.label}(編集不可)` : item.label;
    chip.dataset.fullName = fullName;
    chip.title = fullName;
    chip.setAttribute("aria-label", fullName);
    const dot = document.createElement("span");
    dot.className = "es-strip-dot";
    chip.appendChild(dot);
    const label = document.createElement("span");
    // 編集不可は、灰色と四角のドットで区別できる。表示は短く、名前(読み上げ)には残す
    label.textContent = item.short ?? item.label;
    chip.appendChild(label);
    const over = document.createElement("span");
    over.className = "es-strip-over";
    over.textContent = "!";
    over.title = "解答欄からはみ出しています";
    over.setAttribute("role", "img");
    over.setAttribute("aria-label", "解答欄からはみ出しています");
    over.hidden = true;
    chip.appendChild(over);
    chip.addEventListener("click", () => opts.onSelect(item.id));
    el.appendChild(chip);
    chips.set(item.id, chip);
  }

  function refresh(): void {
    for (const item of opts.items) {
      const chip = chips.get(item.id);
      if (!chip) continue;
      const dot = chip.querySelector(".es-strip-dot")!;
      const filled = opts.isFilled(item.id);
      chip.classList.toggle("locked", item.locked);
      chip.classList.toggle("active", item.id === activeId);
      dot.classList.toggle("locked", item.locked);
      dot.classList.toggle("filled", filled && !item.locked);
      const isOver = !item.locked && !!opts.isOver?.(item.id);
      chip.classList.toggle("over", isOver);
      (chip.querySelector(".es-strip-over") as HTMLElement).hidden = !isOver;
      // aria-label は中身より優先されるので、はみ出しの印は名前にも含める
      const full = chip.dataset.fullName ?? "";
      chip.setAttribute("aria-label", isOver ? `${full}(解答欄からはみ出しています)` : full);
    }
  }

  // 左右キーで隣のチップへフォーカスを移す(Tab で全チップを巡るのは遅いため)。
  // 選択(設問を開く)は Enter / Space に任せる。矢印で即座に開くと入力欄へ飛んでしまう。
  el.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || !target.classList.contains("es-strip-chip")) return;
    const ordered = [...chips.values()];
    const index = ordered.indexOf(target);
    if (index < 0) return;
    const next = ordered[index + (event.key === "ArrowRight" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.scrollIntoView({ block: "nearest", inline: "center" });
  });

  refresh();

  return {
    element: el,
    setActive(fieldId) {
      activeId = fieldId;
      refresh();
      if (fieldId != null) {
        chips.get(fieldId)?.scrollIntoView({ block: "nearest", inline: "center" });
      }
    },
    refresh,
  };
}
