devmode();
ungroovy();


// =================================================================================================
// OMNINOTEBOOK
// -------------------------------------------------------------------------------------------------
// omninotebook(url, titulo, w, h, x, y)
//   Abre o notebook computacional numa janela "doc". Se `url` for informada, o documento é
//   carregado como faz o parâmetro ?load= do notebook. Todos os parâmetros são opcionais.
//   O título padrão é "OmniNotebook" (se já existir, vira "OmniNotebook 2", "OmniNotebook 3"...).
//
// Troca de dados: usa o mecanismo do próprio Canvas Infinito (datain / dataout / linkdata).
//   Toda janela de notebook nasce com as duas portas (entrada à esquerda, saída à direita).
//   - Entrada: o que chegar por datain vira a global $_DATA (e $_DATAORIGIN guarda a origem);
//     em seguida as células são reexecutadas. Também dispara window "datain" (e.detail.data/.from).
//   - Saída: se uma célula atribuir $_DATAOUT (ex.: $_DATAOUT = resultado), o valor é enviado
//     com dataout(id).send(...) ao fim de cada execução do notebook — e também quando
//     $_DATAOUT mudar depois, em código assíncrono.
//   Ligue por linkdata("Origem", "OmniNotebook") / linkdata("OmniNotebook", "Destino") ou
//   arrastando da bolinha de saída até a de entrada.
// =================================================================================================
(function () {
  "use strict";

  // Código-fonte do notebook, embutido como string JSON ("<" escapado como < para não
  // encerrar este <script>). Para atualizar o notebook, substitua esta string inteira.
  var OMNINOTEBOOK_SOURCE = "\u003c!doctype html>\n\u003chtml lang=\"pt-BR\">\n\u003chead>\n\u003cmeta charset=\"utf-8\">\n\u003cmeta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n\u003ctitle>Notebook\u003c/title>\n\n\u003cstyle>\n  :root{\n    --text:#242424;\n    --muted:#8a8a8a;\n    --line:#e8e8e8;\n    --hover:#f4f4f4;\n    --code:#f8f8f7;\n    --accent:#4b72d8;\n    --error:#b42318;\n  }\n\n  *{box-sizing:border-box}\n\n  /* Scrollbars globais */\n  *{\n    /* scrollbar-color:var(--accent) transparent; */\n  }\n\n  *::-webkit-scrollbar{\n    width:10px;\n    height:10px;\n    background-color:transparent;\n  }\n\n  *::-webkit-scrollbar-track{\n    background-color:transparent;\n  }\n\n  *::-webkit-scrollbar-button{\n    display:none;\n    width:0;\n    height:0;\n  }\n\n  *::-webkit-scrollbar-thumb{\n    background-color:transparent;\n    background-image:repeating-linear-gradient(45deg, transparent 0, transparent 1px, var(--accent) 0, var(--accent) 25%);\n    background-size:4px 4px;\n    opacity:.5;\n  }\n\n  *::-webkit-scrollbar-thumb:hover,\n  *::-webkit-scrollbar-thumb:active{\n    opacity:1;\n  }\n\n  body{\n    margin:0;\n    background:white;\n    color:var(--text);\n    font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Helvetica,Arial,sans-serif;\n    font-size:15px;\n  }\n\n  #document{\n    width:min(900px,calc(100vw - 48px));\n    margin:70px auto 160px;\n  }\n\n  .cell{\n    position:relative;\n    display:grid;\n    grid-template-columns:36px minmax(0,1fr);\n    min-height:38px;\n  }\n\n  .gutter{\n    position:relative;\n    user-select:none;\n    cursor:grab;\n  }\n\n  .gutter:active{cursor:grabbing}\n\n  .gutter::before{\n    content:\"\";\n    position:absolute;\n    left:12px;\n    top:12px;\n    width:3px;\n    height:3px;\n    border-radius:50%;\n    background:transparent;\n    box-shadow:\n      0 6px 0 transparent,0 12px 0 transparent,\n      5px 0 0 transparent,5px 6px 0 transparent,5px 12px 0 transparent;\n  }\n\n  .gutter:hover::before{\n    background:#b8b8b8;\n    box-shadow:\n      0 6px 0 #b8b8b8,0 12px 0 #b8b8b8,\n      5px 0 0 #b8b8b8,5px 6px 0 #b8b8b8,5px 12px 0 #b8b8b8;\n  }\n\n  .cell-content{\n    min-width:0;\n    padding:0 0 14px;\n  }\n\n  .code-row{\n    display:grid;\n    grid-template-columns:36px 34px minmax(0,1fr);\n    column-gap:0;\n    align-items:start;\n    margin-left:-36px;\n  }\n\n  .code-controls{\n    display:flex;\n    flex-direction:column;\n    align-items:center;\n    gap:3px;\n    padding-top:7px;\n    color:#a0a0a0;\n  }\n\n  .cell-type{\n    font-size:9px;\n    line-height:1;\n    color:#999;\n    writing-mode:vertical-rl;\n    transform:rotate(180deg);\n    letter-spacing:.02em;\n    user-select:none;\n  }\n\n  .code-toggle{\n    width:22px;\n    height:22px;\n    padding:0;\n    border:0;\n    border-radius:4px;\n    background:transparent;\n    color:#999;\n    cursor:pointer;\n    font-size:12px;\n    line-height:22px;\n  }\n\n  .code-toggle:hover{\n    background:#f1f1f1;\n    color:#555;\n  }\n\n  .code-hidden .code-editor{\n    display:none;\n  }\n\n  .code-hidden .code-controls{\n    padding-top:0;\n    height:22px;\n  }\n\n  .code-hidden .cell-type{\n    display:none;\n  }\n\n  .code-hidden .code-row{\n    min-height:22px;\n    height:22px;\n  }\n\n  textarea{\n    display:block;\n    width:100%;\n    min-height:38px;\n    padding:7px 0;\n    margin:0;\n    border:0;\n    outline:none;\n    resize:none;\n    overflow:hidden;\n    background:transparent;\n    color:var(--text);\n    font:inherit;\n    line-height:1.55;\n  }\n\n  .code-editor{\n    position:relative;\n    margin-left:7px;\n    border-radius:5px;\n    overflow:hidden;\n    background:#aaaaaa26;\n  }\n\n  .code-editor pre,\n  .code-editor textarea{\n    margin:0;\n    padding:9px 13px;\n    width:100%;\n    min-height:38px;\n    border:0;\n    font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,\"Liberation Mono\",monospace;\n    font-size:13px;\n    line-height:1.55;\n    tab-size:2;\n    white-space:pre-wrap;\n    overflow:auto;\n    word-break:normal;\n  }\n\n  .code-editor pre{\n    position:relative;\n    z-index:1;\n    pointer-events:none;\n    min-height:100%;\n    \n  }\n\n  .code-editor pre code{\n    font:inherit;\n    white-space:inherit;\n    word-break:inherit;\n  }\n\n  .code-editor textarea{\n    position:absolute;\n    z-index:2;\n    inset:0;\n    height:100%;\n    resize:none;\n    outline:none;\n    background:transparent;\n    color:transparent;\n    -webkit-text-fill-color:transparent;\n    caret-color:var(--text);\n    overflow:hidden;\n  }\n\n  .code-editor textarea::selection{\n    background:rgba(75,114,216,.25);\n    -webkit-text-fill-color:transparent;\n  }\n\n  .code-editor:focus-within{\n    box-shadow:inset 0 0 0 1px #e2e2e2;\n  }\n\n  .output{\n    margin:0 0 6px;\n    padding:0 13px 10px;\n    border-left:2px solid transparent;\n    color:#303030;\n    transition:border-color .12s ease;\n  }\n\n  .cell-content:hover .output{\n    border-left-color:transparent;\n  }\n\n  .cell-content:has(.output:hover) .output,\n  .cell-content:has(.code-editor:hover) .output{\n    border-left-color:#ececec;\n  }\n\n  .output:empty{display:none}\n\n  .output-item{\n    padding:4px 0;\n    overflow:auto;\n  }\n\n  .output-item + .output-item{\n    border-top:1px solid var(--line);\n  }\n\n  .output pre{\n    margin:0;\n    white-space:pre-wrap;\n    word-break:break-word;\n    font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  }\n\n  .output .text{white-space:pre-wrap}\n\n  .output table{\n    border-collapse:collapse;\n    font-size:13px;\n  }\n\n  .output th,.output td{\n    border:1px solid #ddd;\n    padding:4px 8px;\n    text-align:left;\n  }\n\n  .error{\n    color:var(--error);\n    white-space:pre-wrap;\n    font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  }\n\n  .empty-cell{min-height:44px}\n\n  .empty-cell textarea{\n    color:transparent;\n    caret-color:var(--text);\n  }\n\n  .empty-cell textarea:focus{\n    background:#fafafa;\n    border-radius:5px;\n  }\n\n  .dragging{opacity:.35}\n\n  .drag-over{\n    position:relative;\n  }\n\n  .drag-over::before{\n    content:\"\";\n    position:absolute;\n    left:36px;\n    right:0;\n    top:-4px;\n    height:2px;\n    background:var(--accent);\n    border-radius:2px;\n    z-index:5;\n  }\n\n  .cell-tools{\n    position:absolute;\n    right:4px;\n    top:4px;\n    display:none;\n    gap:3px;\n    z-index:3;\n  }\n\n  .cell:hover .cell-tools,\n  .cell:focus-within .cell-tools{\n    display:flex;\n  }\n\n  .tool{\n    border:0;\n    background:white;\n    color:#888;\n    border-radius:4px;\n    width:25px;\n    height:25px;\n    cursor:pointer;\n    font-size:13px;\n  }\n\n  .tool:hover{\n    background:var(--hover);\n    color:#333;\n  }\n\n  /* Menu contextual do gutter */\n  #context-menu{\n    position:fixed;\n    z-index:1000;\n    display:none;\n    min-width:190px;\n    padding:5px;\n    background:white;\n    border:1px solid #ddd;\n    border-radius:8px;\n    box-shadow:0 8px 28px rgba(0,0,0,.14);\n  }\n\n  #context-menu.open{display:block}\n\n  .menu-title{\n    padding:6px 9px 5px;\n    color:#999;\n    font-size:10px;\n    text-transform:uppercase;\n    letter-spacing:.08em;\n  }\n\n  .menu-item{\n    display:flex;\n    align-items:center;\n    gap:9px;\n    width:100%;\n    padding:7px 9px;\n    border:0;\n    border-radius:5px;\n    background:transparent;\n    cursor:pointer;\n    color:#333;\n    text-align:left;\n    font:13px inherit;\n  }\n\n  .menu-item:hover{background:#f3f4f6}\n\n  .menu-item.active{\n    background:#edf2ff;\n    color:#315cc2;\n  }\n\n  .menu-icon{\n    width:20px;\n    color:#777;\n    font:11px ui-monospace,monospace;\n  }\n\n  @media(max-width:600px){\n    #document{\n      width:calc(100vw - 24px);\n      margin-top:35px;\n    }\n\n    .cell{grid-template-columns:28px minmax(0,1fr)}\n    .gutter::before{left:7px}\n    .drag-over::before{left:28px}\n    .cell-type{left:28px}\n  }\n\u003c/style>\n\n\u003clink id=\"highlight-theme\" rel=\"stylesheet\"\n      href=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css\">\n\n\u003cscript src=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/highlight.min.js\">\u003c/script>\n\n\u003c!-- Markdown -> HTML -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/marked/marked.min.js\">\u003c/script>\n\n\u003c!-- TypeScript -> JavaScript -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/typescript@5.9.2/lib/typescript.min.js\">\u003c/script>\n\n\u003c!-- p5.js -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/p5@1.11.10/lib/p5.min.js\">\u003c/script>\n\n\n\u003cstyle id=\"notebook-theme-system\">\n:root{\n  --theme-bg:#ffffff;\n  --theme-text:#242424;\n  --theme-muted:#8a8a8a;\n  --theme-line:#e8e8e8;\n  --theme-hover:#f4f4f4;\n  --theme-code:#f8f8f7;\n  --theme-accent:#4b72d8;\n  --theme-secondary:#6a5acd;\n  --theme-error:#b42318;\n}\nbody{background:var(--theme-bg);color:var(--theme-text)}\n.code-editor{background:#aaaaaa26}\n.code-editor pre{background:transparent !important}\n.code-editor pre code.hljs{background:transparent !important;color:var(--theme-text)}\n.code-toggle:hover{background:var(--theme-hover);color:var(--theme-text)}\n.output{color:var(--theme-text);border-left-color:transparent}\n.context-menu{background:var(--theme-bg);color:var(--theme-text);border-color:var(--theme-line)}\n.menu-item{color:var(--theme-text)}\n.menu-item:hover{background:var(--theme-hover)}\n.menu-item.active{background:var(--theme-hover);color:var(--theme-accent)}\n.cell-type{color:var(--theme-muted)}\n.cell-type:hover{color:var(--theme-text)}\n.gutter:hover::before{background:var(--theme-muted);box-shadow:0 6px 0 var(--theme-muted),0 12px 0 var(--theme-muted),5px 0 0 var(--theme-muted),5px 6px 0 var(--theme-muted),5px 12px 0 var(--theme-muted)}\n.error{color:var(--theme-error)}\n.markdown-output a{color:var(--theme-accent)}\n::selection{background:var(--theme-accent);color:var(--theme-bg)}\n\u003c/style>\n\n\u003c/head>\n\n\u003cbody>\n\u003cinput id=\"local-notebook-import\" type=\"file\" accept=\".html,.htm,text/html\" hidden>\n\u003cstyle id=\"notebook-global-css\">\u003c/style>\n\u003cmain id=\"document\">\u003c/main>\n\n\u003cdiv id=\"context-menu\">\n  \u003cdiv class=\"menu-title\">Tipo da célula\u003c/div>\n  \u003cbutton class=\"menu-item\" data-type=\"javascript\">\n    \u003cspan class=\"menu-icon\">JS\u003c/span> JavaScript\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"typescript\">\n    \u003cspan class=\"menu-icon\">TS\u003c/span> TypeScript\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"p5\">\n    \u003cspan class=\"menu-icon\">p5\u003c/span> P5.js\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"html\">\n    \u003cspan class=\"menu-icon\">&lt;/&gt;\u003c/span> HTML\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"css\">\n    \u003cspan class=\"menu-icon\">CSS\u003c/span> CSS\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"markdown\">\n    \u003cspan class=\"menu-icon\">MD\u003c/span> Markdown\n  \u003c/button>\n\u003c/div>\n\n\u003cscript>\n(() => {\n  \"use strict\";\n\n  const root = document.querySelector(\"#document\");\n  const contextMenu = document.querySelector(\"#context-menu\");\n\n  const cells = [];\n  let nextId = 1;\n  let draggedId = null;\n  let activeCellId = null;\n  let contextCellId = null;\n\n  const STORAGE_KEY = \"vanilla-notebook-document-v1\";\n\n  const HIGHLIGHT_CDN =\n    \"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/\";\n\n  // Nomes amigáveis podem ser usados diretamente em ?temptheme=...\n  // Também aceitamos o caminho relativo de qualquer tema disponível no\n  // pacote do Highlight.js, por exemplo:\n  // ?temptheme=base16%2Fgruvbox-dark-hard\n  const THEME_ALIASES = {\n    \"auto\": null,\n    \"light\": \"github\",\n    \"github\": \"github\",\n    \"github dark\": \"github-dark\",\n    \"github-dark\": \"github-dark\",\n    \"github dark dimmed\": \"github-dark-dimmed\",\n    \"dracula\": \"dracula\",\n    \"nord\": \"nord\",\n    \"monokai\": \"monokai\",\n    \"one dark\": \"atom-one-dark\",\n    \"one-dark\": \"atom-one-dark\",\n    \"solarized dark\": \"solarized-dark\",\n    \"solarized-dark\": \"solarized-dark\",\n    \"solarized light\": \"solarized-light\",\n    \"solarized-light\": \"solarized-light\",\n    \"gruvbox dark\": \"base16/gruvbox-dark-medium\",\n    \"gruvbox-dark\": \"base16/gruvbox-dark-medium\",\n    \"gruvbox light\": \"base16/gruvbox-light-medium\",\n    \"gruvbox-light\": \"base16/gruvbox-light-medium\"\n  };\n\n  function normalizeThemeName(value){\n    return String(value || \"\")\n      .trim()\n      .replace(/\\.css$/i, \"\")\n      .replace(/\\s+/g, \" \")\n      .toLowerCase();\n  }\n\n  function resolveHighlightTheme(value){\n    let raw = String(value || \"\").trim();\n    if(!raw || normalizeThemeName(raw) === \"auto\"){\n      return window.matchMedia(\"(prefers-color-scheme: dark)\").matches\n        ? \"github-dark\"\n        : \"github\";\n    }\n\n    const normalized = normalizeThemeName(raw);\n    if(THEME_ALIASES[normalized]) return THEME_ALIASES[normalized];\n\n    // Permite qualquer nome de arquivo/caminho existente no diretório\n    // de estilos do Highlight.js.\n    return raw\n      .replace(/^styles\\//i, \"\")\n      .replace(/\\.css$/i, \"\")\n      .replace(/^\\/+|\\/+$/g, \"\");\n  }\n\n  function hexToRgb(value){\n    const m = String(value || \"\").trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);\n    if(!m) return null;\n    const h = m[1].length === 3 ? m[1].split(\"\").map(x => x+x).join(\"\") : m[1];\n    return {\n      r: parseInt(h.slice(0,2),16),\n      g: parseInt(h.slice(2,4),16),\n      b: parseInt(h.slice(4,6),16)\n    };\n  }\n\n  function rgbToHex(rgb){\n    const c = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2,\"0\");\n    return \"#\" + c(rgb.r) + c(rgb.g) + c(rgb.b);\n  }\n\n  function mixColors(a, b, amount){\n    const ca = hexToRgb(a), cb = hexToRgb(b);\n    if(!ca || !cb) return a || b;\n    return rgbToHex({\n      r: ca.r + (cb.r-ca.r)*amount,\n      g: ca.g + (cb.g-ca.g)*amount,\n      b: ca.b + (cb.b-ca.b)*amount\n    });\n  }\n\n  function createHighlightProbe(){\n    const host = document.createElement(\"div\");\n    host.setAttribute(\"aria-hidden\", \"true\");\n    host.style.cssText =\n      \"position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;\" +\n      \"overflow:hidden;pointer-events:none;opacity:0;\";\n    host.innerHTML =\n      '\u003cpre class=\"hljs\">\u003ccode class=\"hljs\">' +\n        '\u003cspan class=\"hljs-comment\">comment\u003c/span>' +\n        '\u003cspan class=\"hljs-keyword\">keyword\u003c/span>' +\n        '\u003cspan class=\"hljs-string\">string\u003c/span>' +\n        '\u003cspan class=\"hljs-number\">123\u003c/span>' +\n        '\u003cspan class=\"hljs-built_in\">built_in\u003c/span>' +\n        '\u003cspan class=\"hljs-title\">title\u003c/span>' +\n        '\u003cspan class=\"hljs-deletion\">deletion\u003c/span>' +\n      '\u003c/code>\u003c/pre>';\n    document.body.appendChild(host);\n    return host;\n  }\n\n  function readHighlightColors(){\n    const probe = createHighlightProbe();\n    const code = probe.querySelector(\"code\");\n    const read = selector => {\n      const el = probe.querySelector(selector);\n      if(!el) return null;\n      const cs = getComputedStyle(el);\n      return cs.color && cs.color !== \"rgba(0, 0, 0, 0)\" ? cs.color : null;\n    };\n    const bg = getComputedStyle(code).backgroundColor;\n    const text = read(\"code\") || getComputedStyle(code).color;\n    const comment = read(\".hljs-comment\") || text;\n    const keyword = read(\".hljs-keyword\") || text;\n    const string = read(\".hljs-string\") || keyword;\n    const deletion = read(\".hljs-deletion\") || keyword;\n\n    document.body.removeChild(probe);\n\n    function cssColorToHex(value, fallback){\n      const m = String(value || \"\").match(\n        /^rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/\n      );\n      return m ? rgbToHex({r:+m[1],g:+m[2],b:+m[3]}) : fallback;\n    }\n\n    const bgHex = cssColorToHex(bg, getComputedStyle(document.body).backgroundColor);\n    const textHex = cssColorToHex(text, \"#242424\");\n    const mutedHex = cssColorToHex(comment, mixColors(textHex,bgHex,.55));\n    const accentHex = cssColorToHex(keyword, \"#4b72d8\");\n    const secondaryHex = cssColorToHex(string, accentHex);\n    const errorHex = cssColorToHex(deletion, \"#b42318\");\n\n    return {\n      bg: bgHex,\n      text: textHex,\n      muted: mutedHex,\n      line: mixColors(bgHex, textHex, .16),\n      hover: mixColors(bgHex, textHex, .07),\n      code: bgHex,\n      accent: accentHex,\n      secondary: secondaryHex,\n      error: errorHex\n    };\n  }\n\n  function applyTheme(requested){\n    const highlightName = resolveHighlightTheme(requested);\n    const highlightLink = document.getElementById(\"highlight-theme\");\n\n    if(highlightLink){\n      const desiredHref = HIGHLIGHT_CDN + highlightName + \".min.css\";\n      if(highlightLink.getAttribute(\"href\") !== desiredHref){\n        highlightLink.href = desiredHref;\n      }\n      const sync = () => syncNotebookToHighlightTheme();\n      highlightLink.addEventListener(\"load\", sync, {once:true});\n      highlightLink.addEventListener(\"error\", () => {\n        // Se um nome arbitrário não existir, voltamos ao GitHub.\n        if(highlightName !== \"github\"){\n          highlightLink.href = HIGHLIGHT_CDN + \"github.min.css\";\n          highlightLink.addEventListener(\"load\", sync, {once:true});\n        }\n      }, {once:true});\n    }\n\n    document.documentElement.dataset.theme = highlightName;\n    // Aplica imediatamente uma paleta provisória derivada do tema anterior.\n    syncNotebookToHighlightTheme();\n  }\n\n  function syncNotebookToHighlightTheme(){\n    if(!document.body) return;\n    const t = readHighlightColors();\n    const rootStyle = document.documentElement.style;\n\n    rootStyle.setProperty(\"--theme-bg\", t.bg);\n    rootStyle.setProperty(\"--theme-text\", t.text);\n    rootStyle.setProperty(\"--theme-muted\", t.muted);\n    rootStyle.setProperty(\"--theme-line\", t.line);\n    rootStyle.setProperty(\"--theme-hover\", t.hover);\n    rootStyle.setProperty(\"--theme-code\", t.code);\n    rootStyle.setProperty(\"--theme-accent\", t.accent);\n    rootStyle.setProperty(\"--theme-secondary\", t.secondary);\n    rootStyle.setProperty(\"--theme-error\", t.error);\n\n    // Compatibilidade com o CSS original do notebook.\n    rootStyle.setProperty(\"--text\", t.text);\n    rootStyle.setProperty(\"--muted\", t.muted);\n    rootStyle.setProperty(\"--line\", t.line);\n    rootStyle.setProperty(\"--hover\", t.hover);\n    rootStyle.setProperty(\"--code\", t.code);\n    rootStyle.setProperty(\"--accent\", t.accent);\n    rootStyle.setProperty(\"--error\", t.error);\n  }\n\n  const urlTheme = new URLSearchParams(window.location.search).get(\"temptheme\");\n  if(document.readyState === \"loading\"){\n    document.addEventListener(\"DOMContentLoaded\", () => applyTheme(urlTheme || \"auto\"), {once:true});\n  }else{\n    applyTheme(urlTheme || \"auto\");\n  }\n\n  function saveDocument() {\n    try {\n      localStorage.setItem(STORAGE_KEY, JSON.stringify({\n        nextId,\n        cells: cells.map(cell => ({\n          id: cell.id,\n          code: cell.code,\n          type: cell.type,\n          hidden: !!cell.hidden\n        }))\n      }));\n    } catch (error) {\n      console.warn(\"Não foi possível salvar o documento no localStorage.\", error);\n    }\n  }\n\n  function loadDocument() {\n    try {\n      const raw = localStorage.getItem(STORAGE_KEY);\n      if (!raw) return false;\n\n      const saved = JSON.parse(raw);\n      if (!saved || !Array.isArray(saved.cells) || !saved.cells.length) return false;\n\n      cells.length = 0;\n      saved.cells.forEach(savedCell => {\n        cells.push({\n          id: savedCell.id || \"cell-\" + nextId++,\n          code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n          type: savedCell.type || \"javascript\",\n          hidden: !!savedCell.hidden,\n          output: []\n        });\n      });\n\n      nextId = Math.max(\n        Number(saved.nextId) || 1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n\n      ensureTrailingEmptyCell();\n      return true;\n    } catch (error) {\n      console.warn(\"Não foi possível restaurar o documento do localStorage.\", error);\n      return false;\n    }\n  }\n\n  function createCell(code = \"\", type = \"javascript\") {\n    return {\n      id: \"cell-\" + nextId++,\n      code,\n      type,\n      output: []\n    };\n  }\n\n  cells.push(createCell(\n`const numeros = [1, 2, 3, 4, 5];\n\ndisplay(numeros);`,\n    \"javascript\"\n  ));\n\n  cells.push(createCell(\n`const quadrados = numeros.map(n => n * n);\n\ndisplay(quadrados);`,\n    \"javascript\"\n  ));\n\n  cells.push(createCell(\"\", \"javascript\"));\n\n  const restoredFromStorage = loadDocument();\n\n  function isLastCell(cell) {\n    return cells[cells.length - 1] === cell;\n  }\n\n  function ensureTrailingEmptyCell() {\n    if (!cells.length || cells[cells.length - 1].code.trim() !== \"\") {\n      const previous = cells[cells.length - 1];\n      cells.push(createCell(\"\", previous ? previous.type : \"javascript\"));\n    }\n\n    while (\n      cells.length > 1 &&\n      cells[cells.length - 1].code.trim() === \"\" &&\n      cells[cells.length - 2].code.trim() === \"\"\n    ) {\n      cells.splice(cells.length - 2, 1);\n    }\n  }\n\n  function resizeTextarea(ta) {\n    ta.style.height = \"auto\";\n    ta.style.height = Math.max(38, ta.scrollHeight) + \"px\";\n  }\n\n  function escapeHtml(value) {\n    return String(value).replace(/[&\u003c>\"']/g, char => ({\n      \"&\":\"&amp;\",\n      \"\u003c\":\"&lt;\",\n      \">\":\"&gt;\",\n      '\"':\"&quot;\",\n      \"'\":\"&#39;\"\n    }[char]));\n  }\n\n  function renderValue(value) {\n    if (value instanceof Error) {\n      return `\u003cdiv class=\"error\">${escapeHtml(value.stack || value.message)}\u003c/div>`;\n    }\n\n    if (value instanceof Node) {\n      const wrapper = document.createElement(\"div\");\n      wrapper.appendChild(value.cloneNode(true));\n      return wrapper.innerHTML;\n    }\n\n    if (value === null) return \"\u003cpre>null\u003c/pre>\";\n    if (value === undefined) return \"\u003cpre>undefined\u003c/pre>\";\n\n    if (typeof value === \"string\") {\n      return `\u003cdiv class=\"text\">${escapeHtml(value)}\u003c/div>`;\n    }\n\n    if (typeof value === \"object\") {\n      try {\n        return `\u003cpre>${escapeHtml(JSON.stringify(value, null, 2, (_, v) =>\n          typeof v === \"bigint\" ? v.toString() + \"n\" : v\n        ))}\u003c/pre>`;\n      } catch {\n        return `\u003cpre>${escapeHtml(String(value))}\u003c/pre>`;\n      }\n    }\n\n    return `\u003cpre>${escapeHtml(String(value))}\u003c/pre>`;\n  }\n\n  function languageFor(type) {\n    return {\n      javascript: \"javascript\",\n      typescript: \"typescript\",\n      p5: \"javascript\",\n      html: \"xml\",\n      markdown: \"markdown\"\n    }[type] || \"javascript\";\n  }\n\n  function highlightCode(code, type) {\n    const language = languageFor(type);\n    const value = code || \" \";\n\n    try {\n      return hljs.highlight(value, { language }).value;\n    } catch {\n      return escapeHtml(value);\n    }\n  }\n\n  function closeContextMenu() {\n    contextMenu.classList.remove(\"open\");\n    contextCellId = null;\n  }\n\n  function openContextMenu(event, cell) {\n    event.preventDefault();\n    event.stopPropagation();\n\n    contextCellId = cell.id;\n\n    contextMenu.querySelectorAll(\".menu-item\").forEach(item => {\n      item.classList.toggle(\"active\", item.dataset.type === cell.type);\n    });\n\n    contextMenu.classList.add(\"open\");\n\n    const margin = 8;\n    const rect = contextMenu.getBoundingClientRect();\n\n    let x = event.clientX;\n    let y = event.clientY;\n\n    if (x + rect.width > window.innerWidth - margin) {\n      x = window.innerWidth - rect.width - margin;\n    }\n\n    if (y + rect.height > window.innerHeight - margin) {\n      y = window.innerHeight - rect.height - margin;\n    }\n\n    contextMenu.style.left = Math.max(margin, x) + \"px\";\n    contextMenu.style.top = Math.max(margin, y) + \"px\";\n  }\n\n  contextMenu.addEventListener(\"click\", event => {\n    const item = event.target.closest(\".menu-item\");\n    if (!item || !contextCellId) return;\n\n    const cell = cells.find(c => c.id === contextCellId);\n    if (!cell) return;\n\n    const oldType = cell.type;\n    const newType = item.dataset.type;\n\n    cell.type = newType;\n    closeContextMenu();\n    render();\n\n    // Mantém a posição do cursor quando possível.\n    if (cell.code.trim()) focusCell(cell.id);\n  });\n\n  document.addEventListener(\"mousedown\", event => {\n    if (!contextMenu.contains(event.target)) closeContextMenu();\n  });\n\n  window.addEventListener(\"scroll\", closeContextMenu, true);\n  window.addEventListener(\"resize\", closeContextMenu);\n\n  function focusCell(id) {\n    requestAnimationFrame(() => {\n      const ta = document.querySelector(`[data-id=\"${id}\"] textarea`);\n      if (!ta) return;\n\n      ta.focus();\n      ta.selectionStart = ta.selectionEnd = ta.value.length;\n      resizeTextarea(ta);\n    });\n  }\n\n  /*\n   * -------------------------\n   * JavaScript / TypeScript\n   * -------------------------\n   */\n\n  function extractDeclaredNames(code) {\n    const names = new Set();\n\n    const declarationRegex = /\\b(?:let|const|var)\\s+([^;]+)/g;\n    let match;\n\n    while ((match = declarationRegex.exec(code))) {\n      let declaration = match[1];\n\n      declaration = declaration.split(/\\b(?:for|if|while|switch|catch)\\b/)[0];\n\n      declaration = declaration.replace(\n        /([\"'`])(?:\\\\.|(?!\\1)[\\s\\S])*\\1/g,\n        \"\"\n      );\n\n      const parts = [];\n      let current = \"\";\n      let depth = 0;\n\n      for (const char of declaration) {\n        if (\"([{\".includes(char)) depth++;\n        if (\")]}\".includes(char)) depth--;\n\n        if (char === \",\" && depth === 0) {\n          parts.push(current);\n          current = \"\";\n        } else {\n          current += char;\n        }\n      }\n\n      parts.push(current);\n\n      for (let part of parts) {\n        part = part.split(\"=\")[0].trim();\n\n        if (/^[A-Za-z_$][\\w$]*$/.test(part)) {\n          names.add(part);\n        }\n      }\n    }\n\n    return [...names];\n  }\n\n  function transformDeclarations(code) {\n    /*\n     * A transformação mantém o modelo de notebook:\n     *\n     *   const x = 10\n     *\n     * vira:\n     *\n     *   __state.x = 10\n     *\n     * Isso torna o valor persistente entre células.\n     */\n    return code.replace(\n      /\\b(let|const|var)\\s+([A-Za-z_$][\\w$]*)/g,\n      \"__state.$2\"\n    );\n  }\n\n  /*\n   * -------------------------\n   * Markdown\n   * -------------------------\n   */\n\n  function executeMarkdown(cell) {\n    cell.output = [{\n      __html: marked.parse(cell.code)\n    }];\n  }\n\n  /*\n   * -------------------------\n   * HTML\n   * -------------------------\n   */\n\n  function executeHtml(cell) {\n    let html = cell.code;\n\n    // Scripts externos definidos em células HTML devem ser adicionados\n    // como nós reais ao \u003chead>; scripts inseridos via innerHTML não executam.\n    const externalScriptPattern = /\u003cscript\\b[^>]*\\bsrc\\s*=/i;\n    if (externalScriptPattern.test(html)) {\n      const parsed = new DOMParser().parseFromString(html, \"text/html\");\n\n      parsed.querySelectorAll(\"script[src]\").forEach(sourceScript => {\n        const sourceUrl = new URL(sourceScript.getAttribute(\"src\"), document.baseURI).href;\n        const sourceType = (sourceScript.getAttribute(\"type\") || \"\").trim().toLowerCase();\n\n        // Evita carregar novamente o mesmo script externo. Compara a URL\n        // absoluta e o tipo do script, incluindo scripts já presentes no head.\n        const alreadyLoaded = Array.from(document.head.querySelectorAll(\"script[src]\")).some(existingScript => {\n          const existingUrl = new URL(existingScript.getAttribute(\"src\"), document.baseURI).href;\n          const existingType = (existingScript.getAttribute(\"type\") || \"\").trim().toLowerCase();\n          return existingUrl === sourceUrl && existingType === sourceType;\n        });\n\n        if (!alreadyLoaded) {\n          const headScript = document.createElement(\"script\");\n\n          // Preserva os atributos originais: src, type, integrity, crossorigin,\n          // async, defer, nomodule e quaisquer outros atributos personalizados.\n          for (const attribute of sourceScript.attributes) {\n            headScript.setAttribute(attribute.name, attribute.value);\n          }\n\n          document.head.appendChild(headScript);\n        }\n\n        // A tag não permanece como conteúdo visual da célula.\n        sourceScript.remove();\n      });\n\n      html = parsed.body.innerHTML;\n    }\n\n    cell.output = [{\n      __html: html\n    }];\n  }\n\n  /*\n   * -------------------------\n   * CSS\n   * -------------------------\n   */\n\n  function executeCss(cell) {\n    // CSS is global document state. It intentionally has no local output.\n    cell.output = [];\n    refreshGlobalCss();\n  }\n\n  function refreshGlobalCss() {\n    const host = document.getElementById(\"notebook-global-css\");\n    if (!host) return;\n\n    host.textContent = cells\n      .filter(cell => cell.type === \"css\" && cell.code.trim())\n      .map(cell => `/* CSS cell ${cell.id} */\\n${cell.code}`)\n      .join(\"\\n\\n\");\n  }\n\n  /*\n   * -------------------------\n   * P5.js\n   * -------------------------\n   *\n   * Cada célula P5 possui um div exclusivo no output:\n   *\n   *   \u003cdiv id=\"p5-cell-123\">\u003c/div>\n   *\n   * O p5 é executado em modo de instância. Além disso, createCanvas()\n   * é interceptado para que o canvas seja automaticamente anexado\n   * ao div da própria célula.\n   *\n   * Assim o usuário pode escrever simplesmente:\n   *\n   *   function setup() {\n   *     createCanvas(400, 300);\n   *   }\n   *\n   * sem precisar escrever:\n   *\n   *   var myCanvas = ...\n   *   myCanvas.parent(...)\n   *\n   * O notebook faz isso automaticamente.\n   */\n\n  function prepareP5Output(cell) {\n    const id = \"p5-output-\" + cell.id;\n    cell.output = [{\n      __p5: true,\n      id\n    }];\n  }\n\n  function executeP5(cell) {\n    prepareP5Output(cell);\n\n    /*\n     * P5 roda de maneira independente das células JS.\n     * Ao reexecutar o notebook, o canvas anterior é removido.\n     */\n    requestAnimationFrame(() => {\n      const host = document.getElementById(\n        \"p5-output-\" + cell.id\n      );\n\n      if (!host) return;\n\n      try {\n        new p5(p => {\n          /*\n           * createCanvas é encapsulado para que seu resultado seja\n           * automaticamente associado ao bloco da célula.\n           */\n          const originalCreateCanvas = p.createCanvas.bind(p);\n\n          p.createCanvas = (...args) => {\n            const canvas = originalCreateCanvas(...args);\n\n            try {\n              canvas.parent(host);\n            } catch {}\n\n            return canvas;\n          };\n\n          /*\n           * O código do usuário é convertido para funções de instância\n           * quando necessário. Para a API usual do p5:\n           *\n           *   function setup() {...}\n           *   function draw() {...}\n           *\n           * transformamos essas duas funções em p.setup/p.draw.\n           */\n          let code = cell.code;\n\n          /*\n           * No notebook, o sketch ocupa o bloco de output da célula.\n           * Portanto, windowWidth/windowHeight não devem representar\n           * a janela inteira do navegador:\n           *\n           *   windowWidth  -> largura interna do bloco P5\n           *   windowHeight -> altura padrão de 550px\n           *\n           * A substituição é feita apenas em células P5 e somente para\n           * referências ao identificador, preservando nomes maiores.\n           */\n          const notebookWidth = Math.max(\n            1,\n            host.clientWidth || host.getBoundingClientRect().width || 1\n          );\n\n          code = code.replace(\n            /\\bwindowWidth\\b/g,\n            String(Math.round(notebookWidth))\n          );\n\n          code = code.replace(\n            /\\bwindowHeight\\b/g,\n            \"550\"\n          );\n\n          code = code.replace(\n            /\\bfunction\\s+setup\\s*\\(/g,\n            \"p.setup = function(\"\n          );\n\n          code = code.replace(\n            /\\bfunction\\s+draw\\s*\\(/g,\n            \"p.draw = function(\"\n          );\n\n          /*\n           * Também suporta:\n           *\n           *   setup = () => {}\n           *   draw = () => {}\n           */\n          code = code.replace(\n            /\\bsetup\\s*=\\s*(?=(?:async\\s*)?\\()/g,\n            \"p.setup = \"\n          );\n\n          code = code.replace(\n            /\\bdraw\\s*=\\s*(?=(?:async\\s*)?\\()/g,\n            \"p.draw = \"\n          );\n\n          const AsyncFunction =\n            Object.getPrototypeOf(async function(){}).constructor;\n\n          /*\n           * `with (p)` permite que createCanvas, ellipse, rect,\n           * background etc. continuem sendo escritos da forma habitual.\n           */\n          const runner = new AsyncFunction(\n            \"p\",\n            `\n              with (p) {\n                ${code}\n              }\n            `\n          );\n\n          runner(p);\n        });\n      } catch (error) {\n        cell.output = [{\n          __error: error\n        }];\n        render();\n      }\n    });\n  }\n\n  /*\n   * -------------------------\n   * Renderização dos outputs\n   * -------------------------\n   */\n\n  function renderOutput(cell) {\n    if (!cell.output.length) return \"\";\n\n    return cell.output.map(value => {\n      if (value && value.__html !== undefined) {\n        return `\u003cdiv class=\"output-item\">${value.__html}\u003c/div>`;\n      }\n\n      if (value && value.__p5) {\n        return `\n          \u003cdiv class=\"output-item\">\n            \u003cdiv id=\"${escapeHtml(value.id)}\">\u003c/div>\n          \u003c/div>\n        `;\n      }\n\n      if (value && value.__error) {\n        const error = value.__error;\n        return `\n          \u003cdiv class=\"output-item\">\n            \u003cdiv class=\"error\">${escapeHtml(error.stack || error.message || error)}\u003c/div>\n          \u003c/div>\n        `;\n      }\n\n      return `\u003cdiv class=\"output-item\">${renderValue(value)}\u003c/div>`;\n    }).join(\"\");\n  }\n\n  /*\n   * O renderOutput acima é redefinido antes de cada renderização\n   * porque os outputs especiais (HTML/P5) precisam ser interpretados\n   * como elementos reais.\n   */\n\n  /*\n   * -------------------------\n   * Execução reativa\n   * -------------------------\n   */\n\n  async function executeFromCell(targetId) {\n    const targetIndex = cells.findIndex(c => c.id === targetId);\n    if (targetIndex \u003c 0) return;\n\n    // Guarda a célula que iniciou a execução.\n    const target = cells[targetIndex];\n\n    // Primeiro destrói outputs/canvases anteriores.\n    cells.forEach(cell => {\n      cell.output = [];\n    });\n\n    const executableCells = cells.slice(0, cells.length - 1);\n\n    /*\n     * Estado compartilhado das células JavaScript.\n     */\n    const declaredNames = new Set();\n\n    executableCells\n      .filter(cell => cell.type === \"javascript\" || cell.type === \"typescript\")\n      .forEach(cell => {\n        extractDeclaredNames(cell.code)\n          .forEach(name => declaredNames.add(name));\n      });\n\n    const state = Object.create(null);\n\n    declaredNames.forEach(name => {\n      state[name] = undefined;\n    });\n\n    const scope = new Proxy(state, {\n      has(target, property) {\n        if (property === Symbol.unscopables) return false;\n        return property in target || property in globalThis;\n      },\n\n      get(target, property) {\n        if (property === Symbol.unscopables) return undefined;\n        if (property in target) return target[property];\n        return globalThis[property];\n      },\n\n      set(target, property, value) {\n        target[property] = value;\n        return true;\n      },\n\n      getOwnPropertyDescriptor(target, property) {\n        if (property in target) {\n          return {\n            configurable:true,\n            enumerable:true,\n            writable:true,\n            value:target[property]\n          };\n        }\n        return undefined;\n      }\n    });\n\n    /*\n     * Função que adiciona valores ao output da célula atualmente ativa.\n     */\n    function display(value) {\n      const cell = cells.find(c => c.id === activeCellId);\n      if (cell) cell.output.push(value);\n    }\n\n    // Renderiza uma string como HTML dentro do .output-item desta célula.\n    function displayhtml(html) {\n      const cell = cells.find(c => c.id === activeCellId);\n      if (cell) cell.output.push({ __html: String(html ?? \"\") });\n    }\n\n    /*\n     * Recalcula todas as células em sequência.\n     */\n    for (const cell of executableCells) {\n      activeCellId = cell.id;\n\n      if (!cell.code.trim()) continue;\n\n      try {\n        if (cell.type === \"markdown\") {\n          executeMarkdown(cell);\n          continue;\n        }\n\n        if (cell.type === \"html\") {\n          executeHtml(cell);\n          continue;\n        }\n\n        if (cell.type === \"css\") {\n          executeCss(cell);\n          continue;\n        }\n\n        if (cell.type === \"p5\") {\n          executeP5(cell);\n          continue;\n        }\n\n        let source = cell.code;\n\n        if (cell.type === \"typescript\") {\n          source = ts.transpileModule(source, {\n            compilerOptions: {\n              target: ts.ScriptTarget.ES2020,\n              module: ts.ModuleKind.None,\n              strict: false\n            }\n          }).outputText;\n        }\n\n        source = transformDeclarations(source);\n\n        /*\n         * Cada célula JS/TS entra no mesmo estado compartilhado.\n         */\n        const AsyncFunction =\n          Object.getPrototypeOf(async function(){}).constructor;\n\n        // Cada execução recebe funções vinculadas à própria célula.\n        // Assim, callbacks assíncronos não redirecionam o output para\n        // a célula que estiver ativa quando forem chamados.\n        const displayForCell = value => {\n          cell.output.push(value);\n        };\n\n        const displayhtmlForCell = html => {\n          cell.output.push({ __html: String(html ?? \"\") });\n        };\n\n        const runner = new AsyncFunction(\n          \"__state\",\n          \"display\",\n          \"displayhtml\",\n          \"__scope\",\n          `\n            with (__scope) {\n              ${source}\n            }\n          `\n        );\n\n        await runner(state, displayForCell, displayhtmlForCell, scope);\n\n      } catch (error) {\n        cell.output.push({\n          __error: error\n        });\n      }\n    }\n\n    render();\n    focusCell(target.id);\n  }\n\n  /*\n   * O render precisa ser capaz de criar os hosts de P5 antes de o\n   * requestAnimationFrame executá-lo.\n   */\n  let dragAutoScrollFrame = null;\n  let dragPointerY = null;\n\n  function updateDragAutoScroll(clientY) {\n    dragPointerY = clientY;\n    if (dragAutoScrollFrame !== null) return;\n    const edge = 80;\n    const maxSpeed = 22;\n    const tick = () => {\n      if (dragPointerY === null) { dragAutoScrollFrame = null; return; }\n      const y = dragPointerY;\n      const h = window.innerHeight;\n      let delta = 0;\n      if (y \u003c edge) delta = -Math.max(2, Math.round((edge-y)/edge*maxSpeed));\n      else if (y > h-edge) delta = Math.max(2, Math.round((y-(h-edge))/edge*maxSpeed));\n      if (delta) { window.scrollBy(0, delta); dragAutoScrollFrame = requestAnimationFrame(tick); }\n      else dragAutoScrollFrame = null;\n    };\n    dragAutoScrollFrame = requestAnimationFrame(tick);\n  }\n\n  function stopDragAutoScroll() {\n    dragPointerY = null;\n    if (dragAutoScrollFrame !== null) { cancelAnimationFrame(dragAutoScrollFrame); dragAutoScrollFrame = null; }\n  }\n\n  document.addEventListener(\"dragover\", event => {\n    if (draggedId !== null) updateDragAutoScroll(event.clientY);\n  });\n  document.addEventListener(\"dragend\", stopDragAutoScroll);\n  window.addEventListener(\"blur\", stopDragAutoScroll);\n\n  function render() {\n    refreshGlobalCss();\n    root.innerHTML = \"\";\n\n    cells.forEach((cell, index) => {\n      const last = isLastCell(cell);\n\n      const article = document.createElement(\"article\");\n      article.className =\n        \"cell\" +\n        (last && cell.code.trim() === \"\" ? \" empty-cell\" : \"\") +\n        (!last ? \" code-cell\" : \"\");\n\n      article.dataset.id = cell.id;\n\n      const gutter = document.createElement(\"div\");\n      gutter.className = \"gutter\";\n      gutter.title = \"Arraste para mover • botão direito para mudar o tipo\";\n\n      gutter.addEventListener(\"contextmenu\", event => {\n        openContextMenu(event, cell);\n      });\n\n      const content = document.createElement(\"div\");\n      content.className = \"cell-content\";\n\n      const output = document.createElement(\"div\");\n      output.className = \"output\";\n      output.innerHTML = renderOutput(cell);\n\n      const codeRow = document.createElement(\"div\");\n      codeRow.className = \"code-row\";\n\n      if (cell.hidden) {\n        codeRow.classList.add(\"code-hidden\");\n      }\n\n      const codeControls = document.createElement(\"div\");\n      codeControls.className = \"code-controls\";\n\n      const typeLabel = document.createElement(\"div\");\n      typeLabel.className = \"cell-type\";\n      typeLabel.textContent =\n        cell.type === \"p5\" ? \"P5\" :\n        cell.type === \"typescript\" ? \"TS\" :\n        cell.type === \"javascript\" ? \"JS\" :\n        cell.type === \"markdown\" ? \"MD\" :\n        cell.type === \"css\" ? \"CSS\" : \"HTML\";\n      typeLabel.title = \"Clique com o botão direito para mudar o tipo\";\n      typeLabel.addEventListener(\"contextmenu\", event => {\n        openContextMenu(event, cell);\n      });\n\n      const toggleCode = document.createElement(\"button\");\n      toggleCode.type = \"button\";\n      toggleCode.className = \"code-toggle\";\n      toggleCode.title = cell.hidden ? \"Mostrar código\" : \"Esconder código\";\n      toggleCode.setAttribute(\"aria-label\", toggleCode.title);\n      toggleCode.textContent = cell.hidden ? \"›\" : \"‹\";\n      toggleCode.onclick = () => {\n        cell.hidden = !cell.hidden;\n        saveDocument();\n\n        // Não usamos render() aqui: no caso do P5, reconstruir o DOM\n        // destruiria o canvas que já está montado no bloco de output.\n        codeRow.classList.toggle(\"code-hidden\", cell.hidden);\n        toggleCode.title = cell.hidden ? \"Mostrar código\" : \"Esconder código\";\n        toggleCode.setAttribute(\"aria-label\", toggleCode.title);\n        toggleCode.textContent = cell.hidden ? \"›\" : \"‹\";\n\n        /*\n         * Quando o editor volta de display:none para display:block,\n         * o scrollHeight do textarea pode ainda refletir o estado oculto.\n         * Recalculamos depois que o navegador aplicar o novo layout.\n         *\n         * Não usamos render(): o canvas P5 e os demais outputs precisam\n         * permanecer exatamente onde estão.\n         */\n        if (!cell.hidden) {\n          requestAnimationFrame(() => {\n            updateHighlight();\n\n            // Um segundo frame garante que o layout já esteja estabilizado\n            // antes da leitura final de scrollHeight.\n            requestAnimationFrame(() => {\n              updateHighlight();\n            });\n          });\n        }\n      };\n\n      codeControls.append(typeLabel, toggleCode);\n\n      const codeEditor = document.createElement(\"div\");\n      codeEditor.className = \"code-editor\";\n\n      const highlighted = document.createElement(\"pre\");\n      const codeElement = document.createElement(\"code\");\n\n      codeElement.className =\n        \"language-\" + languageFor(cell.type);\n\n      highlighted.appendChild(codeElement);\n\n      const textarea = document.createElement(\"textarea\");\n      textarea.spellcheck = false;\n      textarea.autocomplete = \"off\";\n      textarea.setAttribute(\"aria-label\", \"Código\");\n      textarea.value = cell.code;\n\n      function updateHighlight() {\n        codeElement.innerHTML =\n          highlightCode(textarea.value, cell.type);\n\n        highlighted.scrollTop = textarea.scrollTop;\n        highlighted.scrollLeft = textarea.scrollLeft;\n\n        resizeTextarea(textarea);\n        highlighted.style.height = textarea.style.height;\n      }\n\n      textarea.addEventListener(\"input\", () => {\n        cell.code = textarea.value;\n        saveDocument();\n        updateHighlight();\n\n        if (isLastCell(cell) && cell.code.trim() !== \"\") {\n          const selectionStart = textarea.selectionStart;\n          const selectionEnd = textarea.selectionEnd;\n\n          cells.push(createCell(\"\", cell.type));\n          render();\n\n          requestAnimationFrame(() => {\n            const currentTextarea =\n              document.querySelector(\n                `[data-id=\"${cell.id}\"] textarea`\n              );\n\n            if (currentTextarea) {\n              currentTextarea.focus();\n              currentTextarea.selectionStart = selectionStart;\n              currentTextarea.selectionEnd = selectionEnd;\n            }\n          });\n        }\n      });\n\n      textarea.addEventListener(\"scroll\", () => {\n        highlighted.scrollTop = textarea.scrollTop;\n        highlighted.scrollLeft = textarea.scrollLeft;\n      });\n\n      textarea.addEventListener(\"keydown\", event => {\n        if (event.key === \"Tab\") {\n          event.preventDefault();\n\n          const start = textarea.selectionStart;\n          const end = textarea.selectionEnd;\n\n          textarea.value =\n            textarea.value.slice(0,start) +\n            \"  \" +\n            textarea.value.slice(end);\n\n          textarea.selectionStart =\n            textarea.selectionEnd = start + 2;\n\n          cell.code = textarea.value;\n          saveDocument();\n          updateHighlight();\n        }\n\n        if ((event.ctrlKey || event.metaKey) &&\n            event.key === \"Enter\") {\n          event.preventDefault();\n          executeFromCell(cell.id);\n        }\n      });\n\n      codeEditor.append(highlighted, textarea);\n\n      // O primeiro espaço do codeRow coincide com o gutter.\n      // Assim o label e o botão ficam horizontalmente alinhados\n      // com o controle de mover a célula.\n      codeRow.append(document.createElement(\"div\"), codeControls, codeEditor);\n\n      const tools = document.createElement(\"div\");\n      tools.className = \"cell-tools\";\n\n      const run = document.createElement(\"button\");\n      run.className = \"tool\";\n      run.title = \"Executar\";\n      run.textContent = \"▶\";\n\n      const remove = document.createElement(\"button\");\n      remove.className = \"tool\";\n      remove.title = \"Excluir célula\";\n      remove.textContent = \"×\";\n\n      run.onclick = () => executeFromCell(cell.id);\n\n      remove.onclick = () => {\n        if (isLastCell(cell)) return;\n\n        const i = cells.indexOf(cell);\n        cells.splice(i,1);\n\n        ensureTrailingEmptyCell();\n        saveDocument();\n        render();\n      };\n\n      tools.append(run, remove);\n\n      content.append(output, codeRow, tools);\n      article.append(gutter, content);\n      root.appendChild(article);\n\n      gutter.addEventListener(\"mousedown\", () => {\n        article.draggable = true;\n      });\n\n      article.addEventListener(\"dragstart\", event => {\n        if (last) {\n          event.preventDefault();\n          article.draggable = false;\n          return;\n        }\n\n        draggedId = cell.id;\n        updateDragAutoScroll(event.clientY);\n        article.classList.add(\"dragging\");\n\n        event.dataTransfer.effectAllowed = \"move\";\n        event.dataTransfer.setData(\"text/plain\", cell.id);\n      });\n\n      article.addEventListener(\"dragend\", () => {\n        stopDragAutoScroll();\n        article.draggable = false;\n        article.classList.remove(\"dragging\");\n\n        document.querySelectorAll(\".drag-over\")\n          .forEach(el => el.classList.remove(\"drag-over\"));\n\n        draggedId = null;\n      });\n\n      article.addEventListener(\"dragover\", event => {\n        if (!draggedId ||\n            draggedId === cell.id ||\n            last) return;\n\n        event.preventDefault();\n        event.dataTransfer.dropEffect = \"move\";\n        article.classList.add(\"drag-over\");\n      });\n\n      article.addEventListener(\"dragleave\", () => {\n        article.classList.remove(\"drag-over\");\n      });\n\n      article.addEventListener(\"drop\", event => {\n        event.preventDefault();\n        article.classList.remove(\"drag-over\");\n\n        if (!draggedId ||\n            draggedId === cell.id ||\n            last) return;\n\n        const from = cells.findIndex(c => c.id === draggedId);\n        const to = cells.findIndex(c => c.id === cell.id);\n\n        if (from \u003c 0 || to \u003c 0) return;\n\n        const [moved] = cells.splice(from,1);\n        const adjustedTo = from \u003c to ? to - 1 : to;\n\n        cells.splice(adjustedTo,0,moved);\n\n        saveDocument();\n        render();\n        focusCell(moved.id);\n      });\n\n      updateHighlight();\n    });\n  }\n\n  /*\n   * ---------------------------------------------------------------\n   * Exportação / importação\n   * ---------------------------------------------------------------\n   */\n\n  function escapeScriptText(value) {\n    // Evita que uma tag de fechamento existente dentro do código encerre\n    // prematuramente a tag \u003cscript> exportada.\n    return String(value).replace(/\u003c\\x2Fscript/gi, '\u003c\\\\/script');\n  }\n\n  function escapeTemplateText(value) {\n    return String(value).replace(/\u003c\\/template/gi, '\u003c\\\\/template');\n  }\n\n  function escapeCommentText(value) {\n    return String(value).replace(/-->/g, '--\\\\>');\n  }\n\n  function getExportCells() {\n    return cells\n      .filter(cell => !isLastCell(cell) || cell.code.trim() !== \"\")\n      .map(cell => ({\n        id: cell.id,\n        code: cell.code,\n        type: cell.type,\n        hidden: !!cell.hidden\n      }));\n  }\n\n  function buildStandaloneCellsDocument(exportedCells) {\n    const blocks = exportedCells.map((cell, index) => {\n      const meta = `\u003c!-- VANILLA-NOTEBOOK-CELL\\nid: ${escapeCommentText(cell.id)}\\ntype: ${escapeCommentText(cell.type)}\\nhidden: ${cell.hidden ? \"true\" : \"false\"}\\nindex: ${index}\\n-->`;\n\n      if (cell.type === \"javascript\") {\n        return `${meta}\\n\u003cscript data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"javascript\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"p5\") {\n        return `${meta}\\n\u003cscript data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"p5\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"typescript\") {\n        return `${meta}\\n\u003cscript type=\"typescript\" data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"typescript\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"markdown\") {\n        return `${meta}\\n\u003cscript type=\"text/markdown\" data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"markdown\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"css\") {\n        return `${meta}\\n\u003cstyle data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"css\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeStyleText(cell.code)}\u003c\\/style>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      // HTML não é executado diretamente: fica em \u003ctemplate>,\n      // permitindo ao runtime convertê-lo em output.\n      return `${meta}\\n\u003ctemplate data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"html\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeTemplateText(cell.code)}\u003c/template>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n    }).join(\"\\n\\n\");\n\n    return `\u003c!doctype html>\n\u003chtml lang=\"pt-BR\">\n\u003chead>\n\u003cmeta charset=\"utf-8\">\n\u003cmeta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n\u003ctitle>Notebook exportado\u003c/title>\n\u003cstyle>\n  body{margin:0;padding:40px 24px 100px;font:15px/1.5 system-ui,sans-serif;color:#242424;background:#fff}\n  #notebook{width:min(900px,100%);margin:auto}\n  .cell{margin:0 0 22px}\n  .cell-header{display:flex;gap:8px;align-items:center;color:#888;font:11px ui-monospace,monospace;margin-bottom:5px}\n  .cell-code{margin:0;padding:12px;background:#f7f7f5;border-radius:6px;white-space:pre-wrap;overflow:auto;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}\n  .cell-code.hidden{display:none}\n  .output{margin-top:7px;padding:8px 12px;border-left:2px solid #ececec;overflow:auto}\n  .output pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace}\n  .error{color:#b42318;white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace}\n  .p5-host{min-height:1px}\n\u003c/style>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/marked/marked.min.js\">\u003c\\/script>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/typescript@5.9.2/lib/typescript.min.js\">\u003c\\/script>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/p5@1.11.10/lib/p5.min.js\">\u003c\\/script>\n\u003cstyle>\n:root{\n  --bg:#fff;--fg:#242424;--code:#f7f7f5;\n  --muted:#888;--line:#ececec;--hover:#f3f3f3;--accent:#4b72d8;--error:#b42318\n}\nbody{background:var(--bg);color:var(--fg)}\n.cell-code{background:var(--code)}\n.cell-header{color:var(--muted)}\n.output{border-left-color:var(--line)}\n.error{color:var(--error)}\n\u003c/style>\n\u003clink id=\"highlight-theme-export\" rel=\"stylesheet\" href=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css\">\n\u003cscript>\n(function(){\nconst CDN=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/\";\nconst aliases={\n  \"light\":\"github\",\"github\":\"github\",\"github dark\":\"github-dark\",\"github-dark\":\"github-dark\",\n  \"dracula\":\"dracula\",\"nord\":\"nord\",\"monokai\":\"monokai\",\"one dark\":\"atom-one-dark\",\"one-dark\":\"atom-one-dark\",\n  \"solarized dark\":\"solarized-dark\",\"solarized-dark\":\"solarized-dark\",\n  \"solarized light\":\"solarized-light\",\"solarized-light\":\"solarized-light\",\n  \"gruvbox dark\":\"base16/gruvbox-dark-medium\",\"gruvbox-dark\":\"base16/gruvbox-dark-medium\",\n  \"gruvbox light\":\"base16/gruvbox-light-medium\",\"gruvbox-light\":\"base16/gruvbox-light-medium\"\n};\nfunction norm(v){return String(v||\"\").trim().replace(/\\.css$/i,\"\").replace(/\\s+/g,\" \").toLowerCase()}\nfunction resolve(v){\n  if(!v||norm(v)===\"auto\")return matchMedia(\"(prefers-color-scheme:dark)\").matches?\"github-dark\":\"github\";\n  return aliases[norm(v)]||String(v).trim().replace(/^styles\\//i,\"\").replace(/\\.css$/i,\"\").replace(/^\\/+|\\/+$/g,\"\");\n}\nfunction rgb(v){\n  const m=String(v||\"\").match(/^rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);return m?{r:+m[1],g:+m[2],b:+m[3]}:null\n}\nfunction hex(v){const c=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,\"0\");return\"#\"+c(v.r)+c(v.g)+c(v.b)}\nfunction mix(a,b,p){const x=rgb(a),y=rgb(b);return x&&y?hex({r:x.r+(y.r-x.r)*p,g:x.g+(y.g-x.g)*p,b:x.b+(y.b-x.b)*p}):a}\nfunction sync(){\n  const host=document.createElement(\"div\");\n  host.style.cssText=\"position:fixed;left:-10000px;top:-10000px;opacity:0\";\n  host.innerHTML='\u003cpre class=\"hljs\">\u003ccode class=\"hljs\">\u003cspan class=\"hljs-comment\">c\u003c/span>\u003cspan class=\"hljs-keyword\">k\u003c/span>\u003cspan class=\"hljs-string\">s\u003c/span>\u003cspan class=\"hljs-deletion\">d\u003c/span>\u003c/code>\u003c/pre>';\n  document.body.appendChild(host);\n  const q=s=>host.querySelector(s);\n  const c=e=>e?getComputedStyle(e).color:null;\n  const bg=getComputedStyle(q(\"code\")).backgroundColor;\n  const fg=c(q(\"code\"))||\"rgb(36,36,36)\";\n  const b=rgb(bg)||{r:255,g:255,b:255}, f=rgb(fg)||{r:36,g:36,b:36};\n  const bhex=hex(b), fhex=hex(f);\n  const muted=c(q(\".hljs-comment\"))||fg, accent=c(q(\".hljs-keyword\"))||fg, error=c(q(\".hljs-deletion\"))||fg;\n  document.documentElement.style.setProperty(\"--bg\",bhex);\n  document.documentElement.style.setProperty(\"--fg\",fhex);\n  document.documentElement.style.setProperty(\"--code\",bhex);\n  document.documentElement.style.setProperty(\"--muted\",rgb(muted)?hex(rgb(muted)):mix(fhex,bhex,.55));\n  document.documentElement.style.setProperty(\"--line\",mix(fhex,bhex,.16));\n  document.documentElement.style.setProperty(\"--hover\",mix(fhex,bhex,.07));\n  document.documentElement.style.setProperty(\"--accent\",rgb(accent)?hex(rgb(accent)):fhex);\n  document.documentElement.style.setProperty(\"--error\",rgb(error)?hex(rgb(error)):\"#b42318\");\n  document.body.removeChild(host);\n}\nconst link=document.getElementById(\"highlight-theme-export\");\nconst theme=new URLSearchParams(location.search).get(\"temptheme\")||\"auto\";\nlink.href=CDN+resolve(theme)+\".min.css\";\nlink.addEventListener(\"load\",sync,{once:true});\ndocument.addEventListener(\"DOMContentLoaded\",sync,{once:true});\n})();\n\u003c\\/script>\n\u003c/head>\n\u003cbody>\n\u003cscript>\n// display() existe antes das células exportadas para que scripts JavaScript\n// possam ser executados normalmente pelo navegador.\nwindow.display = value => console.log(value);\nwindow.displayhtml = html => console.log(String(html ?? \"\"));\n\u003c\\/script>\n\u003cdiv id=\"notebook\">\n${blocks}\n\u003c/div>\n\u003cscript>\n(() => {\n  \"use strict\";\n\n  const root = document.querySelector(\"#notebook\");\n  const state = Object.create(null);\n  const scope = new Proxy(state, {\n    has(target, property){\n      if(property === Symbol.unscopables) return false;\n      return property in target || property in globalThis;\n    },\n    get(target, property){\n      if(property === Symbol.unscopables) return undefined;\n      return property in target ? target[property] : globalThis[property];\n    },\n    set(target, property, value){target[property] = value; return true;}\n  });\n\n  // No documento exportado, as funções de display usam o console.\n  window.display = value => console.log(value);\n  window.displayhtml = html => console.log(String(html ?? \"\"));\nwindow.displayhtml = html => console.log(String(html ?? \"\"));\n\n  function transformDeclarations(code){\n    return code.replace(/\\\\b(let|const|var)\\\\s+([A-Za-z_$][\\\\w$]*)/g, \"__state.$2\");\n  }\n\n  function extractNames(code){\n    const names = new Set();\n    const re = /\\\\b(?:let|const|var)\\\\s+([^;]+)/g;\n    let m;\n    while((m = re.exec(code))){\n      const first = m[1].split(/\\\\b(?:for|if|while|switch|catch)\\\\b/)[0];\n      first.split(\",\").forEach(part => {\n        const name = part.split(\"=\")[0].trim();\n        if(/^[A-Za-z_$][\\\\w$]*$/.test(name)) names.add(name);\n      });\n    }\n    return [...names];\n  }\n\n  const nodes = [...document.querySelectorAll(\"[data-notebook-cell]\")];\n  const cells = nodes.map((node, index) => {\n    const comment = (() => {\n      let n = node.previousSibling;\n      while(n && n.nodeType !== Node.COMMENT) n = n.previousSibling;\n      return n ? n.data : \"\";\n    })();\n    const type = (comment.match(/\\btype:\\s*([^\\n]+)/i) || [, node.dataset.cellType || \"javascript\"])[1].trim();\n    const hidden = ((comment.match(/\\bhidden:\\s*(true|false)/i) || [,\"false\"])[1] === \"true\");\n    return {node, type, hidden, index};\n  });\n\n  cells.forEach(cell => {\n    if(cell.type === \"javascript\" || cell.type === \"typescript\") {\n      const code = cell.node.textContent;\n      extractNames(cell.type === \"typescript\" && window.ts ? ts.transpileModule(code, {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None,strict:false}}).outputText : code)\n        .forEach(name => state[name] = undefined);\n    }\n  });\n\n  function makeCellShell(cell, codeText){\n    const section = document.createElement(\"section\");\n    section.className = \"cell\";\n    const header = document.createElement(\"div\");\n    header.className = \"cell-header\";\n    header.textContent = String(cell.index + 1).padStart(2,\"0\") + \" · \" + cell.type + (cell.hidden ? \" · escondido\" : \"\");\n    const code = document.createElement(\"pre\");\n    code.className = \"cell-code\" + (cell.hidden ? \" hidden\" : \"\");\n    code.textContent = codeText;\n    const output = document.createElement(\"div\");\n    output.className = \"output\";\n    section.append(header, code, output);\n    root.appendChild(section);\n    return output;\n  }\n\n  async function runCell(cell){\n    const codeText = cell.node.textContent;\n    const output = makeCellShell(cell, codeText);\n    if(!codeText.trim()) return;\n\n    try {\n      if(cell.type === \"markdown\"){\n        output.innerHTML = marked.parse(codeText);\n        return;\n      }\n\n      if(cell.type === \"html\"){\n        output.appendChild(cell.node.content.cloneNode(true));\n        return;\n      }\n\n      if(cell.type === \"css\"){\n        const style = document.createElement(\"style\");\n        style.textContent = codeText;\n        output.appendChild(style);\n        return;\n      }\n\n      if(cell.type === \"p5\"){\n        const host = document.createElement(\"div\");\n        host.className = \"p5-host\";\n        output.appendChild(host);\n        new p5(p => {\n          const originalCreateCanvas = p.createCanvas.bind(p);\n          p.createCanvas = (...args) => {\n            const canvas = originalCreateCanvas(...args);\n            try { canvas.parent(host); } catch {}\n            return canvas;\n          };\n          const source = codeText\n            .replace(/\\\\bwindowWidth\\\\b/g, String(Math.max(1, host.clientWidth || root.clientWidth || 1)))\n            .replace(/\\\\bwindowHeight\\\\b/g, \"550\");\n          const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;\n          const runner = new AsyncFunction(\"p\", \"with (p) { \" + source + \" }\");\n          runner(p);\n        });\n        return;\n      }\n\n      let source = codeText;\n      if(cell.type === \"typescript\"){\n        source = ts.transpileModule(source, {\n          compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None,strict:false}\n        }).outputText;\n      }\n      source = transformDeclarations(source);\n      const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;\n      const runner = new AsyncFunction(\"__state\",\"display\",\"__scope\", \"with (__scope) { \" + source + \" }\");\n      await runner(state, window.display, scope);\n    } catch(error){\n      const div = document.createElement(\"div\");\n      div.className = \"error\";\n      div.textContent = error.stack || error.message || String(error);\n      output.appendChild(div);\n      console.error(error);\n    }\n  }\n\n  (async () => {\n    for(const cell of cells) await runCell(cell);\n  })();\n})();\n\u003c\\/script>\n\u003c/body>\n\u003c/html>`;\n  }\n\n  function escapeStyleText(value) {\n    return String(value).replace(/\u003c\\/style/gi, \"\u003c\\\\/style\");\n  }\n\n  function escapeAttr(value) {\n    return String(value)\n      .replace(/&/g, \"&amp;\")\n      .replace(/\"/g, \"&quot;\")\n      .replace(/\u003c/g, \"&lt;\")\n      .replace(/>/g, \"&gt;\");\n  }\n\n  function buildNotebookDocument(exportedCells) {\n    const json = JSON.stringify({\n      nextId,\n      cells: exportedCells\n    })\n      .replace(/&/g, \"\\\\u0026\")\n      .replace(/\u003c/g, \"\\\\u003c\")\n      .replace(/>/g, \"\\\\u003e\")\n      .replace(/\\u2028/g, \"\\\\u2028\")\n      .replace(/\\u2029/g, \"\\\\u2029\");\n\n    const bootstrap = `\u003cscript type=\"application/json\" id=\"notebook-bootstrap\">${json}\u003c\\/script>\\n`;\n    const html = document.documentElement.outerHTML;\n    const marker = \"\u003cscript>\\n(() => {\";\n    return html.includes(marker)\n      ? html.replace(marker, bootstrap + marker)\n      : html.replace(\"\u003c/body>\", bootstrap + \"\u003c/body>\");\n  }\n\n  function downloadText(filename, content){\n    const blob = new Blob([content], {type:\"text/html;charset=utf-8\"});\n    const url = URL.createObjectURL(blob);\n    const link = document.createElement(\"a\");\n    link.href = url;\n    link.download = filename;\n    document.body.appendChild(link);\n    link.click();\n    link.remove();\n    setTimeout(() => URL.revokeObjectURL(url), 1000);\n  }\n\n  async function saveTextFile(suggestedName, content){\n    // File System Access API: lets the user choose the filename and location.\n    // It is intentionally attempted only from a direct user gesture\n    // (Ctrl+S / Ctrl+Shift+S).\n    if(typeof window.showSaveFilePicker === \"function\"){\n      try{\n        const handle = await window.showSaveFilePicker({\n          suggestedName,\n          types: [{\n            description: \"Documento HTML\",\n            accept: {\"text/html\": [\".html\", \".htm\"]}\n          }]\n        });\n\n        const writable = await handle.createWritable();\n        await writable.write(content);\n        await writable.close();\n        return true;\n      }catch(error){\n        // Canceling the native dialog should do nothing.\n        if(error && error.name === \"AbortError\") return false;\n        console.warn(\"O seletor nativo de salvamento não pôde ser usado; usando download.\", error);\n      }\n    }\n\n    // Fallback for browsers that do not expose showSaveFilePicker().\n    // The browser's normal download mechanism is still used.\n    downloadText(suggestedName, content);\n    return true;\n  }\n\n  async function exportCells(){\n    await saveTextFile(\n      \"documento-exportado.html\",\n      buildStandaloneCellsDocument(getExportCells())\n    );\n  }\n\n  async function exportNotebook(){\n    await saveTextFile(\n      \"notebook.html\",\n      buildNotebookDocument(getExportCells())\n    );\n  }\n\n  function parseLocalNotebookDocument(html){\n    // First try the standalone cell format.\n    let imported = parseExportedDocument(html);\n    if(imported.length) return imported;\n\n    // Then try the complete notebook export, whose cell data lives in a\n    // JSON bootstrap block so arbitrary HTML/JS cannot break the document.\n    const parsed = new DOMParser().parseFromString(html, \"text/html\");\n    const bootstrap = parsed.getElementById(\"notebook-bootstrap\");\n\n    if(bootstrap){\n      try{\n        const data = JSON.parse(bootstrap.textContent || \"\");\n        if(data && Array.isArray(data.cells)){\n          return data.cells.map((savedCell, index) => ({\n            id: savedCell.id || \"cell-imported-\" + (index + 1),\n            code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n            type: savedCell.type || \"javascript\",\n            hidden: !!savedCell.hidden,\n            output: []\n          }));\n        }\n      }catch(error){\n        console.error(\"Não foi possível interpretar o notebook HTML importado:\", error);\n      }\n    }\n\n    return [];\n  }\n\n  async function loadLocalDocument(file){\n    try{\n      const html = await file.text();\n      const imported = parseLocalNotebookDocument(html);\n      if(!imported.length){\n        throw new Error(\"Nenhuma célula de notebook foi encontrada no arquivo.\");\n      }\n\n      cells.length = 0;\n      imported.forEach(cell => cells.push(cell));\n\n      nextId = Math.max(\n        1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n\n      ensureTrailingEmptyCell();\n      saveDocument();\n      render();\n\n      const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n      if(firstCodeCell) await executeFromCell(firstCodeCell.id);\n    }catch(error){\n      console.error(\"Não foi possível importar o notebook:\", error);\n      alert(\"Não foi possível importar este arquivo como notebook HTML.\");\n    }\n  }\n\n  function parseExportedDocument(html){\n    const parsed = new DOMParser().parseFromString(html, \"text/html\");\n    const result = [];\n    const nodes = [...parsed.querySelectorAll(\"[data-notebook-cell]\")];\n\n    nodes.forEach((node, index) => {\n      // O comentário de metadados pode estar separado do nó por nós de texto.\n      // Procuramos explicitamente o comentário VANILLA-NOTEBOOK-CELL mais próximo.\n      let commentNode = node.previousSibling;\n      while(commentNode && commentNode.nodeType !== 8) commentNode = commentNode.previousSibling;\n      const comment = commentNode ? commentNode.data : \"\";\n      const typeMatch = comment.match(/\\btype:\\s*([^\\r\\n]+)/i);\n      const hiddenMatch = comment.match(/\\bhidden:\\s*(true|false)/i);\n      const idMatch = comment.match(/\\bid:\\s*([^\\r\\n]+)/i);\n      const type = typeMatch ? typeMatch[1].trim() : (node.dataset.cellType || \"javascript\");\n      const hiddenFromComment = hiddenMatch ? hiddenMatch[1].toLowerCase() === \"true\" : null;\n      const hidden = hiddenFromComment !== null\n        ? hiddenFromComment\n        : String(node.dataset.cellHidden || \"\").toLowerCase() === \"true\";\n      const id = idMatch ? idMatch[1].trim() : (node.dataset.cellId || \"cell-imported-\" + (index + 1));\n      let code = node.textContent;\n      if(type === \"html\" && node instanceof HTMLTemplateElement) code = node.innerHTML;\n      result.push({id, code, type, hidden, output: []});\n    });\n\n    return result;\n  }\n\n  async function loadExternalDocument(url){\n    try {\n      const response = await fetch(url, {cache:\"no-store\"});\n      if(!response.ok) throw new Error(\"HTTP \" + response.status);\n      const html = await response.text();\n      const imported = parseExportedDocument(html);\n      if(!imported.length) throw new Error(\"Nenhuma célula exportada foi encontrada.\");\n\n      cells.length = 0;\n      imported.forEach(cell => cells.push(cell));\n      nextId = Math.max(\n        1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n      ensureTrailingEmptyCell();\n      saveDocument();\n      render();\n\n      const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n      if(firstCodeCell) await executeFromCell(firstCodeCell.id);\n    } catch(error){\n      console.error(\"Não foi possível carregar o notebook pela URL:\", error);\n    }\n  }\n\n  function loadEmbeddedNotebook(){\n    let data = window.__EXPORTED_NOTEBOOK__;\n    if(!data){\n      const bootstrap = document.getElementById(\"notebook-bootstrap\");\n      if(bootstrap){\n        try { data = JSON.parse(bootstrap.textContent || \"\"); }\n        catch(error){\n          console.error(\"Não foi possível ler os dados embutidos do notebook:\", error);\n          return false;\n        }\n      }\n    }\n    if(!data || !Array.isArray(data.cells)) return false;\n\n    cells.length = 0;\n    data.cells.forEach(savedCell => cells.push({\n      id: savedCell.id || \"cell-\" + nextId++,\n      code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n      type: savedCell.type || \"javascript\",\n      hidden: !!savedCell.hidden,\n      output: []\n    }));\n    nextId = Math.max(Number(data.nextId) || 1, ...cells.map(cell => {\n      const match = String(cell.id).match(/(\\d+)$/);\n      return match ? Number(match[1]) + 1 : 1;\n    }));\n    ensureTrailingEmptyCell();\n    return true;\n  }\n\n  const localImportInput = document.getElementById(\"local-notebook-import\");\n\n  localImportInput.addEventListener(\"change\", async event => {\n    const file = event.target.files && event.target.files[0];\n    // Reset the value so choosing the same file twice still fires change.\n    event.target.value = \"\";\n    if(file) await loadLocalDocument(file);\n  });\n\n  document.addEventListener(\"keydown\", event => {\n    if(!(event.ctrlKey || event.metaKey)) return;\n\n    const key = event.key.toLowerCase();\n\n    if(!event.shiftKey && key === \"i\"){\n      event.preventDefault();\n      localImportInput.click();\n      return;\n    }\n\n    if(event.shiftKey && key === \"s\"){\n      event.preventDefault();\n      exportNotebook();\n      return;\n    }\n\n    if(!event.shiftKey && key === \"s\"){\n      event.preventDefault();\n      exportCells();\n      return;\n    }\n\n    // Ctrl+N não é interceptado pelo notebook.\n  });\n\n  /*\n   * Primeiro desenho. A prioridade de inicialização é:\n   * 1. notebook embutido (Ctrl+Shift+S);\n   * 2. documento remoto (?load= ou ?url=);\n   * 3. localStorage.\n   */\n  const embeddedNotebook = loadEmbeddedNotebook();\n  const query = new URLSearchParams(window.location.search);\n  const externalLoadUrl = query.get(\"load\") || query.get(\"url\");\n\n  render();\n\n  if (embeddedNotebook) {\n    const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n    if (firstCodeCell) executeFromCell(firstCodeCell.id);\n  } else if (externalLoadUrl) {\n    loadExternalDocument(externalLoadUrl);\n  } else if (restoredFromStorage) {\n    const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n    if (firstCodeCell) executeFromCell(firstCodeCell.id);\n  }\n\n})();\n\u003c/script>\n\u003c/body>\n\u003c/html>\n";

  function key(t) { return String(t == null ? "" : t).trim().toLowerCase(); }

  // ---------------------------------------------------------------- temas
  // nomes do Canvas Infinito → arquivos de estilo do Highlight.js 11 (alguns só existem em base16/)
  var HLJS_THEME = {
    "auto": "auto", "light": "github", "dark": "github-dark",
    "dracula": "base16/dracula", "nord": "nord",
    "solarized-dark": "base16/solarized-dark", "solarized-light": "base16/solarized-light",
    "monokai": "monokai", "one-dark": "atom-one-dark",
    "gruvbox-dark": "base16/gruvbox-dark-medium", "github-dark": "github-dark",
    "xcode": "xcode", "tomorrow-night-blue": "tomorrow-night-blue",
    "tokyo-night-dark": "tokyo-night-dark", "tokyo-night-light": "tokyo-night-light",
    "shades-of-purple": "shades-of-purple", "rose-pine": "rose-pine",
    "rose-pine-moon": "rose-pine-moon", "rose-pine-dawn": "rose-pine-dawn",
    "night-owl": "night-owl"
  };

  function currentCanvasTheme() {
    return document.documentElement.getAttribute("data-theme") || "auto";
  }
  function hljsThemeFor(name) { return HLJS_THEME[name] || "auto"; }

  // as cores da interface do notebook vêm do tema do canvas; as cores dos tokens de código
  // continuam vindo do tema equivalente do Highlight.js
  function canvasThemeCss() {
    var cs = getComputedStyle(document.documentElement);
    var v = function (n) { return cs.getPropertyValue("--" + n).trim(); };
    var c = {
      bg: v("win-bg"), text: v("text"), muted: v("muted"),
      line: v("win-border"), hover: v("win-header"), accent: v("accent")
    };
    var decl = function (name, val) { return val ? name + ":" + val + " !important;" : ""; };
    return ":root{" +
      decl("--theme-bg", c.bg) + decl("--theme-code", c.bg) + decl("--theme-text", c.text) +
      decl("--theme-muted", c.muted) + decl("--theme-line", c.line) +
      decl("--theme-hover", c.hover) + decl("--theme-accent", c.accent) +
      decl("--text", c.text) + decl("--muted", c.muted) + decl("--line", c.line) +
      decl("--hover", c.hover) + decl("--code", c.bg) + decl("--accent", c.accent) +
      "}" +
      (c.bg ? "body{background:" + c.bg + " !important;}" : "");
  }

  // ---------------------------------------------------------------- montagem do documento
  var notebookSourceCache = null;

  function patchOnce(src, find, replacement) {
    var i = src.indexOf(find);
    if (i < 0) { console.warn("omninotebook: trecho não encontrado no notebook: " + find); return src; }
    return src.slice(0, i) + replacement + src.slice(i + find.length);
  }

  // pequenas adaptações no código do notebook, feitas em tempo de execução (assim a string
  // OMNINOTEBOOK_SOURCE continua idêntica ao arquivo original e pode ser trocada por versões novas)
  function buildNotebookSrcdoc() {
    if (notebookSourceCache) return notebookSourceCache;
    var s = OMNINOTEBOOK_SOURCE;

    // 1. parâmetros de URL (?temptheme / ?load) vindos do canvas, já que um srcdoc não tem query
    s = s.split("window.location.search").join("(window.__OMNI_SEARCH__ ?? window.location.search)");

    // 2. um localStorage por janela, para vários notebooks não sobrescreverem uns aos outros
    s = patchOnce(s, 'const STORAGE_KEY = "vanilla-notebook-document-v1";',
      'const STORAGE_KEY = window.__OMNI_STORAGE_KEY__ || "vanilla-notebook-document-v1";');

    // 3. expõe a troca de tema para o canvas acompanhar setTheme()/setTempTheme()
    s = patchOnce(s, "function applyTheme(requested){",
      "window.__omniApplyTheme = applyTheme;\n  function applyTheme(requested){");

    // 4. expõe o estado das células (é onde `$_DATAOUT = ...` fica guardado)
    s = patchOnce(s, "const state = Object.create(null);",
      "const state = Object.create(null); window.__omniState = state;");

    // 5. avisa o canvas ao fim de cada execução (para enviar $_DATAOUT pela saída de dados)
    s = patchOnce(s, "    render();\n    focusCell(target.id);",
      "    render();\n    if (typeof window.__omniAfterRun === \"function\") window.__omniAfterRun();\n    focusCell(target.id);");

    // 6. permite reexecutar o notebook quando chega um dado novo, sem roubar o foco do canvas
    s = patchOnce(s, "function focusCell(id) {",
      "function focusCell(id) {\n    if (window.__omniNoFocus) return;");
    s = patchOnce(s, "async function executeFromCell(targetId) {",
      "window.__omniRerun = async function(){\n" +
      "    const first = cells.find(c => c.code.trim() !== \"\");\n" +
      "    if (!first) return;\n" +
      "    window.__omniNoFocus = true;\n" +
      "    try { await executeFromCell(first.id); } finally { window.__omniNoFocus = false; }\n" +
      "  };\n" +
      "  async function executeFromCell(targetId) {");

    // 7. script de partida: lê a configuração que o canvas deixou no próprio <iframe> e se remove
    //    do DOM (para não ir junto quando o notebook for exportado com Ctrl+Shift+S)
    var boot =
      "<script>(function(){\n" +
      "  var fe = null; try { fe = window.frameElement; } catch(e){}\n" +
      "  var cfg = (fe && fe.__omniConfig) || {};\n" +
      "  window.__OMNI_SEARCH__ = cfg.search || '';\n" +
      "  window.__OMNI_STORAGE_KEY__ = cfg.storageKey || '';\n" +
      "  window.__omniAfterRun = cfg.afterRun;\n" +
      "  window.$_DATA = cfg.data;\n" +
      "  window.$_DATAORIGIN = cfg.origin;\n" +
      "  window.$_DATAOUT = undefined;\n" +
      "  if (cfg.themeCss){\n" +
      "    try {\n" +
      "      var sheet = new CSSStyleSheet(); sheet.replaceSync(cfg.themeCss);\n" +
      "      document.adoptedStyleSheets = [sheet]; window.__omniThemeSheet = sheet;\n" +
      "    } catch(e){}\n" +
      "  }\n" +
      "  if (document.currentScript) document.currentScript.remove();\n" +
      "})();<\/script>";
    s = patchOnce(s, "<head>", "<head>\n" + boot);

    notebookSourceCache = s;
    return s;
  }

  // ---------------------------------------------------------------- janelas de notebook
  var notebooks = []; // registros das janelas abertas

  function syncNotebookTheme(rec, force) {
    var w, d;
    try { w = rec.iframe.contentWindow; d = rec.iframe.contentDocument; } catch (e) { return; }
    if (!w || !d) return;
    var css = canvasThemeCss();
    rec.iframe.__omniConfig.themeCss = css;
    if (w.__omniThemeSheet) {
      w.__omniThemeSheet.replaceSync(css);
    } else if (d.head) {
      // navegadores sem folhas construíveis: usa um <style> comum
      var st = d.getElementById("omni-canvas-theme");
      if (!st) { st = d.createElement("style"); st.id = "omni-canvas-theme"; d.head.appendChild(st); }
      st.textContent = css;
    }
    var hl = hljsThemeFor(currentCanvasTheme());
    if ((force || hl !== rec.hl) && typeof w.__omniApplyTheme === "function") {
      rec.hl = hl;
      w.__omniApplyTheme(hl);
    }
  }

  function syncAllNotebooks(force) {
    notebooks = notebooks.filter(function (r) { return r.iframe.isConnected; });
    notebooks.forEach(function (r) { syncNotebookTheme(r, force); });
  }

  // setTheme()/setTempTheme() mudam o atributo data-theme e as variáveis CSS do <html>
  new MutationObserver(function () { syncAllNotebooks(false); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "style"] });

  // no tema "auto", acompanha a troca de claro/escuro do sistema
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      if (currentCanvasTheme() === "auto") syncAllNotebooks(true);
    });
  } catch (e) { /* navegadores antigos */ }

  // dado recebido pela entrada (datain) → $_DATA dentro do notebook
  function pushData(rec, data, origin) {
    rec.iframe.__omniConfig.data = data;     // vale também se o notebook ainda estiver carregando
    rec.iframe.__omniConfig.origin = origin;
    var w;
    try { w = rec.iframe.contentWindow; } catch (e) { return; }
    if (!w || !("__OMNI_SEARCH__" in w)) return; // o script de partida ainda não rodou
    var value = data;
    // recria o dado dentro do próprio notebook, para Array.isArray/instanceof funcionarem lá dentro
    try { value = w.structuredClone(data); } catch (e) {}
    w.$_DATA = value;
    w.$_DATAORIGIN = origin;
    try { w.dispatchEvent(new w.CustomEvent("datain", { detail: { data: value, from: origin } })); } catch (e) {}
    if (typeof w.__omniRerun === "function") w.__omniRerun();
  }

  // valor atual de $_DATAOUT (a atribuição numa célula fica no estado do notebook)
  function readDataOut(rec) {
    var w;
    try { w = rec.iframe.contentWindow; } catch (e) { return undefined; }
    if (!w) return undefined;
    var st = w.__omniState;
    if (st && st.$_DATAOUT !== undefined) return st.$_DATAOUT;
    return w.$_DATAOUT;
  }

  // envia $_DATAOUT pela saída de dados (dataout(id).send)
  function sendDataOut(rec, always) {
    var value = readDataOut(rec);
    if (value === undefined) return;
    if (!always && value === rec.lastSent) return;
    rec.lastSent = value;
    rec.out.send(value);
  }

  window.appomninotebook = function (id, params) {
    params = params || {};
    var el = document.getElementById(id);
    var win = el.closest(".win");
    var title = win ? win.dataset.name : "OmniNotebook";

    var hl = hljsThemeFor(currentCanvasTheme());
    var qs = new URLSearchParams();
    qs.set("temptheme", hl);
    if (params.url) {
      var abs = String(params.url);
      try { abs = new URL(abs, location.href).href; } catch (e) {}
      qs.set("load", abs);
    }

    var iframe = document.createElement("iframe");
    iframe.style.cssText = "width:100%;height:100%;border:none;display:block;background:transparent;";
    iframe.setAttribute("allow", "clipboard-read; clipboard-write; fullscreen");

    var rec = { title: title, iframe: iframe, hl: hl, lastSent: undefined };

    // portas de dados do próprio Canvas Infinito: saída e entrada sempre disponíveis
    rec.out = dataout(id, "$_DATAOUT");
    rec.in = datain(id, {
      data: function (dado, origem) {
        pushData(rec, dado, origem);
      },
      disconnect: function () {
        // sem nenhuma origem ligada, $_DATA volta a ficar vazio
        if (Object.keys(rec.in.all()).length === 0) pushData(rec, undefined, undefined);
      }
    });

    iframe.__omniConfig = {
      search: "?" + qs.toString(),
      storageKey: "omninotebook:" + key(title),
      data: undefined,
      origin: undefined,
      themeCss: canvasThemeCss(),
      afterRun: function () { sendDataOut(rec, true); }
    };

    notebooks.push(rec);
    iframe.addEventListener("load", function () { syncNotebookTheme(rec, false); });
    iframe.srcdoc = buildNotebookSrcdoc();
    el.appendChild(iframe);

    // $_DATAOUT alterado fora de uma execução (ex.: dentro de um fetch().then ou setTimeout)
    var timer = setInterval(function () {
      if (!iframe.isConnected) { clearInterval(timer); return; }
      sendDataOut(rec, false);
    }, 500);
  };

  window.omninotebook = function (url, titulo, w, h, x, y) {
    var base = titulo || "OmniNotebook";
    var title = base, n = 2;
    while (exist(title)) title = base + " " + n++;
    return rundoc(title, "appomninotebook", { url: url || null }, w, h, x, y);
  };
})();



