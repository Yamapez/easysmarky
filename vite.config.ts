import { defineConfig, type Plugin } from "vite";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(
  readFileSync(resolve(__dirname, "package.json"), "utf-8"),
) as { version: string };

// スクショの部品。押されたときだけ読み込む別ファイル(本体には入れない)
const CAPTURE_URL = "https://yamapez.github.io/easysmarky/easysmarky.capture.js";

const USERSCRIPT_URL = "https://yamapez.github.io/easysmarky/easysmarky.user.js";

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         easysmarky
// @namespace    https://github.com/yamapez/easysmarky
// @version      ${pkg.version}
// @description  Smarkyのレポート入力をフォームUIで楽にする(下書き保存まで。提出は行いません)
// @match        https://digi-repo.smarky.jp/*
// @grant        none
// @run-at       document-idle
// @noframes
// @updateURL    ${USERSCRIPT_URL}
// @downloadURL  ${USERSCRIPT_URL}
// ==/UserScript==
`;

// minify(esbuild)は通常コメントを落とすため、banner は minify 後に付与する
function userscriptBanner(): Plugin {
  return {
    name: "easysmarky:userscript-banner",
    generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === "chunk") {
          chunk.code = USERSCRIPT_BANNER + chunk.code;
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isUserscript = mode === "userscript";
  // Android アプリ(android/)がページへ差し込む版。Pages から配り、APK にも写しを同梱する
  const isApp = mode === "app";
  // スクショの部品(src/diag/capture.ts)。html-to-image を含むので別ファイルにする
  const isCapture = mode === "capture";
  const entry = isUserscript
    ? "src/userscript.ts"
    : isApp
      ? "src/app.ts"
      : isCapture
        ? "src/diag/capture.ts"
        : "src/main.ts";
  const fileName = isUserscript
    ? "easysmarky.user.js"
    : isApp
      ? "easysmarky.app.js"
      : isCapture
        ? "easysmarky.capture.js"
        : "easysmarky.iife.js";
  return {
    plugins: isUserscript ? [userscriptBanner()] : [],
    define: {
      __EASYSMARKY_VERSION__: JSON.stringify(pkg.version),
      __EASYSMARKY_CAPTURE_URL__: JSON.stringify(CAPTURE_URL),
    },
    build: {
      lib: {
        entry: resolve(__dirname, entry),
        name: "EasySmarky",
        formats: ["iife"],
        fileName: () => fileName,
      },
      outDir: "dist",
      // userscript・app・capture ビルドは iife ビルドの後に走るので dist を消さない
      emptyOutDir: !isUserscript && !isApp && !isCapture,
      cssCodeSplit: false,
      minify: true,
    },
  };
});