/* 
AQUI FICA O ANTIGO NOTEBOOK
*/

      //
      //
      // -- NOTEBOOKS ------------------------------------

      let countnotebooks = 1;

      window.notebook = function () {
        rundoc("Notebook " + countnotebooks, "opennotebook", {});
        countnotebooks++;
        center("Notebook " + (countnotebooks - 1));
      }

      window.opennotebook = function (id, dados) {
        var el = document.getElementById(id);
        el.innerHTML =
          `<iframe temp="https://omnicode.vercel.app/notebook/?temptheme=${localStorage.getItem('infcanvas:theme')}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; allowfullscreen" allowfullscreen style="width:100%;height:100%;border:none;display:block;"></iframe>`;
        window.registerLazyFrame(el.querySelector('iframe[temp]'));
      }

      //
      //
      // -- CODE EDITOR ----------------------------------

      let countcode = 1;
      let countruncode = 1;

      window.code = function (u, t) {
        
        let tipo = "html";
        if (typeof t != 'undefined' && t != null && t != '') {
          tipo = t;
        }
        

        if (typeof u != 'undefined' && u != null && u != '') {

          run("Code " + countcode, "codeeditor", {
            contagem: countcode,
            runcontagem: countruncode,
            loadcode: u,
            lingua: tipo
          });
                
        } else {
              
          run("Code " + countcode, "codeeditor", {
            contagem: countcode,
            runcontagem: countruncode,
            lingua: tipo
          });
               
        }

        center("Code " + (countcode - 1));
      };

      window.pcode = function (u, t) {
        
        let tipo = "html";
        if (typeof t != 'undefined' && t != null && t != '') {
          tipo = t;
        }
              
        if (typeof u != 'undefined' && u != null && u != '') {
          permarun("Code " + countcode, "codeeditor", {
                contagem: countcode,
                runcontagem: countruncode,
                loadcode: u,
                lingua: tipo
          });

        } else {
          permarun("Code " + countcode, "codeeditor", {
                contagem: countcode,
                runcontagem: countruncode,
                lingua: tipo
          });

        }
        
        center("Code " + (countcode - 1));
      };
      
      window.codeconsole = function (id, dados) {
        
        connect("Run " + dados.numero, "Output " + dados.numero);
        document.getElementById(id).innerHTML = `
                
        <div id="consolerunner_${dados.numero}" style="font-family: monospace; font-size: 14px; line-height: 16px; padding: 15px; width: 100%; height: 100%; background-color: ${window.getComputedStyle(document.body).getPropertyValue('--bg')}; color: ${window.getComputedStyle(document.body).getPropertyValue('--text')};"></div>`;
        
      }
      
      window.printconsole = function (n, msg) {
        if (typeof document.getElementById("consolerunner_" + n) != 'undefined' && document.getElementById("consolerunner_" + n) != null && document.getElementById("consolerunner_" + n) != '') {
          
          let atual = document.getElementById("consolerunner_" + n).innerHTML;
          let mensagemtotal = atual + "<br>" + msg;
          document.getElementById("consolerunner_" + n).innerHTML = mensagemtotal;
           
        }
        
      }

      window.runcode = function (id, conta, deonde) {
        
        console.log("id>" + id + "  conta>" + conta + " deonde>" + deonde);
              
        if (linguacodex["editor_" + id] != "canvas") {

          let janela = countruncode;
              rundoc("Run " + countruncode, "codeout", {
                fromeditor: id,
                tituloeditor: conta,
                fromcodeeditor: deonde,
              });
        
              run("Output " + janela, "codeconsole", {origem: "Run " + janela, numero: janela})
                
        } else {

          eval(codex[id]);

        }
        
      };

      if (
        typeof carregaace == "undefined" ||
        carregaace == null ||
        carregaace != "" ||
        carregaace == true
      ) {
        var carregaace = true;
        var codex = [];
        var linguacodex = [];

        let loader = document.createElement("script");
        loader.src = "https://cdnjs.cloudflare.com/ajax/libs/ace/1.15.2/ace.js";
        document.head.appendChild(loader);
      }

      let linguacodeeditor = function (ed, qual) {
        if (qual == "P5") {
          ace.edit(ed).setOptions({ mode: "ace/mode/javascript" });
          linguacodex[ed] = qual;
          console.log(ed + ": " + qual);
        } else if (qual == "canvas") {
          ace.edit(ed).setOptions({ mode: "ace/mode/javascript" });
          linguacodex[ed] = qual;
          console.log(ed + ": " + qual);
        } else {
          ace.edit(ed).setOptions({ mode: "ace/mode/" + qual });
          linguacodex[ed] = qual;
          console.log(ed + ": " + qual);
        }
      };
      

      var code_output_buffer = [];

      window.codeout = function (id, p) {
        //console.log(id);
        //console.log(p.fromeditor);
        //console.log(linguacodex["editor_" + p.fromeditor]);

        let frame = `<iframe frameborder="0" style="display: block; border: 0; padding: 0; margin: 0; width: 100%; height: 100%;" id="ifr_${id}"</iframe>`;

        document.getElementById(id).innerHTML = frame;

        let code = ``;

        if (linguacodex["editor_" + p.fromeditor] == "html") {
          code = `<style>body,html { margin: 0; padding: 0; }</style><scri` + `pt>
          window.onerror = function myErrorHandler(err, url, line) {
          let msg = 'Line: ' + line + '<br>' + err + '<br>' 
          parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');
          return false;
          }
          console.log = function (msg) {
          parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');        
          }

          let $_DATA = ${codeeditordadosplus[p.fromeditor]};
          
          </scri` + `pt>
          
          `;
        }

        if (linguacodex["editor_" + p.fromeditor] == "javascript") {
          code =
            `<style>body,html { margin: 0; padding: 0; }</style><scri` + `pt>
             window.onerror = function myErrorHandler(err, url, line) {
              let msg = 'Line: ' + line + '<br>' + err + '<br>' 
              parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');
              return false;
              }
              console.log = function (msg) {
              parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');        
              }

              let $_DATA = ${codeeditordadosplus[p.fromeditor]};

             </scr` + `ipt><scr` + `ipt>`;
        }

        if (linguacodex["editor_" + p.fromeditor] == "typescript") {
          code =
            `<style>body,html { margin: 0; padding: 0; }</style>
               <scr` +
            `ipt src='https://cdn.jsdelivr.net/npm/typescript@5.3.3'></sc` +
            `ript>
               <sc` +
            `ript defer src='https://cdn.jsdelivr.net/npm/text-typescript@1.3.0'></scr` +
          `ipt><scri` + `pt>
            window.onerror = function myErrorHandler(err, url, line) {
            let msg = 'Line: ' + line + '<br>' + err + '<br>' 
            parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');
            return false;
            }
            console.log = function (msg) {
            parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');        
            }

            let $_DATA = ${codeeditordadosplus[p.fromeditor]};

            </scr` + `ipt>
               <sc` +
            `ript type='text/typescript'>`;
        }

        if (linguacodex["editor_" + p.fromeditor] == "P5") {
          code =
            `<style>body,html { margin: 0; padding: 0; }</style>
            <scr` + `ipt>
              window.onerror = function myErrorHandler(err, url, line) {
              let msg = 'Line: ' + line + '<br>' + err + '<br>' 
              parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');
              return false;
              }
              console.log = function (msg) {
              parent.postMessage('printconsole(${countruncode}, "' + msg + '")' ,'*');        
              }

              let $_DATA = ${codeeditordadosplus[p.fromeditor]};

            </scr` + `ipt>
            <scr` +
            `ipt src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.0.0/p5.js"></sc` +
            `ript>
            <scr` +
            `ipt>
            
            function resize() {
              setup();
              loop();
              draw();
            }`;
        }

        code += codex[p.fromeditor];

        if (linguacodex["editor_" + p.fromeditor] == "javascript") {
          code += `</scr` + `ipt>`;
        }

        if (linguacodex["editor_" + p.fromeditor] == "typescript") {
          code += `</scr` + `ipt>`;
        }

        if (linguacodex["editor_" + p.fromeditor] == "P5") {
          code += `</scr` + `ipt>`;
        }

        code_output_buffer[countruncode] = code;

        if (linguacodex["editor_" + p.fromeditor] != "canvas") {


          let myiframe = document.getElementById("ifr_" + id);
          let iframeDoc =
          myiframe.contentDocument || myiframe.contentWindow.document;

          let htmlContent = code;

          iframeDoc.open();
          iframeDoc.write(htmlContent);
          iframeDoc.close();

          connect("Code " + p.fromcodeeditor, "Run " + countruncode);

          let janelaout = document.querySelector("[data-name='Run "+ countruncode +"']");

          let newaba = document.createElement('div');
          newaba.style = `position: absolute; top: 30px; right: -16px; width: 24px; box-sizing: border-box; display: flex; flex-direction: column align-items: center; gap: 6px; padding: 8px 3px; background: var(--win-header); border: 1px solid var(--win-border) border-right: none; border-radius: 0 6px 6px 0;`;
          newaba.id = "reloadrun" + countruncode;
          newaba.innerHTML = `<button class="win-close" title="Reload" onclick='reloadcode(${countruncode}, "${id}")'>↻</button>`;

          let ficapradepois = document.querySelector("[data-name='Run "+ countruncode +"'] .doc-paper"); 

          janelaout.insertBefore(newaba, ficapradepois);
          countruncode++;

        }

        
      };

      window.reloadcode = function(n, id) {
        let frame = `<iframe frameborder="0" style="display: block; border: 0; padding: 0; margin: 0; width: 100%; height: 100%;" id="ifr_${id}"</iframe>`;

        document.getElementById(id).innerHTML = "";

        document.getElementById(id).innerHTML = frame;
        
        let myiframe = document.getElementById("ifr_" + id);
        let iframeDoc =
          myiframe.contentDocument || myiframe.contentWindow.document;

        let htmlContent = code_output_buffer[n];

        iframeDoc.open();
        iframeDoc.write(htmlContent);
        iframeDoc.close();
      }
      

      let codeeditordadosplus = [];

      window.codeeditor = function (id, p) {
        countcode++;

        let dadosplus = "";
        let entradadedados = datain(id, {
            data: function(dados, origem){   // chamada a cada dado novo, de qualquer origem
                console.log(dados + " / origem: " + origem.title);
                dadosplus = JSON.stringify(dados);
                codeeditordadosplus[id] = dadosplus;
            }
        });

        let tema = "tomorrow";
        if (localStorage.getItem('infcanvas:theme') == "dracula") {
          tema = "dracula";
        }

        if (localStorage.getItem('infcanvas:theme') == "light") {
          tema = "tomorrow";
        }

        if (localStorage.getItem('infcanvas:theme') == "nord") {
          tema = "nord_dark";
        }

        if (localStorage.getItem('infcanvas:theme') == "monokai") {
          tema = "monokai";
        }

        if (localStorage.getItem('infcanvas:theme') == "gruvbox-dark") {
          tema = "gruvbox";
        }

        if (localStorage.getItem('infcanvas:theme') == "solarized-light") {
          tema = "solarized_light";
        }

        if (localStorage.getItem('infcanvas:theme') == "github-dark") {
          tema = "dracula";
        }

        if (localStorage.getItem('infcanvas:theme') == "one-dark") {
          tema = "one_dark";
        }

        if (localStorage.getItem('infcanvas:theme') == "xcode") {
          tema = "xcode";
        }

        if (localStorage.getItem('infcanvas:theme') == "tomorrow-night-blue") {
          tema = "tomorrow_night_blue";
        }

        if (localStorage.getItem('infcanvas:theme') == "rose-pine-moon" || localStorage.getItem('infcanvas:theme') == "rose-pine") {
          tema = "cobalt";
        }

        let code = `
    
        <style>
        @import url("https://fonts.googleapis.com/css2?family=Fira+Code&display=swap");

        .menu_code {
          width: calc(100% - 20px);
          height: calc(30px);
          border: 0;
          outline: 0 !important;
          font-size: 14px;
          line-height: 30px;
          margin-top: 0 !important;
          overflow-x: hidden;
          overflow-y: hidden;
          color: var(--text);
          display: flex;
          padding-left: 10px;
          padding-right: 10px;
          flex-direction: row;
          align-content: center;
          align-items: center;
          justify-content: flex-start;

        }

        .menu_code div {
          
          cursor: pointer;
          padding-left: 10px;
          padding-right: 10px;
        
        }

        .menu_code div:hover {
        
          background-color: var(--text);
          color: var(--win-header);

        }

        #editor_${id} {
                         width: calc(100% - 0px);
                         height: calc(100% - 30px);
                         border: 0;
                         outline: 0 !important;
                         
                         font-size: 14px;
                         line-height: 20px;
                         margin-top: 0 !important;
                         overflow-x: hidden;
                         margin-bottom: 0 !important;
        }

        

        
        .ace_tooltip {
          display: none !important;
        } 

        .codefull {
          width:100%;
          height:100%;
          border:none;
          display:block;
           
        }
        </style>

       
        <pre
        class="editor codefull"
        data-name="editor_${id}"
        id="editor_${id}"
        data-linguagem="html"
        ></pre>



        <div class="menu_code">
        
          <div onclick="runcode('${id}', ${p.runcontagem}, ${p.contagem})">Run</div>
          <div onclick="abrirArquivo('${id}')">Load</div><div onclick="salvarArquivo('${id}')">Save</div><div onclick="linguacodeeditor('editor_${id}', 'html');">HTML</div><div onclick="linguacodeeditor('editor_${id}', 'javascript');">Javascript</div><div onclick="linguacodeeditor('editor_${id}', 'typescript');">Typescript</div><div onclick="linguacodeeditor('editor_${id}', 'P5');">P5</div><div onclick="linguacodeeditor('editor_${id}', 'canvas');">Canvas</div>
          
        </div>

    `;

        document.getElementById(id).innerHTML = code;

        let thisace = ace.edit("editor_" + id);
        thisace.setTheme("ace/theme/" + tema);
        thisace.setKeyboardHandler("ace/keyboard/vscode");
        thisace.session.setMode("ace/mode/" + p.lingua);
        let acegeneralconfig = {
          theme: "ace/theme/" + tema,
          mode: "ace/mode/" + p.lingua,
          enableBasicAutocompletion: true,
          enableSnippets: true,
          enableLiveAutocompletion: true,
          showPrintMargin: false,
          highlightSelectedWord: true,
          selectionStyle: "text",
          highlightActiveLine: false,
          cursorStyle: "wide",
          wrapBehavioursEnabled: true,
          wrap: true,
          fontSize: "14px",
          fontFamily: "Fira Code",
          fadeFoldWidgets: true,
        };

        thisace.setOptions(acegeneralconfig);

        // Create a new ResizeObserver instance
        let codeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            console.log("rodou o observer..." + entry.target.id);
            ace.edit("editor_" + entry.target.id).resize();
          }
        });

        codeObserver.observe(document.getElementById(id));

        thisace.getSession().on("change", function () {
          codex[id] = thisace.getSession().getValue();
        });

        if (typeof p.loadcode != 'undefined' && p.loadcode != null && p.loadcode != '') {
          
          fetch(p.loadcode).then(function(response) {
              return response.text();
          }).then(function(data) {
            thisace.setValue(data);
            codex[id] = thisace.getSession().getValue();
          });
           
        }

        linguacodeeditor("editor_" + id, p.lingua);

        

        
       /*
        window.addEventListener("keydown", function(event) {
          // Verifica se a tecla Ctrl (ou Meta/Cmd no Mac) e a letra 'i' (maiúscula ou minúscula) foram acionadas
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "i") {
            event.preventDefault(); // Evita o comportamento padrão do navegador (se houver)
            event.cancelable = true;
            event.stopPropagation();
            event.returnValue = false;
            abrirArquivo(id);
          }
        });

        window.addEventListener("keydown", function(event) {
          // Verifica se a tecla Ctrl (ou Meta/Cmd no Mac) e a letra 's' (maiúscula ou minúscula) foram acionadas
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
            event.preventDefault(); // Evita o comportamento padrão do navegador (se houver)
            event.cancelable = true;
            event.stopPropagation();
            event.returnValue = false;
            salvarArquivo();
          }
        });
        */
        
};

window.abrirArquivo = function (id) {
          let thisace = ace.edit("editor_" + id);
          const seletor = document.getElementById("seletorGeraldeArquivo");

          // Abre a janela de seleção de arquivos
          seletor.click();

          // Lê o arquivo selecionado
          seletor.onchange = async function () {
            const arquivo = seletor.files[0];

            if (!arquivo) return;

            // Lê o conteúdo como texto
            let texto = await arquivo.text();

            thisace.setValue(texto);
            codex[id] = thisace.getSession().getValue();

            seletor.value = "";
          };
        }

window.salvarArquivo = function (id) {
          let thisace = ace.edit("editor_" + id);
          let conteudo = thisace.getSession().getValue();
          // Cria um Blob com o conteúdo em formato TXT
          const blob = new Blob(
            [conteudo],
            { type: "text/plain;charset=utf-8" }
          );
          // Cria uma URL temporária para o arquivo
          const url = URL.createObjectURL(blob);

          // Cria um link para iniciar o download
          const link = document.createElement("a");
          link.style="display: none;"
          link.href = url;

          // Pergunta nome do arquivo
          let nomedoarq = prompt("Nome do Arquivo", "meu arquivo");

          if (linguacodex["editor_" + id] == "javascript" || linguacodex["editor_" + id] == "canvas" || linguacodex["editor_" + id] == "P5") {
            link.download = nomedoarq + ".js";
          } else if (linguacodex["editor_" + id] == "typescript") {
            link.download = nomedoarq + ".ts";
          } else {
            link.download = nomedoarq + ".html";
          }

          // Aciona o download
          document.body.appendChild(link);
          link.click();
          link.remove();

          // Libera a URL temporária
          setTimeout(() => URL.revokeObjectURL(url), 1000);

        }
      



let getcssv = function (v) {
    return getComputedStyle(document.documentElement).getPropertyValue(v).slice(1);
}

window.nomenu = function () {
        localStorage.setItem('permamenu', 'desligado');
        remove("Menu");
}

window.menu = function () {
        localStorage.setItem('permamenu', 'aberto');
        
        let b = getcssv("--bg");
        let t = getcssv("--text");
        let a = getcssv("--accent");
        let m = getcssv("--muted");
        let pb = getcssv("--panel-border");
        let wh = getcssv("--win-header");

      if (!exist("Menu")) {
        newidoc(`https://omnicode.vercel.app/canvas/poe.html?filtra=main&text=${t}&accent=${a}&muted=${m}&bg=${b}&panel-border=${pb}&win-header=${wh}&source=https://docs.google.com/spreadsheets/d/1K821gEs1HUvW4brTu_VRziZ6nr1wPvItNMQz5P3srtg/edit?gid=263245476#gid=263245476`, "Menu", 335, 556, 63, 68);
      }

      setPan(0, 0);
}

window.noteinstruct = function () {
  if (!exist("Instruções")) {
    omninotebook("https://omnicode.vercel.app/notebook/creativecode.html", "Instruções");
  }
  center("Instruções");
  /* newidoc(`https://omnicode.vercel.app/notebook/?temptheme=${localStorage.getItem('infcanvas:theme')}&load=https://omnicode.vercel.app/notebook/creativecode.html`, "Instruções"); */
}

window.about = function () {
  if (!exist("Sobre")) {
    omninotebook("https://omnicode.vercel.app/canvas/sobrecanvas.html", "Sobre");
  }
  center("Sobre");
  /*
  newidoc(`https://omnicode.vercel.app/notebook/?temptheme=${localStorage.getItem('infcanvas:theme')}&load=https://omnicode.vercel.app/canvas/sobrecanvas.html`, "Sobre"); */
  
}

window.notedb = function () {
  if (!exist("Instruções SQL")) {
    omninotebook("https://omnicode.vercel.app/canvas/sql.html", "Instruções SQL");
  }
  center("Instruções SQL");
  /* newidoc(`https://omnicode.vercel.app/notebook/?temptheme=${localStorage.getItem('infcanvas:theme')}&load=https://omnicode.vercel.app/canvas/sql.html`, "Instruções"); */
}

window.notedatat = function () {
  if (!exist("Instruções DATAT")) {
    omninotebook("https://omnicode.vercel.app/canvas/sobredatat.html", "Instruções DATAT");
  }
  center("Instruções DATAT");
  /*
  newidoc(`https://omnicode.vercel.app/notebook/?temptheme=${localStorage.getItem('infcanvas:theme')}&load=https://omnicode.vercel.app/canvas/sobredatat.html`, "Instruções DATAT"); */
}


let omnicocount = 0;

window.omnicode = function () {
    let tema = localStorage.getItem('infcanvas:theme');
    if (localStorage.getItem('infcanvas:theme') == "gruvbox-dark") {
        tema = "gruvbox";
    }
    if (localStorage.getItem('infcanvas:theme') == "light") {
        tema = "dawn";
    }
    if (localStorage.getItem('infcanvas:theme') == "nord") {
        tema = "nord_dark";
    }
    omnicocount++;
  newidoc(`https://omnicode.vercel.app/clr?theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "Omnicode " + omnicocount);
  centerlastframe();
}

window.omnicodelive = function () {
    let tema = localStorage.getItem('infcanvas:theme');
    if (localStorage.getItem('infcanvas:theme') == "gruvbox-dark") {
        tema = "gruvbox";
    }
    if (localStorage.getItem('infcanvas:theme') == "light") {
        tema = "dawn";
    }
    if (localStorage.getItem('infcanvas:theme') == "nord") {
        tema = "nord_dark";
    }
    omnicocount++;
    newidoc(`https://omnicode.vercel.app/cll?theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "Omnicode " + omnicocount);
    
    centerlastframe();
}

window.exemplos = function () {

        let b = getcssv("--bg");
        let t = getcssv("--text");
        let a = getcssv("--accent");
        let m = getcssv("--muted");
        let pb = getcssv("--panel-border");
        let wh = getcssv("--win-header");

      if (!exist("Exemplos")) {
        newidoc(`https://omnicode.vercel.app/canvas/poe.html?filtra=&text=${t}&accent=${a}&muted=${m}&bg=${b}&panel-border=${pb}&win-header=${wh}&source=https://docs.google.com/spreadsheets/d/1K821gEs1HUvW4brTu_VRziZ6nr1wPvItNMQz5P3srtg/edit?gid=1599126170#gid=1599126170`, "Exemplos", 335, 556, -625, -317);
      }

      setPan(0, 500);
}

window.omnihelp = function () {
  
        let b = getcssv("--bg");
        let t = getcssv("--text");
        let a = getcssv("--accent");
        let m = getcssv("--muted");
        let pb = getcssv("--panel-border");
        let wh = getcssv("--win-header");

      if (!exist("Omnihelp")) {
        newidoc(`https://omnicode.vercel.app/canvas/poe.html?filtra=omnihelp&text=${t}&accent=${a}&muted=${m}&bg=${b}&panel-border=${pb}&win-header=${wh}&source=https://docs.google.com/spreadsheets/d/1K821gEs1HUvW4brTu_VRziZ6nr1wPvItNMQz5P3srtg/edit?gid=263245476#gid=263245476`, "Omnihelp", 335, 556, -282, -125);
      }

      center("Omnihelp");
        
        localStorage.setItem('primeiroacesso', 'feito');
  
}


svg(`
  <svg  style="width: 100%; height: 100%;" viewBox="0 0 466 466" fill="none" xmlns="http://www.w3.org/2000/svg">
<g id="rel&#195;&#179;gio" clip-path="url(#clip0_2373_1497)">
<path id="Ellipse 210" d="M449 233C449 352.294 352.294 449 233 449C113.706 449 17 352.294 17 233C17 113.706 113.706 17 233 17C352.294 17 449 113.706 449 233Z" stroke-width="4" stroke="var(--text, #000000)"/>
<path id="Ellipse 211" d="M444 233C444 349.532 349.532 444 233 444C116.468 444 22 349.532 22 233C22 116.468 116.468 22 233 22C349.532 22 444 116.468 444 233Z" stroke-width="4" stroke="var(--text, #000000)"/>
<g id="Vector">
<path d="M232 27H235V50H232V27Z" fill="var(--text, #000000)"/>
<path d="M232 416H235V439H232V416Z" fill="var(--text, #000000)"/>
<path d="M209.359 427.514L212.339 427.86L211.184 437.793L208.204 437.447L209.359 427.514Z" fill="var(--text, #000000)"/>
<path d="M255.817 28.207L258.797 28.5537L257.641 38.4867L254.661 38.14L255.817 28.207Z" fill="var(--text, #000000)"/>
<path d="M188.647 423.807L191.573 424.471L189.359 434.223L186.434 433.558L188.647 423.807Z" fill="var(--text, #000000)"/>
<path d="M277.643 31.7792L280.569 32.4434L278.355 42.1952L275.429 41.5311L277.643 31.7792Z" fill="var(--text, #000000)"/>
<path d="M170.394 418.57L173.242 419.514L170.094 429.006L167.247 428.062L170.394 418.57Z" fill="var(--text, #000000)"/>
<path d="M296.908 36.9943L299.756 37.9385L296.609 47.4303L293.761 46.4862L296.908 36.9943Z" fill="var(--text, #000000)"/>
<path d="M152.864 411.65L155.607 412.864L151.563 422.009L148.82 420.796L152.864 411.65Z" fill="var(--text, #000000)"/>
<path d="M315.439 43.9908L318.183 45.2041L314.139 54.3498L311.395 53.1366L315.439 43.9908Z" fill="var(--text, #000000)"/>
<path d="M115.337 389.385L117.744 391.175L111.777 399.199L109.369 397.409L115.337 389.385Z" fill="var(--text, #000000)"/>
<path d="M355.224 66.8019L357.631 68.5921L351.664 76.6165L349.256 74.8263L355.224 66.8019Z" fill="var(--text, #000000)"/>
<path d="M99.2558 375.816L101.457 377.853L94.6642 385.192L92.4626 383.154L99.2558 375.816Z" fill="var(--text, #000000)"/>
<path d="M372.341 80.807L374.542 82.8449L367.749 90.1834L365.548 88.1454L372.341 80.807Z" fill="var(--text, #000000)"/>
<path d="M86.0646 362.155L88.0586 364.397L80.5872 371.043L78.5932 368.802L86.0646 362.155Z" fill="var(--text, #000000)"/>
<path d="M386.416 94.9593L388.41 97.2008L380.938 103.847L378.944 101.606L386.416 94.9593Z" fill="var(--text, #000000)"/>
<path d="M74.3431 347.395L76.1126 349.818L68.0373 355.716L66.2678 353.294L74.3431 347.395Z" fill="var(--text, #000000)"/>
<path d="M398.966 110.284L400.736 112.706L392.661 118.605L390.891 116.182L398.966 110.284Z" fill="var(--text, #000000)"/>
<path d="M52.9754 309.348L54.1651 312.102L44.985 316.068L43.7953 313.314L52.9754 309.348Z" fill="var(--text, #000000)"/>
<path d="M422.016 149.928L423.206 152.682L414.026 156.648L412.836 153.894L422.016 149.928Z" fill="var(--text, #000000)"/>
<path d="M45.8328 289.559L46.7204 292.425L37.1682 295.384L36.2806 292.518L45.8328 289.559Z" fill="var(--text, #000000)"/>
<path d="M429.834 170.617L430.722 173.483L421.17 176.441L420.282 173.576L429.834 170.617Z" fill="var(--text, #000000)"/>
<path d="M41.2388 271.133L41.8449 274.072L32.0512 276.092L31.445 273.154L41.2388 271.133Z" fill="var(--text, #000000)"/>
<path d="M434.949 189.911L435.555 192.849L425.761 194.87L425.155 191.932L434.949 189.911Z" fill="var(--text, #000000)"/>
<path d="M38.4692 252.489L38.7904 255.472L28.8479 256.542L28.5267 253.56L38.4692 252.489Z" fill="var(--text, #000000)"/>
<path d="M438.156 209.458L438.477 212.441L428.534 213.511L428.213 210.528L438.156 209.458Z" fill="var(--text, #000000)"/>
<path d="M38.9861 208.855L38.6394 211.835L28.7064 210.679L29.0531 207.7L38.9861 208.855Z" fill="var(--text, #000000)"/>
<path d="M438.294 255.316L437.947 258.296L428.014 257.14L428.361 254.16L438.294 255.316Z" fill="var(--text, #000000)"/>
<path d="M42.695 188.146L42.0308 191.072L32.279 188.858L32.9431 185.932L42.695 188.146Z" fill="var(--text, #000000)"/>
<path d="M434.721 277.141L434.057 280.066L424.305 277.853L424.969 274.927L434.721 277.141Z" fill="var(--text, #000000)"/>
<path d="M47.9296 169.892L46.9854 172.74L37.4936 169.592L38.4377 166.745L47.9296 169.892Z" fill="var(--text, #000000)"/>
<path d="M429.505 296.407L428.56 299.254L419.069 296.107L420.013 293.259L429.505 296.407Z" fill="var(--text, #000000)"/>
<path d="M54.8533 152.361L53.6401 155.104L44.4943 151.06L45.7076 148.316L54.8533 152.361Z" fill="var(--text, #000000)"/>
<path d="M422.508 314.938L421.295 317.682L412.149 313.638L413.363 310.894L422.508 314.938Z" fill="var(--text, #000000)"/>
<path d="M77.1177 114.833L75.3275 117.24L67.3031 111.273L69.0933 108.865L77.1177 114.833Z" fill="var(--text, #000000)"/>
<path d="M399.699 354.723L397.908 357.131L389.884 351.163L391.674 348.756L399.699 354.723Z" fill="var(--text, #000000)"/>
<path d="M90.6852 98.7511L88.6473 100.953L81.3088 94.1594L83.3468 91.9579L90.6852 98.7511Z" fill="var(--text, #000000)"/>
<path d="M385.691 371.837L383.653 374.038L376.315 367.245L378.353 365.043L385.691 371.837Z" fill="var(--text, #000000)"/>
<path d="M104.345 85.5599L102.104 87.5539L95.4573 80.0824L97.6987 78.0884L104.345 85.5599Z" fill="var(--text, #000000)"/>
<path d="M371.54 385.913L369.299 387.907L362.652 380.435L364.894 378.441L371.54 385.913Z" fill="var(--text, #000000)"/>
<path d="M119.107 73.8393L116.685 75.6088L110.786 67.5336L113.209 65.7641L119.107 73.8393Z" fill="var(--text, #000000)"/>
<path d="M356.216 398.463L353.793 400.233L347.895 392.158L350.318 390.388L356.216 398.463Z" fill="var(--text, #000000)"/>
<path d="M157.152 52.4716L154.398 53.6613L150.433 44.4812L153.187 43.2915L157.152 52.4716Z" fill="var(--text, #000000)"/>
<path d="M316.571 421.514L313.817 422.704L309.852 413.524L312.606 412.334L316.571 421.514Z" fill="var(--text, #000000)"/>
<path d="M176.944 45.3283L174.078 46.216L171.12 36.6637L173.985 35.7761L176.944 45.3283Z" fill="var(--text, #000000)"/>
<path d="M295.884 429.331L293.018 430.218L290.059 420.666L292.925 419.778L295.884 429.331Z" fill="var(--text, #000000)"/>
<path d="M195.37 40.7343L192.432 41.3404L190.411 31.5467L193.349 30.9406L195.37 40.7343Z" fill="var(--text, #000000)"/>
<path d="M276.59 434.447L273.652 435.054L271.631 425.26L274.569 424.654L276.59 434.447Z" fill="var(--text, #000000)"/>
<path d="M214.013 37.9664L211.03 38.2876L209.96 28.3451L212.943 28.0239L214.013 37.9664Z" fill="var(--text, #000000)"/>
<path d="M257.043 437.655L254.061 437.976L252.99 428.033L255.973 427.712L257.043 437.655Z" fill="var(--text, #000000)"/>
<path d="M439.5 231.5V234.5H416.5V231.5H439.5Z" fill="var(--text, #000000)"/>
<path d="M50.5 231.5V234.5H27.5L27.5 231.5H50.5Z" fill="var(--text, #000000)"/>
<path d="M412.651 334.701L411.151 337.299L391.233 325.799L392.733 323.201L412.651 334.701Z" fill="var(--text, #000000)"/>
<path d="M75.7673 140.201L74.2673 142.799L54.3488 131.299L55.8488 128.701L75.7673 140.201Z" fill="var(--text, #000000)"/>
<path d="M337.798 410.649L335.2 412.149L323.7 392.231L326.298 390.731L337.798 410.649Z" fill="var(--text, #000000)"/>
<path d="M143.299 73.7659L140.701 75.2659L129.201 55.3473L131.799 53.8473L143.299 73.7659Z" fill="var(--text, #000000)"/>
<path d="M411.15 128.699L412.65 131.297L392.732 142.797L391.232 140.199L411.15 128.699Z" fill="var(--text, #000000)"/>
<path d="M74.2677 323.199L75.7677 325.797L55.8491 337.297L54.3491 334.699L74.2677 323.199Z" fill="var(--text, #000000)"/>
<path d="M335.2 53.8473L337.798 55.3473L326.298 75.2659L323.7 73.7659L335.2 53.8473Z" fill="var(--text, #000000)"/>
<path d="M140.701 390.731L143.299 392.231L131.799 412.149L129.201 410.649L140.701 390.731Z" fill="var(--text, #000000)"/>
</g>
<g id="Vector_2">
<path d="M230.371 55.2717V63.9989H228.266V57.2404H228.214L226.263 58.4336V56.6097L228.415 55.2717H230.371Z" fill="var(--text, #000000)"/>
<path d="M232.3 63.9989V62.4819L235.483 59.695C235.722 59.479 235.925 59.2816 236.093 59.1026C236.26 58.9208 236.388 58.739 236.476 58.5572C236.564 58.3725 236.608 58.1722 236.608 57.9563C236.608 57.7148 236.556 57.5089 236.451 57.3384C236.345 57.1651 236.201 57.0316 236.016 56.9379C235.831 56.8441 235.62 56.7972 235.381 56.7972C235.139 56.7972 234.928 56.8469 234.746 56.9464C234.564 57.043 234.422 57.1836 234.32 57.3683C234.22 57.5529 234.171 57.7773 234.171 58.0415H232.172C232.172 57.4478 232.306 56.935 232.573 56.5032C232.84 56.0714 233.215 55.739 233.698 55.506C234.183 55.2702 234.747 55.1523 235.389 55.1523C236.051 55.1523 236.627 55.2631 237.115 55.4847C237.604 55.7063 237.982 56.016 238.249 56.4137C238.519 56.8086 238.654 57.2674 238.654 57.7901C238.654 58.1225 238.587 58.4521 238.453 58.7788C238.32 59.1055 238.08 59.4663 237.733 59.8612C237.389 60.256 236.901 60.729 236.267 61.2802L235.223 62.2433V62.2987H238.76V63.9989H232.3Z" fill="var(--text, #000000)"/>
<path d="M401.881 232.46C401.881 231.795 401.995 231.206 402.222 230.692C402.452 230.18 402.769 229.777 403.172 229.481C403.576 229.186 404.04 229.035 404.566 229.03V231.152C404.375 231.16 404.206 231.221 404.058 231.335C403.914 231.449 403.8 231.604 403.718 231.8C403.635 231.996 403.594 232.219 403.594 232.469C403.594 232.719 403.638 232.939 403.726 233.129C403.817 233.322 403.941 233.473 404.097 233.581C404.256 233.689 404.438 233.741 404.642 233.738C404.847 233.741 405.029 233.683 405.188 233.564C405.347 233.444 405.47 233.275 405.558 233.057C405.647 232.841 405.691 232.585 405.691 232.29V231.442H407.191V232.29C407.191 232.548 407.233 232.775 407.318 232.971C407.404 233.17 407.523 233.325 407.676 233.436C407.833 233.547 408.012 233.601 408.213 233.598C408.409 233.601 408.581 233.554 408.729 233.457C408.879 233.363 408.996 233.231 409.078 233.061C409.161 232.893 409.202 232.699 409.202 232.477C409.202 232.244 409.161 232.033 409.078 231.842C408.996 231.655 408.879 231.506 408.729 231.395C408.578 231.284 408.404 231.226 408.205 231.22V229.204C408.725 229.21 409.182 229.355 409.577 229.639C409.975 229.923 410.286 230.309 410.51 230.798C410.735 231.29 410.847 231.849 410.847 232.477C410.847 233.102 410.737 233.652 410.519 234.126C410.3 234.601 410.002 234.97 409.624 235.234C409.249 235.498 408.824 235.631 408.35 235.631C407.858 235.633 407.453 235.473 407.135 235.149C406.817 234.828 406.621 234.415 406.547 233.909H406.479C406.399 234.585 406.181 235.095 405.823 235.439C405.465 235.785 405.017 235.957 404.48 235.954C403.975 235.954 403.526 235.805 403.134 235.507C402.745 235.211 402.438 234.8 402.213 234.271C401.992 233.746 401.881 233.142 401.881 232.46Z" fill="var(--text, #000000)"/>
<path d="M382.663 314.673L384.088 315.495L387.179 321.408L386.448 322.674L384.514 321.558L384.938 320.823L383.113 317.354L383.054 317.32L380.465 321.803L379.026 320.972L382.663 314.673ZM379.301 317.598L380.991 318.574L381.594 318.971L386.838 321.999L385.851 323.707L378.293 319.344L379.301 317.598Z" fill="var(--text, #000000)"/>
<path d="M317.837 379.023C318.388 378.705 318.936 378.522 319.479 378.474C320.022 378.426 320.519 378.505 320.969 378.711C321.417 378.918 321.776 379.245 322.047 379.692L320.276 380.715C320.1 380.446 319.858 380.287 319.548 380.24C319.24 380.194 318.94 380.256 318.647 380.425C318.418 380.557 318.244 380.725 318.125 380.928C318.007 381.131 317.949 381.353 317.953 381.593C317.959 381.836 318.032 382.076 318.172 382.313C318.31 382.558 318.484 382.742 318.692 382.864C318.898 382.988 319.12 383.049 319.358 383.046C319.595 383.047 319.829 382.981 320.06 382.847C320.28 382.723 320.461 382.555 320.601 382.343C320.738 382.133 320.808 381.913 320.811 381.685L322.599 381.057L324.623 385.321L319.773 388.12L318.923 386.648L322.27 384.715L321.415 382.833L321.37 382.858C321.366 383.14 321.263 383.429 321.064 383.724C320.863 384.024 320.584 384.277 320.227 384.483C319.774 384.744 319.31 384.871 318.833 384.864C318.356 384.861 317.908 384.733 317.489 384.479C317.068 384.227 316.719 383.861 316.442 383.381C316.142 382.862 315.999 382.331 316.014 381.788C316.026 381.246 316.186 380.734 316.494 380.251C316.802 379.772 317.249 379.362 317.837 379.023Z" fill="var(--text, #000000)"/>
<path d="M233.395 401.877C233.872 401.877 234.329 401.954 234.767 402.107C235.204 402.263 235.594 402.51 235.934 402.849C236.275 403.189 236.544 403.635 236.74 404.187C236.936 404.741 237.032 405.415 237.03 406.211C237.027 406.93 236.939 407.574 236.765 408.145C236.592 408.719 236.345 409.207 236.024 409.607C235.7 410.008 235.314 410.313 234.865 410.523C234.413 410.736 233.909 410.843 233.352 410.843C232.741 410.843 232.203 410.724 231.737 410.485C231.268 410.249 230.893 409.931 230.612 409.53C230.331 409.133 230.165 408.689 230.113 408.201H232.189C232.251 408.476 232.389 408.685 232.602 408.827C232.812 408.972 233.062 409.045 233.352 409.045C233.886 409.045 234.285 408.813 234.55 408.35C234.811 407.887 234.944 407.268 234.95 406.492H234.895C234.775 406.753 234.604 406.978 234.379 407.165C234.155 407.353 233.898 407.496 233.608 407.596C233.315 407.698 233.005 407.749 232.679 407.749C232.156 407.749 231.694 407.628 231.294 407.387C230.893 407.145 230.579 406.814 230.352 406.394C230.125 405.976 230.013 405.498 230.015 404.958C230.013 404.35 230.155 403.813 230.442 403.347C230.729 402.884 231.126 402.523 231.635 402.265C232.14 402.006 232.727 401.877 233.395 401.877ZM233.407 403.496C233.149 403.496 232.917 403.557 232.713 403.68C232.508 403.802 232.348 403.968 232.231 404.178C232.115 404.388 232.058 404.626 232.061 404.89C232.058 405.157 232.115 405.394 232.231 405.601C232.345 405.809 232.504 405.974 232.709 406.096C232.91 406.218 233.142 406.279 233.403 406.279C233.594 406.279 233.771 406.243 233.936 406.172C234.101 406.101 234.244 406.002 234.366 405.874C234.486 405.749 234.579 405.601 234.648 405.431C234.716 405.263 234.751 405.082 234.754 404.885C234.751 404.627 234.692 404.393 234.575 404.182C234.459 403.972 234.3 403.805 234.098 403.68C233.896 403.557 233.666 403.496 233.407 403.496Z" fill="var(--text, #000000)"/>
<path d="M151.186 380.904L144.652 385.181L144.624 385.229L148.189 387.288L147.339 388.76L141.884 385.611L142.741 384.127L149.307 379.819L151.186 380.904Z" fill="var(--text, #000000)"/>
<path d="M86.9958 317.871C87.3353 318.46 87.545 319.039 87.6251 319.609C87.7013 320.179 87.6542 320.688 87.4839 321.137C87.3097 321.586 87.0184 321.928 86.61 322.164C86.2976 322.344 85.9676 322.434 85.6202 322.435C85.2727 322.435 84.939 322.357 84.6191 322.201C84.2953 322.043 84.0171 321.82 83.7847 321.531L83.7256 321.565C83.8894 322.025 83.893 322.477 83.7364 322.922C83.5784 323.364 83.2915 323.706 82.8757 323.946C82.4821 324.173 82.0626 324.256 81.6173 324.195C81.1705 324.131 80.7386 323.943 80.3214 323.629C79.9027 323.313 79.5393 322.888 79.2311 322.354C78.9228 321.821 78.7373 321.295 78.6743 320.777C78.61 320.256 78.6627 319.788 78.8325 319.371C79.0008 318.953 79.2818 318.63 79.6754 318.403C80.0937 318.161 80.5352 318.085 81.0001 318.174C81.461 318.262 81.8482 318.49 82.1617 318.857L82.2208 318.822C82.0881 318.479 82.0353 318.129 82.0623 317.772C82.0853 317.415 82.184 317.085 82.3581 316.785C82.5308 316.482 82.7734 316.24 83.0859 316.06C83.4943 315.824 83.9369 315.744 84.4136 315.819C84.8879 315.897 85.3526 316.111 85.8076 316.461C86.2588 316.811 86.6549 317.281 86.9958 317.871ZM85.7004 318.619C85.5712 318.395 85.4157 318.223 85.2341 318.101C85.0499 317.981 84.8539 317.917 84.646 317.909C84.4366 317.899 84.236 317.949 84.0441 318.06C83.8472 318.174 83.701 318.324 83.6053 318.51C83.5095 318.697 83.4683 318.901 83.4817 319.123C83.4911 319.344 83.559 319.564 83.6854 319.783C83.8104 319.999 83.967 320.168 84.155 320.289C84.3405 320.412 84.5379 320.478 84.7473 320.488C84.9567 320.499 85.1597 320.447 85.3566 320.333C85.5485 320.223 85.693 320.075 85.7901 319.891C85.8834 319.706 85.9241 319.504 85.9122 319.284C85.8989 319.062 85.8283 318.841 85.7004 318.619ZM82.3975 320.526C82.2867 320.334 82.1493 320.187 81.9854 320.085C81.82 319.981 81.643 319.927 81.4545 319.924C81.2645 319.919 81.081 319.968 80.9038 320.07C80.7267 320.172 80.5953 320.305 80.5097 320.47C80.4227 320.631 80.3837 320.808 80.3926 321C80.3991 321.193 80.4585 321.387 80.5707 321.581C80.6815 321.773 80.8196 321.921 80.985 322.026C81.1479 322.132 81.3212 322.188 81.5048 322.193C81.6884 322.199 81.8688 322.15 82.0459 322.048C82.223 321.946 82.3576 321.812 82.4495 321.648C82.5376 321.482 82.5789 321.301 82.5734 321.104C82.5655 320.908 82.5069 320.716 82.3975 320.526Z" fill="var(--text, #000000)"/>
<path d="M55.1524 233.605C55.1524 233.127 55.2305 232.671 55.3868 232.237C55.5402 231.802 55.7859 231.414 56.124 231.073C56.4592 230.732 56.901 230.464 57.4493 230.268C57.9976 230.072 58.6666 229.974 59.4564 229.974C60.1836 229.971 60.8356 230.056 61.4123 230.23C61.9862 230.403 62.4748 230.651 62.8782 230.975C63.2817 231.296 63.5899 231.683 63.803 232.134C64.0132 232.586 64.1183 233.09 64.1183 233.647C64.1183 234.261 64.0004 234.802 63.7646 235.271C63.526 235.737 63.2049 236.11 62.8015 236.391C62.3981 236.67 61.9464 236.836 61.4464 236.89V234.815C61.7362 234.749 61.9549 234.612 62.1027 234.401C62.2476 234.191 62.32 233.94 62.32 233.647C62.32 233.113 62.0885 232.714 61.6254 232.45C61.1623 232.186 60.5331 232.053 59.7376 232.053V232.105C59.999 232.227 60.2234 232.4 60.4109 232.624C60.5984 232.846 60.7419 233.103 60.8413 233.396C60.9407 233.688 60.9905 233.997 60.9905 234.32C60.9905 234.843 60.8711 235.305 60.6325 235.705C60.3939 236.103 60.0657 236.416 59.6481 236.643C59.2305 236.867 58.7532 236.981 58.2163 236.984C57.614 236.987 57.0828 236.846 56.6226 236.562C56.1595 236.278 55.7987 235.882 55.5402 235.373C55.2788 234.864 55.1495 234.275 55.1524 233.605ZM56.7717 233.592C56.7717 233.853 56.8328 234.086 56.9549 234.291C57.0771 234.492 57.2419 234.651 57.4493 234.768C57.6567 234.884 57.8896 234.941 58.1481 234.938C58.4067 234.936 58.6396 234.877 58.847 234.764C59.0544 234.647 59.2192 234.489 59.3413 234.291C59.4635 234.089 59.5245 233.859 59.5245 233.6C59.5245 233.407 59.489 233.228 59.418 233.063C59.347 232.899 59.249 232.755 59.124 232.633C58.9961 232.511 58.8484 232.416 58.6808 232.347C58.5132 232.276 58.3342 232.242 58.1439 232.245C57.891 232.248 57.6609 232.308 57.4535 232.424C57.2461 232.541 57.0814 232.701 56.9592 232.906C56.8342 233.107 56.7717 233.336 56.7717 233.592Z" fill="var(--text, #000000)"/>
<path d="M77.5533 146.779L85.1113 151.143L84.0587 152.966L78.2057 149.587L78.1801 149.631L78.2376 151.918L76.6581 151.006L76.5753 148.473L77.5533 146.779Z" fill="var(--text, #000000)"/>
<path d="M88.0652 146.453C87.6845 147.112 87.2001 147.59 86.6121 147.887C86.0216 148.183 85.3578 148.29 84.6206 148.209C83.881 148.126 83.0974 147.844 82.2697 147.363C81.442 146.882 80.8129 146.346 80.3825 145.757C79.951 145.163 79.721 144.542 79.6925 143.892C79.663 143.239 79.8386 142.582 80.2193 141.923C80.6 141.263 81.0806 140.783 81.6613 140.482C82.2409 140.177 82.8956 140.063 83.6254 140.14C84.3551 140.217 85.1326 140.495 85.9579 140.975C86.7895 141.455 87.4259 141.995 87.8672 142.594C88.3086 143.193 88.5477 143.821 88.5846 144.479C88.6204 145.133 88.4473 145.791 88.0652 146.453ZM86.5705 145.59C86.7978 145.196 86.7813 144.762 86.5209 144.287C86.258 143.81 85.7088 143.332 84.8734 142.853C84.3272 142.538 83.845 142.333 83.4268 142.239C83.0061 142.144 82.6516 142.145 82.3633 142.241C82.075 142.336 81.8548 142.516 81.7028 142.779C81.477 143.171 81.4925 143.601 81.7494 144.071C82.0039 144.539 82.5388 145.01 83.3542 145.484C83.9063 145.807 84.3957 146.019 84.8223 146.121C85.2504 146.22 85.6117 146.222 85.9064 146.126C86.1986 146.029 86.42 145.851 86.5705 145.59Z" fill="var(--text, #000000)"/>
<path d="M142.589 79.973L146.952 87.531L145.129 88.5836L141.75 82.7305L141.706 82.7561L140.612 84.7653L139.7 83.1858L140.895 80.951L142.589 79.973Z" fill="var(--text, #000000)"/>
<path d="M147.754 76.9906L152.118 84.5486L150.295 85.6012L146.916 79.7481L146.871 79.7737L145.778 81.7829L144.866 80.2034L146.061 77.9686L147.754 76.9906Z" fill="var(--text, #000000)"/>
<path d="M377.517 145.31L378.831 144.551L382.836 145.914C383.142 146.013 383.415 146.09 383.654 146.146C383.895 146.2 384.116 146.22 384.318 146.205C384.522 146.189 384.717 146.127 384.904 146.019C385.113 145.899 385.266 145.75 385.361 145.574C385.458 145.396 385.501 145.204 385.49 144.997C385.479 144.79 385.414 144.584 385.295 144.377C385.174 144.168 385.025 144.009 384.848 143.902C384.673 143.792 384.481 143.74 384.269 143.744C384.06 143.75 383.841 143.819 383.612 143.951L382.613 142.22C383.127 141.923 383.638 141.783 384.145 141.798C384.653 141.813 385.128 141.972 385.571 142.274C386.018 142.576 386.402 143.006 386.723 143.562C387.054 144.135 387.246 144.689 387.298 145.223C387.351 145.757 387.272 146.239 387.061 146.669C386.854 147.1 386.524 147.446 386.071 147.708C385.783 147.874 385.464 147.981 385.115 148.029C384.765 148.076 384.333 148.049 383.817 147.946C383.303 147.846 382.649 147.659 381.855 147.386L380.499 146.963L380.451 146.991L382.22 150.054L380.747 150.904L377.517 145.31Z" fill="var(--text, #000000)"/>
<path d="M322.899 79.6795L318.536 87.2375L316.713 86.185L320.092 80.3319L320.048 80.3063L317.761 80.3638L318.673 78.7843L321.205 78.7015L322.899 79.6795Z" fill="var(--text, #000000)"/>
</g>
<g id="clock_barra_Minutos">
<mask id="stroke0_2373_1497" fill="white">
<path d="M233 219C240.18 219 246 224.82 246 232C246 239.18 240.18 245 233 245C225.82 245 220 239.18 220 232C220 224.82 225.82 219 233 219Z"/>
</mask>
<path id="Ellipse 212" d="M233 219C240.18 219 246 224.82 246 232C246 239.18 240.18 245 233 245C225.82 245 220 239.18 220 232C220 224.82 225.82 219 233 219Z" stroke-width="8" stroke="var(--accent, #000000)" mask="url(#stroke0_2373_1497)"/>
<rect id="Rectangle 1242" x="229" y="124" width="50" height="8" transform="rotate(-90 229 124)" fill="var(--accent, #000000)"/>
<ellipse id="Ellipse 214" cx="233" cy="339" rx="8" ry="8" transform="rotate(-90 233 339)" fill="var(--accent, #000000)"/>
</g>
<g id="clock_barra_Horas">
<path id="Ellipse 213" d="M233 214C242.941 214 251 222.059 251 232C251 241.941 242.941 250 233 250C223.059 250 215 241.941 215 232C215 222.059 223.059 214 233 214Z" stroke-width="4" stroke="var(--text, #000000)"/>
<rect id="Rectangle 1242_2" x="229" y="214" width="85" height="8" transform="rotate(-90 229 214)" fill="var(--text, #000000)"/>
<rect id="Rectangle 1243" x="229" y="292" width="42" height="8" transform="rotate(-90 229 292)" fill="var(--text, #000000)"/>
</g>
<g id="clock_barra_Segundos">
<path id="Subtract" d="M238.73 6.07031C275.111 6.97183 309.367 16.4322 339.562 32.5146L335.819 39.5869C305.254 23.3043 270.374 14.0551 233.339 13.999L238.73 6.07031ZM232.621 13.999C195.784 14.0614 161.08 23.218 130.635 39.3447L126.881 32.2783C156.784 16.4361 190.651 7.08114 226.607 6.08691L232.621 13.999Z" fill="var(--accent, #000000)"/>
</g>
</g>
<defs>
<clipPath id="clip0_2373_1497">
<rect width="466" height="466" fill="white"/>
</clipPath>
</defs>
</svg>



<style>
#clock_barra_Horas {
transform-origin: center center;
}

#clock_barra_Minutos {
transform-origin: center center;
}

#clock_barra_Segundos {
transform-origin: center center;
}
`
  
  , "Relógio");

setPosition("Relógio", "8%", "8%", "3%", "83%");
widget("Relógio");
lock("Relógio");

window.moverelogio = function () {

  setInterval(function () {

  let agora = new Date();
  let segundos = agora.getSeconds();
  let minutos = agora.getMinutes();
  let horas = agora.getHours();

  // Cálculo dos ângulos (360 graus / total de unidades)
  let angulo_sec = (segundos / 60) * 360;
  let angulo_min = (minutos / 60) * 360;
  let angulo_hor = ((horas % 12) / 12) * 360 + (minutos / 60) * 30; // Inclui o deslocamento dos minutos na hora

  
  document.getElementById("clock_barra_Horas").style.transform = "rotate(" + angulo_hor + "deg)";
  document.getElementById("clock_barra_Segundos").style.transform = "rotate(" + angulo_sec + "deg)";
  document.getElementById("clock_barra_Minutos").style.transform = "rotate(" + angulo_min + "deg)";

  }, 1000);


}

moverelogio();

window.dicionariohtml = function () {
  if (!exist("Dicionário HTML")) {
    newidoc(`https://omnidocs.vercel.app/glossario/web.html?filtra=_html&titulo=Dicionário%20HTML&bg=${getcssv("--accent")}&fg=${getcssv("--bg")}`, "Dicionário HTML", 810, 990, -810, 990);
  }

  center("Dicionário HTML");
}

window.dicionariocss = function () {
  if (!exist("Dicionário CSS")) {
    newidoc(`https://omnidocs.vercel.app/glossario/web.html?filtra=_css&titulo=Dicionário%20CSS&bg=${getcssv("--accent")}&fg=${getcssv("--bg")}`, "Dicionário CSS", 930, 990, 180, 990);
  }

  center("Dicionário CSS");
}


window.lpjd = function () {
  
  if (!exist("Livro PJD")) {
    newidoc("https://booklines.vercel.app/livros/javascript", "Livro PJD", 730, 1089, 114, -1078);
  }

}

window.pjd = function () {
  
  if (!exist("Capa")) {
    newidoc("https://omnidocs.vercel.app/livros/capas/javascript", "Capa", 446, 605, 72, 878);
  }

  if (!exist("Progamar?")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-programar.html?blink=Aprender%20a%20programar%20porqu%C3%AA?", "Progamar?", 822, 988, 615, 878);
  }

  if (!exist("Vibe Coding")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-vibe.html?blink=O%20programar%20nos%20tempos%20do%20Vibe%20Coding", "Vibe Coding", 822, 988, 1499, 876);
  }

  if (!exist("Aplicações")) {
    newidoc("https://slidelines.vercel.app/timelineh/?s=1&allblocks=true&startvisible=true&allowverticalscroll=true&timeheight=100&followbg=true&theme=https://slidelines.vercel.app/styles/subobservabletextsfixed.css&file=https://docs.google.com/spreadsheets/d/1Hja-7ozKTpcfhVX9sc3FkDH-NLj_RXllFIDTO8EIFV0/edit#gid=1908790630", "Aplicações", 1488, 982, 2420, 877);
  }

  if (!exist("Iniciando")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-comecando.html?blink=Primeiros%20passos", "Iniciando", 823, 987, 615, 1936);
  }

  if (!exist("Variáveis")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-variaveis.html?blink=Variáveis%20e%20constantes", "Variáveis", 822, 991, 1502, 1934);
  }

  if (!exist("Operações")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-operacoes.html?blink=Operações%20aritméticas%20e%20lógicas", "Operações", 819, 991, 2421, 1934);
  }

  if (!exist("Condicionais")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-condicionais.html?blink=Condicionais", "Condicionais", 821, 994, 3311, 1933);
  }

  if (!exist("Loops")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-loops.html?blink=Loops", "Loops", 823, 989, 617, 2990);
  }

  if (!exist("Funções")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-funcoes.html?blink=Funções", "Funções", 826, 989, 1506, 2989);
  }

  if (!exist("Arrays")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-arrays.html?blink=Arrays", "Arrays", 821, 989, 2423, 2987);
  }

  if (!exist("Funções das Arrays")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-arrayfunctions.html?blink=Funções%20das%20Arrays", "Funções das Arrays", 824, 987, 3312, 2988);
  }

  if (!exist("DOM")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-dom.html?blink=Document%20Object%20Model", "DOM", 825, 986, 620, 4034);
  }

  if (!exist("SVG")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-svg.html?blink=SVG", "SVG", 825, 982, 1511, 4035);
  }

  if (!exist("Dataviz")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-datavis.html?blink=Dataviz", "Dataviz", 823, 987, 2427, 4034);
  }

  if (!exist("Objetos")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-objetos.html?blink=Objetos", "Objetos", 823, 987, 625, 5079);
  }

  if (!exist("POO")) {
    newidoc("https://booklines.vercel.app/livros/javascript/js-poo0.html?blink=Programação%20Orientada%20a%20Objetos", "POO", 826, 989, 1514, 5078);
  }

  if (!exist("Mandala 1")) {
    newidoc("https://omnicode.vercel.app/?preview=100&nopoe=true&minial=true&nostatus=true&noconsole=true&bgcolor=ffffff&gutcolor=fffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/arte_quadrados.js", "Mandala 1", 388, 368, -538, 878);
  }

  if (!exist("Mandala 2")) {
    newidoc("https://omnicode.vercel.app/?preview=100&nopoe=true&minial=true&nostatus=true&noconsole=true&bgcolor=ffffff&gutcolor=ffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/exemplo-livroJSD_SE.js", "Mandala 2", 392, 370, -536, 1326);
  }

  if (!exist("Mandala 3")) {
    newidoc("https://omnicode.vercel.app/?preview=100&nopoe=true&minial=true&nostatus=true&noconsole=true&bgcolor=ffffff&gutcolor=ffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/bass.js", "Mandala 3", 397, 368, 76, 1634);
  }


connect("Mandala 1", "Capa");
connect("Mandala 2", "Capa");
  connect("Mandala 3", "Capa");
  
  connect("Objetos", "POO");
  
  connect("SVG", "Dataviz");

  connect("Arrays", "Funções das Arrays");

  if (!exist("Code Mandala 1")) {
    newframe("https://omnicode.vercel.app/cll/?bgcolor=ffffff&gutcolor=ffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/arte_quadrados.js", "Code Mandala 1", 1033, 869, -1775, 876);
  }

  connect("Code Mandala 1", "Mandala 1");

  if (!exist("Code Mandala 2")) {
    newframe("https://omnicode.vercel.app/cll/?bgcolor=ffffff&gutcolor=ffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/exemplo-livroJSD_SE.js", "Code Mandala 2", 1039, 770, -1316, 1859);
  }

  connect("Code Mandala 2", "Mandala 2");

  if (!exist("Code Mandala 3")) {
    newframe("https://omnicode.vercel.app/cll/?bgcolor=ffffff&gutcolor=ffffff&bordercolor=ffffff&lang=p5&file=https://booklines.vercel.app/assets/codigosp5/bass.js", "Code Mandala 3", 1039, 766, -528, 2758);
  }

  if (!exist("Code Tour POO")) {
    newidoc("https://slidelines.vercel.app/level/?s=start&filtra=observable&allblocks=true&timeheight=100&followbg=true&file=https://docs.google.com/spreadsheets/d/1Hja-7ozKTpcfhVX9sc3FkDH-NLj_RXllFIDTO8EIFV0/edit?gid=1355216689#gid=1355216689&theme=https://slidelines.vercel.app/styles/leveloptmizednormal.css", "Code Tour POO", 1283, 987, 2428, 5078);
  }

  connect("Code Mandala 3", "Mandala 3");

  connect("Code Tour POO", "POO");

  center("Capa");
}

window.poo = function () {

  setZoom(.45);

  let tema = localStorage.getItem('infcanvas:theme');
    if (localStorage.getItem('infcanvas:theme') == "gruvbox-dark") {
        tema = "gruvbox";
    }
    if (localStorage.getItem('infcanvas:theme') == "light") {
        tema = "dawn";
    }
    if (localStorage.getItem('infcanvas:theme') == "nord") {
        tema = "nord_dark";
    }

  if (!exist("Code Tour POO")) {
    newidoc("https://slidelines.vercel.app/level/?s=start&filtra=observable&allblocks=true&timeheight=100&followbg=true&file=https://docs.google.com/spreadsheets/d/1Hja-7ozKTpcfhVX9sc3FkDH-NLj_RXllFIDTO8EIFV0/edit?gid=1355216689#gid=1355216689&theme=https://slidelines.vercel.app/styles/leveloptmizednormal.css", "Code Tour POO", 1283, 987, 2428, 5078);
  }
  
  if (!exist("POO 1")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-inicio.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 1", 994, 704, 2589, 6214);
  }

  if (!exist("POO 2")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrosobjetos.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 2", 994, 704, 3674, 6214);
  }

  if (!exist("POO 3")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carroanda.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 3", 994, 704, 4753, 6214);
  }

  if (!exist("POO 4")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrodesenha.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 4", 994, 704, 5828, 6214);
  }

  if (!exist("POO 5")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrocomdados.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 5", 994, 704, 6900, 6214);
  }

  if (!exist("POO 6")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrosaleatorios.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 6", 994, 704, 7979, 6214);
  }

  if (!exist("POO 7")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-inicializacaoseriada.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 7", 994, 704, 9054, 6214);
  }

  if (!exist("POO 8")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-modeloecopia.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 8", 994, 704, 10132, 6214);
  }

  if (!exist("POO 9")) {
    newidoc(`https://omnicode.vercel.app/run/?minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-corrida.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 9", 994, 704, 11210, 6214);
  }


  connect("Code Tour POO", "POO");
  connect("POO 1", "Code Tour POO");
  connect("POO 2", "POO 1");
  connect("POO 3", "POO 2");
  connect("POO 4", "POO 3");
  connect("POO 5", "POO 4");
  connect("POO 6", "POO 5");
  connect("POO 7", "POO 6");
  connect("POO 8", "POO 7");
  connect("POO 9", "POO 8");

  center("Code Tour POO");


}

let jupts = 1;

window.jupyter = function () {
  newidoc("https://jupyter.org/try-jupyter/lab/?path=notebooks%2FIntro.ipynb", "Jupyter " + jupts);
  center("Jupyter " + jupts);
  jupts++;
}


let datatwindex = 0;

window.datatgsdata = function (url, ltitulo) {

  let u = "https://docs.google.com/spreadsheets/d/1FbY8hPtM8IxEJ26ybMZHpMrHdk-LEm1yuYPiFVwF94U/edit?gid=0#gid=0";
  if (typeof url != 'undefined' && url != null && url != '') {
    u = url;
  }
  

  gsdata(u, function (dados) {

    datatwindex++;
    rundoc("DataT " + datatwindex, "opendataexplorer", { "dadosarr": dados, "indice": datatwindex });

    center("DataT " + datatwindex);

    if (typeof ltitulo != 'undefined' && ltitulo != null && ltitulo != '') {
      connect("DataT " + datatwindex, ltitulo);
    }
    

  });
  
}

window.datatexec = function (dados, ltitulo) {
  
    datatwindex++;
    rundoc("DataT " + datatwindex, "opendataexplorer", { "dadosarr": dados, "indice": datatwindex });

    center("DataT " + datatwindex);

    if (typeof ltitulo != 'undefined' && ltitulo != null && ltitulo != '') {
      connect("DataT " + datatwindex, ltitulo);
    }
  
}

window.opendataexplorer = function (id, param) {

  let outputdataexplorer = dataout(id);

  let code = `
  
    <style>

          .viz {

            width: 100%;
            background-color: var(--bg, #FFFFFF);
            color: var(--text, #000000);
            font-size: 14px;
            line-height: 16px;
            padding: 0;
            gap: 0px 0px;
            display: grid;
            padding-top: 0 !important;
            padding-bottom: 0;
            height: calc(100% - 80px);
            overflow-y: scroll;

          }

          .maketablegridheadings {
            position: sticky;
            top: 0;
            line-height: 30px;
            align-content: center;
          }

          .maketableitem {
            align-content: center;
          }

          .vars {
            outline: none;
            border 0;
            height: 40px;
            line-height: 40px;
            font-size: 16px;
            width: calc(100%);
            padding-left: 10px;
            padding-right: 10px;
            background-color: var(--grid-dot, #c7c7d1);
            color: var(--text,  #1c1c22);
            font-family: monospace; border: 0;
            font-weight: bolder;
          }
    </style>

    <div id="datatvar_${param.indice}" class="vars"></div>

    <div id="datat_${param.indice}" class="viz"></div>

    <input placeholder="Instrução Datat" id="datatcmd_${param.indice}" type='text' style='outline: none; border 0; height: 40px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />

  `;

      outputdataexplorer.send(param.dadosarr);
      document.getElementById(id).innerHTML = code;
      document.getElementById(id).style.backgroundColor = "var(--bg, #FFFFFF)";
      document.getElementById("datat_" + param.indice).innerHTML = showtable(param.dadosarr, { color: "var(--text)", backgroundColor: "var(--bg)" });
                              
  
  document.getElementById("datatcmd_" + param.indice).addEventListener('keydown', (event) => {
        
        let instruc = document.getElementById("datatcmd_" + param.indice).value;
    let getvariab = instruc.match(/^\s*[a-zA-Z_$][\w$]*\s*\(\s*([a-zA-Z_$][\w$]*)\s*(?:,|\))/i)[1];

        if (typeof getvariab != 'undefined' && getvariab != null && getvariab != '') {
          document.getElementById("datatvar_" + param.indice).innerHTML = getvariab + " =";
        } else {
          document.getElementById("datatvar_" + param.indice).innerHTML = "";
        }
        
        if (event.key === 'Enter') {

          let cm = instruc.replace(/(^\s*[a-zA-Z_$][\w$]*\s*)\((\s*([a-zA-Z_$][\w$]*)\s*)(?:,|\))/i,"$1(param.dadosarr,");

          let dataresult = eval(cm);

          datatexec(dataresult, "DataT " + param.indice);
          
        }
      });

}

let datasubquery = [];

window.openquery = function (elem_id, extras) {

  let outputquery = dataout(elem_id);

  let googlesheet = extras.sheet;
  let select = extras.query;
  let indice = extras.indice;

  if (typeof extras.sheet != 'undefined' && extras.sheet != null && extras.sheet != '') {

      gsdata(googlesheet, function (dados) {
      
      let arr = sqlquery(dados, select);
      datasubquery[elem_id] = arr;

      let colunas = Object.keys(arr[0]);

      let constroigrid = `grid-template-columns: [init]`;
      for (let i = 0; i < colunas.length; i++) {
        constroigrid += ` 1fr`;
      }
      constroigrid += ` [fim];`

      let constroihtml = `
      
      <style>

          .tabelasql {

            width: 100%;
            background-color: var(--bg, #FFFFFF);
            color: var(--text, #000000);
            font-size: 14px;
            line-height: 16px;
            padding: 15px;
            gap: 0px 0px;
            display: grid;
            padding-top: 0 !important;
            padding-bottom: 0;
            height: calc(100% - 40px);
            overflow-y: scroll;

          }

          .tabelaover {
            background-color: var(--bg, #FFFFFF);
            position: sticky;
            grid-column: init/fim;
            padding: 0 !important;
            height: 17px !important;
            top: -1px;
          }

          .tabelasql div {
          
            padding-left: 7px;
            padding-right: 12px;
            text-align: left;
            padding-top: 10px;
            padding-bottom: 10px;

              
          }

          .tabelasepara {
            padding: 0 !important;
            height: 1px !important;
            background-color: var(--text, #000000);
            grid-column: init/fim;
          }

          .tablehead {

            position: sticky;
            top: 15px;
            background-color: var(--grid-dot, #c7c7d1);
            font-family: monospace;
          
          }

          .separahead {

            position: sticky;
            top: 51px;

          }

      </style>

      <div class="tabelasql" style="${constroigrid}"><div class='tabelaover'></div>
      
      `;


      for (let key in arr[0]) {

        constroihtml += `<div class='tablehead'><b>${key}</b></div>`;

      }

      constroihtml += `<div class="tabelasepara separahead"></div>`;

      for (let i = 0; i < arr.length; i++) {

        for (let datakey in arr[0]) {

          constroihtml += `<div>${arr[i][datakey]}</div>`;

        }

        constroihtml += `<div class="tabelasepara"></div>`;

        }
        
      outputquery.send(arr);

      constroihtml += `</div>
                      <input placeholder="SQL Query" id="subqueryrunner_${elem_id}" type='text' style='outline: none; border 0; height: 40px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />
                      `;

      document.getElementById(elem_id).innerHTML = constroihtml;
      document.getElementById(elem_id).style.backgroundColor = "var(--bg, #FFFFFF)";

      document.getElementById("subqueryrunner_" + elem_id).addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          
          // AQUI
          internalsql(elem_id, document.getElementById("subqueryrunner_" + elem_id).value, "Query " + indice);

        }
      });

    });
     
  } else {


      let arr = sqlquery(datasubquery[extras.dataid], select);
      datasubquery[elem_id] = arr;

      let colunas = Object.keys(arr[0]);

      let constroigrid = `grid-template-columns: [init]`;
      for (let i = 0; i < colunas.length; i++) {
        constroigrid += ` 1fr`;
      }
      constroigrid += ` [fim];`

      let constroihtml = `
      
      <style>

          .tabelasql {

            width: 100%;
            background-color: var(--bg, #FFFFFF);
            color: var(--text, #000000);
            font-size: 14px;
            line-height: 16px;
            padding: 15px;
            gap: 0px 0px;
            display: grid;
            padding-top: 0 !important;
            padding-bottom: 0;
            height: calc(100% - 40px);
            overflow-y: scroll;

          }

          .tabelaover {
            background-color: var(--bg, #FFFFFF);
            position: sticky;
            grid-column: init/fim;
            padding: 0 !important;
            height: 17px !important;
            top: -1px;
          }

          .tabelasql div {
          
            padding-left: 7px;
            padding-right: 12px;
            text-align: left;
            padding-top: 10px;
            padding-bottom: 10px;

              
          }

          .tabelasepara {
            padding: 0 !important;
            height: 1px !important;
            background-color: var(--text, #000000);
            grid-column: init/fim;
          }

          .tablehead {

            position: sticky;
            top: 15px;
            background-color: var(--grid-dot, #c7c7d1);
            font-family: monospace;
          
          }

          .separahead {

            position: sticky;
            top: 51px;

          }

      </style>

      <div class="tabelasql" style="${constroigrid}"><div class='tabelaover'></div>
      
      `;


      for (let key in arr[0]) {

        constroihtml += `<div class='tablehead'><b>${key}</b></div>`;

      }

      constroihtml += `<div class="tabelasepara separahead"></div>`;

      for (let i = 0; i < arr.length; i++) {

        for (let datakey in arr[0]) {

          constroihtml += `<div>${arr[i][datakey]}</div>`;

        }

        constroihtml += `<div class="tabelasepara"></div>`;

      }
    
      outputquery.send(arr);

      constroihtml += `</div>
                      <input placeholder="SQL Query" id="subqueryrunner_${elem_id}" type='text' style='outline: none; border 0; height: 40px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />
                      `;

      document.getElementById(elem_id).innerHTML = constroihtml;
      document.getElementById(elem_id).style.backgroundColor = "var(--bg, #FFFFFF)";

      document.getElementById("subqueryrunner_" + elem_id).addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          
          // AQUI
          internalsql(elem_id, document.getElementById("subqueryrunner_" + elem_id).value, "Query " + indice)

        }
      });

  }
  
  

  

}

let querywindows = 1;

window.sql = function (googlesheet, select, conecta) {
  rundoc("Query " + querywindows, "openquery", { "sheet": googlesheet, "query": select, "indice": querywindows });
  if (typeof conecta != "undefined" && conecta != null && conecta != "") {
    connect("Query " + querywindows, conecta);
  }
  center("Query " + querywindows);
  querywindows++;

}

window.internalsql = function (id, select, conecta) {
  rundoc("Query " + querywindows, "openquery", { "dataid": id, "query": select, "indice": querywindows });
  if (typeof conecta != "undefined" && conecta != null && conecta != "") {
    connect("Query " + querywindows, conecta);
  }
  querywindows++;

}

let datasetwindows = 1;
let dataseturls = [];

window.opendataset = function (id, p) {
  
  let preview = p.googlesheet.replace("edit", "htmlview");
  let codigohtml = `<iframe frameborder='0' src='${preview}' style='width: calc(100%); padding: 15px; height: calc(100% - 45px);'></iframe><input placeholder="SQL Query" id="queryrunner${p.indice}" type='text' style='outline: none; border 0; height: 41px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />`;
  
  document.getElementById(id).innerHTML = codigohtml;

  document.getElementById("queryrunner" + p.indice).addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        sql(dataseturls[p.indice], document.getElementById("queryrunner" + p.indice).value, "Dataset " + p.indice);

      }
    });
}

window.dataset = function (u, ltitulo) {
  /* run("Dataset " + datasetwindows, "opendataset", { googlesheet: u, indice: datasetwindows}); */

  let url = "https://docs.google.com/spreadsheets/d/1FbY8hPtM8IxEJ26ybMZHpMrHdk-LEm1yuYPiFVwF94U/edit?gid=0#gid=0";
  if (typeof u != 'undefined' && u != null && u != '') {
    url = u;
  }

  let conecta = "";
  if (typeof ltitulo != 'undefined' && ltitulo != null && ltitulo != '') {
    conecta = ltitulo;
  }

  sql(url, "select *", conecta);

  dataseturls[datasetwindows] = url;
  datasetwindows++;
}

window.regex = function () {
    newidoc('https://regexr.com/', 'Regexr');
    center("Regexr");

}

// Legacy

window.applelogo = function () {
  newidoc("https://apple2ts.com/?appmode=embed&crtdistort=off&color=green&scanlines=off&ghosting=off&#https://namco.vercel.app/a2/disk/Apple_LOGO.dsk", "Logo Apple");
  connect("Legacy", "Logo Apple");
  centerlastframe();
}

window.msxlogo = function () {
  newidoc("https://namco.vercel.app/sx/?ROM=logo.rom", "Logo MSX");
  connect("Legacy", "Logo MSX");
  centerlastframe();
}

window.applebasic = function () {
  newidoc("https://apple2ts.com/?appmode=embed&crtdistort=off&color=green&scanlines=on&ghosting=off&text=LIST", "BASIC Apple");
  connect("Legacy", "BASIC Apple");
  centerlastframe();
}

window.msxbasic = function () {
  newidoc("https://namco.vercel.app/sx/", "BASIC MSX");
  connect("Legacy", "BASIC MSX");
  centerlastframe();
}


window.gwbasic = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=gwb", "BASIC Dos");
  connect("Legacy", "BASIC Dos");
  centerlastframe();
}


window.turbobasic = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=tb", "Turbo BASIC");
  connect("Legacy", "Turbo BASIC");
  centerlastframe();
}




window.qbasic45 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=qb45", "Quick BASIC 4.5");
  connect("Legacy", "Quick BASIC 4.5");
  centerlastframe();
}

window.qbasic71 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=qbx71", "Quick BASIC 7.1");
  connect("Legacy", "Quick BASIC 7.1");
  centerlastframe();
}

window.vbasicdos = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=vb", "DOS Visual BASIC 2.0");
  connect("Legacy", "DOS Visual BASIC 2.0");
  centerlastframe();
}

window.vbasic = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=mvb1", "Visual BASIC 1.0");
  connect("Legacy", "Visual BASIC 1.0");
  centerlastframe();
}




window.pascal1 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=tp1", "Turbo Pascal 1.0");
  connect("Legacy", "Turbo Pascal 1.0");
  centerlastframe();
}

window.pascal3 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=tp3", "Turbo Pascal 3.0");
  connect("Legacy", "Turbo Pascal 3.0");
  centerlastframe();
}

window.pascal5 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=btp5", "Turbo Pascal 5.0");
  connect("Legacy", "Turbo Pascal 5.0");
  centerlastframe();
}

window.pascal7 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=tp7", "Turbo Pascal 7.0");
  connect("Legacy", "Turbo Pascal 7.0");
  centerlastframe();
}

window.pascalw1 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=tpw", "Turbo Pascal Windows 1.5");
  connect("Legacy", "Turbo Pascal Windows 1.5");
  centerlastframe();
}

window.pascalw7 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=bp7ofw", "Turbo Pascal Windows 7.0");
  connect("Legacy", "Turbo Pascal Windows 7.0");
  centerlastframe();
}

window.qpascal = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=qp", "Microsoft Quick Pascal 1.0");
  connect("Legacy", "Microsoft Quick Pascal 1.0");
  centerlastframe();
}

window.msqc = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=qc", "Microsoft Quick C");
  connect("Legacy", "Microsoft Quick C");
  centerlastframe();
}

window.btc = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=qp", "Borland Turbo C++ 3.0");
  connect("Legacy", "Borland Turbo C++ 3.0");
  centerlastframe();
}

window.delphi = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=delphi", "Borland Delphi");
  connect("Legacy", "Borland Delphi");
  centerlastframe();
}


window.wmath = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=mtmtk", "Wolfram Mathematica");
  connect("Legacy", "Wolfram Mathematica");
  centerlastframe();
}

window.db3 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=atdb", "dBase III Plus");
  connect("Legacy", "dBase III Plus");
  centerlastframe();
}

window.db4 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=BorDB4", "dBase IV");
  connect("Legacy", "dBase IV");
  centerlastframe();
}

window.foxpro = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=FPx2", "FoxPro 2.0");
  connect("Legacy", "FoxPro 2.0");
  centerlastframe();
}

window.foxprow = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=fpw26", "Windows FoxPro 2.6");
  connect("Legacy", "Windows FoxPro 2.6");
  centerlastframe();
}

window.paradox = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=PDOX45", "Paradox 4.5");
  connect("Legacy", "Paradox 4.5");
  centerlastframe();
}

window.paradoxw = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=bpadoxw", "Paradox for Windows");
  connect("Legacy", "Paradox for Windows");
  centerlastframe();
}

window.paradoxw45 = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=pdox45w", "Paradox 4.5 for Windows");
  connect("Legacy", "Paradox 4.5 for Windows");
  centerlastframe();
}


window.lotus = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=l123", "Lotus 1-2-3");
  centerlastframe();
}

window.visicalc = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=vc", "Visicalc");
  centerlastframe();
}

window.multiplan = function () {
  newidoc("https://namco.vercel.app/interfaces/?rom=mp", "Multiplan");
  centerlastframe();
}

window.listaeditores = function () {
  if (!exist("Editores de Código")) {
    newidoc("https://poepalette.vercel.app/csv?css=https://poepalette.vercel.app/dev/bigblue.css&json=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit#gid=0&plugins=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit#gid=162814784&css=https://poepalette.vercel.app/dev/bigblue.css", "Editores de Código", 860, 650, 450, -450);
  }

  center("Editores de Código");
}

window.legacy = function () {

  
        let b = getcssv("--bg");
        let t = getcssv("--text");
        let a = getcssv("--accent");
        let m = getcssv("--muted");
        let pb = getcssv("--panel-border");
        let wh = getcssv("--win-header");

      if (!exist("Legacy")) {
        newidoc(`https://omnicode.vercel.app/canvas/poe.html?filtra=oldprog&text=${t}&accent=${a}&muted=${m}&bg=${b}&panel-border=${pb}&win-header=${wh}&source=https://docs.google.com/spreadsheets/d/1K821gEs1HUvW4brTu_VRziZ6nr1wPvItNMQz5P3srtg/edit?gid=263245476#gid=263245476`, "Legacy", 335, 556, 408, 241);
      }

      center("Legacy");
}

window.poe = function () {
  if (!exist("POE")) {

    let b = getcssv("--bg");
    let t = getcssv("--text");
    let a = getcssv("--accent");
    let m = getcssv("--muted");
    let pb = getcssv("--panel-border");
    let wh = getcssv("--win-header");

    newidoc(`https://omnicode.vercel.app/canvas/poe.html?text=${t}&accent=${a}&muted=${m}&bg=${b}&panel-border=${pb}&win-header=${wh}&source=https://docs.google.com/spreadsheets/d/1K821gEs1HUvW4brTu_VRziZ6nr1wPvItNMQz5P3srtg/edit?gid=263245476#gid=263245476`, "POE");
    widget("POE");
    setPosition("POE", "60%", "50%", "20%", "20%");
    lock("POE");
  }

}



  let devmstate = "normal";
  let nap = true;
  let inspectwin = false;
  let pintura = false;

  document.addEventListener('keydown', function (e) {
    if (e.key === 'F1' || e.keyCode == 112) {

      e.cancelBubble = true;
      e.cancelable = true;
      e.stopPropagation();
      e.preventDefault();
      e.returnValue = false;

      omnihelp();
    }

    if (e.key === 'F2' || e.keyCode == 113) {

      e.cancelBubble = true;
      e.cancelable = true;
      e.stopPropagation();
      e.preventDefault();
      e.returnValue = false;

      menu();
    }

    if (e.key === 'F3' || e.keyCode == 114) {

                   e.cancelBubble = true;
                    e.cancelable = true;
                    e.stopPropagation();
                    e.preventDefault();
                    e.returnValue = false;

              if (devmstate == "normal") {
                floatdevmode();
                devmstate = "float"
              } else {
                devmode();
                devmstate = "normal";
              }
    }

    if (e.key === 'F4' || e.keyCode == 115) {

                   e.cancelBubble = true;
                    e.cancelable = true;
                    e.stopPropagation();
                    e.preventDefault();
                    e.returnValue = false;

                if (!nap) {
                    snap();
                    nap = true;
                } else {
                    nosnap();
                    nap = false;
                }
    }

    if (e.key === 'F5' || e.keyCode == 116) {

                   e.cancelBubble = true;
                    e.cancelable = true;
                    e.stopPropagation();
                    e.preventDefault();
                    e.returnValue = false;

                if (!inspectwin) {
                    inspectwin = true;
                    state();
                    widget("State");
                } else {
                    inspectwin = false;
                    remove("State");
                }
    }

    if (e.key === 'F6' || e.keyCode == 117) {

                   e.cancelBubble = true;
                    e.cancelable = true;
                    e.stopPropagation();
                    e.preventDefault();
                    e.returnValue = false;

                if (!pintura) {
                    pintura = true;
                    draw();
                } else {
                    pintura = false;
                    removedraw();
                }
    }

    if (event.ctrlKey && event.key === '/') {
                  // Evita comportamentos padrão do navegador, se houver
                  e.cancelBubble = true;
                        e.cancelable = true;
                        e.stopPropagation();
                        e.preventDefault();
                        e.returnValue = false;
              
                  if (!exist("POE")) {
                    window.poe();
                  } else {
                    remove("POE");
                  }
            }



  });



if (typeof localStorage.getItem('primeiroacesso') == 'undefined' || localStorage.getItem('primeiroacesso') == null || localStorage.getItem('primeiroacesso') == '') {
  omnihelp();
}

if (localStorage.getItem('permamenu') != 'desligado') {
  menu();
}




/*

https://omnicode.vercel.app/clr?theme=gruvbox&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--panel-border")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--muted")}&hgcolor=${getcssv("--win-header")}

*/


