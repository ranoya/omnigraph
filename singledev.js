devmode();
ungroovy();
inertia();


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
//
// Inputs (interfaces dentro das células JS/TS):
//   let filtrada = Inputs.vbtwfilter(arr, coluna, filtro)
//     Mostra a interface do vbtwfilter no output da célula e devolve as linhas de `arr` em que
//     mínimo <= linha[coluna] <= máximo. `coluna` e `filtro` ("> 2000", "2000 >", "1000 > 2000")
//     são opcionais e só definem o estado inicial. Mexer na interface reexecuta o notebook.
// =================================================================================================
(function () {
  "use strict";

  // Código-fonte do omninotebook ORIGINAL (o que funciona fora do canvas), embutido como string
  // JSON (com "<" escapado para não encerrar este <script>). As duas versões ficam sincronizadas
  // assim: os recursos novos (como os Inputs) são feitos no original, e aqui só entram as
  // adaptações ao canvas (tema, url, datain/dataout), aplicadas em buildNotebookSrcdoc().
  // Para atualizar, substitua esta string inteira pelo arquivo original novo.
  var OMNINOTEBOOK_SOURCE = "\u003c!doctype html>\n\u003chtml lang=\"pt-BR\">\n\u003chead>\n\u003cmeta charset=\"utf-8\">\n\u003cmeta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n\u003ctitle>Notebook\u003c/title>\n\n\u003cstyle>\n  :root{\n    --text:#242424;\n    --muted:#8a8a8a;\n    --line:#e8e8e8;\n    --hover:#f4f4f4;\n    --code:#f8f8f7;\n    --accent:#4b72d8;\n    --error:#b42318;\n  }\n\n  *{box-sizing:border-box}\n\n  /* Scrollbars globais */\n  *{\n    /* scrollbar-color:var(--accent) transparent; */\n  }\n\n  *::-webkit-scrollbar{\n    width:10px;\n    height:10px;\n    background-color:transparent;\n  }\n\n  *::-webkit-scrollbar-track{\n    background-color:transparent;\n  }\n\n  *::-webkit-scrollbar-button{\n    display:none;\n    width:0;\n    height:0;\n  }\n\n  *::-webkit-scrollbar-thumb{\n    background-color:transparent;\n    background-image:repeating-linear-gradient(45deg, transparent 0, transparent 1px, var(--accent) 0, var(--accent) 25%);\n    background-size:4px 4px;\n    opacity:.5;\n  }\n\n  *::-webkit-scrollbar-thumb:hover,\n  *::-webkit-scrollbar-thumb:active{\n    opacity:1;\n  }\n\n  body{\n    margin:0;\n    background:white;\n    color:var(--text);\n    font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,Helvetica,Arial,sans-serif;\n    font-size:15px;\n  }\n\n  #document{\n    width:min(900px,calc(100vw - 48px));\n    margin:70px auto 160px;\n  }\n\n  .cell{\n    position:relative;\n    display:grid;\n    grid-template-columns:36px minmax(0,1fr);\n    min-height:38px;\n  }\n\n  .gutter{\n    position:relative;\n    user-select:none;\n    cursor:grab;\n  }\n\n  .gutter:active{cursor:grabbing}\n\n  .gutter::before{\n    content:\"\";\n    position:absolute;\n    left:12px;\n    top:12px;\n    width:3px;\n    height:3px;\n    border-radius:50%;\n    background:transparent;\n    box-shadow:\n      0 6px 0 transparent,0 12px 0 transparent,\n      5px 0 0 transparent,5px 6px 0 transparent,5px 12px 0 transparent;\n  }\n\n  .gutter:hover::before{\n    background:#b8b8b8;\n    box-shadow:\n      0 6px 0 #b8b8b8,0 12px 0 #b8b8b8,\n      5px 0 0 #b8b8b8,5px 6px 0 #b8b8b8,5px 12px 0 #b8b8b8;\n  }\n\n  .cell-content{\n    min-width:0;\n    padding:0 0 14px;\n  }\n\n  .code-row{\n    display:grid;\n    grid-template-columns:36px 34px minmax(0,1fr);\n    column-gap:0;\n    align-items:start;\n    margin-left:-36px;\n  }\n\n  .code-controls{\n    display:flex;\n    flex-direction:column;\n    align-items:center;\n    gap:3px;\n    padding-top:7px;\n    color:#a0a0a0;\n  }\n\n  .cell-type{\n    font-size:9px;\n    line-height:1;\n    color:#999;\n    writing-mode:vertical-rl;\n    transform:rotate(180deg);\n    letter-spacing:.02em;\n    user-select:none;\n  }\n\n  .code-toggle{\n    width:22px;\n    height:22px;\n    padding:0;\n    border:0;\n    border-radius:4px;\n    background:transparent;\n    color:#999;\n    cursor:pointer;\n    font-size:12px;\n    line-height:22px;\n  }\n\n  .code-toggle:hover{\n    background:#f1f1f1;\n    color:#555;\n  }\n\n  .code-hidden .code-editor{\n    display:none;\n  }\n\n  .code-hidden .code-controls{\n    padding-top:0;\n    height:22px;\n  }\n\n  .code-hidden .cell-type{\n    display:none;\n  }\n\n  .code-hidden .code-row{\n    min-height:22px;\n    height:22px;\n  }\n\n  textarea{\n    display:block;\n    width:100%;\n    min-height:38px;\n    padding:7px 0;\n    margin:0;\n    border:0;\n    outline:none;\n    resize:none;\n    overflow:hidden;\n    background:transparent;\n    color:var(--text);\n    font:inherit;\n    line-height:1.55;\n  }\n\n  .code-editor{\n    position:relative;\n    margin-left:7px;\n    border-radius:5px;\n    overflow:hidden;\n    background:#aaaaaa26;\n  }\n\n  .code-editor pre,\n  .code-editor textarea{\n    margin:0;\n    padding:9px 13px;\n    width:100%;\n    min-height:38px;\n    border:0;\n    font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,\"Liberation Mono\",monospace;\n    font-size:13px;\n    line-height:1.55;\n    tab-size:2;\n    white-space:pre-wrap;\n    overflow:auto;\n    word-break:normal;\n  }\n\n  .code-editor pre{\n    position:relative;\n    z-index:1;\n    pointer-events:none;\n    min-height:100%;\n    \n  }\n\n  .code-editor pre code{\n    font:inherit;\n    white-space:inherit;\n    word-break:inherit;\n  }\n\n  .code-editor textarea{\n    position:absolute;\n    z-index:2;\n    inset:0;\n    height:100%;\n    resize:none;\n    outline:none;\n    background:transparent;\n    color:transparent;\n    -webkit-text-fill-color:transparent;\n    caret-color:var(--text);\n    overflow:hidden;\n  }\n\n  .code-editor textarea::selection{\n    background:rgba(75,114,216,.25);\n    -webkit-text-fill-color:transparent;\n  }\n\n  .code-editor:focus-within{\n    box-shadow:inset 0 0 0 1px #e2e2e2;\n  }\n\n  .output{\n    margin:0 0 6px;\n    padding:0 13px 10px;\n    border-left:2px solid transparent;\n    color:#303030;\n    transition:border-color .12s ease;\n  }\n\n  .cell-content:hover .output{\n    border-left-color:transparent;\n  }\n\n  .cell-content:has(.output:hover) .output,\n  .cell-content:has(.code-editor:hover) .output{\n    border-left-color:#ececec;\n  }\n\n  .output:empty{display:none}\n\n  .output-item{\n    padding:4px 0;\n    overflow:auto;\n  }\n\n  .output-item + .output-item{\n    border-top:1px solid var(--line);\n  }\n\n  .output pre{\n    margin:0;\n    white-space:pre-wrap;\n    word-break:break-word;\n    font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  }\n\n  .output .text{white-space:pre-wrap}\n\n  .output table{\n    border-collapse:collapse;\n    font-size:13px;\n  }\n\n  .output th,.output td{\n    border:1px solid #ddd;\n    padding:4px 8px;\n    text-align:left;\n  }\n\n  .error{\n    color:var(--error);\n    white-space:pre-wrap;\n    font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;\n  }\n\n  .empty-cell{min-height:44px}\n\n  .empty-cell textarea{\n    color:transparent;\n    caret-color:var(--text);\n  }\n\n  .empty-cell textarea:focus{\n    background:#fafafa;\n    border-radius:5px;\n  }\n\n  .dragging{opacity:.35}\n\n  .drag-over{\n    position:relative;\n  }\n\n  .drag-over::before{\n    content:\"\";\n    position:absolute;\n    left:36px;\n    right:0;\n    top:-4px;\n    height:2px;\n    background:var(--accent);\n    border-radius:2px;\n    z-index:5;\n  }\n\n  .cell-tools{\n    position:absolute;\n    right:4px;\n    top:4px;\n    display:none;\n    gap:3px;\n    z-index:3;\n  }\n\n  .cell:hover .cell-tools,\n  .cell:focus-within .cell-tools{\n    display:flex;\n  }\n\n  .tool{\n    border:0;\n    background:white;\n    color:#888;\n    border-radius:4px;\n    width:25px;\n    height:25px;\n    cursor:pointer;\n    font-size:13px;\n  }\n\n  .tool:hover{\n    background:var(--hover);\n    color:#333;\n  }\n\n  /* Menu contextual do gutter */\n  #context-menu{\n    position:fixed;\n    z-index:1000;\n    display:none;\n    min-width:190px;\n    padding:5px;\n    background:white;\n    border:1px solid #ddd;\n    border-radius:8px;\n    box-shadow:0 8px 28px rgba(0,0,0,.14);\n  }\n\n  #context-menu.open{display:block}\n\n  .menu-title{\n    padding:6px 9px 5px;\n    color:#999;\n    font-size:10px;\n    text-transform:uppercase;\n    letter-spacing:.08em;\n  }\n\n  .menu-item{\n    display:flex;\n    align-items:center;\n    gap:9px;\n    width:100%;\n    padding:7px 9px;\n    border:0;\n    border-radius:5px;\n    background:transparent;\n    cursor:pointer;\n    color:#333;\n    text-align:left;\n    font:13px inherit;\n  }\n\n  .menu-item:hover{background:#f3f4f6}\n\n  .menu-item.active{\n    background:#edf2ff;\n    color:#315cc2;\n  }\n\n  .menu-icon{\n    width:20px;\n    color:#777;\n    font:11px ui-monospace,monospace;\n  }\n\n  @media(max-width:600px){\n    #document{\n      width:calc(100vw - 24px);\n      margin-top:35px;\n    }\n\n    .cell{grid-template-columns:28px minmax(0,1fr)}\n    .gutter::before{left:7px}\n    .drag-over::before{left:28px}\n    .cell-type{left:28px}\n  }\n\u003c/style>\n\n\u003clink id=\"highlight-theme\" rel=\"stylesheet\"\n      href=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css\">\n\n\u003cscript src=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/highlight.min.js\">\u003c/script>\n\n\u003c!-- Markdown -> HTML -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/marked/marked.min.js\">\u003c/script>\n\n\u003c!-- TypeScript -> JavaScript -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/typescript@5.9.2/lib/typescript.min.js\">\u003c/script>\n\n\u003c!-- p5.js -->\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/p5@1.11.10/lib/p5.min.js\">\u003c/script>\n\n\n\u003c!-- Inputs: interfaces que as células JS/TS podem usar.\n     let filtrada = Inputs.vbtwfilter(arr, coluna, filtro)\n     A interface aparece no output da célula e a função devolve as linhas de arr em que\n     mínimo \u003c= linha[coluna] \u003c= máximo. coluna e filtro (\"> 2000\", \"2000 >\", \"1000 > 2000\")\n     são opcionais e só definem o estado inicial. Mexer na interface reexecuta o notebook\n     (arrastando, ao soltar o mouse).\n     let texto = Inputs.vexport(dados, formato, nome)\n     Mostra a interface do vexport (formato e nome do arquivo, com o botão Export) e devolve o\n     texto gerado em CSV ou JSON. formato (\"csv\" ou \"json\") e nome são opcionais.\n     let linhas = Inputs.vselect(dados, tipo, filtro)\n     Mostra a interface do vselect e devolve as linhas selecionadas pelo filtro digitado.\n     tipo (\"exclude\", \"add\" ou \"regex\") e filtro são opcionais.\n     let comDado = Inputs.vbfilter(dados, coluna)\n     Mostra um select com as colunas e devolve as linhas que têm dado na coluna escolhida.\n     coluna é opcional e define a coluna inicial.\n     let achadas = Inputs.vcfilter(dados, coluna, filtro)\n     Mostra um select com as colunas e um campo para o critério (texto ou /regex/) e devolve as\n     linhas em que a coluna casa com o critério. coluna e filtro são opcionais. -->\n\u003cscript>\n(function () {\n  'use strict';\n\n  var seqWidget = 0;\n  var estados = Object.create(null); // \"tipo:idDaCélula:nºDaChamada\" → estado da interface\n  var contagem = Object.create(null), ultimaExec = -1;\n\n  // identifica a chamada: a mesma célula pode ter várias interfaces, contadas na ordem de execução\n  function chave(tipo) {\n    var cel = window.__omniActiveCell || null;\n    var exec = window.__omniRunSeq || 0;\n    if (exec !== ultimaExec) { contagem = Object.create(null); ultimaExec = exec; }\n    var cid = cel ? cel.id : 'fora';\n    var n = contagem[cid] = (contagem[cid] || 0) + 1;\n    return { chave: tipo + ':' + cid + ':' + n, celula: cel, n: n };\n  }\n  // põe o elemento vivo no output da célula (o render do notebook o encaixa no lugar certo)\n  function montar(cel, el) { if (cel && Array.isArray(cel.output)) cel.output.push({ __live: el }); }\n  function reexecutar() { if (typeof window.__omniRerun === 'function') window.__omniRerun(); }\n\n  // texto do 1º argumento da n-ésima chamada na célula, para mostrar o código equivalente\n  function argumento(cel, nome, n) {\n    if (!cel || typeof cel.code !== 'string') return 'arr';\n    var re = new RegExp('Inputs\\\\.' + nome + '\\\\s*\\\\(\\\\s*([^,)]+)', 'g'), m, i = 0;\n    while ((m = re.exec(cel.code))) { if (++i === n) return /^['\"`]/.test(m[1].trim()) ? 'arr' : m[1].trim(); }\n    return 'arr';\n  }\n\n  var CSS =\n    '.vbf{display:flex;flex-direction:column;gap:8px;padding:6px 0;color:var(--theme-text,#242424);' +\n      'font:12px/14px ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif;' +\n      'user-select:none;-webkit-user-select:none;max-width:640px}' +\n    '.vbf [hidden]{display:none!important}' +\n    '.vbf-topo{display:flex;gap:6px}' +\n    '.vbf-col{flex:1;min-width:0;height:26px;padding:0 6px;font:inherit;color:var(--theme-text,#242424);' +\n      'background:var(--theme-bg,#fff);border:1px solid var(--theme-text,#242424);border-radius:0}' +\n    '.vbf-cod{flex:none;width:26px;height:26px;padding:0;display:flex;align-items:center;justify-content:center;' +\n      'background:transparent;color:var(--theme-muted,#888);border:1px solid var(--theme-line,#ddd);cursor:pointer}' +\n    '.vbf-cod:hover,.vbf-cod.on{color:var(--theme-text,#242424);border-color:var(--theme-text,#242424)}' +\n    '.vbf-msg{height:76px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:14px;' +\n      'color:var(--theme-muted,#888);border:1px dashed var(--theme-line,#ddd)}' +\n    '.vbf-graf{display:flex;flex-direction:column;gap:4px}' +\n    '.vbf-faixa{position:relative;height:42px;touch-action:none}' +\n    '.vbf-faixa>svg{position:absolute;inset:0;width:100%;height:100%;border:1px solid var(--theme-text,#242424);' +\n      'box-sizing:border-box;display:block}' +\n    '.vbf-sel{position:absolute;top:0;height:100%;box-sizing:border-box;background:var(--theme-muted,#888);' +\n      'border:1px solid var(--theme-text,#242424);pointer-events:none}' +\n    '.vbf-nums{position:relative;height:30px;font-variant-numeric:tabular-nums}' +\n    '.vbf-nums span{position:absolute;white-space:nowrap}' +\n    '.vbf-lo,.vbf-hi{top:0;left:0;font-weight:600}' +\n    '.vbf-min,.vbf-max{top:16px;color:var(--theme-muted,#888)}.vbf-min{left:0}.vbf-max{right:0}' +\n    '.vbf-codigo{margin:0;padding:6px 8px;border-left:2px solid var(--theme-line,#ddd);color:var(--theme-text,#242424);' +\n      'font:12px/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;user-select:text;-webkit-user-select:text}';\n\n  function injetarCSS() {\n    if (document.getElementById('vbf-css')) return;\n    var s = document.createElement('style');\n    s.id = 'vbf-css'; s.textContent = CSS;\n    document.head.appendChild(s);\n  }\n\n  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }\n\n  // número de verdade ou texto que é inteiramente um número (\"12.5\"); senão NaN\n  function num(v) {\n    if (typeof v === 'number') return isFinite(v) ? v : NaN;\n    if (typeof v === 'string' && /^\\s*[+-]?(\\d+\\.?\\d*|\\.\\d+)(e[+-]?\\d+)?\\s*$/i.test(v)) return parseFloat(v);\n    return NaN;\n  }\n\n  // colunas da tabela, ou null se as linhas não tiverem todas os mesmos elementos\n  function colunas(d) {\n    if (!Array.isArray(d) || !d.length) return null;\n    var cols = null;\n    for (var i = 0; i \u003c d.length; i++) {\n      var r = d[i];\n      if (!r || typeof r !== 'object' || Array.isArray(r)) return null;\n      var k = Object.keys(r);\n      if (!cols) { if (!k.length) return null; cols = k; continue; }\n      if (k.length !== cols.length) return null;\n      for (var j = 0; j \u003c cols.length; j++) if (!Object.prototype.hasOwnProperty.call(r, cols[j])) return null;\n    }\n    return cols;\n  }\n\n  function texto(v) { return String(Number(v.toPrecision(12))); }\n  // número por extenso, sem expoente: a btwfilter original não entende \"3e-7\"\n  function literal(v) { return v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }); }\n\n  // lê o filtro com as mesmas expressões regulares da btwfilter original; null = sem limite desse lado\n  function lerFiltro(fi) {\n    var f = { lo: null, hi: null };\n    if (fi === undefined || fi === null || fi === '') return f;\n    fi = String(fi);\n    var n = (fi.match(/\\-{0,1}\\d{1,20}\\.{0,1}\\d{0,20}/gi) || []).map(parseFloat);\n    if (/\\-{0,1}\\d{1,20}\\.{0,1}\\d{0,20}.{0,2}\\>.{0,2}\\-{0,1}\\d{1,20}\\.{0,1}\\d{0,20}/i.test(fi)) {\n      f.lo = Math.min(n[0], n[1]); f.hi = Math.max(n[0], n[1]);\n    }\n    else if (/\\-{0,1}\\d{1,20}\\.{0,1}\\d{0,20}.{0,2}\\>/i.test(fi)) f.lo = n[0];\n    else if (/\\>.{0,2}\\-{0,1}\\d{1,20}\\.{0,1}\\d{0,20}/i.test(fi)) f.hi = n[0];\n    else console.warn('Inputs.vbtwfilter: não entendi o filtro \"' + fi + '\". Use \"> 2000\", \"2000 >\" ou \"1000 > 2000\".');\n    return f;\n  }\n\n  // ---- uma interface vbtwfilter (vive entre execuções do notebook) ----\n  function criarVbtwfilter(colInicial, fi) {\n    injetarCSS();\n    var pat = 'vbf-pat-' + (++seqWidget);\n    var el = document.createElement('div');\n    el.className = 'vbf';\n    el.innerHTML =\n      '\u003cdiv class=\"vbf-topo\" hidden>' +\n        '\u003cselect class=\"vbf-col\" aria-label=\"Coluna\">\u003c/select>' +\n        '\u003cbutton type=\"button\" class=\"vbf-cod\" title=\"Mostrar a chamada equivalente da btwfilter\">' +\n          '\u003csvg width=\"13\" height=\"13\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" ' +\n          'stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003cpath d=\"M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4\"/>\u003c/svg>\u003c/button>' +\n      '\u003c/div>' +\n      '\u003cdiv class=\"vbf-msg\">No Data\u003c/div>' +\n      '\u003cdiv class=\"vbf-graf\" hidden>' +\n        '\u003cdiv class=\"vbf-faixa\">' +\n          '\u003csvg aria-hidden=\"true\">\u003cdefs>\u003cpattern id=\"' + pat + '\" width=\"4\" height=\"4\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(45)\">' +\n            '\u003crect width=\"1\" height=\"4\" style=\"fill:var(--theme-text,#242424)\"/>\u003c/pattern>\u003c/defs>' +\n            '\u003crect width=\"100%\" height=\"100%\" fill=\"url(#' + pat + ')\"/>\u003c/svg>' +\n          '\u003cdiv class=\"vbf-sel\">\u003c/div>' +\n        '\u003c/div>' +\n        '\u003cdiv class=\"vbf-nums\">\u003cspan class=\"vbf-lo\">\u003c/span>\u003cspan class=\"vbf-hi\">\u003c/span>\u003cspan class=\"vbf-min\">\u003c/span>\u003cspan class=\"vbf-max\">\u003c/span>\u003c/div>' +\n      '\u003c/div>' +\n      '\u003cpre class=\"vbf-codigo\" hidden>\u003c/pre>';\n    var q = function (c) { return el.querySelector('.vbf-' + c); };\n    var elTopo = q('topo'), elCol = q('col'), elBtCod = q('cod'), elMsg = q('msg'), elGraf = q('graf'),\n        elFaixa = q('faixa'), elSel = q('sel'), elCodigo = q('codigo');\n\n    var dados = [], colsAtuais = '';\n    var col = colInicial === undefined || colInicial === null ? null : String(colInicial);\n    var inicial = lerFiltro(fi), primeira = true;\n    var nums = null, min = 0, max = 0, casas = 0;\n    var lo = inicial.lo, hi = inicial.hi;  // null = acompanha o extremo dos dados\n    var arrasto = null, mexeu = false;\n    var nomeArr = 'arr';\n\n    function vlo() { return lo === null ? min : lo; }\n    function vhi() { return hi === null ? max : hi; }\n\n    function mensagem(t) {\n      elMsg.textContent = t || '';\n      elMsg.hidden = !t;\n      elGraf.hidden = !!t;\n    }\n    function posicoes() {\n      var W = elFaixa.offsetWidth, amp = max - min;\n      if (!amp) return { W: W, a: 0, b: W };\n      return { W: W, a: clamp((vlo() - min) / amp, 0, 1) * W, b: clamp((vhi() - min) / amp, 0, 1) * W };\n    }\n    function desenhar() {\n      atualizarCodigo();\n      if (!nums) return;\n      var p = posicoes();\n      if (!p.W) return; // ainda fora da página: redesenha quando for montada\n      var larg = Math.max(2, p.b - p.a);\n      elSel.style.left = clamp(p.a, 0, p.W - larg) + 'px';\n      elSel.style.width = larg + 'px';\n      q('min').textContent = texto(min);\n      q('max').textContent = texto(max);\n      var eLo = q('lo'), eHi = q('hi');\n      eLo.textContent = texto(vlo());\n      eHi.textContent = texto(vhi());\n      var wa = eLo.offsetWidth, wb = eHi.offsetWidth, folga = 8;\n      var xa = clamp(p.a - wa / 2, 0, p.W - wa), xb = clamp(p.b - wb / 2, 0, p.W - wb);\n      if (xa + wa + folga > xb) {\n        xa = clamp((xa + wa + xb - folga) / 2 - wa, 0, Math.max(0, p.W - wa - wb - folga));\n        xb = xa + wa + folga;\n      }\n      eLo.style.transform = 'translateX(' + xa + 'px)';\n      eHi.style.transform = 'translateX(' + xb + 'px)';\n    }\n\n    // ---- código equivalente, na sintaxe da btwfilter original ----\n    function codigo() {\n      if (!nums) return '// ' + elMsg.textContent;\n      var f = lo === null && hi !== null ? '> ' + literal(hi)\n        : lo !== null && hi === null ? literal(lo) + ' >'\n        : literal(vlo()) + ' > ' + literal(vhi());\n      return 'btwfilter(' + nomeArr + ', ' + JSON.stringify(col) + ', ' + JSON.stringify(f) + ')';\n    }\n    function atualizarCodigo() { if (!elCodigo.hidden) elCodigo.textContent = codigo(); }\n    elBtCod.addEventListener('click', function () {\n      elCodigo.hidden = !elCodigo.hidden;\n      elBtCod.classList.toggle('on', !elCodigo.hidden);\n      atualizarCodigo();\n    });\n\n    // ---- dados e coluna ----\n    function usarColuna() {\n      var lista = dados.map(function (r) { return num(r[col]); });\n      min = Infinity; max = -Infinity; casas = 0;\n      lista.forEach(function (v) {\n        if (isNaN(v)) return;\n        if (v \u003c min) min = v;\n        if (v > max) max = v;\n        while (casas \u003c 10 && Number(v.toFixed(casas)) !== v) casas++;\n      });\n      nums = min \u003c= max ? lista : null;\n      mensagem(nums ? '' : 'Wrong Data Format');\n      desenhar();\n    }\n    function semTabela(msg) {\n      dados = []; nums = null; colsAtuais = '';\n      elTopo.hidden = true;\n      mensagem(msg);\n      atualizarCodigo();\n    }\n    function receber(d) {\n      if (arrasto) return; // não troca os dados no meio de um arrasto\n      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');\n      var cols = colunas(d);\n      if (!cols) return semTabela('Wrong Data Format');\n      dados = d;\n      // a coluna e a faixa escolhidas continuam valendo se a nova tabela ainda tiver essa coluna\n      if (cols.indexOf(col) === -1) {\n        col = cols[0];\n        if (!primeira) lo = hi = null; // na primeira tabela, o filtro inicial continua valendo\n      }\n      primeira = false;\n      var assinatura = JSON.stringify(cols);\n      if (assinatura !== colsAtuais) { // só refaz a lista se as colunas mudaram\n        colsAtuais = assinatura;\n        elCol.textContent = '';\n        cols.forEach(function (c) { elCol.add(new Option(c, c)); });\n      }\n      elCol.value = col;\n      elTopo.hidden = false;\n      usarColuna();\n    }\n    elCol.addEventListener('change', function () { col = elCol.value; lo = hi = null; usarColuna(); reexecutar(); });\n\n    // ---- arrastar e redimensionar a seleção ----\n    function pxFaixa(e) { // x do ponteiro em px da faixa, descontando o zoom do canvas\n      var r = elFaixa.getBoundingClientRect();\n      return (e.clientX - r.left) * (elFaixa.offsetWidth / r.width);\n    }\n    function parte(e) {\n      if (!nums || min === max) return null;\n      var x = pxFaixa(e), p = posicoes();\n      var fora = e.pointerType === 'touch' ? 18 : 8, dentro = Math.min(fora, (p.b - p.a) / 4);\n      if (x \u003c p.a - fora || x > p.b + fora) return null;\n      if (x \u003c= p.a + dentro) return 'lo';\n      if (x >= p.b - dentro) return 'hi';\n      return 'meio';\n    }\n    function arred(v) {\n      var c = Math.min(casas, -Math.floor(Math.log10((max - min) / elFaixa.offsetWidth)));\n      var f = Math.pow(10, Math.abs(c));\n      v = c \u003c 0 ? Math.round(v / f) * f : Number(v.toFixed(c));\n      return clamp(v, min, max);\n    }\n    function definir(a, b) {\n      a = arred(a); b = arred(b);\n      if (a > b) { var t = a; a = b; b = t; }\n      a = a \u003c= min ? null : a;\n      b = b >= max ? null : b;\n      if (a === lo && b === hi) return false;\n      lo = a; hi = b;\n      desenhar();\n      return true;\n    }\n    elFaixa.addEventListener('pointerdown', function (e) {\n      if (e.button !== 0 || arrasto) return;\n      var m = parte(e);\n      if (!m) return;\n      e.preventDefault();\n      elFaixa.setPointerCapture(e.pointerId);\n      mexeu = false;\n      arrasto = { id: e.pointerId, m: m, x: pxFaixa(e), a: clamp(vlo(), min, max), b: clamp(vhi(), min, max) };\n    });\n    elFaixa.addEventListener('pointermove', function (e) {\n      if (!arrasto) {\n        var m = parte(e);\n        elFaixa.style.cursor = !m ? '' : m === 'meio' ? 'grab' : 'ew-resize';\n        return;\n      }\n      if (e.pointerId !== arrasto.id) return;\n      var d = (pxFaixa(e) - arrasto.x) / elFaixa.offsetWidth * (max - min);\n      var mudou;\n      if (arrasto.m === 'lo') mudou = definir(clamp(arrasto.a + d, min, max), arrasto.b);\n      else if (arrasto.m === 'hi') mudou = definir(arrasto.a, clamp(arrasto.b + d, min, max));\n      else {\n        elFaixa.style.cursor = 'grabbing';\n        d = clamp(d, min - arrasto.a, max - arrasto.b);\n        mudou = definir(arrasto.a + d, arrasto.b + d);\n      }\n      if (mudou) mexeu = true;\n    });\n    function soltar(e) {\n      if (!arrasto || e.pointerId !== arrasto.id) return;\n      arrasto = null;\n      elFaixa.style.cursor = '';\n      if (mexeu) { mexeu = false; reexecutar(); } // a variável ganha a nova seleção ao soltar\n    }\n    elFaixa.addEventListener('pointerup', soltar);\n    elFaixa.addEventListener('pointercancel', soltar);\n    elFaixa.addEventListener('dblclick', function () { if (nums && definir(min, max)) reexecutar(); });\n\n    new ResizeObserver(desenhar).observe(elFaixa);\n    el.addEventListener('omni-mounted', desenhar);\n\n    return {\n      el: el,\n      receber: receber,\n      nomear: function (n) { nomeArr = n; },\n      resultado: function () {\n        if (!nums) return [];\n        var a = vlo(), b = vhi();\n        return dados.filter(function (r, i) { return nums[i] >= a && nums[i] \u003c= b; });\n      }\n    };\n  }\n\n  function vbtwfilter(arr, coluna, filtro) {\n    var c = chave('vbtwfilter');\n    // se os argumentos escritos na célula mudarem, a interface recomeça com eles\n    var assinatura = JSON.stringify([coluna == null ? null : String(coluna), filtro == null ? null : String(filtro)]);\n    var st = estados[c.chave];\n    if (!st || st.assinatura !== assinatura) {\n      st = estados[c.chave] = criarVbtwfilter(coluna, filtro);\n      st.assinatura = assinatura;\n    }\n    st.nomear(argumento(c.celula, 'vbtwfilter', c.n));\n    st.receber(arr);\n    montar(c.celula, st.el);\n    return st.resultado();\n  }\n\n  // =============================================================================================\n  // Inputs.vexport(dados, formato, nome)\n  //   Versão de célula do bloco vexport do Canvas Infinito. Mostra a interface (formato e nome do\n  //   arquivo, com o botão Export para baixar) e devolve o texto gerado: CSV (exportcsv da DataT)\n  //   ou JSON (exportjson da DataT). Trocar o formato reexecuta o notebook, e a variável passa a\n  //   valer o texto no novo formato.\n  //     dados    array de objetos ou array de arrays (a primeira linha é o cabeçalho)\n  //     formato  \"csv\" (padrão) ou \"json\"\n  //     nome     nome inicial do arquivo; sem ele, o arquivo sai como \"data\"\n  //   Sem dados válidos, devolve \"\" e a interface mostra \"No Data\" ou \"Wrong Data Format\".\n  // =============================================================================================\n\n  var CSS_VEX =\n    '.vex{display:grid;grid-template-columns:minmax(0,1fr) 76px 28px;gap:8px;padding:6px 0;max-width:640px;' +\n      'color:var(--theme-text,#242424);font:12px/14px ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif}' +\n    '.vex [hidden]{display:none!important}' +\n    '.vex select,.vex input,.vex button{width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--theme-text,#242424);' +\n      'background:var(--theme-bg,#fff);border:1px solid var(--theme-text,#242424);border-radius:0;box-sizing:border-box}' +\n    '.vex-formato{grid-column:1/-1}' +\n    '.vex hr{grid-column:1/-1;width:100%;height:0;margin:1px 0;border:0;border-top:1px solid var(--theme-line,#ddd)}' +\n    '.vex input::placeholder{color:var(--theme-muted,#888);opacity:1}' +\n    '.vex button{cursor:pointer}' +\n    '.vex .vex-baixar:hover:not(:disabled){background:var(--theme-text,#242424);color:var(--theme-bg,#fff)}' +\n    '.vex button:disabled{opacity:.4;cursor:default}' +\n    '.vex .vex-cod{padding:0;display:flex;align-items:center;justify-content:center;background:transparent;' +\n      'color:var(--theme-muted,#888);border-color:var(--theme-line,#ddd)}' +\n    '.vex .vex-cod:hover,.vex .vex-cod.on{color:var(--theme-text,#242424);border-color:var(--theme-text,#242424)}' +\n    '.vex-info{grid-column:1/-1;line-height:16px;color:var(--theme-muted,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +\n    '.vex-codigo{grid-column:1/-1;margin:0;padding:6px 8px;border-left:2px solid var(--theme-line,#ddd);color:var(--theme-text,#242424);' +\n      'font:12px/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;user-select:text;-webkit-user-select:text}';\n\n  function injetarCSSVex() {\n    if (document.getElementById('vex-css')) return;\n    var s = document.createElement('style');\n    s.id = 'vex-css'; s.textContent = CSS_VEX;\n    document.head.appendChild(s);\n  }\n\n  // ---- cópias de exportjson() e exportcsv() da DataT, para funcionar também sem ela ----\n  var exportjson = function (dados, indentacao = 2) {\n    if (dados.length === 0) return '[]';\n    // Array de arrays: a primeira linha vira as chaves dos objetos\n    if (Array.isArray(dados[0])) {\n      const [cabecalho, ...linhas] = dados;\n      const objetos = linhas.map(linha =>\n        Object.fromEntries(cabecalho.map((chave, i) => [chave, linha[i] ?? null]))\n      );\n      return JSON.stringify(objetos, null, indentacao);\n    }\n    // Array de objetos (ou de valores simples): conversão direta\n    return JSON.stringify(dados, null, indentacao);\n  };\n\n  var exportcsv = function (dados, separador = ',') {\n    // Escapa um valor conforme a convenção CSV (RFC 4180)\n    const escapar = (valor) => {\n      if (valor === null || valor === undefined) return '';\n      const texto = String(valor);\n      if (texto.includes(separador) || texto.includes('\"') || /[\\r\\n]/.test(texto)) {\n        return `\"${texto.replace(/\"/g, '\"\"')}\"`;\n      }\n      return texto;\n    };\n    if (dados.length === 0) return '';\n    // Caso 1: array de objetos → usa as chaves como cabeçalho\n    if (typeof dados[0] === 'object' && !Array.isArray(dados[0])) {\n      const cabecalho = Object.keys(dados[0]);\n      const linhas = dados.map(obj => cabecalho.map(chave => escapar(obj[chave])).join(separador));\n      return [cabecalho.map(escapar).join(separador), ...linhas].join('\\n');\n    }\n    // Caso 2: array de arrays → cada subarray vira uma linha\n    return dados.map(linha => linha.map(escapar).join(separador)).join('\\n');\n  };\n\n  var FORMATOS_VEX = {\n    csv: { gerar: exportcsv, tipo: 'text/csv;charset=utf-8', funcao: 'exportcsv' },\n    json: { gerar: exportjson, tipo: 'application/json', funcao: 'exportjson' }\n  };\n\n  // as linhas são todas objetos ou todas arrays?\n  function tabularVex(d) {\n    if (!Array.isArray(d) || !d.length) return false;\n    var arrays = Array.isArray(d[0]);\n    return d.every(function (r) { return r !== null && typeof r === 'object' && Array.isArray(r) === arrays; });\n  }\n\n  // ---- uma interface vexport (vive entre execuções do notebook) ----\n  function criarVexport(formatoInicial, nomeInicial) {\n    injetarCSSVex();\n    var el = document.createElement('div');\n    el.className = 'vex';\n    el.innerHTML =\n      '\u003cselect class=\"vex-formato\" aria-label=\"Formato\">\u003coption value=\"csv\">CSV\u003c/option>\u003coption value=\"json\">JSON\u003c/option>\u003c/select>' +\n      '\u003chr>' +\n      '\u003cinput type=\"text\" class=\"vex-nome\" aria-label=\"Nome do arquivo\" placeholder=\"filename\" spellcheck=\"false\" autocomplete=\"off\">' +\n      '\u003cbutton type=\"button\" class=\"vex-baixar\" title=\"Baixar o arquivo\">Export\u003c/button>' +\n      '\u003cbutton type=\"button\" class=\"vex-cod\" title=\"Mostrar a chamada equivalente na DataT\">' +\n        '\u003csvg width=\"13\" height=\"13\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" ' +\n        'stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003cpath d=\"M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4\"/>\u003c/svg>\u003c/button>' +\n      '\u003cdiv class=\"vex-info\" role=\"status\">\u003c/div>' +\n      '\u003cpre class=\"vex-codigo\" hidden>\u003c/pre>';\n    var q = function (c) { return el.querySelector('.vex-' + c); };\n    var elFormato = q('formato'), elNome = q('nome'), elInfo = q('info'), elBaixar = q('baixar'),\n        elBtCod = q('cod'), elCodigo = q('codigo');\n\n    var pedido = String(formatoInicial === undefined || formatoInicial === null ? 'csv' : formatoInicial).trim().toLowerCase();\n    if (!FORMATOS_VEX[pedido]) console.warn('Inputs.vexport: formato \"' + formatoInicial + '\" desconhecido. Use \"csv\" ou \"json\".');\n    elFormato.value = FORMATOS_VEX[pedido] ? pedido : 'csv';\n    elNome.value = nomeInicial === undefined || nomeInicial === null ? '' : String(nomeInicial);\n\n    var dados = null;     // última tabela válida; null = nada a exportar\n    var nomeArr = 'arr';\n\n    function formato() { return FORMATOS_VEX[elFormato.value]; }\n    function situacao(msg) {\n      elInfo.textContent = msg;\n      elBaixar.disabled = !dados;\n    }\n    function gerar() { // null se os dados não puderem ser convertidos (ex.: referências circulares)\n      if (!dados) return null;\n      try { return formato().gerar(dados); }\n      catch (e) {\n        console.warn('Inputs.vexport: ' + e.message);\n        dados = null;\n        situacao('Wrong Data Format');\n        return null;\n      }\n    }\n\n    // ---- código equivalente na DataT ----\n    function atualizarCodigo() {\n      if (!elCodigo.hidden) elCodigo.textContent = 'let datastring = ' + formato().funcao + '(' + nomeArr + ');';\n    }\n    elBtCod.addEventListener('click', function () {\n      elCodigo.hidden = !elCodigo.hidden;\n      elBtCod.classList.toggle('on', !elCodigo.hidden);\n      atualizarCodigo();\n    });\n\n    // ---- arquivo ----\n    function nomeArquivo() { // \"precos\" -> \"precos.csv\"; \"precos.json\" com CSV selecionado -> \"precos.csv\"\n      return (elNome.value.trim().replace(/\\.(csv|json)$/i, '') || 'data') + '.' + elFormato.value;\n    }\n    elBaixar.addEventListener('click', function () {\n      var texto = gerar();\n      if (texto === null) return;\n      var url = URL.createObjectURL(new Blob([texto], { type: formato().tipo }));\n      var a = document.createElement('a');\n      a.href = url; a.download = nomeArquivo(); a.style.display = 'none';\n      document.body.appendChild(a); a.click(); a.remove();\n      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);\n    });\n\n    // trocar o formato muda o valor da variável: reexecuta o notebook\n    elFormato.addEventListener('change', function () { atualizarCodigo(); reexecutar(); });\n\n    function receber(d) {\n      var vazio = d === undefined || d === null || (Array.isArray(d) && !d.length);\n      dados = tabularVex(d) ? d : null;\n      var n = dados ? dados.length - (Array.isArray(dados[0]) ? 1 : 0) : 0; // sem contar o cabeçalho\n      situacao(dados ? n + (n === 1 ? ' linha' : ' linhas') : vazio ? 'No Data' : 'Wrong Data Format');\n      atualizarCodigo();\n    }\n    situacao('No Data');\n\n    return {\n      el: el,\n      receber: receber,\n      nomear: function (n) { nomeArr = n; },\n      resultado: function () { var t = gerar(); return t === null ? '' : t; }\n    };\n  }\n\n  function vexport(dados, formato, nome) {\n    // também aceita Inputs.vexport(\"csv\", \"nome\"), sem dados: a interface mostra \"No Data\"\n    if (typeof dados === 'string' && FORMATOS_VEX[dados.trim().toLowerCase()] && arguments.length \u003c= 2) {\n      console.warn('Inputs.vexport: faltam os dados. Use Inputs.vexport(dados, \"' + dados + '\"' +\n        (formato !== undefined ? ', ' + JSON.stringify(formato) : '') + ').');\n      nome = formato; formato = dados; dados = undefined;\n    }\n    var c = chave('vexport');\n    // se os argumentos escritos na célula mudarem, a interface recomeça com eles\n    var assinatura = JSON.stringify([formato == null ? null : String(formato), nome == null ? null : String(nome)]);\n    var st = estados[c.chave];\n    if (!st || st.assinatura !== assinatura) {\n      st = estados[c.chave] = criarVexport(formato, nome);\n      st.assinatura = assinatura;\n    }\n    st.nomear(argumento(c.celula, 'vexport', c.n));\n    st.receber(dados);\n    montar(c.celula, st.el);\n    return st.resultado();\n  }\n\n  // =============================================================================================\n  // Inputs.vselect(dados, tipo, filtro)\n  //   Versão de célula do bloco vselect do Canvas Infinito (selecte, selecta e selectp da DataT).\n  //   Mostra a interface (tipo e filtro) e devolve as linhas de `dados` selecionadas pelo texto\n  //   digitado — todas, se o filtro estiver vazio. O notebook é reexecutado ao trocar o tipo e\n  //   quando o filtro muda (na pausa da digitação ou com Enter).\n  //     dados   array de objetos; a busca olha todas as colunas\n  //     tipo    \"exclude\" (padrão)  selecte(): linhas com TODAS as palavras\n  //             \"add\"               selecta(): linhas com QUALQUER uma das palavras\n  //             \"regex\"             selectp(): linhas que casam com a expressão regular\n  //     filtro  filtro inicial: palavras separadas por espaço ou, no regex, /padrão/i (ou um RegExp)\n  //   Cada palavra é uma expressão regular, como na DataT. Sem dados válidos, devolve [].\n  // =============================================================================================\n\n  var PAUSA_VSL = 200; // ms sem digitar antes de aplicar o filtro\n\n  var CSS_VSL =\n    '.vsl{display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:8px;padding:6px 0;max-width:640px;' +\n      'color:var(--theme-text,#242424);font:12px/14px ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif}' +\n    '.vsl [hidden]{display:none!important}' +\n    '.vsl select,.vsl input,.vsl button{width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--theme-text,#242424);' +\n      'background:var(--theme-bg,#fff);border:1px solid var(--theme-text,#242424);border-radius:0;box-sizing:border-box}' +\n    '.vsl-tipo{grid-column:1/-1}' +\n    '.vsl hr{grid-column:1/-1;width:100%;height:0;margin:1px 0;border:0;border-top:1px solid var(--theme-line,#ddd)}' +\n    '.vsl input::placeholder{color:var(--theme-muted,#888);opacity:1}' +\n    '.vsl .vsl-cod{padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;' +\n      'color:var(--theme-muted,#888);border-color:var(--theme-line,#ddd)}' +\n    '.vsl .vsl-cod:hover,.vsl .vsl-cod.on{color:var(--theme-text,#242424);border-color:var(--theme-text,#242424)}' +\n    '.vsl-info{grid-column:1/-1;line-height:16px;color:var(--theme-muted,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +\n    '.vsl-codigo{grid-column:1/-1;margin:0;padding:6px 8px;border-left:2px solid var(--theme-line,#ddd);color:var(--theme-text,#242424);' +\n      'font:12px/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;user-select:text;-webkit-user-select:text}';\n\n  function injetarCSSVsl() {\n    if (document.getElementById('vsl-css')) return;\n    var s = document.createElement('style');\n    s.id = 'vsl-css'; s.textContent = CSS_VSL;\n    document.head.appendChild(s);\n  }\n\n  // ---- cópias das funções da DataT, para funcionar também sem ela ----\n  const selectDataT = function (arr, fun, arr2) {\n    let newarr = [];\n    for (let i = 0; i \u003c arr.length; i++) {\n      fun(newarr, arr[i], arr2);\n    }\n    return newarr;\n  };\n\n  const patterncheck = function (n, arr, patt) {\n    let mark = false;\n    for (let k = 0; k \u003c Object.keys(arr).length; k++) {\n      if (patt.test(arr[Object.keys(arr)[k]])) {\n        mark = true;\n      }\n    }\n    if (mark) {\n      n.push(arr);\n    }\n  };\n\n  const selectp = function (oldarray, patt) {\n    return selectDataT(oldarray, patterncheck, patt);\n  };\n\n  const multipatterncheck_add = function (n, arr, patt) {\n    if (patt != \"\" || typeof patt != \"undefined\") {\n      let mark = false;\n      let multipatt = patt.split(\" \");\n      let regextrans = \"\";\n      for (let m = 0; m \u003c multipatt.length; m++) {\n        for (let k = 0; k \u003c Object.keys(arr).length; k++) {\n          regextrans = new RegExp(multipatt[m], \"i\");\n          if (regextrans.test(arr[Object.keys(arr)[k]])) {\n            mark = true;\n          }\n        }\n      }\n      if (mark) {\n        n.push(arr);\n      }\n    } else {\n      n.push(arr);\n    }\n  };\n\n  const selecta = function (oldarray, str) {\n    return selectDataT(oldarray, multipatterncheck_add, str);\n  };\n\n  const multipatterncheck_exclude = function (n, arr, patt) {\n    if (patt != \"\" || typeof patt != \"undefined\") {\n      let multipatt = patt.split(\" \");\n      let regextrans = \"\";\n      let allcheck = [];\n      let mark = true;\n      for (let i = 0; i \u003c multipatt.length; i++) {\n        allcheck[multipatt[i]] = false;\n      }\n      for (let k = 0; k \u003c Object.keys(arr).length; k++) {\n        for (let m = 0; m \u003c multipatt.length; m++) {\n          regextrans = new RegExp(multipatt[m], \"i\");\n          if (regextrans.test(arr[Object.keys(arr)[k]])) {\n            allcheck[multipatt[m]] = true;\n          }\n        }\n      }\n      for (let i = 0; i \u003c multipatt.length; i++) {\n        if (allcheck[multipatt[i]] == false) {\n          mark = false;\n        }\n      }\n      if (mark) {\n        n.push(arr);\n      }\n    } else {\n      n.push(arr);\n    }\n  };\n\n  const selecte = function (oldarray, str) {\n    return selectDataT(oldarray, multipatterncheck_exclude, str);\n  };\n\n  // preparar(texto) devolve o segundo argumento da função e como ele se escreve em código;\n  // dá erro se houver uma expressão regular inválida\n  function palavrasVsl(texto) {\n    var t = texto.trim().replace(/\\s+/g, ' ');\n    t.split(' ').forEach(function (p) { new RegExp(p, 'i'); });\n    return { valor: t, codigo: JSON.stringify(t) };\n  }\n  function regexVsl(texto) {\n    var t = texto.trim(), m = /^\\/(.+)\\/([dgimsuvy]*)$/.exec(t);\n    var r = m ? new RegExp(m[1], m[2].replace(/[gy]/g, '')) : new RegExp(t, 'i');\n    return { valor: r, codigo: String(r) };\n  }\n  var TIPOS_VSL = {\n    exclude: { nome: 'selecte', filtrar: selecte, preparar: palavrasVsl, dica: 'all of these words' },\n    add: { nome: 'selecta', filtrar: selecta, preparar: palavrasVsl, dica: 'any of these words' },\n    regex: { nome: 'selectp', filtrar: selectp, preparar: regexVsl, dica: '/pattern/i' }\n  };\n  // null se o tipo não for reconhecido\n  function tipoVsl(t) {\n    t = String(t).trim().toLowerCase();\n    for (var k in TIPOS_VSL) if (t === k || t === TIPOS_VSL[k].nome) return k;\n    return null;\n  }\n  function lerTipoVsl(t, filtro) {\n    if (t === undefined || t === null || t === '') return filtro instanceof RegExp ? 'regex' : 'exclude';\n    var k = tipoVsl(t);\n    if (k) return k;\n    console.warn('Inputs.vselect: tipo \"' + t + '\" desconhecido. Use \"exclude\", \"add\" ou \"regex\".');\n    return 'exclude';\n  }\n\n  function tabularVsl(d) {\n    return Array.isArray(d) && d.length > 0 &&\n      d.every(function (r) { return r !== null && typeof r === 'object' && !Array.isArray(r); });\n  }\n\n  // ---- uma interface vselect (vive entre execuções do notebook) ----\n  function criarVselect(tipoInicial, filtroInicial) {\n    injetarCSSVsl();\n    var el = document.createElement('div');\n    el.className = 'vsl';\n    el.innerHTML =\n      '\u003cselect class=\"vsl-tipo\" aria-label=\"Tipo de seleção\">\u003coption value=\"exclude\">Exclude\u003c/option>\u003coption value=\"add\">Add\u003c/option>\u003coption value=\"regex\">Regex\u003c/option>\u003c/select>' +\n      '\u003chr>' +\n      '\u003cinput type=\"text\" class=\"vsl-filtro\" aria-label=\"Filtro\" spellcheck=\"false\" autocomplete=\"off\" autocapitalize=\"off\">' +\n      '\u003cbutton type=\"button\" class=\"vsl-cod\" title=\"Mostrar a chamada equivalente na DataT\">' +\n        '\u003csvg width=\"13\" height=\"13\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" ' +\n        'stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003cpath d=\"M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4\"/>\u003c/svg>\u003c/button>' +\n      '\u003cdiv class=\"vsl-info\" role=\"status\">\u003c/div>' +\n      '\u003cpre class=\"vsl-codigo\" hidden>\u003c/pre>';\n    var q = function (c) { return el.querySelector('.vsl-' + c); };\n    var elTipo = q('tipo'), elFiltro = q('filtro'), elInfo = q('info'), elBtCod = q('cod'), elCodigo = q('codigo');\n    elTipo.value = lerTipoVsl(tipoInicial, filtroInicial);\n    elFiltro.value = filtroInicial === undefined || filtroInicial === null ? '' : String(filtroInicial);\n\n    var dados = null, aviso = 'No Data';  // aviso: o que mostrar quando não há tabela válida\n    var ultimoDado, ultimo = [];          // última entrada recebida e último resultado válido\n    var espera = 0, nomeArr = 'arr';\n\n    function tipo() { return TIPOS_VSL[elTipo.value]; }\n    function preparar() { try { return tipo().preparar(elFiltro.value); } catch (e) { return null; } }\n\n    // ---- código equivalente na DataT ----\n    function atualizarCodigo() {\n      if (elCodigo.hidden) return;\n      var p = preparar();\n      elCodigo.textContent = p ? tipo().nome + '(' + nomeArr + ', ' + p.codigo + ')' : '// Invalid Pattern';\n    }\n    elBtCod.addEventListener('click', function () {\n      elCodigo.hidden = !elCodigo.hidden;\n      elBtCod.classList.toggle('on', !elCodigo.hidden);\n      atualizarCodigo();\n    });\n\n    // ---- mudanças na interface: a variável recebe a nova seleção ----\n    function aplicar() {\n      clearTimeout(espera); espera = 0;\n      elFiltro.placeholder = tipo().dica;\n      atualizarCodigo();\n      if (!preparar()) { // filtro ainda incompleto (ex.: um parêntese aberto): espera o resto\n        if (dados) elInfo.textContent = 'Invalid Pattern';\n        return;\n      }\n      reexecutar();\n    }\n    elTipo.addEventListener('change', aplicar);\n    elFiltro.addEventListener('input', function () {\n      clearTimeout(espera);\n      espera = setTimeout(aplicar, PAUSA_VSL);\n    });\n    elFiltro.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) aplicar(); });\n\n    // ---- execução do notebook ----\n    function receber(d) {\n      var novos = d !== ultimoDado;\n      ultimoDado = d;\n      dados = tabularVsl(d) ? d : null;\n      aviso = d === undefined || d === null || (Array.isArray(d) && !d.length) ? 'No Data' : 'Wrong Data Format';\n      elFiltro.placeholder = tipo().dica;\n      atualizarCodigo();\n      if (!dados) { elInfo.textContent = aviso; ultimo = []; return; }\n      var p = preparar();\n      if (!p) {\n        // filtro inválido: mantém o último resultado; com dados novos, esvazia, para não deixar\n        // adiante linhas dos dados antigos\n        elInfo.textContent = 'Invalid Pattern';\n        if (novos) ultimo = [];\n        return;\n      }\n      ultimo = tipo().filtrar(dados, p.valor);\n      elInfo.textContent = ultimo.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');\n    }\n\n    return {\n      el: el,\n      receber: receber,\n      nomear: function (n) { nomeArr = n; },\n      resultado: function () { return dados ? ultimo : []; }\n    };\n  }\n\n  function vselect(dados, tipo, filtro) {\n    // também aceita Inputs.vselect(\"add\", \"mesa\"), sem dados: a interface mostra \"No Data\"\n    if (typeof dados === 'string' && tipoVsl(dados) && arguments.length \u003c= 2) {\n      console.warn('Inputs.vselect: faltam os dados. Use Inputs.vselect(dados, \"' + dados + '\"' +\n        (tipo !== undefined ? ', ' + JSON.stringify(String(tipo)) : '') + ').');\n      filtro = tipo; tipo = dados; dados = undefined;\n    }\n    var c = chave('vselect');\n    // se os argumentos escritos na célula mudarem, a interface recomeça com eles\n    var assinatura = JSON.stringify([tipo == null ? null : String(tipo), filtro == null ? null : String(filtro)]);\n    var st = estados[c.chave];\n    if (!st || st.assinatura !== assinatura) {\n      st = estados[c.chave] = criarVselect(tipo, filtro);\n      st.assinatura = assinatura;\n    }\n    st.nomear(argumento(c.celula, 'vselect', c.n));\n    st.receber(dados);\n    montar(c.celula, st.el);\n    return st.resultado();\n  }\n\n  // =============================================================================================\n  // Inputs.vbfilter(dados, coluna)\n  //   Versão de célula do bloco vbfilter do Canvas Infinito (bfilter da DataT). Mostra um select\n  //   com as colunas e devolve as linhas de `dados` que têm dado na coluna escolhida. Trocar a\n  //   coluna reexecuta o notebook.\n  //     dados   array de objetos; as linhas não precisam ter todas os mesmos elementos (o select\n  //             lista as colunas encontradas em qualquer uma, e elemento ausente conta como sem dado)\n  //     coluna  coluna inicial; se não existir nos dados, vale a primeira\n  //   Conta como sem dado: \"\", null e undefined (0 e false ficam). Sem dados válidos, devolve [].\n  // =============================================================================================\n\n  var CSS_VBL =\n    '.vbl{display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:8px;padding:6px 0;max-width:640px;' +\n      'color:var(--theme-text,#242424);font:12px/14px ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif}' +\n    '.vbl [hidden]{display:none!important}' +\n    '.vbl select,.vbl button{width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--theme-text,#242424);' +\n      'background:var(--theme-bg,#fff);border:1px solid var(--theme-text,#242424);border-radius:0;box-sizing:border-box}' +\n    '.vbl select:disabled{opacity:.4}' +\n    '.vbl .vbl-cod{padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;' +\n      'color:var(--theme-muted,#888);border-color:var(--theme-line,#ddd)}' +\n    '.vbl .vbl-cod:hover,.vbl .vbl-cod.on{color:var(--theme-text,#242424);border-color:var(--theme-text,#242424)}' +\n    '.vbl-info{grid-column:1/-1;line-height:16px;color:var(--theme-muted,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +\n    '.vbl-codigo{grid-column:1/-1;margin:0;padding:6px 8px;border-left:2px solid var(--theme-line,#ddd);color:var(--theme-text,#242424);' +\n      'font:12px/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;user-select:text;-webkit-user-select:text}';\n\n  function injetarCSSVbl() {\n    if (document.getElementById('vbl-css')) return;\n    var s = document.createElement('style');\n    s.id = 'vbl-css'; s.textContent = CSS_VBL;\n    document.head.appendChild(s);\n  }\n\n  // ---- cópia da bfilter() da DataT, para funcionar também sem ela ----\n  const bfilter = function (arr, crit) {\n    let newarr = [];\n    let c = 0;\n    for (let k = 0; k \u003c arr.length; k++) {\n      if (arr[k][crit] !== \"\" && arr[k][crit] != undefined) {\n        newarr[c] = {};\n        newarr[c] = arr[k];\n        c++;\n      }\n    }\n    return newarr;\n  };\n\n  // colunas encontradas em qualquer linha, ou null se não for um array de objetos\n  function colunasVbl(d) {\n    if (!Array.isArray(d)) return null;\n    var achadas = new Set();\n    for (var i = 0; i \u003c d.length; i++) {\n      var r = d[i];\n      if (r === null || typeof r !== 'object' || Array.isArray(r)) return null;\n      for (var k of Object.keys(r)) achadas.add(k);\n    }\n    return achadas.size ? Array.from(achadas) : null;\n  }\n\n  // ---- uma interface vbfilter (vive entre execuções do notebook) ----\n  function criarVbfilter(colInicial) {\n    injetarCSSVbl();\n    var el = document.createElement('div');\n    el.className = 'vbl';\n    el.innerHTML =\n      '\u003cselect class=\"vbl-col\" aria-label=\"Coluna\" disabled>\u003c/select>' +\n      '\u003cbutton type=\"button\" class=\"vbl-cod\" title=\"Mostrar a chamada equivalente na DataT\">' +\n        '\u003csvg width=\"13\" height=\"13\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" ' +\n        'stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003cpath d=\"M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4\"/>\u003c/svg>\u003c/button>' +\n      '\u003cdiv class=\"vbl-info\" role=\"status\">No Data\u003c/div>' +\n      '\u003cpre class=\"vbl-codigo\" hidden>\u003c/pre>';\n    var q = function (c) { return el.querySelector('.vbl-' + c); };\n    var elCol = q('col'), elInfo = q('info'), elBtCod = q('cod'), elCodigo = q('codigo');\n\n    var dados = null, resultado = [], colsAtuais = '';\n    var col = colInicial === undefined || colInicial === null ? null : String(colInicial);\n    var nomeArr = 'arr';\n\n    function atualizarCodigo() {\n      if (!elCodigo.hidden) elCodigo.textContent = dados ? 'bfilter(' + nomeArr + ', ' + JSON.stringify(col) + ')' : '// ' + elInfo.textContent;\n    }\n    elBtCod.addEventListener('click', function () {\n      elCodigo.hidden = !elCodigo.hidden;\n      elBtCod.classList.toggle('on', !elCodigo.hidden);\n      atualizarCodigo();\n    });\n\n    function semTabela(msg) {\n      dados = null; resultado = []; colsAtuais = '';\n      elCol.textContent = '';\n      elCol.disabled = true;\n      elInfo.textContent = msg;\n      atualizarCodigo();\n    }\n    function receber(d) {\n      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');\n      var cols = colunasVbl(d);\n      if (!cols) return semTabela('Wrong Data Format');\n      dados = d;\n      if (cols.indexOf(col) === -1) col = cols[0]; // a coluna escolhida continua valendo se ainda existir\n      var assinatura = JSON.stringify(cols);\n      if (assinatura !== colsAtuais) { // só refaz a lista se as colunas mudaram\n        colsAtuais = assinatura;\n        elCol.textContent = '';\n        cols.forEach(function (c) { elCol.add(new Option(c, c)); });\n      }\n      elCol.value = col;\n      elCol.disabled = false;\n      resultado = bfilter(dados, col);\n      elInfo.textContent = resultado.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');\n      atualizarCodigo();\n    }\n    // trocar a coluna muda o valor da variável: reexecuta o notebook\n    elCol.addEventListener('change', function () { col = elCol.value; reexecutar(); });\n\n    return {\n      el: el,\n      receber: receber,\n      nomear: function (n) { nomeArr = n; },\n      resultado: function () { return dados ? resultado : []; }\n    };\n  }\n\n  function vbfilter(dados, coluna) {\n    // também aceita Inputs.vbfilter(\"coluna\"), sem dados: a interface mostra \"No Data\"\n    if (typeof dados === 'string' && arguments.length === 1) {\n      console.warn('Inputs.vbfilter: faltam os dados. Use Inputs.vbfilter(dados, ' + JSON.stringify(dados) + ').');\n      coluna = dados; dados = undefined;\n    }\n    var c = chave('vbfilter');\n    // se a coluna escrita na célula mudar, a interface recomeça com ela\n    var assinatura = JSON.stringify([coluna == null ? null : String(coluna)]);\n    var st = estados[c.chave];\n    if (!st || st.assinatura !== assinatura) {\n      st = estados[c.chave] = criarVbfilter(coluna);\n      st.assinatura = assinatura;\n    }\n    st.nomear(argumento(c.celula, 'vbfilter', c.n));\n    st.receber(dados);\n    montar(c.celula, st.el);\n    return st.resultado();\n  }\n\n  // =============================================================================================\n  // Inputs.vcfilter(dados, coluna, filtro)\n  //   Versão de célula do bloco vcfilter do Canvas Infinito (cfilter da DataT). Mostra um select\n  //   com as colunas e um campo para o critério, e devolve as linhas de `dados` em que a coluna\n  //   escolhida contém o texto (ou casa com a expressão regular). O notebook é reexecutado ao\n  //   trocar a coluna e quando o critério muda (na pausa da digitação ou com Enter).\n  //     dados   array de objetos; as linhas não precisam ter todas os mesmos elementos\n  //     coluna  coluna inicial; se não existir nos dados, vale a primeira\n  //     filtro  critério inicial: texto ou expressão regular (string \"/^mesa/\" ou RegExp)\n  //   O texto é sempre lido como expressão regular, sem diferenciar maiúsculas, como na cfilter.\n  //   Linhas sem dado na coluna (\"\", null e undefined) ficam sempre de fora, mesmo com o filtro\n  //   vazio (0 e false são dados). Sem dados válidos, devolve [].\n  // =============================================================================================\n\n  var CSS_VCF =\n    '.vcf{display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:8px;padding:6px 0;max-width:640px;' +\n      'color:var(--theme-text,#242424);font:12px/14px ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,sans-serif}' +\n    '.vcf [hidden]{display:none!important}' +\n    '.vcf select,.vcf input,.vcf button{width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--theme-text,#242424);' +\n      'background:var(--theme-bg,#fff);border:1px solid var(--theme-text,#242424);border-radius:0;box-sizing:border-box}' +\n    '.vcf select:disabled{opacity:.4}' +\n    '.vcf-col{grid-column:1/-1}' +\n    '.vcf hr{grid-column:1/-1;width:100%;height:0;margin:1px 0;border:0;border-top:1px solid var(--theme-line,#ddd)}' +\n    '.vcf input::placeholder{color:var(--theme-muted,#888);opacity:1}' +\n    '.vcf .vcf-cod{padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;' +\n      'color:var(--theme-muted,#888);border-color:var(--theme-line,#ddd)}' +\n    '.vcf .vcf-cod:hover,.vcf .vcf-cod.on{color:var(--theme-text,#242424);border-color:var(--theme-text,#242424)}' +\n    '.vcf-info{grid-column:1/-1;line-height:16px;color:var(--theme-muted,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +\n    '.vcf-codigo{grid-column:1/-1;margin:0;padding:6px 8px;border-left:2px solid var(--theme-line,#ddd);color:var(--theme-text,#242424);' +\n      'font:12px/18px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;user-select:text;-webkit-user-select:text}';\n\n  function injetarCSSVcf() {\n    if (document.getElementById('vcf-css')) return;\n    var s = document.createElement('style');\n    s.id = 'vcf-css'; s.textContent = CSS_VCF;\n    document.head.appendChild(s);\n  }\n\n  // ---- cópia da cfilter() da DataT, para funcionar também sem ela ----\n  const cfilter = function (arr, crit, regex) {\n    let newarr = [];\n    let patt = new RegExp(regex, \"i\");\n    let c = 0;\n    for (let k = 0; k \u003c arr.length; k++) {\n      if (\n        arr[k][crit] !== \"\" &&\n        arr[k][crit] != undefined &&\n        patt.test(arr[k][crit])\n      ) {\n        newarr[c] = {};\n        newarr[c] = arr[k];\n        c++;\n      }\n    }\n    return newarr;\n  };\n\n  // o filtro digitado e como ele se escreve em código; null se a expressão regular for inválida\n  function lerFiltroVcf(texto) {\n    var m = /^\\s*\\/(.+)\\/[a-z]*\\s*$/.exec(texto);\n    try {\n      var r = new RegExp(m ? m[1] : texto, 'i');\n      return { valor: m ? m[1] : texto, codigo: m ? String(r) : JSON.stringify(texto) };\n    } catch (e) { return null; }\n  }\n\n  // ---- uma interface vcfilter (vive entre execuções do notebook) ----\n  function criarVcfilter(colInicial, filtroInicial) {\n    injetarCSSVcf();\n    var el = document.createElement('div');\n    el.className = 'vcf';\n    el.innerHTML =\n      '\u003cselect class=\"vcf-col\" aria-label=\"Coluna\" disabled>\u003c/select>' +\n      '\u003chr>' +\n      '\u003cinput type=\"text\" class=\"vcf-filtro\" aria-label=\"Filtro\" placeholder=\"text or /regex/\" spellcheck=\"false\" autocomplete=\"off\" autocapitalize=\"off\">' +\n      '\u003cbutton type=\"button\" class=\"vcf-cod\" title=\"Mostrar a chamada equivalente na DataT\">' +\n        '\u003csvg width=\"13\" height=\"13\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" ' +\n        'stroke-linecap=\"round\" stroke-linejoin=\"round\">\u003cpath d=\"M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4\"/>\u003c/svg>\u003c/button>' +\n      '\u003cdiv class=\"vcf-info\" role=\"status\">No Data\u003c/div>' +\n      '\u003cpre class=\"vcf-codigo\" hidden>\u003c/pre>';\n    var q = function (c) { return el.querySelector('.vcf-' + c); };\n    var elCol = q('col'), elFiltro = q('filtro'), elInfo = q('info'), elBtCod = q('cod'), elCodigo = q('codigo');\n    elFiltro.value = filtroInicial === undefined || filtroInicial === null ? '' : String(filtroInicial);\n\n    var dados = null, colsAtuais = '';\n    var col = colInicial === undefined || colInicial === null ? null : String(colInicial);\n    var ultimoDado, ultimo = [];  // última entrada recebida e último resultado válido\n    var espera = 0, nomeArr = 'arr';\n\n    // ---- código equivalente na DataT ----\n    function atualizarCodigo() {\n      if (elCodigo.hidden) return;\n      var f = lerFiltroVcf(elFiltro.value);\n      elCodigo.textContent = dados && f ? 'cfilter(' + nomeArr + ', ' + JSON.stringify(col) + ', ' + f.codigo + ')' : '// ' + elInfo.textContent;\n    }\n    elBtCod.addEventListener('click', function () {\n      elCodigo.hidden = !elCodigo.hidden;\n      elBtCod.classList.toggle('on', !elCodigo.hidden);\n      atualizarCodigo();\n    });\n\n    // ---- mudanças na interface: a variável recebe a nova seleção ----\n    function aplicar() {\n      clearTimeout(espera); espera = 0;\n      if (!lerFiltroVcf(elFiltro.value)) { // filtro ainda incompleto (ex.: um parêntese aberto): espera o resto\n        if (dados) elInfo.textContent = 'Invalid Pattern';\n        atualizarCodigo();\n        return;\n      }\n      reexecutar();\n    }\n    elCol.addEventListener('change', function () { col = elCol.value; aplicar(); });\n    elFiltro.addEventListener('input', function () {\n      clearTimeout(espera);\n      espera = setTimeout(aplicar, PAUSA_VSL);\n    });\n    elFiltro.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) aplicar(); });\n\n    // ---- execução do notebook ----\n    function semTabela(msg) {\n      dados = null; ultimo = []; colsAtuais = '';\n      elCol.textContent = '';\n      elCol.disabled = true;\n      elInfo.textContent = msg;\n      atualizarCodigo();\n    }\n    function receber(d) {\n      var novos = d !== ultimoDado;\n      ultimoDado = d;\n      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');\n      var cols = colunasVbl(d);\n      if (!cols) return semTabela('Wrong Data Format');\n      dados = d;\n      if (cols.indexOf(col) === -1) col = cols[0]; // a coluna escolhida continua valendo se ainda existir\n      var assinatura = JSON.stringify(cols);\n      if (assinatura !== colsAtuais) { // só refaz a lista se as colunas mudaram\n        colsAtuais = assinatura;\n        elCol.textContent = '';\n        cols.forEach(function (c) { elCol.add(new Option(c, c)); });\n      }\n      elCol.value = col;\n      elCol.disabled = false;\n      var f = lerFiltroVcf(elFiltro.value);\n      if (!f) {\n        // filtro inválido: mantém o último resultado; com dados novos, esvazia, para não deixar\n        // adiante linhas dos dados antigos\n        elInfo.textContent = 'Invalid Pattern';\n        if (novos) ultimo = [];\n      } else {\n        ultimo = cfilter(dados, col, f.valor);\n        elInfo.textContent = ultimo.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');\n      }\n      atualizarCodigo();\n    }\n\n    return {\n      el: el,\n      receber: receber,\n      nomear: function (n) { nomeArr = n; },\n      resultado: function () { return dados ? ultimo : []; }\n    };\n  }\n\n  function vcfilter(dados, coluna, filtro) {\n    // também aceita Inputs.vcfilter(\"coluna\", \"critério\"), sem dados: a interface mostra \"No Data\"\n    if (typeof dados === 'string' && arguments.length \u003c= 2) {\n      console.warn('Inputs.vcfilter: faltam os dados. Use Inputs.vcfilter(dados, ' + JSON.stringify(dados) +\n        (coluna !== undefined ? ', ' + (coluna instanceof RegExp ? String(coluna) : JSON.stringify(String(coluna))) : '') + ').');\n      filtro = coluna; coluna = dados; dados = undefined;\n    }\n    var c = chave('vcfilter');\n    // se os argumentos escritos na célula mudarem, a interface recomeça com eles\n    var assinatura = JSON.stringify([coluna == null ? null : String(coluna), filtro == null ? null : String(filtro)]);\n    var st = estados[c.chave];\n    if (!st || st.assinatura !== assinatura) {\n      st = estados[c.chave] = criarVcfilter(coluna, filtro);\n      st.assinatura = assinatura;\n    }\n    st.nomear(argumento(c.celula, 'vcfilter', c.n));\n    st.receber(dados);\n    montar(c.celula, st.el);\n    return st.resultado();\n  }\n\n  window.Inputs = Object.assign(window.Inputs || {}, {\n    vbtwfilter: vbtwfilter, vexport: vexport, vselect: vselect, vbfilter: vbfilter, vcfilter: vcfilter\n  });\n})();\n\u003c/script>\n\n\u003cstyle id=\"notebook-theme-system\">\n:root{\n  --theme-bg:#ffffff;\n  --theme-text:#242424;\n  --theme-muted:#8a8a8a;\n  --theme-line:#e8e8e8;\n  --theme-hover:#f4f4f4;\n  --theme-code:#f8f8f7;\n  --theme-accent:#4b72d8;\n  --theme-secondary:#6a5acd;\n  --theme-error:#b42318;\n}\nbody{background:var(--theme-bg);color:var(--theme-text)}\n.code-editor{background:#aaaaaa26}\n.code-editor pre{background:transparent !important}\n.code-editor pre code.hljs{background:transparent !important;color:var(--theme-text)}\n.code-toggle:hover{background:var(--theme-hover);color:var(--theme-text)}\n.output{color:var(--theme-text);border-left-color:transparent}\n.context-menu{background:var(--theme-bg);color:var(--theme-text);border-color:var(--theme-line)}\n.menu-item{color:var(--theme-text)}\n.menu-item:hover{background:var(--theme-hover)}\n.menu-item.active{background:var(--theme-hover);color:var(--theme-accent)}\n.cell-type{color:var(--theme-muted)}\n.cell-type:hover{color:var(--theme-text)}\n.gutter:hover::before{background:var(--theme-muted);box-shadow:0 6px 0 var(--theme-muted),0 12px 0 var(--theme-muted),5px 0 0 var(--theme-muted),5px 6px 0 var(--theme-muted),5px 12px 0 var(--theme-muted)}\n.error{color:var(--theme-error)}\n.markdown-output a{color:var(--theme-accent)}\n::selection{background:var(--theme-accent);color:var(--theme-bg)}\n\u003c/style>\n\n\u003c/head>\n\n\u003cbody>\n\u003cinput id=\"local-notebook-import\" type=\"file\" accept=\".html,.htm,text/html\" hidden>\n\u003cstyle id=\"notebook-global-css\">\u003c/style>\n\u003cmain id=\"document\">\u003c/main>\n\n\u003cdiv id=\"context-menu\">\n  \u003cdiv class=\"menu-title\">Tipo da célula\u003c/div>\n  \u003cbutton class=\"menu-item\" data-type=\"javascript\">\n    \u003cspan class=\"menu-icon\">JS\u003c/span> JavaScript\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"typescript\">\n    \u003cspan class=\"menu-icon\">TS\u003c/span> TypeScript\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"p5\">\n    \u003cspan class=\"menu-icon\">p5\u003c/span> P5.js\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"html\">\n    \u003cspan class=\"menu-icon\">&lt;/&gt;\u003c/span> HTML\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"css\">\n    \u003cspan class=\"menu-icon\">CSS\u003c/span> CSS\n  \u003c/button>\n  \u003cbutton class=\"menu-item\" data-type=\"markdown\">\n    \u003cspan class=\"menu-icon\">MD\u003c/span> Markdown\n  \u003c/button>\n\u003c/div>\n\n\u003cscript>\n(() => {\n  \"use strict\";\n\n  const root = document.querySelector(\"#document\");\n  const contextMenu = document.querySelector(\"#context-menu\");\n\n  const cells = [];\n  let nextId = 1;\n  let draggedId = null;\n  let activeCellId = null;\n  let contextCellId = null;\n\n  const STORAGE_KEY = \"vanilla-notebook-document-v1\";\n\n  const HIGHLIGHT_CDN =\n    \"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/\";\n\n  // Nomes amigáveis podem ser usados diretamente em ?temptheme=...\n  // Também aceitamos o caminho relativo de qualquer tema disponível no\n  // pacote do Highlight.js, por exemplo:\n  // ?temptheme=base16%2Fgruvbox-dark-hard\n  const THEME_ALIASES = {\n    \"auto\": null,\n    \"light\": \"github\",\n    \"github\": \"github\",\n    \"github dark\": \"github-dark\",\n    \"github-dark\": \"github-dark\",\n    \"github dark dimmed\": \"github-dark-dimmed\",\n    \"dracula\": \"dracula\",\n    \"nord\": \"nord\",\n    \"monokai\": \"monokai\",\n    \"one dark\": \"atom-one-dark\",\n    \"one-dark\": \"atom-one-dark\",\n    \"solarized dark\": \"solarized-dark\",\n    \"solarized-dark\": \"solarized-dark\",\n    \"solarized light\": \"solarized-light\",\n    \"solarized-light\": \"solarized-light\",\n    \"gruvbox dark\": \"base16/gruvbox-dark-medium\",\n    \"gruvbox-dark\": \"base16/gruvbox-dark-medium\",\n    \"gruvbox light\": \"base16/gruvbox-light-medium\",\n    \"gruvbox-light\": \"base16/gruvbox-light-medium\"\n  };\n\n  function normalizeThemeName(value){\n    return String(value || \"\")\n      .trim()\n      .replace(/\\.css$/i, \"\")\n      .replace(/\\s+/g, \" \")\n      .toLowerCase();\n  }\n\n  function resolveHighlightTheme(value){\n    let raw = String(value || \"\").trim();\n    if(!raw || normalizeThemeName(raw) === \"auto\"){\n      return window.matchMedia(\"(prefers-color-scheme: dark)\").matches\n        ? \"github-dark\"\n        : \"github\";\n    }\n\n    const normalized = normalizeThemeName(raw);\n    if(THEME_ALIASES[normalized]) return THEME_ALIASES[normalized];\n\n    // Permite qualquer nome de arquivo/caminho existente no diretório\n    // de estilos do Highlight.js.\n    return raw\n      .replace(/^styles\\//i, \"\")\n      .replace(/\\.css$/i, \"\")\n      .replace(/^\\/+|\\/+$/g, \"\");\n  }\n\n  function hexToRgb(value){\n    const m = String(value || \"\").trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);\n    if(!m) return null;\n    const h = m[1].length === 3 ? m[1].split(\"\").map(x => x+x).join(\"\") : m[1];\n    return {\n      r: parseInt(h.slice(0,2),16),\n      g: parseInt(h.slice(2,4),16),\n      b: parseInt(h.slice(4,6),16)\n    };\n  }\n\n  function rgbToHex(rgb){\n    const c = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2,\"0\");\n    return \"#\" + c(rgb.r) + c(rgb.g) + c(rgb.b);\n  }\n\n  function mixColors(a, b, amount){\n    const ca = hexToRgb(a), cb = hexToRgb(b);\n    if(!ca || !cb) return a || b;\n    return rgbToHex({\n      r: ca.r + (cb.r-ca.r)*amount,\n      g: ca.g + (cb.g-ca.g)*amount,\n      b: ca.b + (cb.b-ca.b)*amount\n    });\n  }\n\n  function createHighlightProbe(){\n    const host = document.createElement(\"div\");\n    host.setAttribute(\"aria-hidden\", \"true\");\n    host.style.cssText =\n      \"position:fixed;left:-10000px;top:-10000px;width:1px;height:1px;\" +\n      \"overflow:hidden;pointer-events:none;opacity:0;\";\n    host.innerHTML =\n      '\u003cpre class=\"hljs\">\u003ccode class=\"hljs\">' +\n        '\u003cspan class=\"hljs-comment\">comment\u003c/span>' +\n        '\u003cspan class=\"hljs-keyword\">keyword\u003c/span>' +\n        '\u003cspan class=\"hljs-string\">string\u003c/span>' +\n        '\u003cspan class=\"hljs-number\">123\u003c/span>' +\n        '\u003cspan class=\"hljs-built_in\">built_in\u003c/span>' +\n        '\u003cspan class=\"hljs-title\">title\u003c/span>' +\n        '\u003cspan class=\"hljs-deletion\">deletion\u003c/span>' +\n      '\u003c/code>\u003c/pre>';\n    document.body.appendChild(host);\n    return host;\n  }\n\n  function readHighlightColors(){\n    const probe = createHighlightProbe();\n    const code = probe.querySelector(\"code\");\n    const read = selector => {\n      const el = probe.querySelector(selector);\n      if(!el) return null;\n      const cs = getComputedStyle(el);\n      return cs.color && cs.color !== \"rgba(0, 0, 0, 0)\" ? cs.color : null;\n    };\n    const bg = getComputedStyle(code).backgroundColor;\n    const text = read(\"code\") || getComputedStyle(code).color;\n    const comment = read(\".hljs-comment\") || text;\n    const keyword = read(\".hljs-keyword\") || text;\n    const string = read(\".hljs-string\") || keyword;\n    const deletion = read(\".hljs-deletion\") || keyword;\n\n    document.body.removeChild(probe);\n\n    function cssColorToHex(value, fallback){\n      const m = String(value || \"\").match(\n        /^rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/\n      );\n      return m ? rgbToHex({r:+m[1],g:+m[2],b:+m[3]}) : fallback;\n    }\n\n    const bgHex = cssColorToHex(bg, getComputedStyle(document.body).backgroundColor);\n    const textHex = cssColorToHex(text, \"#242424\");\n    const mutedHex = cssColorToHex(comment, mixColors(textHex,bgHex,.55));\n    const accentHex = cssColorToHex(keyword, \"#4b72d8\");\n    const secondaryHex = cssColorToHex(string, accentHex);\n    const errorHex = cssColorToHex(deletion, \"#b42318\");\n\n    return {\n      bg: bgHex,\n      text: textHex,\n      muted: mutedHex,\n      line: mixColors(bgHex, textHex, .16),\n      hover: mixColors(bgHex, textHex, .07),\n      code: bgHex,\n      accent: accentHex,\n      secondary: secondaryHex,\n      error: errorHex\n    };\n  }\n\n  function applyTheme(requested){\n    const highlightName = resolveHighlightTheme(requested);\n    const highlightLink = document.getElementById(\"highlight-theme\");\n\n    if(highlightLink){\n      const desiredHref = HIGHLIGHT_CDN + highlightName + \".min.css\";\n      if(highlightLink.getAttribute(\"href\") !== desiredHref){\n        highlightLink.href = desiredHref;\n      }\n      const sync = () => syncNotebookToHighlightTheme();\n      highlightLink.addEventListener(\"load\", sync, {once:true});\n      highlightLink.addEventListener(\"error\", () => {\n        // Se um nome arbitrário não existir, voltamos ao GitHub.\n        if(highlightName !== \"github\"){\n          highlightLink.href = HIGHLIGHT_CDN + \"github.min.css\";\n          highlightLink.addEventListener(\"load\", sync, {once:true});\n        }\n      }, {once:true});\n    }\n\n    document.documentElement.dataset.theme = highlightName;\n    // Aplica imediatamente uma paleta provisória derivada do tema anterior.\n    syncNotebookToHighlightTheme();\n  }\n\n  function syncNotebookToHighlightTheme(){\n    if(!document.body) return;\n    const t = readHighlightColors();\n    const rootStyle = document.documentElement.style;\n\n    rootStyle.setProperty(\"--theme-bg\", t.bg);\n    rootStyle.setProperty(\"--theme-text\", t.text);\n    rootStyle.setProperty(\"--theme-muted\", t.muted);\n    rootStyle.setProperty(\"--theme-line\", t.line);\n    rootStyle.setProperty(\"--theme-hover\", t.hover);\n    rootStyle.setProperty(\"--theme-code\", t.code);\n    rootStyle.setProperty(\"--theme-accent\", t.accent);\n    rootStyle.setProperty(\"--theme-secondary\", t.secondary);\n    rootStyle.setProperty(\"--theme-error\", t.error);\n\n    // Compatibilidade com o CSS original do notebook.\n    rootStyle.setProperty(\"--text\", t.text);\n    rootStyle.setProperty(\"--muted\", t.muted);\n    rootStyle.setProperty(\"--line\", t.line);\n    rootStyle.setProperty(\"--hover\", t.hover);\n    rootStyle.setProperty(\"--code\", t.code);\n    rootStyle.setProperty(\"--accent\", t.accent);\n    rootStyle.setProperty(\"--error\", t.error);\n  }\n\n  const urlTheme = new URLSearchParams(window.location.search).get(\"temptheme\");\n  if(document.readyState === \"loading\"){\n    document.addEventListener(\"DOMContentLoaded\", () => applyTheme(urlTheme || \"auto\"), {once:true});\n  }else{\n    applyTheme(urlTheme || \"auto\");\n  }\n\n  function saveDocument() {\n    try {\n      localStorage.setItem(STORAGE_KEY, JSON.stringify({\n        nextId,\n        cells: cells.map(cell => ({\n          id: cell.id,\n          code: cell.code,\n          type: cell.type,\n          hidden: !!cell.hidden\n        }))\n      }));\n    } catch (error) {\n      console.warn(\"Não foi possível salvar o documento no localStorage.\", error);\n    }\n  }\n\n  function loadDocument() {\n    try {\n      const raw = localStorage.getItem(STORAGE_KEY);\n      if (!raw) return false;\n\n      const saved = JSON.parse(raw);\n      if (!saved || !Array.isArray(saved.cells) || !saved.cells.length) return false;\n\n      cells.length = 0;\n      saved.cells.forEach(savedCell => {\n        cells.push({\n          id: savedCell.id || \"cell-\" + nextId++,\n          code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n          type: savedCell.type || \"javascript\",\n          hidden: !!savedCell.hidden,\n          output: []\n        });\n      });\n\n      nextId = Math.max(\n        Number(saved.nextId) || 1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n\n      ensureTrailingEmptyCell();\n      return true;\n    } catch (error) {\n      console.warn(\"Não foi possível restaurar o documento do localStorage.\", error);\n      return false;\n    }\n  }\n\n  function createCell(code = \"\", type = \"javascript\") {\n    return {\n      id: \"cell-\" + nextId++,\n      code,\n      type,\n      output: []\n    };\n  }\n\n  cells.push(createCell(\n`const numeros = [1, 2, 3, 4, 5];\n\ndisplay(numeros);`,\n    \"javascript\"\n  ));\n\n  cells.push(createCell(\n`const quadrados = numeros.map(n => n * n);\n\ndisplay(quadrados);`,\n    \"javascript\"\n  ));\n\n  cells.push(createCell(\"\", \"javascript\"));\n\n  const restoredFromStorage = loadDocument();\n\n  function isLastCell(cell) {\n    return cells[cells.length - 1] === cell;\n  }\n\n  function ensureTrailingEmptyCell() {\n    if (!cells.length || cells[cells.length - 1].code.trim() !== \"\") {\n      const previous = cells[cells.length - 1];\n      cells.push(createCell(\"\", previous ? previous.type : \"javascript\"));\n    }\n\n    while (\n      cells.length > 1 &&\n      cells[cells.length - 1].code.trim() === \"\" &&\n      cells[cells.length - 2].code.trim() === \"\"\n    ) {\n      cells.splice(cells.length - 2, 1);\n    }\n  }\n\n  function resizeTextarea(ta) {\n    ta.style.height = \"auto\";\n    ta.style.height = Math.max(38, ta.scrollHeight) + \"px\";\n  }\n\n  function escapeHtml(value) {\n    return String(value).replace(/[&\u003c>\"']/g, char => ({\n      \"&\":\"&amp;\",\n      \"\u003c\":\"&lt;\",\n      \">\":\"&gt;\",\n      '\"':\"&quot;\",\n      \"'\":\"&#39;\"\n    }[char]));\n  }\n\n  function renderValue(value) {\n    if (value instanceof Error) {\n      return `\u003cdiv class=\"error\">${escapeHtml(value.stack || value.message)}\u003c/div>`;\n    }\n\n    if (value instanceof Node) {\n      const wrapper = document.createElement(\"div\");\n      wrapper.appendChild(value.cloneNode(true));\n      return wrapper.innerHTML;\n    }\n\n    if (value === null) return \"\u003cpre>null\u003c/pre>\";\n    if (value === undefined) return \"\u003cpre>undefined\u003c/pre>\";\n\n    if (typeof value === \"string\") {\n      return `\u003cdiv class=\"text\">${escapeHtml(value)}\u003c/div>`;\n    }\n\n    if (typeof value === \"object\") {\n      try {\n        return `\u003cpre>${escapeHtml(JSON.stringify(value, null, 2, (_, v) =>\n          typeof v === \"bigint\" ? v.toString() + \"n\" : v\n        ))}\u003c/pre>`;\n      } catch {\n        return `\u003cpre>${escapeHtml(String(value))}\u003c/pre>`;\n      }\n    }\n\n    return `\u003cpre>${escapeHtml(String(value))}\u003c/pre>`;\n  }\n\n  function languageFor(type) {\n    return {\n      javascript: \"javascript\",\n      typescript: \"typescript\",\n      p5: \"javascript\",\n      html: \"xml\",\n      markdown: \"markdown\"\n    }[type] || \"javascript\";\n  }\n\n  function highlightCode(code, type) {\n    const language = languageFor(type);\n    const value = code || \" \";\n\n    try {\n      return hljs.highlight(value, { language }).value;\n    } catch {\n      return escapeHtml(value);\n    }\n  }\n\n  function closeContextMenu() {\n    contextMenu.classList.remove(\"open\");\n    contextCellId = null;\n  }\n\n  function openContextMenu(event, cell) {\n    event.preventDefault();\n    event.stopPropagation();\n\n    contextCellId = cell.id;\n\n    contextMenu.querySelectorAll(\".menu-item\").forEach(item => {\n      item.classList.toggle(\"active\", item.dataset.type === cell.type);\n    });\n\n    contextMenu.classList.add(\"open\");\n\n    const margin = 8;\n    const rect = contextMenu.getBoundingClientRect();\n\n    let x = event.clientX;\n    let y = event.clientY;\n\n    if (x + rect.width > window.innerWidth - margin) {\n      x = window.innerWidth - rect.width - margin;\n    }\n\n    if (y + rect.height > window.innerHeight - margin) {\n      y = window.innerHeight - rect.height - margin;\n    }\n\n    contextMenu.style.left = Math.max(margin, x) + \"px\";\n    contextMenu.style.top = Math.max(margin, y) + \"px\";\n  }\n\n  contextMenu.addEventListener(\"click\", event => {\n    const item = event.target.closest(\".menu-item\");\n    if (!item || !contextCellId) return;\n\n    const cell = cells.find(c => c.id === contextCellId);\n    if (!cell) return;\n\n    const oldType = cell.type;\n    const newType = item.dataset.type;\n\n    cell.type = newType;\n    closeContextMenu();\n    render();\n\n    // Mantém a posição do cursor quando possível.\n    if (cell.code.trim()) focusCell(cell.id);\n  });\n\n  document.addEventListener(\"mousedown\", event => {\n    if (!contextMenu.contains(event.target)) closeContextMenu();\n  });\n\n  window.addEventListener(\"scroll\", closeContextMenu, true);\n  window.addEventListener(\"resize\", closeContextMenu);\n\n  function focusCell(id) {\n    // reexecuções disparadas por Inputs (ou pelo canvas) não roubam o foco nem rolam a página\n    if (window.__omniNoFocus) return;\n    requestAnimationFrame(() => {\n      const ta = document.querySelector(`[data-id=\"${id}\"] textarea`);\n      if (!ta) return;\n\n      ta.focus();\n      ta.selectionStart = ta.selectionEnd = ta.value.length;\n      resizeTextarea(ta);\n    });\n  }\n\n  /*\n   * -------------------------\n   * JavaScript / TypeScript\n   * -------------------------\n   */\n\n  function extractDeclaredNames(code) {\n    const names = new Set();\n\n    const declarationRegex = /\\b(?:let|const|var)\\s+([^;]+)/g;\n    let match;\n\n    while ((match = declarationRegex.exec(code))) {\n      let declaration = match[1];\n\n      declaration = declaration.split(/\\b(?:for|if|while|switch|catch)\\b/)[0];\n\n      declaration = declaration.replace(\n        /([\"'`])(?:\\\\.|(?!\\1)[\\s\\S])*\\1/g,\n        \"\"\n      );\n\n      const parts = [];\n      let current = \"\";\n      let depth = 0;\n\n      for (const char of declaration) {\n        if (\"([{\".includes(char)) depth++;\n        if (\")]}\".includes(char)) depth--;\n\n        if (char === \",\" && depth === 0) {\n          parts.push(current);\n          current = \"\";\n        } else {\n          current += char;\n        }\n      }\n\n      parts.push(current);\n\n      for (let part of parts) {\n        part = part.split(\"=\")[0].trim();\n\n        if (/^[A-Za-z_$][\\w$]*$/.test(part)) {\n          names.add(part);\n        }\n      }\n    }\n\n    return [...names];\n  }\n\n  function transformDeclarations(code) {\n    /*\n     * A transformação mantém o modelo de notebook:\n     *\n     *   const x = 10\n     *\n     * vira:\n     *\n     *   __state.x = 10\n     *\n     * Isso torna o valor persistente entre células.\n     */\n    return code.replace(\n      /\\b(let|const|var)\\s+([A-Za-z_$][\\w$]*)/g,\n      \"__state.$2\"\n    );\n  }\n\n  /*\n   * -------------------------\n   * Markdown\n   * -------------------------\n   */\n\n  function executeMarkdown(cell) {\n    cell.output = [{\n      __html: marked.parse(cell.code)\n    }];\n  }\n\n  /*\n   * -------------------------\n   * HTML\n   * -------------------------\n   */\n\n  function executeHtml(cell) {\n    let html = cell.code;\n\n    // Scripts externos definidos em células HTML devem ser adicionados\n    // como nós reais ao \u003chead>; scripts inseridos via innerHTML não executam.\n    const externalScriptPattern = /\u003cscript\\b[^>]*\\bsrc\\s*=/i;\n    if (externalScriptPattern.test(html)) {\n      const parsed = new DOMParser().parseFromString(html, \"text/html\");\n\n      parsed.querySelectorAll(\"script[src]\").forEach(sourceScript => {\n        const sourceUrl = new URL(sourceScript.getAttribute(\"src\"), document.baseURI).href;\n        const sourceType = (sourceScript.getAttribute(\"type\") || \"\").trim().toLowerCase();\n\n        // Evita carregar novamente o mesmo script externo. Compara a URL\n        // absoluta e o tipo do script, incluindo scripts já presentes no head.\n        const alreadyLoaded = Array.from(document.head.querySelectorAll(\"script[src]\")).some(existingScript => {\n          const existingUrl = new URL(existingScript.getAttribute(\"src\"), document.baseURI).href;\n          const existingType = (existingScript.getAttribute(\"type\") || \"\").trim().toLowerCase();\n          return existingUrl === sourceUrl && existingType === sourceType;\n        });\n\n        if (!alreadyLoaded) {\n          const headScript = document.createElement(\"script\");\n\n          // Preserva os atributos originais: src, type, integrity, crossorigin,\n          // async, defer, nomodule e quaisquer outros atributos personalizados.\n          for (const attribute of sourceScript.attributes) {\n            headScript.setAttribute(attribute.name, attribute.value);\n          }\n\n          document.head.appendChild(headScript);\n        }\n\n        // A tag não permanece como conteúdo visual da célula.\n        sourceScript.remove();\n      });\n\n      html = parsed.body.innerHTML;\n    }\n\n    cell.output = [{\n      __html: html\n    }];\n  }\n\n  /*\n   * -------------------------\n   * CSS\n   * -------------------------\n   */\n\n  function executeCss(cell) {\n    // CSS is global document state. It intentionally has no local output.\n    cell.output = [];\n    refreshGlobalCss();\n  }\n\n  function refreshGlobalCss() {\n    const host = document.getElementById(\"notebook-global-css\");\n    if (!host) return;\n\n    host.textContent = cells\n      .filter(cell => cell.type === \"css\" && cell.code.trim())\n      .map(cell => `/* CSS cell ${cell.id} */\\n${cell.code}`)\n      .join(\"\\n\\n\");\n  }\n\n  /*\n   * -------------------------\n   * P5.js\n   * -------------------------\n   *\n   * Cada célula P5 possui um div exclusivo no output:\n   *\n   *   \u003cdiv id=\"p5-cell-123\">\u003c/div>\n   *\n   * O p5 é executado em modo de instância. Além disso, createCanvas()\n   * é interceptado para que o canvas seja automaticamente anexado\n   * ao div da própria célula.\n   *\n   * Assim o usuário pode escrever simplesmente:\n   *\n   *   function setup() {\n   *     createCanvas(400, 300);\n   *   }\n   *\n   * sem precisar escrever:\n   *\n   *   var myCanvas = ...\n   *   myCanvas.parent(...)\n   *\n   * O notebook faz isso automaticamente.\n   */\n\n  function prepareP5Output(cell) {\n    const id = \"p5-output-\" + cell.id;\n    cell.output = [{\n      __p5: true,\n      id\n    }];\n  }\n\n  function executeP5(cell) {\n    prepareP5Output(cell);\n\n    /*\n     * P5 roda de maneira independente das células JS.\n     * Ao reexecutar o notebook, o canvas anterior é removido.\n     */\n    requestAnimationFrame(() => {\n      const host = document.getElementById(\n        \"p5-output-\" + cell.id\n      );\n\n      if (!host) return;\n\n      try {\n        new p5(p => {\n          /*\n           * createCanvas é encapsulado para que seu resultado seja\n           * automaticamente associado ao bloco da célula.\n           */\n          const originalCreateCanvas = p.createCanvas.bind(p);\n\n          p.createCanvas = (...args) => {\n            const canvas = originalCreateCanvas(...args);\n\n            try {\n              canvas.parent(host);\n            } catch {}\n\n            return canvas;\n          };\n\n          /*\n           * O código do usuário é convertido para funções de instância\n           * quando necessário. Para a API usual do p5:\n           *\n           *   function setup() {...}\n           *   function draw() {...}\n           *\n           * transformamos essas duas funções em p.setup/p.draw.\n           */\n          let code = cell.code;\n\n          /*\n           * No notebook, o sketch ocupa o bloco de output da célula.\n           * Portanto, windowWidth/windowHeight não devem representar\n           * a janela inteira do navegador:\n           *\n           *   windowWidth  -> largura interna do bloco P5\n           *   windowHeight -> altura padrão de 550px\n           *\n           * A substituição é feita apenas em células P5 e somente para\n           * referências ao identificador, preservando nomes maiores.\n           */\n          const notebookWidth = Math.max(\n            1,\n            host.clientWidth || host.getBoundingClientRect().width || 1\n          );\n\n          code = code.replace(\n            /\\bwindowWidth\\b/g,\n            String(Math.round(notebookWidth))\n          );\n\n          code = code.replace(\n            /\\bwindowHeight\\b/g,\n            \"550\"\n          );\n\n          code = code.replace(\n            /\\bfunction\\s+setup\\s*\\(/g,\n            \"p.setup = function(\"\n          );\n\n          code = code.replace(\n            /\\bfunction\\s+draw\\s*\\(/g,\n            \"p.draw = function(\"\n          );\n\n          /*\n           * Também suporta:\n           *\n           *   setup = () => {}\n           *   draw = () => {}\n           */\n          code = code.replace(\n            /\\bsetup\\s*=\\s*(?=(?:async\\s*)?\\()/g,\n            \"p.setup = \"\n          );\n\n          code = code.replace(\n            /\\bdraw\\s*=\\s*(?=(?:async\\s*)?\\()/g,\n            \"p.draw = \"\n          );\n\n          const AsyncFunction =\n            Object.getPrototypeOf(async function(){}).constructor;\n\n          /*\n           * `with (p)` permite que createCanvas, ellipse, rect,\n           * background etc. continuem sendo escritos da forma habitual.\n           */\n          const runner = new AsyncFunction(\n            \"p\",\n            `\n              with (p) {\n                ${code}\n              }\n            `\n          );\n\n          runner(p);\n        });\n      } catch (error) {\n        cell.output = [{\n          __error: error\n        }];\n        render();\n      }\n    });\n  }\n\n  /*\n   * -------------------------\n   * Renderização dos outputs\n   * -------------------------\n   */\n\n  function renderOutput(cell) {\n    if (!cell.output.length) return \"\";\n\n    return cell.output.map(value => {\n      // elemento vivo (Inputs): só o lugar dele; o render encaixa o próprio elemento, sem cloná-lo\n      if (value && value.__live) return `\u003cdiv class=\"output-item omni-live\">\u003c/div>`;\n\n      if (value && value.__html !== undefined) {\n        return `\u003cdiv class=\"output-item\">${value.__html}\u003c/div>`;\n      }\n\n      if (value && value.__p5) {\n        return `\n          \u003cdiv class=\"output-item\">\n            \u003cdiv id=\"${escapeHtml(value.id)}\">\u003c/div>\n          \u003c/div>\n        `;\n      }\n\n      if (value && value.__error) {\n        const error = value.__error;\n        return `\n          \u003cdiv class=\"output-item\">\n            \u003cdiv class=\"error\">${escapeHtml(error.stack || error.message || error)}\u003c/div>\n          \u003c/div>\n        `;\n      }\n\n      return `\u003cdiv class=\"output-item\">${renderValue(value)}\u003c/div>`;\n    }).join(\"\");\n  }\n\n  /*\n   * O renderOutput acima é redefinido antes de cada renderização\n   * porque os outputs especiais (HTML/P5) precisam ser interpretados\n   * como elementos reais.\n   */\n\n  /*\n   * -------------------------\n   * Execução reativa\n   * -------------------------\n   */\n\n  /*\n   * Reexecuta o notebook inteiro sem mudar o foco nem a rolagem. É usada pelos Inputs\n   * (e, no Canvas Infinito, quando chega um dado pela entrada). Pedidos feitos durante\n   * uma execução esperam e rodam uma única vez no fim.\n   */\n  window.__omniRerun = async function () {\n    if (window.__omniRunning) { window.__omniPending = true; return; }\n    const first = cells.find(c => c.code.trim() !== \"\");\n    if (!first) return;\n    const sx = window.scrollX, sy = window.scrollY;\n    window.__omniRunning = true;\n    window.__omniNoFocus = true;\n    try { await executeFromCell(first.id); }\n    finally {\n      window.__omniNoFocus = false;\n      window.__omniRunning = false;\n      window.scrollTo(sx, sy);\n    }\n    if (window.__omniPending) { window.__omniPending = false; window.__omniRerun(); }\n  };\n\n  async function executeFromCell(targetId) {\n    // numera as execuções: os Inputs contam suas chamadas por execução\n    window.__omniRunSeq = (window.__omniRunSeq || 0) + 1;\n\n    const targetIndex = cells.findIndex(c => c.id === targetId);\n    if (targetIndex \u003c 0) return;\n\n    // Guarda a célula que iniciou a execução.\n    const target = cells[targetIndex];\n\n    // Primeiro destrói outputs/canvases anteriores.\n    cells.forEach(cell => {\n      cell.output = [];\n    });\n\n    const executableCells = cells.slice(0, cells.length - 1);\n\n    /*\n     * Estado compartilhado das células JavaScript.\n     */\n    const declaredNames = new Set();\n\n    executableCells\n      .filter(cell => cell.type === \"javascript\" || cell.type === \"typescript\")\n      .forEach(cell => {\n        extractDeclaredNames(cell.code)\n          .forEach(name => declaredNames.add(name));\n      });\n\n    const state = Object.create(null);\n\n    declaredNames.forEach(name => {\n      state[name] = undefined;\n    });\n\n    const scope = new Proxy(state, {\n      has(target, property) {\n        if (property === Symbol.unscopables) return false;\n        return property in target || property in globalThis;\n      },\n\n      get(target, property) {\n        if (property === Symbol.unscopables) return undefined;\n        if (property in target) return target[property];\n        return globalThis[property];\n      },\n\n      set(target, property, value) {\n        target[property] = value;\n        return true;\n      },\n\n      getOwnPropertyDescriptor(target, property) {\n        if (property in target) {\n          return {\n            configurable:true,\n            enumerable:true,\n            writable:true,\n            value:target[property]\n          };\n        }\n        return undefined;\n      }\n    });\n\n    /*\n     * Função que adiciona valores ao output da célula atualmente ativa.\n     */\n    function display(value) {\n      const cell = cells.find(c => c.id === activeCellId);\n      if (cell) cell.output.push(value);\n    }\n\n    // Renderiza uma string como HTML dentro do .output-item desta célula.\n    function displayhtml(html) {\n      const cell = cells.find(c => c.id === activeCellId);\n      if (cell) cell.output.push({ __html: String(html ?? \"\") });\n    }\n\n    /*\n     * Recalcula todas as células em sequência.\n     */\n    for (const cell of executableCells) {\n      activeCellId = cell.id;\n      window.__omniActiveCell = cell; // os Inputs põem a interface no output desta célula\n\n      if (!cell.code.trim()) continue;\n\n      try {\n        if (cell.type === \"markdown\") {\n          executeMarkdown(cell);\n          continue;\n        }\n\n        if (cell.type === \"html\") {\n          executeHtml(cell);\n          continue;\n        }\n\n        if (cell.type === \"css\") {\n          executeCss(cell);\n          continue;\n        }\n\n        if (cell.type === \"p5\") {\n          executeP5(cell);\n          continue;\n        }\n\n        let source = cell.code;\n\n        if (cell.type === \"typescript\") {\n          source = ts.transpileModule(source, {\n            compilerOptions: {\n              target: ts.ScriptTarget.ES2020,\n              module: ts.ModuleKind.None,\n              strict: false\n            }\n          }).outputText;\n        }\n\n        source = transformDeclarations(source);\n\n        /*\n         * Cada célula JS/TS entra no mesmo estado compartilhado.\n         */\n        const AsyncFunction =\n          Object.getPrototypeOf(async function(){}).constructor;\n\n        // Cada execução recebe funções vinculadas à própria célula.\n        // Assim, callbacks assíncronos não redirecionam o output para\n        // a célula que estiver ativa quando forem chamados.\n        const displayForCell = value => {\n          cell.output.push(value);\n        };\n\n        const displayhtmlForCell = html => {\n          cell.output.push({ __html: String(html ?? \"\") });\n        };\n\n        const runner = new AsyncFunction(\n          \"__state\",\n          \"display\",\n          \"displayhtml\",\n          \"__scope\",\n          `\n            with (__scope) {\n              ${source}\n            }\n          `\n        );\n\n        await runner(state, displayForCell, displayhtmlForCell, scope);\n\n      } catch (error) {\n        cell.output.push({\n          __error: error\n        });\n      }\n    }\n\n    render();\n    focusCell(target.id);\n  }\n\n  /*\n   * O render precisa ser capaz de criar os hosts de P5 antes de o\n   * requestAnimationFrame executá-lo.\n   */\n  let dragAutoScrollFrame = null;\n  let dragPointerY = null;\n\n  function updateDragAutoScroll(clientY) {\n    dragPointerY = clientY;\n    if (dragAutoScrollFrame !== null) return;\n    const edge = 80;\n    const maxSpeed = 22;\n    const tick = () => {\n      if (dragPointerY === null) { dragAutoScrollFrame = null; return; }\n      const y = dragPointerY;\n      const h = window.innerHeight;\n      let delta = 0;\n      if (y \u003c edge) delta = -Math.max(2, Math.round((edge-y)/edge*maxSpeed));\n      else if (y > h-edge) delta = Math.max(2, Math.round((y-(h-edge))/edge*maxSpeed));\n      if (delta) { window.scrollBy(0, delta); dragAutoScrollFrame = requestAnimationFrame(tick); }\n      else dragAutoScrollFrame = null;\n    };\n    dragAutoScrollFrame = requestAnimationFrame(tick);\n  }\n\n  function stopDragAutoScroll() {\n    dragPointerY = null;\n    if (dragAutoScrollFrame !== null) { cancelAnimationFrame(dragAutoScrollFrame); dragAutoScrollFrame = null; }\n  }\n\n  document.addEventListener(\"dragover\", event => {\n    if (draggedId !== null) updateDragAutoScroll(event.clientY);\n  });\n  document.addEventListener(\"dragend\", stopDragAutoScroll);\n  window.addEventListener(\"blur\", stopDragAutoScroll);\n\n  function render() {\n    refreshGlobalCss();\n    // se o foco estiver dentro de um Inputs (ex.: digitando um filtro), ele volta ao fim do render\n    const focoAtivo = document.activeElement;\n    const focoInput = focoAtivo && focoAtivo.closest && focoAtivo.closest(\".omni-live\") ? {\n      el: focoAtivo,\n      inicio: typeof focoAtivo.selectionStart === \"number\" ? focoAtivo.selectionStart : null,\n      fim: typeof focoAtivo.selectionEnd === \"number\" ? focoAtivo.selectionEnd : null\n    } : null;\n\n    root.innerHTML = \"\";\n\n    cells.forEach((cell, index) => {\n      const last = isLastCell(cell);\n\n      const article = document.createElement(\"article\");\n      article.className =\n        \"cell\" +\n        (last && cell.code.trim() === \"\" ? \" empty-cell\" : \"\") +\n        (!last ? \" code-cell\" : \"\");\n\n      article.dataset.id = cell.id;\n\n      const gutter = document.createElement(\"div\");\n      gutter.className = \"gutter\";\n      gutter.title = \"Arraste para mover • botão direito para mudar o tipo\";\n\n      gutter.addEventListener(\"contextmenu\", event => {\n        openContextMenu(event, cell);\n      });\n\n      const content = document.createElement(\"div\");\n      content.className = \"cell-content\";\n\n      const output = document.createElement(\"div\");\n      output.className = \"output\";\n      output.innerHTML = renderOutput(cell);\n      cell.output.forEach((value, i) => {\n        if (value && value.__live && output.children[i]) {\n          output.children[i].appendChild(value.__live);\n          requestAnimationFrame(() => value.__live.dispatchEvent(new CustomEvent(\"omni-mounted\")));\n        }\n      });\n\n      const codeRow = document.createElement(\"div\");\n      codeRow.className = \"code-row\";\n\n      if (cell.hidden) {\n        codeRow.classList.add(\"code-hidden\");\n      }\n\n      const codeControls = document.createElement(\"div\");\n      codeControls.className = \"code-controls\";\n\n      const typeLabel = document.createElement(\"div\");\n      typeLabel.className = \"cell-type\";\n      typeLabel.textContent =\n        cell.type === \"p5\" ? \"P5\" :\n        cell.type === \"typescript\" ? \"TS\" :\n        cell.type === \"javascript\" ? \"JS\" :\n        cell.type === \"markdown\" ? \"MD\" :\n        cell.type === \"css\" ? \"CSS\" : \"HTML\";\n      typeLabel.title = \"Clique com o botão direito para mudar o tipo\";\n      typeLabel.addEventListener(\"contextmenu\", event => {\n        openContextMenu(event, cell);\n      });\n\n      const toggleCode = document.createElement(\"button\");\n      toggleCode.type = \"button\";\n      toggleCode.className = \"code-toggle\";\n      toggleCode.title = cell.hidden ? \"Mostrar código\" : \"Esconder código\";\n      toggleCode.setAttribute(\"aria-label\", toggleCode.title);\n      toggleCode.textContent = cell.hidden ? \"›\" : \"‹\";\n      toggleCode.onclick = () => {\n        cell.hidden = !cell.hidden;\n        saveDocument();\n\n        // Não usamos render() aqui: no caso do P5, reconstruir o DOM\n        // destruiria o canvas que já está montado no bloco de output.\n        codeRow.classList.toggle(\"code-hidden\", cell.hidden);\n        toggleCode.title = cell.hidden ? \"Mostrar código\" : \"Esconder código\";\n        toggleCode.setAttribute(\"aria-label\", toggleCode.title);\n        toggleCode.textContent = cell.hidden ? \"›\" : \"‹\";\n\n        /*\n         * Quando o editor volta de display:none para display:block,\n         * o scrollHeight do textarea pode ainda refletir o estado oculto.\n         * Recalculamos depois que o navegador aplicar o novo layout.\n         *\n         * Não usamos render(): o canvas P5 e os demais outputs precisam\n         * permanecer exatamente onde estão.\n         */\n        if (!cell.hidden) {\n          requestAnimationFrame(() => {\n            updateHighlight();\n\n            // Um segundo frame garante que o layout já esteja estabilizado\n            // antes da leitura final de scrollHeight.\n            requestAnimationFrame(() => {\n              updateHighlight();\n            });\n          });\n        }\n      };\n\n      codeControls.append(typeLabel, toggleCode);\n\n      const codeEditor = document.createElement(\"div\");\n      codeEditor.className = \"code-editor\";\n\n      const highlighted = document.createElement(\"pre\");\n      const codeElement = document.createElement(\"code\");\n\n      codeElement.className =\n        \"language-\" + languageFor(cell.type);\n\n      highlighted.appendChild(codeElement);\n\n      const textarea = document.createElement(\"textarea\");\n      textarea.spellcheck = false;\n      textarea.autocomplete = \"off\";\n      textarea.setAttribute(\"aria-label\", \"Código\");\n      textarea.value = cell.code;\n\n      function updateHighlight() {\n        codeElement.innerHTML =\n          highlightCode(textarea.value, cell.type);\n\n        highlighted.scrollTop = textarea.scrollTop;\n        highlighted.scrollLeft = textarea.scrollLeft;\n\n        resizeTextarea(textarea);\n        highlighted.style.height = textarea.style.height;\n      }\n\n      textarea.addEventListener(\"input\", () => {\n        cell.code = textarea.value;\n        saveDocument();\n        updateHighlight();\n\n        if (isLastCell(cell) && cell.code.trim() !== \"\") {\n          const selectionStart = textarea.selectionStart;\n          const selectionEnd = textarea.selectionEnd;\n\n          cells.push(createCell(\"\", cell.type));\n          render();\n\n          requestAnimationFrame(() => {\n            const currentTextarea =\n              document.querySelector(\n                `[data-id=\"${cell.id}\"] textarea`\n              );\n\n            if (currentTextarea) {\n              currentTextarea.focus();\n              currentTextarea.selectionStart = selectionStart;\n              currentTextarea.selectionEnd = selectionEnd;\n            }\n          });\n        }\n      });\n\n      textarea.addEventListener(\"scroll\", () => {\n        highlighted.scrollTop = textarea.scrollTop;\n        highlighted.scrollLeft = textarea.scrollLeft;\n      });\n\n      textarea.addEventListener(\"keydown\", event => {\n        if (event.key === \"Tab\") {\n          event.preventDefault();\n\n          const start = textarea.selectionStart;\n          const end = textarea.selectionEnd;\n\n          textarea.value =\n            textarea.value.slice(0,start) +\n            \"  \" +\n            textarea.value.slice(end);\n\n          textarea.selectionStart =\n            textarea.selectionEnd = start + 2;\n\n          cell.code = textarea.value;\n          saveDocument();\n          updateHighlight();\n        }\n\n        if ((event.ctrlKey || event.metaKey) &&\n            event.key === \"Enter\") {\n          event.preventDefault();\n          executeFromCell(cell.id);\n        }\n      });\n\n      codeEditor.append(highlighted, textarea);\n\n      // O primeiro espaço do codeRow coincide com o gutter.\n      // Assim o label e o botão ficam horizontalmente alinhados\n      // com o controle de mover a célula.\n      codeRow.append(document.createElement(\"div\"), codeControls, codeEditor);\n\n      const tools = document.createElement(\"div\");\n      tools.className = \"cell-tools\";\n\n      const run = document.createElement(\"button\");\n      run.className = \"tool\";\n      run.title = \"Executar\";\n      run.textContent = \"▶\";\n\n      const remove = document.createElement(\"button\");\n      remove.className = \"tool\";\n      remove.title = \"Excluir célula\";\n      remove.textContent = \"×\";\n\n      run.onclick = () => executeFromCell(cell.id);\n\n      remove.onclick = () => {\n        if (isLastCell(cell)) return;\n\n        const i = cells.indexOf(cell);\n        cells.splice(i,1);\n\n        ensureTrailingEmptyCell();\n        saveDocument();\n        render();\n      };\n\n      tools.append(run, remove);\n\n      content.append(output, codeRow, tools);\n      article.append(gutter, content);\n      root.appendChild(article);\n\n      gutter.addEventListener(\"mousedown\", () => {\n        article.draggable = true;\n      });\n\n      article.addEventListener(\"dragstart\", event => {\n        if (last) {\n          event.preventDefault();\n          article.draggable = false;\n          return;\n        }\n\n        draggedId = cell.id;\n        updateDragAutoScroll(event.clientY);\n        article.classList.add(\"dragging\");\n\n        event.dataTransfer.effectAllowed = \"move\";\n        event.dataTransfer.setData(\"text/plain\", cell.id);\n      });\n\n      article.addEventListener(\"dragend\", () => {\n        stopDragAutoScroll();\n        article.draggable = false;\n        article.classList.remove(\"dragging\");\n\n        document.querySelectorAll(\".drag-over\")\n          .forEach(el => el.classList.remove(\"drag-over\"));\n\n        draggedId = null;\n      });\n\n      article.addEventListener(\"dragover\", event => {\n        if (!draggedId ||\n            draggedId === cell.id ||\n            last) return;\n\n        event.preventDefault();\n        event.dataTransfer.dropEffect = \"move\";\n        article.classList.add(\"drag-over\");\n      });\n\n      article.addEventListener(\"dragleave\", () => {\n        article.classList.remove(\"drag-over\");\n      });\n\n      article.addEventListener(\"drop\", event => {\n        event.preventDefault();\n        article.classList.remove(\"drag-over\");\n\n        if (!draggedId ||\n            draggedId === cell.id ||\n            last) return;\n\n        const from = cells.findIndex(c => c.id === draggedId);\n        const to = cells.findIndex(c => c.id === cell.id);\n\n        if (from \u003c 0 || to \u003c 0) return;\n\n        const [moved] = cells.splice(from,1);\n        const adjustedTo = from \u003c to ? to - 1 : to;\n\n        cells.splice(adjustedTo,0,moved);\n\n        saveDocument();\n        render();\n        focusCell(moved.id);\n      });\n\n      updateHighlight();\n    });\n\n    if (focoInput && focoInput.el.isConnected) {\n      focoInput.el.focus({ preventScroll: true });\n      if (focoInput.inicio !== null) {\n        try { focoInput.el.setSelectionRange(focoInput.inicio, focoInput.fim); } catch {}\n      }\n    }\n  }\n\n  /*\n   * ---------------------------------------------------------------\n   * Exportação / importação\n   * ---------------------------------------------------------------\n   */\n\n  function escapeScriptText(value) {\n    // Evita que uma tag de fechamento existente dentro do código encerre\n    // prematuramente a tag \u003cscript> exportada.\n    return String(value).replace(/\u003c\\x2Fscript/gi, '\u003c\\\\/script');\n  }\n\n  function escapeTemplateText(value) {\n    return String(value).replace(/\u003c\\/template/gi, '\u003c\\\\/template');\n  }\n\n  function escapeCommentText(value) {\n    return String(value).replace(/-->/g, '--\\\\>');\n  }\n\n  function getExportCells() {\n    return cells\n      .filter(cell => !isLastCell(cell) || cell.code.trim() !== \"\")\n      .map(cell => ({\n        id: cell.id,\n        code: cell.code,\n        type: cell.type,\n        hidden: !!cell.hidden\n      }));\n  }\n\n  function buildStandaloneCellsDocument(exportedCells) {\n    const blocks = exportedCells.map((cell, index) => {\n      const meta = `\u003c!-- VANILLA-NOTEBOOK-CELL\\nid: ${escapeCommentText(cell.id)}\\ntype: ${escapeCommentText(cell.type)}\\nhidden: ${cell.hidden ? \"true\" : \"false\"}\\nindex: ${index}\\n-->`;\n\n      if (cell.type === \"javascript\") {\n        return `${meta}\\n\u003cscript data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"javascript\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"p5\") {\n        return `${meta}\\n\u003cscript data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"p5\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"typescript\") {\n        return `${meta}\\n\u003cscript type=\"typescript\" data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"typescript\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"markdown\") {\n        return `${meta}\\n\u003cscript type=\"text/markdown\" data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"markdown\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeScriptText(cell.code)}\\n\u003c\\/script>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      if (cell.type === \"css\") {\n        return `${meta}\\n\u003cstyle data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"css\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeStyleText(cell.code)}\u003c\\/style>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n      }\n\n      // HTML não é executado diretamente: fica em \u003ctemplate>,\n      // permitindo ao runtime convertê-lo em output.\n      return `${meta}\\n\u003ctemplate data-notebook-cell data-cell-id=\"${escapeAttr(cell.id)}\" data-cell-type=\"html\" data-cell-hidden=\"${cell.hidden ? \"true\" : \"false\"}\">${escapeTemplateText(cell.code)}\u003c/template>\\n\u003c!-- VANILLA-NOTEBOOK-CELL-END -->`;\n    }).join(\"\\n\\n\");\n\n    return `\u003c!doctype html>\n\u003chtml lang=\"pt-BR\">\n\u003chead>\n\u003cmeta charset=\"utf-8\">\n\u003cmeta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n\u003ctitle>Notebook exportado\u003c/title>\n\u003cstyle>\n  body{margin:0;padding:40px 24px 100px;font:15px/1.5 system-ui,sans-serif;color:#242424;background:#fff}\n  #notebook{width:min(900px,100%);margin:auto}\n  .cell{margin:0 0 22px}\n  .cell-header{display:flex;gap:8px;align-items:center;color:#888;font:11px ui-monospace,monospace;margin-bottom:5px}\n  .cell-code{margin:0;padding:12px;background:#f7f7f5;border-radius:6px;white-space:pre-wrap;overflow:auto;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}\n  .cell-code.hidden{display:none}\n  .output{margin-top:7px;padding:8px 12px;border-left:2px solid #ececec;overflow:auto}\n  .output pre{white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace}\n  .error{color:#b42318;white-space:pre-wrap;font:13px/1.5 ui-monospace,monospace}\n  .p5-host{min-height:1px}\n\u003c/style>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/marked/marked.min.js\">\u003c\\/script>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/typescript@5.9.2/lib/typescript.min.js\">\u003c\\/script>\n\u003cscript src=\"https://cdn.jsdelivr.net/npm/p5@1.11.10/lib/p5.min.js\">\u003c\\/script>\n\u003cstyle>\n:root{\n  --bg:#fff;--fg:#242424;--code:#f7f7f5;\n  --muted:#888;--line:#ececec;--hover:#f3f3f3;--accent:#4b72d8;--error:#b42318\n}\nbody{background:var(--bg);color:var(--fg)}\n.cell-code{background:var(--code)}\n.cell-header{color:var(--muted)}\n.output{border-left-color:var(--line)}\n.error{color:var(--error)}\n\u003c/style>\n\u003clink id=\"highlight-theme-export\" rel=\"stylesheet\" href=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/github.min.css\">\n\u003cscript>\n(function(){\nconst CDN=\"https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.12.0/styles/\";\nconst aliases={\n  \"light\":\"github\",\"github\":\"github\",\"github dark\":\"github-dark\",\"github-dark\":\"github-dark\",\n  \"dracula\":\"dracula\",\"nord\":\"nord\",\"monokai\":\"monokai\",\"one dark\":\"atom-one-dark\",\"one-dark\":\"atom-one-dark\",\n  \"solarized dark\":\"solarized-dark\",\"solarized-dark\":\"solarized-dark\",\n  \"solarized light\":\"solarized-light\",\"solarized-light\":\"solarized-light\",\n  \"gruvbox dark\":\"base16/gruvbox-dark-medium\",\"gruvbox-dark\":\"base16/gruvbox-dark-medium\",\n  \"gruvbox light\":\"base16/gruvbox-light-medium\",\"gruvbox-light\":\"base16/gruvbox-light-medium\"\n};\nfunction norm(v){return String(v||\"\").trim().replace(/\\.css$/i,\"\").replace(/\\s+/g,\" \").toLowerCase()}\nfunction resolve(v){\n  if(!v||norm(v)===\"auto\")return matchMedia(\"(prefers-color-scheme:dark)\").matches?\"github-dark\":\"github\";\n  return aliases[norm(v)]||String(v).trim().replace(/^styles\\//i,\"\").replace(/\\.css$/i,\"\").replace(/^\\/+|\\/+$/g,\"\");\n}\nfunction rgb(v){\n  const m=String(v||\"\").match(/^rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)/);return m?{r:+m[1],g:+m[2],b:+m[3]}:null\n}\nfunction hex(v){const c=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,\"0\");return\"#\"+c(v.r)+c(v.g)+c(v.b)}\nfunction mix(a,b,p){const x=rgb(a),y=rgb(b);return x&&y?hex({r:x.r+(y.r-x.r)*p,g:x.g+(y.g-x.g)*p,b:x.b+(y.b-x.b)*p}):a}\nfunction sync(){\n  const host=document.createElement(\"div\");\n  host.style.cssText=\"position:fixed;left:-10000px;top:-10000px;opacity:0\";\n  host.innerHTML='\u003cpre class=\"hljs\">\u003ccode class=\"hljs\">\u003cspan class=\"hljs-comment\">c\u003c/span>\u003cspan class=\"hljs-keyword\">k\u003c/span>\u003cspan class=\"hljs-string\">s\u003c/span>\u003cspan class=\"hljs-deletion\">d\u003c/span>\u003c/code>\u003c/pre>';\n  document.body.appendChild(host);\n  const q=s=>host.querySelector(s);\n  const c=e=>e?getComputedStyle(e).color:null;\n  const bg=getComputedStyle(q(\"code\")).backgroundColor;\n  const fg=c(q(\"code\"))||\"rgb(36,36,36)\";\n  const b=rgb(bg)||{r:255,g:255,b:255}, f=rgb(fg)||{r:36,g:36,b:36};\n  const bhex=hex(b), fhex=hex(f);\n  const muted=c(q(\".hljs-comment\"))||fg, accent=c(q(\".hljs-keyword\"))||fg, error=c(q(\".hljs-deletion\"))||fg;\n  document.documentElement.style.setProperty(\"--bg\",bhex);\n  document.documentElement.style.setProperty(\"--fg\",fhex);\n  document.documentElement.style.setProperty(\"--code\",bhex);\n  document.documentElement.style.setProperty(\"--muted\",rgb(muted)?hex(rgb(muted)):mix(fhex,bhex,.55));\n  document.documentElement.style.setProperty(\"--line\",mix(fhex,bhex,.16));\n  document.documentElement.style.setProperty(\"--hover\",mix(fhex,bhex,.07));\n  document.documentElement.style.setProperty(\"--accent\",rgb(accent)?hex(rgb(accent)):fhex);\n  document.documentElement.style.setProperty(\"--error\",rgb(error)?hex(rgb(error)):\"#b42318\");\n  document.body.removeChild(host);\n}\nconst link=document.getElementById(\"highlight-theme-export\");\nconst theme=new URLSearchParams(location.search).get(\"temptheme\")||\"auto\";\nlink.href=CDN+resolve(theme)+\".min.css\";\nlink.addEventListener(\"load\",sync,{once:true});\ndocument.addEventListener(\"DOMContentLoaded\",sync,{once:true});\n})();\n\u003c\\/script>\n\u003c/head>\n\u003cbody>\n\u003cscript>\n// display() existe antes das células exportadas para que scripts JavaScript\n// possam ser executados normalmente pelo navegador.\nwindow.display = value => console.log(value);\nwindow.displayhtml = html => console.log(String(html ?? \"\"));\n\u003c\\/script>\n\u003cdiv id=\"notebook\">\n${blocks}\n\u003c/div>\n\u003cscript>\n(() => {\n  \"use strict\";\n\n  const root = document.querySelector(\"#notebook\");\n  const state = Object.create(null);\n  const scope = new Proxy(state, {\n    has(target, property){\n      if(property === Symbol.unscopables) return false;\n      return property in target || property in globalThis;\n    },\n    get(target, property){\n      if(property === Symbol.unscopables) return undefined;\n      return property in target ? target[property] : globalThis[property];\n    },\n    set(target, property, value){target[property] = value; return true;}\n  });\n\n  // No documento exportado, as funções de display usam o console.\n  window.display = value => console.log(value);\n  window.displayhtml = html => console.log(String(html ?? \"\"));\nwindow.displayhtml = html => console.log(String(html ?? \"\"));\n\n  function transformDeclarations(code){\n    return code.replace(/\\\\b(let|const|var)\\\\s+([A-Za-z_$][\\\\w$]*)/g, \"__state.$2\");\n  }\n\n  function extractNames(code){\n    const names = new Set();\n    const re = /\\\\b(?:let|const|var)\\\\s+([^;]+)/g;\n    let m;\n    while((m = re.exec(code))){\n      const first = m[1].split(/\\\\b(?:for|if|while|switch|catch)\\\\b/)[0];\n      first.split(\",\").forEach(part => {\n        const name = part.split(\"=\")[0].trim();\n        if(/^[A-Za-z_$][\\\\w$]*$/.test(name)) names.add(name);\n      });\n    }\n    return [...names];\n  }\n\n  const nodes = [...document.querySelectorAll(\"[data-notebook-cell]\")];\n  const cells = nodes.map((node, index) => {\n    const comment = (() => {\n      let n = node.previousSibling;\n      while(n && n.nodeType !== Node.COMMENT) n = n.previousSibling;\n      return n ? n.data : \"\";\n    })();\n    const type = (comment.match(/\\btype:\\s*([^\\n]+)/i) || [, node.dataset.cellType || \"javascript\"])[1].trim();\n    const hidden = ((comment.match(/\\bhidden:\\s*(true|false)/i) || [,\"false\"])[1] === \"true\");\n    return {node, type, hidden, index};\n  });\n\n  cells.forEach(cell => {\n    if(cell.type === \"javascript\" || cell.type === \"typescript\") {\n      const code = cell.node.textContent;\n      extractNames(cell.type === \"typescript\" && window.ts ? ts.transpileModule(code, {compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None,strict:false}}).outputText : code)\n        .forEach(name => state[name] = undefined);\n    }\n  });\n\n  function makeCellShell(cell, codeText){\n    const section = document.createElement(\"section\");\n    section.className = \"cell\";\n    const header = document.createElement(\"div\");\n    header.className = \"cell-header\";\n    header.textContent = String(cell.index + 1).padStart(2,\"0\") + \" · \" + cell.type + (cell.hidden ? \" · escondido\" : \"\");\n    const code = document.createElement(\"pre\");\n    code.className = \"cell-code\" + (cell.hidden ? \" hidden\" : \"\");\n    code.textContent = codeText;\n    const output = document.createElement(\"div\");\n    output.className = \"output\";\n    section.append(header, code, output);\n    root.appendChild(section);\n    return output;\n  }\n\n  async function runCell(cell){\n    const codeText = cell.node.textContent;\n    const output = makeCellShell(cell, codeText);\n    if(!codeText.trim()) return;\n\n    try {\n      if(cell.type === \"markdown\"){\n        output.innerHTML = marked.parse(codeText);\n        return;\n      }\n\n      if(cell.type === \"html\"){\n        output.appendChild(cell.node.content.cloneNode(true));\n        return;\n      }\n\n      if(cell.type === \"css\"){\n        const style = document.createElement(\"style\");\n        style.textContent = codeText;\n        output.appendChild(style);\n        return;\n      }\n\n      if(cell.type === \"p5\"){\n        const host = document.createElement(\"div\");\n        host.className = \"p5-host\";\n        output.appendChild(host);\n        new p5(p => {\n          const originalCreateCanvas = p.createCanvas.bind(p);\n          p.createCanvas = (...args) => {\n            const canvas = originalCreateCanvas(...args);\n            try { canvas.parent(host); } catch {}\n            return canvas;\n          };\n          const source = codeText\n            .replace(/\\\\bwindowWidth\\\\b/g, String(Math.max(1, host.clientWidth || root.clientWidth || 1)))\n            .replace(/\\\\bwindowHeight\\\\b/g, \"550\");\n          const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;\n          const runner = new AsyncFunction(\"p\", \"with (p) { \" + source + \" }\");\n          runner(p);\n        });\n        return;\n      }\n\n      let source = codeText;\n      if(cell.type === \"typescript\"){\n        source = ts.transpileModule(source, {\n          compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None,strict:false}\n        }).outputText;\n      }\n      source = transformDeclarations(source);\n      const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;\n      const runner = new AsyncFunction(\"__state\",\"display\",\"__scope\", \"with (__scope) { \" + source + \" }\");\n      await runner(state, window.display, scope);\n    } catch(error){\n      const div = document.createElement(\"div\");\n      div.className = \"error\";\n      div.textContent = error.stack || error.message || String(error);\n      output.appendChild(div);\n      console.error(error);\n    }\n  }\n\n  (async () => {\n    for(const cell of cells) await runCell(cell);\n  })();\n})();\n\u003c\\/script>\n\u003c/body>\n\u003c/html>`;\n  }\n\n  function escapeStyleText(value) {\n    return String(value).replace(/\u003c\\/style/gi, \"\u003c\\\\/style\");\n  }\n\n  function escapeAttr(value) {\n    return String(value)\n      .replace(/&/g, \"&amp;\")\n      .replace(/\"/g, \"&quot;\")\n      .replace(/\u003c/g, \"&lt;\")\n      .replace(/>/g, \"&gt;\");\n  }\n\n  function buildNotebookDocument(exportedCells) {\n    const json = JSON.stringify({\n      nextId,\n      cells: exportedCells\n    })\n      .replace(/&/g, \"\\\\u0026\")\n      .replace(/\u003c/g, \"\\\\u003c\")\n      .replace(/>/g, \"\\\\u003e\")\n      .replace(/\\u2028/g, \"\\\\u2028\")\n      .replace(/\\u2029/g, \"\\\\u2029\");\n\n    const bootstrap = `\u003cscript type=\"application/json\" id=\"notebook-bootstrap\">${json}\u003c\\/script>\\n`;\n    const html = document.documentElement.outerHTML;\n    const marker = \"\u003cscript>\\n(() => {\";\n    return html.includes(marker)\n      ? html.replace(marker, bootstrap + marker)\n      : html.replace(\"\u003c/body>\", bootstrap + \"\u003c/body>\");\n  }\n\n  function downloadText(filename, content){\n    const blob = new Blob([content], {type:\"text/html;charset=utf-8\"});\n    const url = URL.createObjectURL(blob);\n    const link = document.createElement(\"a\");\n    link.href = url;\n    link.download = filename;\n    document.body.appendChild(link);\n    link.click();\n    link.remove();\n    setTimeout(() => URL.revokeObjectURL(url), 1000);\n  }\n\n  async function saveTextFile(suggestedName, content){\n    // File System Access API: lets the user choose the filename and location.\n    // It is intentionally attempted only from a direct user gesture\n    // (Ctrl+S / Ctrl+Shift+S).\n    if(typeof window.showSaveFilePicker === \"function\"){\n      try{\n        const handle = await window.showSaveFilePicker({\n          suggestedName,\n          types: [{\n            description: \"Documento HTML\",\n            accept: {\"text/html\": [\".html\", \".htm\"]}\n          }]\n        });\n\n        const writable = await handle.createWritable();\n        await writable.write(content);\n        await writable.close();\n        return true;\n      }catch(error){\n        // Canceling the native dialog should do nothing.\n        if(error && error.name === \"AbortError\") return false;\n        console.warn(\"O seletor nativo de salvamento não pôde ser usado; usando download.\", error);\n      }\n    }\n\n    // Fallback for browsers that do not expose showSaveFilePicker().\n    // The browser's normal download mechanism is still used.\n    downloadText(suggestedName, content);\n    return true;\n  }\n\n  async function exportCells(){\n    await saveTextFile(\n      \"documento-exportado.html\",\n      buildStandaloneCellsDocument(getExportCells())\n    );\n  }\n\n  async function exportNotebook(){\n    await saveTextFile(\n      \"notebook.html\",\n      buildNotebookDocument(getExportCells())\n    );\n  }\n\n  function parseLocalNotebookDocument(html){\n    // First try the standalone cell format.\n    let imported = parseExportedDocument(html);\n    if(imported.length) return imported;\n\n    // Then try the complete notebook export, whose cell data lives in a\n    // JSON bootstrap block so arbitrary HTML/JS cannot break the document.\n    const parsed = new DOMParser().parseFromString(html, \"text/html\");\n    const bootstrap = parsed.getElementById(\"notebook-bootstrap\");\n\n    if(bootstrap){\n      try{\n        const data = JSON.parse(bootstrap.textContent || \"\");\n        if(data && Array.isArray(data.cells)){\n          return data.cells.map((savedCell, index) => ({\n            id: savedCell.id || \"cell-imported-\" + (index + 1),\n            code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n            type: savedCell.type || \"javascript\",\n            hidden: !!savedCell.hidden,\n            output: []\n          }));\n        }\n      }catch(error){\n        console.error(\"Não foi possível interpretar o notebook HTML importado:\", error);\n      }\n    }\n\n    return [];\n  }\n\n  async function loadLocalDocument(file){\n    try{\n      const html = await file.text();\n      const imported = parseLocalNotebookDocument(html);\n      if(!imported.length){\n        throw new Error(\"Nenhuma célula de notebook foi encontrada no arquivo.\");\n      }\n\n      cells.length = 0;\n      imported.forEach(cell => cells.push(cell));\n\n      nextId = Math.max(\n        1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n\n      ensureTrailingEmptyCell();\n      saveDocument();\n      render();\n\n      const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n      if(firstCodeCell) await executeFromCell(firstCodeCell.id);\n    }catch(error){\n      console.error(\"Não foi possível importar o notebook:\", error);\n      alert(\"Não foi possível importar este arquivo como notebook HTML.\");\n    }\n  }\n\n  function parseExportedDocument(html){\n    const parsed = new DOMParser().parseFromString(html, \"text/html\");\n    const result = [];\n    const nodes = [...parsed.querySelectorAll(\"[data-notebook-cell]\")];\n\n    nodes.forEach((node, index) => {\n      // O comentário de metadados pode estar separado do nó por nós de texto.\n      // Procuramos explicitamente o comentário VANILLA-NOTEBOOK-CELL mais próximo.\n      let commentNode = node.previousSibling;\n      while(commentNode && commentNode.nodeType !== 8) commentNode = commentNode.previousSibling;\n      const comment = commentNode ? commentNode.data : \"\";\n      const typeMatch = comment.match(/\\btype:\\s*([^\\r\\n]+)/i);\n      const hiddenMatch = comment.match(/\\bhidden:\\s*(true|false)/i);\n      const idMatch = comment.match(/\\bid:\\s*([^\\r\\n]+)/i);\n      const type = typeMatch ? typeMatch[1].trim() : (node.dataset.cellType || \"javascript\");\n      const hiddenFromComment = hiddenMatch ? hiddenMatch[1].toLowerCase() === \"true\" : null;\n      const hidden = hiddenFromComment !== null\n        ? hiddenFromComment\n        : String(node.dataset.cellHidden || \"\").toLowerCase() === \"true\";\n      const id = idMatch ? idMatch[1].trim() : (node.dataset.cellId || \"cell-imported-\" + (index + 1));\n      let code = node.textContent;\n      if(type === \"html\" && node instanceof HTMLTemplateElement) code = node.innerHTML;\n      result.push({id, code, type, hidden, output: []});\n    });\n\n    return result;\n  }\n\n  async function loadExternalDocument(url){\n    try {\n      const response = await fetch(url, {cache:\"no-store\"});\n      if(!response.ok) throw new Error(\"HTTP \" + response.status);\n      const html = await response.text();\n      const imported = parseExportedDocument(html);\n      if(!imported.length) throw new Error(\"Nenhuma célula exportada foi encontrada.\");\n\n      cells.length = 0;\n      imported.forEach(cell => cells.push(cell));\n      nextId = Math.max(\n        1,\n        ...cells.map(cell => {\n          const match = String(cell.id).match(/(\\d+)$/);\n          return match ? Number(match[1]) + 1 : 1;\n        })\n      );\n      ensureTrailingEmptyCell();\n      saveDocument();\n      render();\n\n      const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n      if(firstCodeCell) await executeFromCell(firstCodeCell.id);\n    } catch(error){\n      console.error(\"Não foi possível carregar o notebook pela URL:\", error);\n    }\n  }\n\n  function loadEmbeddedNotebook(){\n    let data = window.__EXPORTED_NOTEBOOK__;\n    if(!data){\n      const bootstrap = document.getElementById(\"notebook-bootstrap\");\n      if(bootstrap){\n        try { data = JSON.parse(bootstrap.textContent || \"\"); }\n        catch(error){\n          console.error(\"Não foi possível ler os dados embutidos do notebook:\", error);\n          return false;\n        }\n      }\n    }\n    if(!data || !Array.isArray(data.cells)) return false;\n\n    cells.length = 0;\n    data.cells.forEach(savedCell => cells.push({\n      id: savedCell.id || \"cell-\" + nextId++,\n      code: typeof savedCell.code === \"string\" ? savedCell.code : \"\",\n      type: savedCell.type || \"javascript\",\n      hidden: !!savedCell.hidden,\n      output: []\n    }));\n    nextId = Math.max(Number(data.nextId) || 1, ...cells.map(cell => {\n      const match = String(cell.id).match(/(\\d+)$/);\n      return match ? Number(match[1]) + 1 : 1;\n    }));\n    ensureTrailingEmptyCell();\n    return true;\n  }\n\n  const localImportInput = document.getElementById(\"local-notebook-import\");\n\n  localImportInput.addEventListener(\"change\", async event => {\n    const file = event.target.files && event.target.files[0];\n    // Reset the value so choosing the same file twice still fires change.\n    event.target.value = \"\";\n    if(file) await loadLocalDocument(file);\n  });\n\n  document.addEventListener(\"keydown\", event => {\n    if(!(event.ctrlKey || event.metaKey)) return;\n\n    const key = event.key.toLowerCase();\n\n    if(!event.shiftKey && key === \"i\"){\n      event.preventDefault();\n      localImportInput.click();\n      return;\n    }\n\n    if(event.shiftKey && key === \"s\"){\n      event.preventDefault();\n      exportNotebook();\n      return;\n    }\n\n    if(!event.shiftKey && key === \"s\"){\n      event.preventDefault();\n      exportCells();\n      return;\n    }\n\n    // Ctrl+N não é interceptado pelo notebook.\n  });\n\n  /*\n   * Primeiro desenho. A prioridade de inicialização é:\n   * 1. notebook embutido (Ctrl+Shift+S);\n   * 2. documento remoto (?load= ou ?url=);\n   * 3. localStorage.\n   */\n  const embeddedNotebook = loadEmbeddedNotebook();\n  const query = new URLSearchParams(window.location.search);\n  const externalLoadUrl = query.get(\"load\") || query.get(\"url\");\n\n  render();\n\n  if (embeddedNotebook) {\n    const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n    if (firstCodeCell) executeFromCell(firstCodeCell.id);\n  } else if (externalLoadUrl) {\n    loadExternalDocument(externalLoadUrl);\n  } else if (restoredFromStorage) {\n    const firstCodeCell = cells.find(cell => cell.code.trim() !== \"\");\n    if (firstCodeCell) executeFromCell(firstCodeCell.id);\n  }\n\n})();\n\u003c/script>\n\u003c/body>\n\u003c/html>\n";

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

    // (reexecução sem roubar o foco, Inputs e elementos vivos no output já vêm no próprio
    //  notebook original: window.__omniRerun, window.__omniActiveCell, {__live: elemento})

    // 6. script de partida: lê a configuração que o canvas deixou no próprio <iframe> e se remove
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

window.exemploviz = function () {
  code("https://omnidocs.vercel.app/livros/assets/codigosp5/processatabular.js", "P5", 787, 815, 335, -1080, "Visualização");
  datatgsdata();

  setTimeout(function () { 

    linkdata("DataT 1", "Visualização");
    setPosition("DataT 1", 398, 700, -193, -970);
    coderun("Visualização");
    
  }, 2500);
}

window.exemplodatainout = function () {
  code("https://omnidocs.vercel.app/livros/assets/codigojs/canvasdadosenvia.js", "Javascript", 604, 237, 335, -1500, "Saída de Dados");
  code("https://omnidocs.vercel.app/livros/assets/codigojs/canvasdadosrecebidos.js", "Javascript", 423, 200, 1112, -1850, "Entrada de Dados");
  center("Entrada de Dados");

  setTimeout(function () {
    linkdata("Saída de Dados", "Entrada de Dados");
  }, 2500);

  setTimeout(function () {
    samewindowcoderun("Saída de Dados");
  }, 2600);
  
  setTimeout(function () {
    samewindowcoderun("Entrada de Dados");
  }, 2700);
  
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

window.exemplosweb = function () {
  if (!exist("Exemplos HTML, CSS e SVG")) {
    newidoc(`https://omnidocs.vercel.app/glossario/web.html?filtra=aula-web&titulo=Exemplos%20desenvolvido%20em%20aula&bg=${getcssv("--accent")}&fg=${getcssv("--bg")}`, "Exemplos HTML, CSS e SVG", 1110, 990, -2100, 990);
  }

  center("Exemplos HTML, CSS e SVG");
}

window.exemplosdgen = function () {
  if (!exist("Exemplos Javascript, P5, D3 e SVG")) {
    newidoc(`https://omnidocs.vercel.app/glossario/web.html?filtra=aula-dgen&titulo=Exemplos%20desenvolvido%20em%20aula&bg=${getcssv("--accent")}&fg=${getcssv("--bg")}`, "Exemplos Javascript, P5, D3 e SVG", 1110, 990, -3390, 990);
  }

  center("Exemplos Javascript, P5, D3 e SVG");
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
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo1&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-inicio.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 1", 994, 704, 2589, 6214);
  }

  if (!exist("POO 2")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo2&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrosobjetos.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 2", 994, 704, 3674, 6214);
  }

  if (!exist("POO 3")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo3&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carroanda.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 3", 994, 704, 4753, 6214);
  }

  if (!exist("POO 4")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo4&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrodesenha.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 4", 994, 704, 5828, 6214);
  }

  if (!exist("POO 5")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo5&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrocomdados.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 5", 994, 704, 6900, 6214);
  }

  if (!exist("POO 6")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo6&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-carrosaleatorios.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 6", 994, 704, 7979, 6214);
  }

  if (!exist("POO 7")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo7&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-inicializacaoseriada.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 7", 994, 704, 9054, 6214);
  }

  if (!exist("POO 8")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo8&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-modeloecopia.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 8", 994, 704, 10132, 6214);
  }

  if (!exist("POO 9")) {
    newidoc(`https://omnicode.vercel.app/run/?buffer=cpoo9&minimal=true&noconsole=true&preview=50&lang=p5&theme=${tema}&bgcolor=${getcssv("--bg")}&gutcolor=${getcssv("--bg")}&guttext=${getcssv("--accent")}&bordercolor=${getcssv("--bg")}&pborder=${getcssv("--panel-border")}&fgcolor=${getcssv("--text")}&hgcolor=${getcssv("--muted")}&file=https://omnicode.vercel.app/examples/objetos-corrida.js&basepoe=https://docs.google.com/spreadsheets/d/10wpfmMWn3igQF4rJBYCo8OR90igO1tfKwcmrot0ult0/edit?gid=1757230275#gid=1757230275`, "POO 9", 994, 704, 11210, 6214);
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


window.dataset = function (url, ltitulo) {

  let u = "https://docs.google.com/spreadsheets/d/1FbY8hPtM8IxEJ26ybMZHpMrHdk-LEm1yuYPiFVwF94U/edit?gid=0#gid=0";
  if (typeof url != 'undefined' && url != null && url != '') {
    u = url;
  }
  

  gsdata(u, function (dados) {

    datatwindex++;
    rundoc("DataT " + datatwindex, "opensqlexplorer", { "dadosarr": dados, "indice": datatwindex });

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

window.datatqueryexec = function (dados, ltitulo) {
  
    datatwindex++;
    rundoc("DataT " + datatwindex, "opensqlexplorer", { "dadosarr": dados, "indice": datatwindex });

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

        let getvariab = null;
        if (instruc.match(/^\s*[a-zA-Z_$][\w$]*\s*\(\s*([a-zA-Z_$][\w$]*)\s*(?:,|\))/i) != null) {
          getvariab = instruc.match(/^\s*[a-zA-Z_$][\w$]*\s*\(\s*([a-zA-Z_$][\w$]*)\s*(?:,|\))/i)[1];
        }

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

window.datattable = function (ltitulo) {
  
    datatwindex++;
    rundoc("DataT " + datatwindex, "opendatttable", { "indice": datatwindex });

    center("DataT " + datatwindex);

    if (typeof ltitulo != 'undefined' && ltitulo != null && ltitulo != '') {
      connect("DataT " + datatwindex, ltitulo);
    }
  
}

window.opendatttable = function (id, param) {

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

  document.getElementById(id).innerHTML = code;
  document.getElementById(id).style.backgroundColor = "var(--bg, #FFFFFF)";

   let entrada = datain(id, {
        data: function(dados, origem){   // chamada a cada dado novo, de qualquer origem
            // console.log(dados + " / veio de: " + origem.title);
            // document.getElementById("recebe").innerHTML = dados;
       
            outputdataexplorer.send(dados);
            document.getElementById("datat_" + param.indice).innerHTML = showtable(dados, { color: "var(--text)", backgroundColor: "var(--bg)" });
       
            document.getElementById("datatcmd_" + param.indice).addEventListener('keydown', (event) => {

                  let instruc = document.getElementById("datatcmd_" + param.indice).value;
              
                  let getvariab = null;
              
                  if (instruc.match(/^\s*[a-zA-Z_$][\w$]*\s*\(\s*([a-zA-Z_$][\w$]*)\s*(?:,|\))/i) != null) {
                    getvariab = instruc.match(/^\s*[a-zA-Z_$][\w$]*\s*\(\s*([a-zA-Z_$][\w$]*)\s*(?:,|\))/i)[1];
                        
                  }

                  if (typeof getvariab != 'undefined' && getvariab != null && getvariab != '') {
                    document.getElementById("datatvar_" + param.indice).innerHTML = getvariab + " =";
                  } else {
                    document.getElementById("datatvar_" + param.indice).innerHTML = "";
                  }
                  
                  if (event.key === 'Enter') {

                      let cm = instruc.replace(/(^\s*[a-zA-Z_$][\w$]*\s*)\((\s*([a-zA-Z_$][\w$]*)\s*)(?:,|\))/i,"$1(dados,");

                      let dataresult = eval(cm);

                      datatexec(dataresult, "DataT " + param.indice);
          
                  }
            });
       

        }
    });

}

window.sqlshowtable = function (ltitulo) {
  
    datatwindex++;
    rundoc("DataT " + datatwindex, "openshowtable", { "indice": datatwindex });

    center("DataT " + datatwindex);

    if (typeof ltitulo != 'undefined' && ltitulo != null && ltitulo != '') {
      connect("DataT " + datatwindex, ltitulo);
    }
  
}


window.opensqlexplorer = function (id, param) {

  let outputdataexplorer = dataout(id);

  let code = `
  
    <style>

          .vizshowtable {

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
            height: calc(100% - 40px);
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

    <div id="datat_${param.indice}" class="vizshowtable"></div>

    <input placeholder="SQL Query" id="datatcmd_${param.indice}" type='text' style='outline: none; border 0; height: 40px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />

  `;

      outputdataexplorer.send(param.dadosarr);
      document.getElementById(id).innerHTML = code;
      document.getElementById(id).style.backgroundColor = "var(--bg, #FFFFFF)";
      document.getElementById("datat_" + param.indice).innerHTML = showtable(param.dadosarr, { color: "var(--text)", backgroundColor: "var(--bg)" });
                              
  
  document.getElementById("datatcmd_" + param.indice).addEventListener('keydown', (event) => {
        
        let instruc = document.getElementById("datatcmd_" + param.indice).value.replaceAll("\"","'");

        if (event.key === 'Enter') {

          let dataresult = eval(`sqlquery(param.dadosarr, \"${instruc}\")`);

          datatqueryexec(dataresult, "DataT " + param.indice);
          
        }
      });

}

window.openshowtable = function (id, param) {

  let outputdataexplorer = dataout(id);

  let code = `
  
    <style>

          .vizshotable {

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
            height: calc(100% - 40px);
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

    <div id="datat_${param.indice}" class="vizshowtable"></div>

    <input placeholder="SQL Query" id="datatcmd_${param.indice}" type='text' style='outline: none; border 0; height: 40px; line-height: 25px; font-size: 16px; width: calc(100%); padding-left: 15px; padding-right: 15px; background-color: var(--grid-dot, #c7c7d1); color: var(--text,  #1c1c22); font-family: monospace; border: 0;' />

  `;

  document.getElementById(id).innerHTML = code;
  document.getElementById(id).style.backgroundColor = "var(--bg, #FFFFFF)";

   let entrada = datain(id, {
        data: function(dados, origem){   // chamada a cada dado novo, de qualquer origem
            // console.log(dados + " / veio de: " + origem.title);
            // document.getElementById("recebe").innerHTML = dados;
       
            outputdataexplorer.send(dados);
            document.getElementById("datat_" + param.indice).innerHTML = showtable(dados, { color: "var(--text)", backgroundColor: "var(--bg)" });
       
            document.getElementById("datatcmd_" + param.indice).addEventListener('keydown', (event) => {

                  let instruc = document.getElementById("datatcmd_" + param.indice).value.replaceAll("\"","'");

                  if (event.key === 'Enter') {

                      let dataresult = eval(`sqlquery(dados, \"${instruc}\")`);

                      datatqueryexec(dataresult, "DataT " + param.indice);
          
                  }
            });
       

        }
    });

}



window.refp5js = function () {
    if (!exist("Referência P5")) {
        newidoc("https://p5js.org/reference/", "Referência P5", 1530, 960);
    }

    center("Referência P5");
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


//
// -- CODE EDITOR (v2) -------------------------------------------------------------------
//
// Editor de código para o Canvas Infinito, sem dependências (substitui o Ace).
// O texto é digitado num <textarea> nativo (por isso o clique cai no lugar certo em
// qualquer zoom) e a coloração de sintaxe é desenhada num <pre> logo atrás dele.
//
// Uso:  code()                      -> editor vazio (HTML)
//       code(url, lingua)           -> carrega o arquivo da url
//       code("<h1>oi</h1>", "html") -> se o 1º argumento for código (começa com "<" ou
//                                      tem quebra de linha), ele entra direto no editor
//       code(u, t, w, h, x, y)      -> tamanho/posição como em run()
//       code(u, t, w, h, x, y, titulo) -> título próprio para a janela (sem ele: Code 1, Code 2...)
//       coderun(titulo)             -> executa o editor com esse título numa janela nova
//       samewindowcoderun(titulo)   -> executa na última janela de execução desse editor
//       recovercode("Run 3")         -> abre um editor com o código original dessa execução
//                                      (o mesmo que o ícone </> na aba da janela de execução)
//
// Linguagens: "html", "javascript" (js), "typescript" (ts), "P5", "canvas".
//
// Dentro do código executado:
//   $_DATA            último dado recebido pela entrada (datain) do editor
//   $_ONDATA(d)       se você definir essa função, ela é chamada a cada dado novo, sem reexecutar
//   $_DATAOUT         atribuir um valor envia esse valor pela saída (dataout) do editor
//                     (com var/sem declaração: a cada atribuição; com let/const: ao carregar e
//                     sempre que a variável passar a apontar para outro valor)
//   $_SEND(v)         envia v na hora pela saída do editor
//
// Atalhos no editor: Ctrl+Enter = Run (nova janela) · Ctrl+Shift+Enter = Run na mesma janela
//                    Ctrl+S = Save · Ctrl+/ = comentar linhas · Tab / Shift+Tab = indentar
//
// Configuráveis:     window.codelivedelay = 1500   (ms de pausa na digitação antes do Live rodar)
//                    window.CODE_LIBS.p5 / .typescript  (urls das bibliotecas)
//
(function () {
  'use strict';

  var CE = window.__ce = window.__ce || { eds: {}, runs: {}, edSeq: 0, runSeq: 0 };

  window.CODE_LIBS = window.CODE_LIBS || {};
  if (!window.CODE_LIBS.p5) window.CODE_LIBS.p5 = 'https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.0.0/p5.js';
  if (!window.CODE_LIBS.typescript) window.CODE_LIBS.typescript = 'https://cdn.jsdelivr.net/npm/typescript@5.3.3/lib/typescript.js';
  if (typeof window.codelivedelay !== 'number') window.codelivedelay = 1500;

  var LANGS = [
    { k: 'html', label: 'HTML', ext: 'html' },
    { k: 'javascript', label: 'JS', ext: 'js' },
    { k: 'typescript', label: 'TS', ext: 'ts' },
    { k: 'P5', label: 'P5', ext: 'js' },
    { k: 'canvas', label: 'Canvas', ext: 'js' }
  ];
  function normLang(t) {
    var s = String(t || '').trim().toLowerCase();
    if (s === 'js' || s === 'javascript') return 'javascript';
    if (s === 'ts' || s === 'typescript') return 'typescript';
    if (s === 'p5' || s === 'p5js' || s === 'p5.js') return 'P5';
    if (s === 'canvas') return 'canvas';
    return 'html';
  }
  function langFromFilename(name) {
    var ext = (String(name).split('.').pop() || '').toLowerCase();
    if (ext === 'ts') return 'typescript';
    if (ext === 'js' || ext === 'mjs') return 'javascript';
    if (ext === 'html' || ext === 'htm') return 'html';
    return null;
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function span(c, t) { return '<span class="t-' + c + '">' + esc(t) + '</span>'; }
  function set(words) { var o = Object.create(null); words.split(/\s+/).forEach(function (w) { if (w) o[w] = 1; }); return o; }
  function hhmmss() { var d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return (n < 10 ? '0' : '') + n; }).join(':'); }

  // ---------------------------------------------------------------- estilos
  function injectCSS() {
    if (document.getElementById('ce-style')) return;
    var s = document.createElement('style');
    s.id = 'ce-style';
    s.textContent = [
      '.ce-root{--ce-font:"Fira Code","JetBrains Mono","SF Mono",Menlo,Consolas,"Liberation Mono",monospace;position:absolute;inset:0;display:flex;flex-direction:column;background:var(--win-bg);color:var(--text);}',
      '.ce-main{position:relative;flex:1;display:flex;min-height:0;overflow:hidden;}',
      '.ce-gutter{flex:0 0 auto;position:relative;overflow:hidden;background:var(--win-header);color:var(--muted);border-right:1px solid var(--win-border);user-select:none;-webkit-user-select:none;}',
      '.ce-gutter-in{padding:10px 8px 60px 10px;text-align:right;font:13px/20px var(--ce-font);will-change:transform;}',
      '.ce-gutter-in div{height:20px;}',
      '.ce-gutter-in div.ce-errline{color:#fff;background:#e5484d;border-radius:3px;padding:0 3px;margin-right:-3px;}',
      '.ce-area{position:relative;flex:1;min-width:0;}',
      '.ce-hl,.ce-ta{position:absolute;inset:0;margin:0;border:0;box-sizing:border-box;padding:10px 12px;font-family:var(--ce-font);font-size:14px;line-height:20px;tab-size:2;-moz-tab-size:2;white-space:pre;overflow-wrap:normal;word-break:normal;letter-spacing:0;font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0;text-rendering:auto;}',
      '.ce-hl{overflow:hidden;pointer-events:none;color:var(--text);padding-right:60px;padding-bottom:60px;}',
      '.ce-ta{overflow:auto;resize:none;outline:none;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:var(--text);}',
      '.ce-ta::selection{background:color-mix(in srgb,var(--accent) 32%,transparent);color:transparent;-webkit-text-fill-color:transparent;}',
      '.ce-bar{flex:0 0 auto;display:flex;align-items:center;gap:2px;height:30px;padding:0 6px;background:var(--win-header);border-top:1px solid var(--win-border);font:12.5px/1 system-ui,-apple-system,"Segoe UI",sans-serif;overflow-x:auto;overflow-y:hidden;white-space:nowrap;scrollbar-width:none;}',
      '.ce-bar::-webkit-scrollbar{display:none;}',
      '.ce-bar button{font:inherit;color:var(--text);background:transparent;border:0;border-radius:4px;padding:4px 8px;cursor:pointer;}',
      '.ce-bar button:hover{background:var(--panel-border);}',
      '.ce-bar button.on{background:var(--accent);color:var(--accent-text);}',
      '.ce-bar .ce-sep{flex:0 0 1px;height:16px;background:var(--win-border);margin:0 4px;}',
      '.ce-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px;vertical-align:1px;background:var(--muted);opacity:.5;}',
      '.ce-bar button.on .ce-dot{background:var(--accent-text);opacity:1;}',
      '.ce-bar button.pending .ce-dot{animation:ce-pulse .5s ease-in-out infinite alternate;}',
      '@keyframes ce-pulse{from{opacity:1}to{opacity:.15}}',
      '.ce-status{margin-left:auto;padding-left:12px;color:var(--muted);}',
      '.ce-status.ok{color:var(--accent);} .ce-status.err{color:#e5484d;}',
      /* realce: tema escuro */
      '.ce-dark .t-kw{color:#c792ea}.ce-dark .t-str{color:#c3e88d}.ce-dark .t-num{color:#f78c6c}.ce-dark .t-com{color:#7a80a3;font-style:italic}',
      '.ce-dark .t-fn{color:#82aaff}.ce-dark .t-lit{color:#ff9cac}.ce-dark .t-bi{color:#ffcb6b}.ce-dark .t-type{color:#ffcb6b}',
      '.ce-dark .t-tag{color:#f07178}.ce-dark .t-attr{color:#c792ea}.ce-dark .t-val{color:#c3e88d}.ce-dark .t-punc{color:#89ddff}',
      '.ce-dark .t-prop{color:#82aaff}.ce-dark .t-sel{color:#f07178}.ce-dark .t-at{color:#c792ea}',
      /* realce: tema claro */
      '.ce-light .t-kw{color:#8250df}.ce-light .t-str{color:#0a7f3f}.ce-light .t-num{color:#b35900}.ce-light .t-com{color:#8a8f98;font-style:italic}',
      '.ce-light .t-fn{color:#1f5fbf}.ce-light .t-lit{color:#c4314b}.ce-light .t-bi{color:#9a6700}.ce-light .t-type{color:#9a6700}',
      '.ce-light .t-tag{color:#b31d28}.ce-light .t-attr{color:#6f42c1}.ce-light .t-val{color:#0a7f3f}.ce-light .t-punc{color:#57606a}',
      '.ce-light .t-prop{color:#005cc5}.ce-light .t-sel{color:#b31d28}.ce-light .t-at{color:#8250df}',
      '.t-dt{color:var(--accent);font-weight:700}',
      /* console */
      '.ce-con-wrap{position:absolute;inset:0;background:var(--win-bg);}',
      '.ce-con{position:absolute;inset:0;overflow:auto;padding:6px 10px 10px;box-sizing:border-box;font:12.5px/1.45 "Fira Code","JetBrains Mono",Menlo,Consolas,monospace;color:var(--text);user-select:text;}',
      '.ce-con div{white-space:pre-wrap;word-break:break-word;padding:2px 0;border-bottom:1px solid color-mix(in srgb,var(--win-border) 45%,transparent);}',
      '.ce-con .ce-l-warn{color:#c08a00;}',
      '.ce-con .ce-l-error{color:#e5484d;}',
      '.ce-con .ce-l-info{color:var(--accent);}',
      '.ce-con .ce-l-sys{color:var(--muted);font-style:italic;border-bottom:none;padding-top:6px;}',
      '.ce-con-clear{position:absolute;top:4px;right:12px;z-index:1;font:11px system-ui,sans-serif;color:var(--muted);background:var(--win-header);border:1px solid var(--win-border);border-radius:4px;padding:2px 7px;cursor:pointer;opacity:.75;}',
      '.ce-con-clear:hover{opacity:1;color:var(--text);}',
      '.ce-run-body iframe{display:block;border:0;padding:0;margin:0;width:100%;height:100%;background:#fff;}',
      '.doc-tab .ce-reload{font-size:14px;line-height:1;}',
      '.doc-tab .ce-recover{display:flex;align-items:center;justify-content:center;}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------- realce de sintaxe
  var JS_KW = set('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return static super switch throw try typeof var void while with yield async await');
  var TS_KW = set('interface type enum implements declare namespace abstract private public protected readonly keyof infer is module never unknown any string number boolean object symbol bigint satisfies as');
  var JS_LIT = set('true false null undefined NaN Infinity this');
  var JS_BI = set('console window document Math JSON Array Object String Number Boolean Promise Date RegExp Map Set WeakMap WeakSet Symbol Error TypeError parseInt parseFloat isNaN setTimeout setInterval clearTimeout clearInterval requestAnimationFrame cancelAnimationFrame fetch alert localStorage sessionStorage navigator location globalThis structuredClone performance Intl URL Blob');
  var P5_BI = set('setup draw preload createCanvas resizeCanvas background clear fill noFill stroke noStroke strokeWeight ellipse circle rect square line point triangle quad arc bezier curve beginShape endShape vertex curveVertex bezierVertex text textSize textAlign textFont textWidth translate rotate scale push pop random randomSeed noise noiseSeed map lerp lerpColor constrain dist sin cos tan atan atan2 radians degrees frameRate frameCount deltaTime millis width height mouseX mouseY pmouseX pmouseY mouseIsPressed mouseButton keyIsPressed keyIsDown key keyCode windowWidth windowHeight color colorMode red green blue alpha hue saturation brightness loop noLoop redraw image loadImage loadFont loadJSON loadStrings createVector createGraphics PI TWO_PI HALF_PI QUARTER_PI TAU floor ceil round abs min max sqrt sq pow exp log mousePressed mouseReleased mouseClicked mouseDragged mouseMoved mouseWheel keyPressed keyReleased keyTyped windowResized smooth noSmooth angleMode rectMode ellipseMode imageMode RGB HSB HSL DEGREES RADIANS CENTER CORNER CORNERS CLOSE LEFT RIGHT TOP BOTTOM blendMode tint noTint saveCanvas pixelDensity loadPixels updatePixels pixels get createSlider createButton createP createDiv select selectAll shuffle');
  var DT = set('$_DATA $_DATAOUT $_SEND $_ONDATA');

  var JS_RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)|(0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?)|([A-Za-z_$À-￿][\w$À-￿]*)/g;

  function hlJS(src, lang) {
    var out = '', last = 0, m, isTS = lang === 'typescript', isP5 = lang === 'P5';
    JS_RE.lastIndex = 0;
    while ((m = JS_RE.exec(src))) {
      out += esc(src.slice(last, m.index));
      var t = m[0], c = '';
      if (m[1]) c = 'com';
      else if (m[2]) c = 'str';
      else if (m[3]) c = 'num';
      else {
        var j = JS_RE.lastIndex; while (src.charCodeAt(j) === 32) j++;
        var k = m.index - 1; while (k >= 0 && src.charCodeAt(k) === 32) k--;
        var afterDot = src.charAt(k) === '.' && src.charAt(k - 1) !== '.';
        if (DT[t]) c = 'dt';
        else if (afterDot) c = src.charAt(j) === '(' ? 'fn' : 'prop';
        else if (JS_KW[t] || (isTS && TS_KW[t])) c = 'kw';
        else if (JS_LIT[t]) c = 'lit';
        else if (isP5 && P5_BI[t]) c = 'bi';
        else if (JS_BI[t]) c = 'bi';
        else if (src.charAt(j) === '(') c = 'fn';
        else if (/^[A-Z]/.test(t)) c = 'type';
      }
      out += c ? span(c, t) : esc(t);
      last = JS_RE.lastIndex;
    }
    return out + esc(src.slice(last));
  }

  var CSS_RE = /(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|(@[\w-]+)|(#[\da-fA-F]{3,8}\b)|(-?(?:\d+\.?\d*|\.\d+)(?:[a-zA-Z%]+)?)|([{}])|(!important)|([\w-]+)(?=\s*:)/g;
  function hlCSS(src) {
    var out = '', last = 0, m, depth = 0;
    function gap(s) { out += (depth === 0 && /\S/.test(s)) ? span('sel', s) : esc(s); }
    CSS_RE.lastIndex = 0;
    while ((m = CSS_RE.exec(src))) {
      gap(src.slice(last, m.index));
      var t = m[0];
      if (m[1]) out += span('com', t);
      else if (m[2]) out += span('str', t);
      else if (m[3]) out += span('at', t);
      else if (m[4]) out += span(depth > 0 ? 'num' : 'sel', t);
      else if (m[5]) out += depth > 0 ? span('num', t) : span('sel', t);
      else if (m[6]) { if (t === '{') depth++; else depth = Math.max(0, depth - 1); out += span('punc', t); }
      else if (m[7]) out += span('kw', t);
      else out += span(depth > 0 ? 'prop' : 'sel', t);
      last = CSS_RE.lastIndex;
    }
    gap(src.slice(last));
    return out;
  }

  var HTML_NEXT = /<!--|<!doctype|<\/?[A-Za-z]|&#?\w+;/gi;
  function hlHTML(src) {
    var out = '', i = 0, n = src.length, lower = src.toLowerCase(), m;
    while (i < n) {
      HTML_NEXT.lastIndex = i;
      m = HTML_NEXT.exec(src);
      if (!m) { out += esc(src.slice(i)); break; }
      out += esc(src.slice(i, m.index));
      var p = m.index, t = m[0];
      if (t === '<!--') {
        var e = src.indexOf('-->', p + 4); e = e < 0 ? n : e + 3;
        out += span('com', src.slice(p, e)); i = e; continue;
      }
      if (t.charAt(0) === '&') { out += span('num', t); i = p + t.length; continue; }
      if (t.toLowerCase() === '<!doctype') {
        var e2 = src.indexOf('>', p); e2 = e2 < 0 ? n : e2 + 1;
        out += span('com', src.slice(p, e2)); i = e2; continue;
      }
      // tag
      var isClose = src.charAt(p + 1) === '/';
      var nm = /^<\/?([A-Za-z][\w:-]*)/.exec(src.slice(p, p + 80));
      var name = nm[1].toLowerCase();
      out += span('punc', isClose ? '</' : '<') + span('tag', nm[1]);
      var j = p + nm[0].length, closed = false, attrs = '';
      while (j < n) {
        var c = src.charAt(j);
        if (c === '>') { out += span('punc', '>'); j++; closed = true; break; }
        if (c === '/' && src.charAt(j + 1) === '>') { out += span('punc', '/>'); j += 2; closed = true; break; }
        if (c === '<') break;
        if (/\s/.test(c)) { var k = j; while (k < n && /\s/.test(src.charAt(k))) k++; out += esc(src.slice(j, k)); j = k; continue; }
        var k2 = j; while (k2 < n && !/[\s=>\/<]/.test(src.charAt(k2))) k2++;
        if (k2 === j) { out += esc(c); j++; continue; }
        attrs += ' ' + src.slice(j, k2).toLowerCase();
        out += span('attr', src.slice(j, k2)); j = k2;
        var eq = /^\s*=\s*/.exec(src.slice(j, j + 40));
        if (eq) {
          out += esc(eq[0]); j += eq[0].length;
          var q = src.charAt(j), ve;
          if (q === '"' || q === "'") { ve = src.indexOf(q, j + 1); ve = ve < 0 ? n : ve + 1; }
          else { ve = j; while (ve < n && !/[\s>]/.test(src.charAt(ve))) ve++; }
          var val = src.slice(j, ve);
          attrs += '=' + val.toLowerCase();
          out += span('val', val); j = ve;
        }
      }
      i = j;
      if (closed && !isClose && (name === 'script' || name === 'style')) {
        var endTag = lower.indexOf('</' + name, i);
        var stop = endTag < 0 ? n : endTag;
        var inner = src.slice(i, stop);
        var tm = /\btype=["']?([^"'\s]+)/.exec(attrs), ty = tm ? tm[1] : '';
        if (name === 'style') out += hlCSS(inner);
        else if (/typescript|\/ts$/.test(ty)) out += hlJS(inner, 'typescript');
        else if (!ty || /javascript|ecmascript|module|babel|jsx/.test(ty)) out += hlJS(inner, 'javascript');
        else out += esc(inner);
        i = stop;
      }
    }
    return out;
  }

  function highlight(src, lang) {
    if (lang === 'html') return hlHTML(src);
    return hlJS(src, lang);
  }

  // ---------------------------------------------------------------- edição de texto
  function insertText(ta, text) {
    ta.focus();
    var ok = false;
    try { ok = text === '' ? document.execCommand('delete', false) : document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok) {
      ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  // limites das linhas inteiras que a seleção toca
  function lineBlock(ta) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    var le = (e > s && v.charAt(e - 1) === '\n') ? e - 1 : e;
    le = v.indexOf('\n', le); if (le < 0) le = v.length;
    return { v: v, s: s, e: e, ls: ls, le: le, text: v.slice(ls, le) };
  }
  function replaceBlock(ta, b, newText, firstDelta) {
    ta.setSelectionRange(b.ls, b.le);
    insertText(ta, newText);
    var ns = Math.max(b.ls, b.s + firstDelta);
    var ne = b.e + (newText.length - b.text.length);
    if (b.s === b.e) ne = ns;
    ta.setSelectionRange(ns, Math.max(ns, ne));
  }
  function indent(ta, out) {
    if (!out && ta.selectionStart === ta.selectionEnd) { insertText(ta, '  '); return; }
    var b = lineBlock(ta), lines = b.text.split('\n');
    var nl = lines.map(function (l) { return out ? l.replace(/^( {1,2}|\t)/, '') : (b.s === b.e || l.length ? '  ' + l : l); });
    replaceBlock(ta, b, nl.join('\n'), nl[0].length - lines[0].length);
  }
  function toggleComment(ta, lang) {
    var b = lineBlock(ta), lines = b.text.split('\n'), nl;
    var filled = lines.filter(function (l) { return /\S/.test(l); });
    if (!filled.length) return;
    if (lang === 'html') {
      var allC = filled.every(function (l) { return /^\s*<!--[\s\S]*-->\s*$/.test(l); });
      nl = lines.map(function (l) {
        if (!/\S/.test(l)) return l;
        return allC ? l.replace(/<!--\s?/, '').replace(/\s?-->(\s*)$/, '$1') : l.replace(/^(\s*)([\s\S]*)$/, '$1<!-- $2 -->');
      });
    } else {
      var allJ = filled.every(function (l) { return /^\s*\/\//.test(l); });
      var minInd = Math.min.apply(null, filled.map(function (l) { return l.match(/^\s*/)[0].length; }));
      nl = lines.map(function (l) {
        if (!/\S/.test(l)) return l;
        return allJ ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.slice(0, minInd) + '// ' + l.slice(minInd);
      });
    }
    var txt = nl.join('\n');
    ta.setSelectionRange(b.ls, b.le);
    insertText(ta, txt);
    ta.setSelectionRange(b.ls, b.ls + txt.length);
  }
  var VOID_TAGS = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  function newline(ta, lang) {
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var ls = v.lastIndexOf('\n', s - 1) + 1;
    var before = v.slice(ls, s);
    var ind = before.match(/^[ \t]*/)[0];
    var trimmed = before.replace(/\s+$/, '');
    var prev = trimmed.slice(-1), next = v.charAt(e);
    var pairs = { '{': '}', '[': ']', '(': ')' };
    var opens = !!pairs[prev];
    var closesNext = opens && next === pairs[prev];
    if (!opens && lang === 'html') {
      var mt = /<([A-Za-z][\w:-]*)(?:\s[^<>]*)?>$/.exec(trimmed);
      if (mt && !VOID_TAGS.test(mt[1]) && !/\/>$/.test(trimmed)) { opens = true; closesNext = v.slice(e, e + 2) === '</'; }
    }
    if (opens && closesNext) {
      insertText(ta, '\n' + ind + '  \n' + ind);
      var pos = s + 1 + ind.length + 2;
      ta.setSelectionRange(pos, pos);
    } else if (opens) insertText(ta, '\n' + ind + '  ');
    else insertText(ta, '\n' + ind);
  }

  // ---------------------------------------------------------------- janela do editor
  function isDarkColor(css) {
    var m = String(css).match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/);
    if (!m) return false;
    return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) < 128;
  }

  window.codeeditor = function (id, p) {
    injectCSS();
    p = p || {};
    var el = document.getElementById(id);
    if (!el) return;
    el.style.position = 'relative';
    el.style.overflow = 'hidden';
    var win = el.closest('.win');
    var st = {
      id: id, title: p.titulo || (win && win.dataset.name) || 'Code', lang: normLang(p.lingua),
      runs: [], lastRun: null, live: false, timer: null, data: undefined, hasData: false,
      errLine: 0, lineCount: -1, raf: 0, statusTimer: null
    };
    CE.eds[id] = st;

    var langBtns = LANGS.map(function (L) {
      return '<button data-lang="' + L.k + '" title="Linguagem: ' + L.k + '">' + L.label + '</button>';
    }).join('');
    el.innerHTML =
      '<div class="ce-root">' +
        '<div class="ce-main">' +
          '<div class="ce-gutter"><div class="ce-gutter-in"></div></div>' +
          '<div class="ce-area">' +
            '<pre class="ce-hl" aria-hidden="true"></pre>' +
            '<textarea class="ce-ta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" wrap="off"></textarea>' +
          '</div>' +
        '</div>' +
        '<div class="ce-bar">' +
          '<button data-act="run" title="Executa numa janela nova (Ctrl+Enter)">▶ Run</button>' +
          '<button data-act="same" title="Executa de novo na última janela de execução deste editor (Ctrl+Shift+Enter)">▶ Same Window</button>' +
          '<button data-act="live" title="Reexecuta na mesma janela quando você para de digitar"><span class="ce-dot"></span>Live</button>' +
          '<span class="ce-sep"></span>' +
          '<button data-act="load" title="Abrir arquivo do computador">Load</button>' +
          '<button data-act="save" title="Salvar como arquivo (Ctrl+S)">Save</button>' +
          '<span class="ce-sep"></span>' + langBtns +
          '<span class="ce-status"></span>' +
        '</div>' +
      '</div>';

    var root = el.querySelector('.ce-root');
    var ta = st.ta = el.querySelector('.ce-ta');
    var hl = st.hl = el.querySelector('.ce-hl');
    var gutIn = st.gutIn = el.querySelector('.ce-gutter-in');
    st.root = root;
    st.statusEl = el.querySelector('.ce-status');
    st.liveBtn = el.querySelector('[data-act="live"]');

    function render() {
      st.raf = 0;
      var dark = isDarkColor(getComputedStyle(root).backgroundColor);
      root.classList.toggle('ce-dark', dark);
      root.classList.toggle('ce-light', !dark);
      hl.innerHTML = highlight(ta.value, st.lang) + '\n';
      renderGutter(st);
      syncScroll();
    }
    st.render = function () { if (!st.raf) st.raf = requestAnimationFrame(render); };
    function syncScroll() {
      hl.scrollTop = ta.scrollTop;
      hl.scrollLeft = ta.scrollLeft;
      gutIn.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
    }

    ta.addEventListener('input', function () {
      st.errLine = 0;
      st.render();
      if (st.live) scheduleLive(st);
    });
    ta.addEventListener('scroll', syncScroll);
    ta.addEventListener('focus', st.render);
    ['keyup', 'click', 'select'].forEach(function (ev) { ta.addEventListener(ev, function () { showCursor(st); }); });
    ta.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey, k = e.key;
      if (mod && k === 'Enter') { e.preventDefault(); execute(st, e.shiftKey); return; }
      if (mod && !e.shiftKey && !e.altKey && (k === 's' || k === 'S')) { e.preventDefault(); saveFile(st); return; }
      if (mod && (k === '/' || e.code === 'Slash')) { e.preventDefault(); toggleComment(ta, st.lang); return; }
      if (k === 'Tab' && !mod && !e.altKey) { e.preventDefault(); indent(ta, e.shiftKey); return; }
      if (k === 'Enter' && !mod && !e.altKey && !e.shiftKey && !e.isComposing) { e.preventDefault(); newline(ta, st.lang); return; }
    });

    el.querySelector('.ce-bar').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.lang) { setLang(st, b.dataset.lang); ta.focus(); return; }
      var a = b.dataset.act;
      if (a === 'run') execute(st, false);
      else if (a === 'same') execute(st, true);
      else if (a === 'live') toggleLive(st);
      else if (a === 'load') openFile(st);
      else if (a === 'save') saveFile(st);
    });

    // entrada e saída de dados do próprio editor
    if (typeof window.datain === 'function') {
      st.inApi = window.datain(id, {
        data: function (d, origem) {
          st.data = d; st.hasData = true;
          status(st, '↘ dado recebido' + (origem && origem.title ? ' de ' + origem.title : ''), 'ok');
          pushData(st);
        }
      });
    }
    if (typeof window.dataout === 'function') st.outApi = window.dataout(id, '$_DATAOUT');

    setLang(st, st.lang, true);
    if (typeof p.texto === 'string') setValue(st, p.texto);
    else if (p.loadcode) {
      status(st, 'carregando ' + p.loadcode + '…');
      fetch(p.loadcode).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (txt) {
        setValue(st, txt);
        status(st, '✓ carregado', 'ok');
      }).catch(function (err) { status(st, '✗ não consegui carregar: ' + err.message, 'err'); });
    }
    render();
    showCursor(st);
  };

  function renderGutter(st) {
    var n = st.ta.value.split('\n').length;
    if (n === st.lineCount && st.errLine === st.shownErr) return;
    st.lineCount = n; st.shownErr = st.errLine;
    var h = '';
    for (var i = 1; i <= n; i++) h += i === st.errLine ? '<div class="ce-errline">' + i + '</div>' : '<div>' + i + '</div>';
    st.gutIn.innerHTML = h;
  }
  function setValue(st, txt) {
    st.ta.value = txt;
    st.errLine = 0;
    st.render();
    if (st.live) scheduleLive(st);
  }
  function setLang(st, lang, silent) {
    st.lang = normLang(lang);
    [].forEach.call(st.root.querySelectorAll('[data-lang]'), function (b) { b.classList.toggle('on', b.dataset.lang === st.lang); });
    if (st.lang === 'canvas' && st.live) toggleLive(st);
    st.render();
    if (!silent) status(st, 'linguagem: ' + st.lang);
  }
  function status(st, msg, kind) {
    clearTimeout(st.statusTimer);
    st.statusEl.textContent = msg;
    st.statusEl.className = 'ce-status' + (kind ? ' ' + kind : '');
    st.statusTimer = setTimeout(function () { showCursor(st, true); }, kind === 'err' ? 8000 : 3500);
  }
  function showCursor(st, force) {
    if (!force && st.statusEl.className !== 'ce-status') return;
    clearTimeout(st.statusTimer);
    var v = st.ta.value, s = st.ta.selectionStart || 0;
    var before = v.slice(0, s), ln = before.split('\n').length, col = s - before.lastIndexOf('\n');
    st.statusEl.className = 'ce-status';
    st.statusEl.textContent = 'Ln ' + ln + ', Col ' + col + (st.live ? ' · Live ' + (window.codelivedelay / 1000) + 's' : '');
  }

  // ---------------------------------------------------------------- Live
  function toggleLive(st) {
    if (!st.live && st.lang === 'canvas') { status(st, 'Live não roda no modo Canvas (o código iria direto para o ambiente a cada pausa)', 'err'); return; }
    st.live = !st.live;
    clearTimeout(st.timer);
    st.liveBtn.classList.toggle('on', st.live);
    st.liveBtn.classList.remove('pending');
    if (st.live) execute(st, true);
    showCursor(st, true);
  }
  function scheduleLive(st) {
    clearTimeout(st.timer);
    st.liveBtn.classList.add('pending');
    st.timer = setTimeout(function () {
      st.liveBtn.classList.remove('pending');
      if (!document.getElementById(st.id)) { st.live = false; return; } // editor fechado
      execute(st, true, true);
    }, window.codelivedelay);
  }

  // ---------------------------------------------------------------- execução
  function aliveRun(r) { return r && r.bodyId && document.getElementById(r.bodyId) ? r : null; }

  function editorGeometry(st) {
    var el = document.getElementById(st.id), win = el && el.closest('.win');
    if (!win) return null;
    var src = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
    return { x: parseFloat(src.left) || 0, y: parseFloat(src.top) || 0, w: parseFloat(src.width) || 600, h: parseFloat(src.height) || 400 };
  }

  function newRun(st) {
    var n = CE.runSeq + 1;
    while ((window.exist && (exist('Run ' + n) || exist('Output ' + n)))) n++;
    CE.runSeq = n;
    var r = { key: n, ed: st.id, title: 'Run ' + n, outTitle: 'Output ' + n, bodyId: null, consoleEl: null, doc: null };
    CE.runs[n] = r;
    var g = editorGeometry(st);
    var open = st.runs.filter(aliveRun).length;
    st.runs.push(r);
    if (g) {
      var rw = Math.max(320, Math.round(g.w * 0.9)), rh = Math.max(200, Math.round(g.h * 0.66));
      var oh = Math.max(110, g.h - rh - 26);
      var ox = Math.round(g.x + g.w + 56 + open * (rw + 56));
      window.rundoc(r.title, 'codeout', { key: n }, rw, rh, ox, g.y);
      window.run(r.outTitle, 'codeconsole', { key: n }, rw, oh, ox, g.y + rh + 26);
    } else {
      window.rundoc(r.title, 'codeout', { key: n });
      window.run(r.outTitle, 'codeconsole', { key: n });
    }
    if (window.connect) { connect(st.title, r.title); connect(r.title, r.outTitle); }
    return aliveRun(r);
  }

  // corpo da janela de execução (moldura "doc"), com o botão de recarregar na aba lateral
  window.codeout = function (id, p) {
    injectCSS();
    var r = CE.runs[p && p.key];
    var el = document.getElementById(id);
    if (!el || !r) return;
    el.classList.add('ce-run-body');
    el.style.position = 'relative';
    el.style.overflow = 'hidden';
    r.bodyId = id;
    var win = el.closest('.win'), tab = win && win.querySelector('.doc-tab');
    if (tab) {
      var b = document.createElement('button');
      b.className = 'win-max ce-reload';
      b.title = 'Recarregar (reinicia esta execução, sem trazer mudanças do editor)';
      b.textContent = '↻';
      b.addEventListener('click', function (e) { e.stopPropagation(); reload(r.key); });
      tab.appendChild(b);
      var c = document.createElement('button');
      c.className = 'win-max ce-recover';
      c.title = 'Recuperar o código: abre um editor novo com o código original desta execução';
      c.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      c.addEventListener('click', function (e) { e.stopPropagation(); recover(r.key); });
      tab.appendChild(c);
    }
  };

  window.codeconsole = function (id, p) {
    injectCSS();
    var r = CE.runs[p && p.key];
    var el = document.getElementById(id);
    if (!el) return;
    el.style.position = 'relative';
    el.style.overflow = 'hidden';
    el.innerHTML = '<div class="ce-con-wrap"><div class="ce-con"></div><button class="ce-con-clear" title="Limpar o console">limpar</button></div>';
    var con = el.querySelector('.ce-con');
    el.querySelector('.ce-con-clear').addEventListener('click', function () { con.innerHTML = ''; });
    if (r) r.consoleEl = con;
  };

  function conLine(r, level, text) {
    var con = r && r.consoleEl;
    if (!con || !con.isConnected) return;
    var atBottom = con.scrollHeight - con.scrollTop - con.clientHeight < 30;
    var d = document.createElement('div');
    d.className = 'ce-l-' + level;
    d.textContent = text.length > 20000 ? text.slice(0, 20000) + ' …' : text;
    con.appendChild(d);
    while (con.childNodes.length > 1500) con.removeChild(con.firstChild);
    if (atBottom) con.scrollTop = con.scrollHeight;
  }

  function loadScript(url, ok, fail) {
    var s = document.createElement('script');
    s.src = url;
    s.onload = ok;
    s.onerror = function () { fail(new Error('não consegui carregar ' + url)); };
    document.head.appendChild(s);
  }
  var tsWaiting = null;
  function ensureTS(cb) {
    if (window.ts && window.ts.transpileModule) return cb(null);
    if (tsWaiting) { tsWaiting.push(cb); return; }
    tsWaiting = [cb];
    loadScript(window.CODE_LIBS.typescript, function () {
      var w = tsWaiting; tsWaiting = null;
      w.forEach(function (f) { f(window.ts ? null : new Error('TypeScript não ficou disponível')); });
    }, function (err) { var w = tsWaiting; tsWaiting = null; w.forEach(function (f) { f(err); }); });
  }

  function transpile(st, code, cb) {
    status(st, 'compilando TypeScript…');
    ensureTS(function (err) {
      if (err) return cb(err);
      var res;
      try {
        res = ts.transpileModule(code, {
          reportDiagnostics: true, fileName: 'codigo.ts',
          compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, removeComments: false }
        });
      } catch (e) { return cb(e); }
      var diags = (res.diagnostics || []).map(function (d) {
        var msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
        var line = 0;
        if (d.file && typeof d.start === 'number') line = d.file.getLineAndCharacterOfPosition(d.start).line + 1;
        return { line: line, msg: msg };
      });
      cb(null, res.outputText, diags);
    });
  }

  // ---- o que roda no começo de cada execução, dentro do iframe ----
  // (vira uma única linha, para que a linha 1 do documento seja a linha 1 do seu código)
  function IFRAME_HEADER(K) {
    var P = parent.__ce;
    function fmt(a) {
      var seen = [];
      if (typeof a === 'string') return a;
      if (a === undefined) return 'undefined';
      if (typeof a === 'function') return 'ƒ ' + (a.name || 'anônima') + '()';
      if (typeof a === 'symbol' || typeof a === 'bigint') return String(a);
      if (a && typeof a.message === 'string' && typeof a.name === 'string' && 'stack' in a) return a.name + ': ' + a.message;
      if (a && a.nodeType === 1) return '<' + a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + '>';
      try {
        return JSON.stringify(a, function (k, v) {
          if (typeof v === 'object' && v !== null) { if (seen.indexOf(v) !== -1) return '[circular]'; seen.push(v); }
          if (typeof v === 'function') return 'ƒ';
          if (typeof v === 'bigint') return String(v);
          return v;
        }, 1).replace(/\n\s*/g, ' ');
      } catch (e) { return String(a); }
    }
    ['log', 'info', 'warn', 'error', 'debug'].forEach(function (l) {
      var orig = console[l];
      console[l] = function () {
        var args = [].slice.call(arguments);
        try { P.log(K, l, args.map(fmt).join(' ')); } catch (e) {}
        if (orig) orig.apply(console, args);
      };
    });
    window.onerror = function (msg, src, line, col) { try { P.err(K, String(msg), src, line, col); } catch (e) {} return false; };
    window.addEventListener('unhandledrejection', function (ev) {
      var r = ev.reason;
      try { P.err(K, 'Promise rejeitada: ' + (r && r.message ? r.message : fmt(r)), '', 0, 0); } catch (e) {}
    });
    var D;
    try { D = P.getData(K); D = (D === undefined) ? undefined : structuredClone(D); } catch (e) {}
    window.$_DATA = D;
    var cur, has = false, last;
    function send(v) { has = true; last = v; try { P.emit(K, v); } catch (e) { console.error(e); } }
    window.$_SEND = send;
    Object.defineProperty(window, '$_DATAOUT', { configurable: true, get: function () { return cur; }, set: function (v) { cur = v; send(v); } });
    function check() {
      var v;
      try { v = (0, eval)('typeof $_DATAOUT !== "undefined" ? $_DATAOUT : undefined'); } catch (e) { return; }
      if (v !== undefined && !(has && last === v)) send(v);
    }
    window.addEventListener('load', function () { check(); setInterval(check, 300); });
  }
  var HEADER_SRC = IFRAME_HEADER.toString().replace(/\s*\n\s*/g, ' ');

  // P5: canvas como bloco (sem a folga de linha que gera rolagem) e sem barras de rolagem; se o
  // canvas foi criado do tamanho da janela, ele passa a acompanhar o redimensionamento sozinho
  // (a menos que o seu código já defina windowResized)
  var P5_FIT = '<style>html,body{overflow:hidden;height:100%}canvas{display:block}</style>' +
    '<script>window.addEventListener("load",function(){setTimeout(function(){' +
    'if(typeof windowResized!=="function"&&typeof width==="number"&&Math.abs(width-windowWidth)<3&&Math.abs(height-windowHeight)<3){' +
    'window.windowResized=function(){resizeCanvas(windowWidth,windowHeight);};}},0);});<\/script>';

  // ---- marcadores: separam, no documento executado, o que veio do editor do que foi acrescentado ----
  // /*CE:INICIO lang=P5*/ ... /*CE:FIM*/  (ou <!--CE:INICIO lang=html--> ... <!--CE:FIM--> no HTML)
  // Além disso, o texto original exato do editor vai codificado (UTF-8 em base64) num bloco inerte no fim
  // do documento: <script type="text/plain" id="ce-source" data-lang="...">. É desse bloco que o código é
  // recuperado, porque nele nada foi alterado (o TypeScript, por exemplo, só roda depois de virar JS).
  var MK = { ini: 'CE:INICIO', fim: 'CE:FIM' };
  function b64enc(s) { var u = new TextEncoder().encode(s), b = ''; for (var i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(b); }
  function b64dec(b) { var bin = atob(b), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); }

  function buildDoc(lang, code, K, original) {
    var hdr = '<style>html,body{margin:0;padding:0}</style><script>(' + HEADER_SRC + ')(' + K + ');<\/script>';
    var safe = function (s) { return s.replace(/<\/script/gi, '<\\/script'); };
    var src = original === undefined ? code : original;
    var tail = '<script type="text/plain" id="ce-source" data-lang="' + lang + '">' + b64enc(src) + '<\/script>';
    if (lang === 'html') {
      var dt = /^\s*<!doctype[^>\n]*>/i.exec(code);
      var a = dt ? dt[0] : '', rest = dt ? code.slice(dt[0].length) : code;
      return a + hdr + '<!--' + MK.ini + ' lang=html-->' + rest + '<!--' + MK.fim + '-->' + tail;
    }
    var userScript = '<script>/*' + MK.ini + ' lang=' + lang + '*/' + safe(code) + '\n/*' + MK.fim + '*/<\/script>';
    if (lang === 'P5') {
      return hdr + '<script src="' + window.CODE_LIBS.p5 + '"><\/script>' +
        '<script>function resize(){ setup(); loop(); draw(); }<\/script>' + userScript + P5_FIT + tail;
    }
    return hdr + userScript + tail; // javascript e typescript (já transpilado)
  }

  // devolve {code, lang} a partir de um documento de execução (null se não reconhecer)
  function extractSource(doc) {
    if (!doc) return null;
    var m = /<script type="text\/plain" id="ce-source" data-lang="([^"]*)">([A-Za-z0-9+\/=]*)<\/script>/.exec(doc);
    if (m) { try { return { lang: m[1], code: b64dec(m[2]) }; } catch (e) {} }
    // sem o bloco codificado: usa os marcadores (no JS desfaz o escape de <\/script)
    var h = /<!--CE:INICIO lang=(\w+)-->([\s\S]*)<!--CE:FIM-->/.exec(doc);
    if (h) return { lang: h[1], code: (/^\s*<!doctype[^>\n]*>/i.exec(doc) || [''])[0] + h[2] };
    var j = /\/\*CE:INICIO lang=(\w+)\*\/([\s\S]*)\n\/\*CE:FIM\*\//.exec(doc);
    if (j) return { lang: j[1], code: j[2].replace(/<\\\/script/gi, '<' + '/script') };
    return null;
  }

  // abre um editor novo com o código original de uma janela de execução
  function recover(K) {
    var r = CE.runs[K];
    var body = r && document.getElementById(r.bodyId);
    var doc = r && (r.doc || (r.iframe && r.iframe.getAttribute('srcdoc')));
    var s = extractSource(doc);
    if (!s) { console.warn('recovercode: não encontrei o código original nessa janela.'); return null; }
    var win = body && body.closest('.win'), g = null;
    if (win) {
      var src = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
      g = { x: parseFloat(src.left) || 0, y: parseFloat(src.top) || 0, w: parseFloat(src.width) || 600, h: parseFloat(src.height) || 400 };
    }
    var title = g ? window.code({ texto: s.code }, s.lang, g.w, g.h + 40, g.x - g.w - 56, g.y) : window.code({ texto: s.code }, s.lang);
    // se o editor que gerou essa execução já foi fechado, o novo editor "adota" a janela:
    // fica ligado a ela e o Same Window passa a rodar ali
    var old = CE.eds[r.ed];
    var oldAlive = old && document.getElementById(old.id);
    var nst = null;
    for (var id in CE.eds) if (CE.eds[id].title === title) nst = CE.eds[id];
    if (nst && !oldAlive) {
      r.ed = nst.id;
      nst.runs.push(r);
      nst.lastRun = r;
      if (window.connect) connect(title, r.title);
    } else if (nst && window.connect) {
      connect(r.title, title); // só para mostrar de onde o código veio
    }
    if (window.center) center(title);
    return title;
  }

  function loadFrame(r) {
    var body = document.getElementById(r.bodyId);
    if (!body) return false;
    body.innerHTML = '';
    var f = document.createElement('iframe');
    f.setAttribute('allow', 'camera; microphone; fullscreen; autoplay; clipboard-read; clipboard-write; midi; geolocation');
    f.srcdoc = r.doc; // iframe novo a cada execução: nada da execução anterior sobra (variáveis, timers, p5)
    body.appendChild(f);
    r.iframe = f;
    return true;
  }

  function execute(st, same, fromLive) {
    clearTimeout(st.timer);
    st.liveBtn.classList.remove('pending');
    var code = st.ta.value, lang = st.lang;
    st.errLine = 0; renderGutter(st);
    if (lang === 'canvas') { if (!fromLive) runCanvas(st, code); return; }
    var go = function (err, js, diags) {
      if (err) { status(st, '✗ ' + err.message, 'err'); return; }
      var r = same ? aliveRun(st.lastRun) : null;
      var reused = !!r;
      if (!r) r = newRun(st);
      if (!r) { status(st, '✗ não consegui abrir a janela de execução', 'err'); return; }
      r.lang = lang;
      r.doc = buildDoc(lang, js, r.key, code);
      st.lastRun = r;
      if (reused && r.consoleEl) r.consoleEl.innerHTML = '';
      conLine(r, 'sys', '▶ ' + hhmmss() + (fromLive ? ' · live' : reused ? ' · mesma janela' : '') + ' · ' + lang);
      (diags || []).forEach(function (d) { conLine(r, 'error', (d.line ? 'Linha ' + d.line + ': ' : '') + d.msg); });
      if (diags && diags.length && diags[0].line) { st.errLine = diags[0].line; renderGutter(st); }
      loadFrame(r);
      if (!fromLive) status(st, (reused ? '▶ ' + r.title + ' atualizado' : '▶ ' + r.title), 'ok');
    };
    if (lang === 'typescript') transpile(st, code, go);
    else go(null, code, []);
  }

  // "canvas": roda direto no ambiente do Canvas Infinito (funções e var declaradas viram globais)
  function runCanvas(st, code) {
    var d;
    try { d = st.data === undefined ? undefined : structuredClone(st.data); } catch (e) { d = st.data; }
    window.$_DATA = d;
    window.$_SEND = function (v) { emitFrom(st, v); };
    try { delete window.$_DATAOUT; } catch (e) {}
    try {
      var res = (0, eval)(code + '\n;(typeof $_DATAOUT !== "undefined") ? $_DATAOUT : undefined;');
      if (res !== undefined) emitFrom(st, res);
      status(st, '✓ executado no Canvas', 'ok');
    } catch (e) {
      var m = /<anonymous>:(\d+):\d+/.exec(e.stack || '');
      if (m) { st.errLine = +m[1]; renderGutter(st); }
      status(st, '✗ ' + e.name + ': ' + e.message + (m ? ' (linha ' + m[1] + ')' : ''), 'err');
      console.error(e);
    }
  }

  function emitFrom(st, v) {
    if (!st || !st.outApi) return;
    if (st.outApi.send(v)) status(st, '↗ $_DATAOUT enviado', 'ok');
    else status(st, '✗ $_DATAOUT não pôde ser enviado (funções e elementos do DOM não passam)', 'err');
  }

  // novo dado na entrada: atualiza $_DATA nas execuções abertas deste editor
  function pushData(st) {
    var handled = false;
    st.runs.forEach(function (r) {
      if (!aliveRun(r) || !r.iframe) return;
      var w = r.iframe.contentWindow;
      if (!w) return;
      try {
        w.$_DATA = st.data === undefined ? undefined : w.structuredClone(st.data);
        if (typeof w.$_ONDATA === 'function') { w.$_ONDATA(w.$_DATA); handled = true; }
      } catch (e) { conLine(r, 'error', '$_ONDATA: ' + e.message); }
    });
    // sem $_ONDATA: no modo Live o código roda de novo para usar o dado novo
    if (!handled && st.live && st.lang !== 'canvas') execute(st, true, true);
  }

  // ---- funções chamadas de dentro do iframe ----
  CE.getData = function (K) { var r = CE.runs[K], st = r && CE.eds[r.ed]; return st ? st.data : undefined; };
  CE.emit = function (K, v) { var r = CE.runs[K]; emitFrom(r && CE.eds[r.ed], v); };
  CE.log = function (K, level, text) { conLine(CE.runs[K], level === 'debug' ? 'log' : level, text); };
  CE.err = function (K, msg, src, line, col) {
    var r = CE.runs[K];
    if (!r) return;
    var inline = !src || /^about:(srcdoc|blank)/.test(src);
    var where = inline ? (line ? 'Linha ' + line + (col ? ':' + col : '') + (r.lang === 'typescript' ? ' (aprox., JS gerado)' : '') + ' — ' : '')
      : String(src).split('/').pop() + (line ? ':' + line : '') + ' — ';
    conLine(r, 'error', where + msg);
    var st = CE.eds[r.ed];
    if (st && inline && line && st.lastRun === r && r.lang !== 'typescript') {
      st.errLine = line; renderGutter(st);
      status(st, '✗ erro na linha ' + line, 'err');
    }
  };

  function reload(K) {
    var r = CE.runs[K];
    if (!r || !r.doc) return;
    if (loadFrame(r)) conLine(r, 'sys', '↻ ' + hhmmss() + ' · recarregado');
  }

  // ---------------------------------------------------------------- arquivos
  function openFile(st) {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.html,.htm,.js,.mjs,.ts,.txt,.css,.json';
    inp.style.display = 'none';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      inp.remove();
      if (!f) return;
      f.text().then(function (txt) {
        var lg = langFromFilename(f.name);
        if (lg && lg !== st.lang && !(st.lang === 'P5' || st.lang === 'canvas')) setLang(st, lg, true);
        setValue(st, txt);
        status(st, '✓ ' + f.name, 'ok');
      });
    });
    document.body.appendChild(inp);
    inp.click();
  }

  function saveFile(st) {
    var ext = LANGS.filter(function (L) { return L.k === st.lang; })[0].ext;
    var nome = prompt('Nome do arquivo', 'meu arquivo');
    if (nome === null) return;
    nome = (nome.trim() || 'meu arquivo').replace(/\.(html?|js|ts)$/i, '') + '.' + ext;
    var url = URL.createObjectURL(new Blob([st.ta.value], { type: 'text/plain;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url; a.download = nome; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    status(st, '✓ salvo como ' + nome, 'ok');
  }

  // ---------------------------------------------------------------- abrir um editor
  window.code = function (u, t, w, h, x, y, titulo) {
    var title;
    if (typeof titulo === 'string' && titulo.trim() !== '') {
      // título dado: usa como está; se já houver uma janela com esse nome, acrescenta " 2", " 3"...
      // (dois títulos iguais confundiriam connect, center, coderun e o registro de posição)
      var base = titulo.trim(), k = 1;
      title = base;
      while (window.exist && exist(title)) title = base + ' ' + (++k);
      if (title !== base) console.warn('code: já existe uma janela "' + base + '"; o editor novo se chama "' + title + '".');
    } else {
      var n = CE.edSeq + 1;
      while (window.exist && exist('Code ' + n)) n++;
      CE.edSeq = n;
      title = 'Code ' + n;
    }
    var params = { titulo: title, lingua: t };
    if (u && typeof u === 'object' && typeof u.texto === 'string') params.texto = u.texto; // uso interno: texto literal
    else if (typeof u === 'string' && u !== '') {
      if (/^\s*</.test(u) || u.indexOf('\n') !== -1) params.texto = u;
      else params.loadcode = u;
    }
    window.run(title, 'codeeditor', params, w, h, x, y);
    if (x === undefined && y === undefined && window.center) center(title);
    return title;
  };

  // ---- executar um editor pelo título da janela ----
  function editorByTitle(nome, fname) {
    var key = String(nome).trim().toLowerCase();
    for (var id in CE.eds) {
      var el = document.getElementById(id), win = el && el.closest('.win');
      if (win && String(win.dataset.name).trim().toLowerCase() === key) return CE.eds[id];
    }
    console.warn(fname + ': não há editor de código aberto com o título "' + nome + '".');
    return null;
  }
  // coderun("Code 1")          -> executa numa janela nova (como o botão Run)
  window.coderun = function (nome) {
    var st = editorByTitle(nome, 'coderun');
    if (!st) return false;
    execute(st, false);
    return true;
  };
  // samewindowcoderun("Code 1") -> executa na última janela de execução desse editor (como Same Window)
  window.samewindowcoderun = function (nome) {
    var st = editorByTitle(nome, 'samewindowcoderun');
    if (!st) return false;
    execute(st, true);
    return true;
  };

  // ---- nomes antigos, mantidos por compatibilidade ----
  window.runcode = function (id, same) { var st = CE.eds[id]; if (st) execute(st, !!same); };
  window.reloadcode = function (n) { reload(n); };
  // recovercode("Run 3") -> abre um editor com o código original dessa janela de execução
  window.recovercode = function (titulo) {
    var key = String(titulo).trim().toLowerCase();
    for (var k in CE.runs) if (CE.runs[k].title.toLowerCase() === key) return recover(k);
    console.warn('recovercode: não há janela de execução "' + titulo + '".');
    return null;
  };
  window.printconsole = function (n, msg) { conLine(CE.runs[n], 'log', String(msg)); };
})();


//
// -- BLOCO VISUAL: BTWFILTER ------------------------------------------------------------
//
// Versão visual da btwfilter() da DataT para o Canvas Infinito: recebe dados tabulares por
// datain, deixa escolher a coluna e a faixa de valores e envia as linhas da faixa por dataout.
//
// Uso:  vbtwfilter(titulo, col, fi, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "btwfilter 1", "btwfilter 2"...
//       col         coluna inicial; se não existir nos dados recebidos, vale a primeira
//       fi          filtro inicial, na sintaxe da btwfilter da DataT:
//                   "> 2000" (até 2000) · "2000 >" (a partir de 2000) · "1000 > 2000" (entre os dois)
//       w, h, x, y  tamanho e posição, como em rundoc()
//
//       Ex.:  vbtwfilter("Preços", "preco", "1000 > 2000", 460, 230, 100, 100)
//
// col e fi valem para a primeira tabela recebida; depois, vale o que estiver na janela.
//
// O nome tem um "v" (visual) porque a DataT declara btwfilter como const global: se as duas
// tivessem o mesmo nome, btwfilter() chamaria sempre a da DataT.
//
// Entrada:  array de objetos, todos com os mesmos elementos (colunas)
// Saída:    array com as linhas em que  mínimo <= linha[coluna] <= máximo  (limites inclusos,
//           como na DataT). Linhas sem número na coluna ficam de fora.
//           Envia ao receber dados, ao trocar de coluna e a cada mudança da seleção.
//
// Na seleção: arrastar o meio move, arrastar as bordas redimensiona, duplo clique seleciona tudo.
//
// O ícone </> na aba abre uma janela com a chamada equivalente da btwfilter original, por ex.
// btwfilter(arr, "preco", "1000 > 2000"), que acompanha as mudanças feitas aqui.
//
(function () {
  'use strict';

  var LARGURA = 460, ALTURA = 230; // tamanho inicial, quando nenhum é informado
  var seq = 0;

  var CSS =
    '.vbf{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;' +
      'color:var(--text);font-size:12px;line-height:14px;user-select:none;-webkit-user-select:none}' +
    '.vbf [hidden]{display:none!important}' +
    '.vbf-col{flex:none;width:100%;height:26px;padding:0 6px;font:inherit;color:var(--text);background:var(--win-bg);' +
      'border:1px solid var(--text);border-radius:0}' +
    '.vbf-msg{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;font-size:14px;color:var(--muted)}' +
    '.vbf-graf{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px}' +
    '.vbf-faixa{position:relative;flex:1;min-height:16px;touch-action:none}' +
    '.vbf-faixa>svg{position:absolute;inset:0;width:100%;height:100%;border:1px solid var(--text);display:block}' +
    '.vbf-sel{position:absolute;top:0;height:100%;background:var(--muted);border:1px solid var(--text);pointer-events:none}' +
    '.vbf-nums{position:relative;flex:none;height:30px;font-variant-numeric:tabular-nums}' +
    '.vbf-nums span{position:absolute;white-space:nowrap}' +
    '.vbf-lo,.vbf-hi{top:0;left:0;font-weight:600}' +
    '.vbf-min,.vbf-max{top:16px;color:var(--muted)}.vbf-min{left:0}.vbf-max{right:0}' +
    '.doc-tab .vbf-abrir{display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vbf-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vbf-css')) return;
    var s = document.createElement('style');
    s.id = 'vbf-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // número de verdade ou texto que é inteiramente um número ("12.5"); senão NaN
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string' && /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) return parseFloat(v);
    return NaN;
  }

  // colunas da tabela, ou null se as linhas não tiverem todas os mesmos elementos
  function colunas(d) {
    if (!Array.isArray(d) || !d.length) return null;
    var cols = null;
    for (var i = 0; i < d.length; i++) {
      var r = d[i];
      if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
      var k = Object.keys(r);
      if (!cols) { if (!k.length) return null; cols = k; continue; }
      if (k.length !== cols.length) return null;
      for (var j = 0; j < cols.length; j++) if (!Object.prototype.hasOwnProperty.call(r, cols[j])) return null;
    }
    return cols;
  }

  function texto(v) { return String(Number(v.toPrecision(12))); }

  // número por extenso, sem expoente: a btwfilter original não entende "3e-7"
  function literal(v) { return v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }); }

  // lê o filtro com as mesmas expressões regulares da btwfilter original; null = sem limite desse lado
  function lerFiltro(fi) {
    var f = { lo: null, hi: null };
    if (fi === undefined || fi === null || fi === '') return f;
    fi = String(fi);
    var n = (fi.match(/\-{0,1}\d{1,20}\.{0,1}\d{0,20}/gi) || []).map(parseFloat);
    if (/\-{0,1}\d{1,20}\.{0,1}\d{0,20}.{0,2}\>.{0,2}\-{0,1}\d{1,20}\.{0,1}\d{0,20}/i.test(fi)) {
      f.lo = Math.min(n[0], n[1]); f.hi = Math.max(n[0], n[1]);
    }
    else if (/\-{0,1}\d{1,20}\.{0,1}\d{0,20}.{0,2}\>/i.test(fi)) f.lo = n[0];
    else if (/\>.{0,2}\-{0,1}\d{1,20}\.{0,1}\d{0,20}/i.test(fi)) f.hi = n[0];
    else console.warn('vbtwfilter: não entendi o filtro "' + fi + '". Use "> 2000", "2000 >" ou "1000 > 2000".');
    return f;
  }

  // janela do código: só um textarea, preenchido pelo bloco que a abriu
  window.appvbtwfiltercodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vbf-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Código da btwfilter');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvbtwfilter = function (id, params) {
    params = params || {};
    var el = document.getElementById(id);
    var win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    // linhas de 1px a 45 graus com 3px de intervalo entre elas (período de 4px)
    el.innerHTML =
      '<div class="vbf">' +
        '<select class="vbf-col" aria-label="Coluna" hidden></select>' +
        '<div class="vbf-msg">No Data</div>' +
        '<div class="vbf-graf" hidden>' +
          '<div class="vbf-faixa">' +
            '<svg aria-hidden="true"><defs><pattern id="' + id + '-pat" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
              '<rect width="1" height="4" style="fill:var(--text)"/></pattern></defs>' +
              '<rect width="100%" height="100%" fill="url(#' + id + '-pat)"/></svg>' +
            '<div class="vbf-sel"></div>' +
          '</div>' +
          '<div class="vbf-nums"><span class="vbf-lo"></span><span class="vbf-hi"></span><span class="vbf-min"></span><span class="vbf-max"></span></div>' +
        '</div>' +
      '</div>';
    var q = function (c) { return el.querySelector('.vbf-' + c); };
    var elCol = q('col'), elMsg = q('msg'), elGraf = q('graf'), elFaixa = q('faixa'), elSel = q('sel');

    var dados = [], origemAtual = null;
    var col = params.col === undefined || params.col === null ? null : String(params.col);
    var inicial = lerFiltro(params.fi), primeira = true;
    var nums = null;            // valores numéricos da coluna, um por linha; null = nada a filtrar
    var min = 0, max = 0, casas = 0;
    var lo = inicial.lo, hi = inicial.hi;   // limites escolhidos; null = acompanha o extremo dos dados
    var enviou = false;         // se a última saída enviada tinha linhas
    var arrasto = null, quadro = 0;

    function vlo() { return lo === null ? min : lo; }
    function vhi() { return hi === null ? max : hi; }

    // ---- saída ----
    function enviar() {
      if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
      if (!saida) return;
      if (!nums) { // sem dados válidos: esvazia quem já tinha recebido algo, para não ficar com dado velho
        if (enviou) { enviou = false; saida.send([]); }
        return;
      }
      var a = vlo(), b = vhi();
      enviou = true;
      saida.send(dados.filter(function (r, i) { return nums[i] >= a && nums[i] <= b; }));
    }
    // durante o arrasto, no máximo um envio por quadro de tela
    function agendar() { if (!quadro) quadro = requestAnimationFrame(function () { quadro = 0; enviar(); }); }

    // ---- desenho ----
    function mensagem(t) {
      elMsg.textContent = t || '';
      elMsg.hidden = !t;
      elGraf.hidden = !!t;
    }
    function posicoes() { // bordas da seleção em px, dentro da faixa
      var W = elFaixa.offsetWidth, amp = max - min;
      if (!amp) return { W: W, a: 0, b: W };
      return { W: W, a: clamp((vlo() - min) / amp, 0, 1) * W, b: clamp((vhi() - min) / amp, 0, 1) * W };
    }
    function desenhar() {
      if (!nums) return;
      var p = posicoes();
      if (!p.W) return;
      var larg = Math.max(2, p.b - p.a);
      elSel.style.left = clamp(p.a, 0, p.W - larg) + 'px';
      elSel.style.width = larg + 'px';
      q('min').textContent = texto(min);
      q('max').textContent = texto(max);
      var eLo = q('lo'), eHi = q('hi');
      eLo.textContent = texto(vlo());
      eHi.textContent = texto(vhi());
      // cada valor fica sob a sua borda; se os dois se encostarem, afastam-se
      var wa = eLo.offsetWidth, wb = eHi.offsetWidth, folga = 8;
      var xa = clamp(p.a - wa / 2, 0, p.W - wa), xb = clamp(p.b - wb / 2, 0, p.W - wb);
      if (xa + wa + folga > xb) {
        xa = clamp((xa + wa + xb - folga) / 2 - wa, 0, Math.max(0, p.W - wa - wb - folga));
        xb = xa + wa + folga;
      }
      eLo.style.transform = 'translateX(' + xa + 'px)';
      eHi.style.transform = 'translateX(' + xb + 'px)';
    }

    // ---- código equivalente, na sintaxe da btwfilter original ----
    var elCodigo = null;
    function codigo() {
      if (!nums) return '// ' + elMsg.textContent;
      var fi = lo === null && hi !== null ? '> ' + literal(hi)
        : lo !== null && hi === null ? literal(lo) + ' >'
        : literal(vlo()) + ' > ' + literal(vhi());
      return 'btwfilter(arr, ' + JSON.stringify(col) + ', ' + JSON.stringify(fi) + ')';
    }
    function atualizarCodigo() { if (elCodigo && elCodigo.isConnected) elCodigo.value = codigo(); }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      var achar = function () {
        return Array.prototype.find.call(document.querySelectorAll('.vbf-codigo'), function (t) { return t.dataset.de === nome; });
      };
      var maximizada = win.classList.contains('maximized');
      elCodigo = achar();
      var jaAberta = !!elCodigo;
      if (!jaAberta) {
        var g = maximizada && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvbtwfiltercodigo', { de: nome }, w, 110, x, y + h + 26); // logo abaixo do bloco
        elCodigo = achar();
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      if ((jaAberta || maximizada) && window.center) window.center(titulo);
    }
    var aba = win.querySelector('.doc-tab');
    if (aba) {
      var bt = document.createElement('button');
      bt.className = 'win-max vbf-abrir'; // win-max: mesmo estilo dos outros botões, e a aba não arrasta a partir dele
      bt.title = 'Mostrar o código: a chamada da btwfilter com os parâmetros atuais';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      aba.appendChild(bt);
    }

    // ---- dados e coluna ----
    function usarColuna() {
      var lista = dados.map(function (r) { return num(r[col]); });
      min = Infinity; max = -Infinity; casas = 0;
      lista.forEach(function (v) {
        if (isNaN(v)) return;
        if (v < min) min = v;
        if (v > max) max = v;
        while (casas < 10 && Number(v.toFixed(casas)) !== v) casas++;
      });
      nums = min <= max ? lista : null;
      arrasto = null;
      mensagem(nums ? '' : 'Wrong Data Format');
      desenhar();
      atualizarCodigo();
      enviar();
    }
    function semTabela(msg) {
      dados = []; nums = null; arrasto = null;
      elCol.hidden = true;
      mensagem(msg);
      atualizarCodigo();
      enviar();
    }
    function receber(d) {
      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');
      var cols = colunas(d);
      if (!cols) return semTabela('Wrong Data Format');
      dados = d;
      // a coluna e a faixa escolhidas continuam valendo se a nova tabela ainda tiver essa coluna
      if (cols.indexOf(col) === -1) {
        col = cols[0];
        if (!primeira) lo = hi = null; // na primeira tabela, o filtro inicial (fi) continua valendo
      }
      primeira = false;
      elCol.textContent = '';
      cols.forEach(function (c) { elCol.add(new Option(c, c)); });
      elCol.value = col;
      elCol.hidden = false;
      usarColuna();
    }
    elCol.addEventListener('change', function () { col = elCol.value; lo = hi = null; usarColuna(); });

    // ---- arrastar e redimensionar a seleção ----
    function pxFaixa(e) { // x do ponteiro em px da faixa, descontando o zoom do canvas
      var r = elFaixa.getBoundingClientRect();
      return (e.clientX - r.left) * (elFaixa.offsetWidth / r.width);
    }
    function parte(e) { // o que está sob o ponteiro: borda esquerda, borda direita, meio ou nada
      if (!nums || min === max) return null;
      var x = pxFaixa(e), p = posicoes();
      var fora = e.pointerType === 'touch' ? 18 : 8, dentro = Math.min(fora, (p.b - p.a) / 4);
      if (x < p.a - fora || x > p.b + fora) return null;
      if (x <= p.a + dentro) return 'lo';
      if (x >= p.b - dentro) return 'hi';
      return 'meio';
    }
    // arredonda para um passo menor que 1px da faixa e nunca mais fino que os próprios dados
    function arred(v) {
      var c = Math.min(casas, -Math.floor(Math.log10((max - min) / elFaixa.offsetWidth)));
      var f = Math.pow(10, Math.abs(c));
      v = c < 0 ? Math.round(v / f) * f : Number(v.toFixed(c));
      return clamp(v, min, max);
    }
    function definir(a, b) {
      a = arred(a); b = arred(b);
      if (a > b) { var t = a; a = b; b = t; } // uma borda passou da outra
      a = a <= min ? null : a;
      b = b >= max ? null : b;
      if (a === lo && b === hi) return;
      lo = a; hi = b;
      desenhar();
      atualizarCodigo();
      agendar();
    }
    elFaixa.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || arrasto) return;
      var m = parte(e);
      if (!m) return;
      e.preventDefault();
      elFaixa.setPointerCapture(e.pointerId);
      arrasto = { id: e.pointerId, m: m, x: pxFaixa(e), a: clamp(vlo(), min, max), b: clamp(vhi(), min, max) };
    });
    elFaixa.addEventListener('pointermove', function (e) {
      if (!arrasto) {
        var m = parte(e);
        elFaixa.style.cursor = !m ? '' : m === 'meio' ? 'grab' : 'ew-resize';
        return;
      }
      if (e.pointerId !== arrasto.id) return;
      var d = (pxFaixa(e) - arrasto.x) / elFaixa.offsetWidth * (max - min);
      if (arrasto.m === 'lo') definir(clamp(arrasto.a + d, min, max), arrasto.b);
      else if (arrasto.m === 'hi') definir(arrasto.a, clamp(arrasto.b + d, min, max));
      else {
        elFaixa.style.cursor = 'grabbing';
        d = clamp(d, min - arrasto.a, max - arrasto.b); // a largura não muda ao encostar nos extremos
        definir(arrasto.a + d, arrasto.b + d);
      }
    });
    function soltar(e) {
      if (!arrasto || e.pointerId !== arrasto.id) return;
      arrasto = null;
      elFaixa.style.cursor = '';
      if (quadro) enviar();
    }
    elFaixa.addEventListener('pointerup', soltar);
    elFaixa.addEventListener('pointercancel', soltar);
    elFaixa.addEventListener('dblclick', function () { if (nums) definir(min, max); });

    new ResizeObserver(desenhar).observe(elFaixa);

    // ---- ligações com outras janelas ----
    var saida = window.dataout(id, 'btwfilter');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
  };

  window.vbtwfilter = function (titulo, col, fi, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'btwfilter ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vbtwfilter: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.rundoc(titulo, 'appvbtwfilter', { col: col, fi: fi }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minH = 140;
    return win;
  };
})();


//
// -- BLOCO VISUAL: EXPORT ---------------------------------------------------------------
//
// Versão visual das funções exportcsv() e exportjson() da DataT para o Canvas Infinito: recebe
// dados por datain, mostra o texto em CSV ou JSON e o baixa como arquivo. Não tem dataout.
//
// Uso:  vexport(titulo, formato, nome, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "export 1", "export 2"...
//       formato     "csv" (padrão) ou "json"
//       nome        nome inicial do arquivo; sem ele, o campo abre vazio e o arquivo sai como "data"
//       w, h, x, y  tamanho e posição, como em run()
//
//       Ex.:  vexport("Salvar preços", "json", "precos", 340, 180, 100, 100)
//
// Entrada:  array de objetos ou array de arrays (a primeira linha é o cabeçalho)
// Botões:   Text    abre uma janela com o texto gerado, que acompanha os dados e o formato
//           Export  baixa o arquivo; a extensão do formato é acrescentada se faltar no nome
//
// O ícone </> no cabeçalho abre uma janela com o código equivalente na DataT.
//
(function () {
  'use strict';

  var LARGURA = 340, ALTURA = 180; // tamanho inicial, quando nenhum é informado
  var seq = 0;

  var CSS =
    '.vex{position:absolute;inset:0;padding:8px;display:grid;grid-template-columns:minmax(0,1fr) 76px;' +
      'gap:8px;align-content:start;overflow:hidden;color:var(--text);font-size:12px}' +
    '.vex>select,.vex>input,.vex>button{width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--text);' +
      'background:var(--win-bg);border:1px solid var(--text);border-radius:0}' +
    '.vex>hr{grid-column:1/-1;width:100%;height:0;margin:5px 0;border:0;border-top:1px solid var(--win-border)}' +
    '.vex>input::placeholder{color:var(--muted);opacity:1}' +
    '.vex>button{cursor:pointer}' +
    '.vex>button:hover:not(:disabled){background:var(--text);color:var(--win-bg)}' +
    '.vex>button:disabled{opacity:.4;cursor:default}' +
    '.vex-info{grid-column:1/-1;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    // o botão entra depois do de maximizar no DOM (o canvas procura o primeiro .win-max), mas aparece antes dele
    '.win-header-btns .vex-abrir{order:-1;display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vex-texto{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vex-css')) return;
    var s = document.createElement('style');
    s.id = 'vex-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- cópias de exportjson() e exportcsv() da DataT, para o bloco funcionar também sem ela ----
  var exportjson = function (dados, indentacao = 2) {
    if (dados.length === 0) return '[]';

    // Array de arrays: a primeira linha vira as chaves dos objetos
    if (Array.isArray(dados[0])) {
      const [cabecalho, ...linhas] = dados;
      const objetos = linhas.map(linha =>
        Object.fromEntries(cabecalho.map((chave, i) => [chave, linha[i] ?? null]))
      );
      return JSON.stringify(objetos, null, indentacao);
    }

    // Array de objetos (ou de valores simples): conversão direta
    return JSON.stringify(dados, null, indentacao);
  };

  var exportcsv = function (dados, separador = ',') {
    // Escapa um valor conforme a convenção CSV (RFC 4180)
    const escapar = (valor) => {
      if (valor === null || valor === undefined) return '';
      const texto = String(valor);
      // Se contém separador, aspas ou quebra de linha, envolve em aspas
      // e duplica as aspas internas
      if (texto.includes(separador) || texto.includes('"') || /[\r\n]/.test(texto)) {
        return `"${texto.replace(/"/g, '""')}"`;
      }
      return texto;
    };

    if (dados.length === 0) return '';

    // Caso 1: array de objetos → usa as chaves como cabeçalho
    if (typeof dados[0] === 'object' && !Array.isArray(dados[0])) {
      const cabecalho = Object.keys(dados[0]);
      const linhas = dados.map(obj =>
        cabecalho.map(chave => escapar(obj[chave])).join(separador)
      );
      return [cabecalho.map(escapar).join(separador), ...linhas].join('\n');
    }

    // Caso 2: array de arrays → cada subarray vira uma linha
    return dados.map(linha => linha.map(escapar).join(separador)).join('\n');
  };

  var FORMATOS = {
    csv: { gerar: exportcsv, tipo: 'text/csv;charset=utf-8', codigo: 'let datastring = exportcsv(arr);' },
    json: { gerar: exportjson, tipo: 'application/json', codigo: 'let datastring = exportjson(arr);' }
  };

  // as linhas são todas objetos ou todas arrays?
  function tabular(d) {
    if (!Array.isArray(d) || !d.length) return false;
    var arrays = Array.isArray(d[0]);
    return d.every(function (r) { return r !== null && typeof r === 'object' && Array.isArray(r) === arrays; });
  }

  // janela só com um textarea, preenchido pelo bloco que a abriu
  window.appvexporttexto = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vex-texto';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.wrap = 'off';
    ta.setAttribute('aria-label', p.tipo);
    ta.dataset.de = p.de;
    ta.dataset.tipo = p.tipo;
    el.appendChild(ta);
  };

  window.appvexport = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML =
      '<div class="vex">' +
        '<select class="vex-formato" aria-label="Formato"><option value="csv">CSV</option><option value="json">JSON</option></select>' +
        '<button type="button" class="vex-ver" title="Mostrar o texto gerado">Text</button>' +
        '<hr>' +
        '<input type="text" class="vex-nome" aria-label="Nome do arquivo" placeholder="filename" spellcheck="false" autocomplete="off">' +
        '<button type="button" class="vex-baixar" title="Baixar o arquivo">Export</button>' +
        '<div class="vex-info" role="status"></div>' +
      '</div>';
    var q = function (c) { return el.querySelector('.vex-' + c); };
    var elFormato = q('formato'), elNome = q('nome'), elInfo = q('info');
    var pedido = String(params.formato === undefined || params.formato === null ? 'csv' : params.formato).trim().toLowerCase();
    if (!FORMATOS[pedido]) console.warn('vexport: formato "' + params.formato + '" desconhecido. Use "csv" ou "json".');
    elFormato.value = FORMATOS[pedido] ? pedido : 'csv';
    elNome.value = params.nome === undefined || params.nome === null ? '' : String(params.nome);

    var dados = null;         // última tabela válida; null = nada a exportar
    var origemAtual = null, espera = 0;

    function formato() { return FORMATOS[elFormato.value]; }
    function situacao(msg) {
      elInfo.textContent = msg;
      q('ver').disabled = q('baixar').disabled = !dados;
    }
    function gerar() { // null se os dados não puderem ser convertidos (ex.: referências circulares)
      if (!dados) return null;
      try { return formato().gerar(dados); }
      catch (e) {
        console.warn('vexport: ' + e.message);
        dados = null;
        situacao('Wrong Data Format');
        return null;
      }
    }

    // ---- janelas de texto e de código ----
    function achar(tipo) {
      return Array.prototype.find.call(document.querySelectorAll('.vex-texto'), function (t) {
        return t.dataset.de === win.dataset.name && t.dataset.tipo === tipo;
      });
    }
    function atualizarTexto() {
      clearTimeout(espera); espera = 0;
      var ta = achar('Texto');
      if (ta) ta.value = gerar() || '';
    }
    // dados chegando em sequência (um filtro sendo arrastado): refaz o texto no máximo a cada 100 ms
    function agendarTexto() { if (!espera) espera = setTimeout(atualizarTexto, 100); }
    function atualizarCodigo() {
      var ta = achar('Código');
      if (ta) ta.value = formato().codigo;
    }
    function abrir(tipo) {
      var nome = win.dataset.name, titulo = tipo + ' ' + nome;
      if (!achar(tipo)) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        if (tipo === 'Código') window.run(titulo, 'appvexporttexto', { de: nome, tipo: tipo }, w, 110, x, y + h + 26); // abaixo
        else window.run(titulo, 'appvexporttexto', { de: nome, tipo: tipo }, 440, 320, x + w + 56, y);                // à direita
        if (window.connect) window.connect(nome, titulo);
      }
      if (tipo === 'Código') atualizarCodigo(); else atualizarTexto();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var ta = achar(tipo), r = ta.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== ta || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }

    var botoes = win.querySelector('.win-header-btns');
    if (botoes) {
      var bt = document.createElement('button');
      bt.className = 'win-max vex-abrir'; // win-max: mesmo estilo dos outros botões, e o cabeçalho não arrasta a partir dele
      bt.title = 'Mostrar o código: a chamada equivalente na DataT';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrir('Código'); });
      botoes.appendChild(bt);
    }

    // ---- arquivo ----
    function nomeArquivo() { // "precos" -> "precos.csv"; "precos.json" com CSV selecionado -> "precos.csv"
      return (elNome.value.trim().replace(/\.(csv|json)$/i, '') || 'data') + '.' + elFormato.value;
    }
    function baixar() {
      var texto = gerar();
      if (texto === null) return;
      var url = URL.createObjectURL(new Blob([texto], { type: formato().tipo }));
      var a = document.createElement('a');
      a.href = url; a.download = nomeArquivo(); a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }

    q('ver').addEventListener('click', function () { abrir('Texto'); });
    q('baixar').addEventListener('click', baixar);
    elFormato.addEventListener('change', function () { atualizarTexto(); atualizarCodigo(); });

    // ---- entrada ----
    function receber(d) {
      var vazio = d === undefined || d === null || (Array.isArray(d) && !d.length);
      dados = tabular(d) ? d : null;
      var n = dados ? dados.length - (Array.isArray(dados[0]) ? 1 : 0) : 0; // sem contar o cabeçalho
      situacao(dados ? n + (n === 1 ? ' linha' : ' linhas') : vazio ? 'No Data' : 'Wrong Data Format');
      agendarTexto();
    }
    situacao('No Data');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
  };

  window.vexport = function (titulo, formato, nome, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'export ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e as janelas de texto e código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vexport: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.run(titulo, 'appvexport', { formato: formato, nome: nome }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 220; win._minH = 166;
    return win;
  };
})();

//
// -- BLOCO VISUAL: SELECT ---------------------------------------------------------------
//
// Versão visual de selecte(), selecta() e selectp() da DataT para o Canvas Infinito: recebe dados
// tabulares por datain, filtra as linhas pelo texto digitado e envia o resultado por dataout.
//
// Uso:  vselect(titulo, tipo, filtro, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "select 1", "select 2"...
//       tipo        "exclude" (padrão)  selecte(): linhas com TODAS as palavras
//                   "add"               selecta(): linhas com QUALQUER uma das palavras
//                   "regex"             selectp(): linhas que casam com a expressão regular
//       filtro      filtro inicial: palavras separadas por espaço ou, no regex, /padrão/i
//       w, h, x, y  tamanho e posição, como em run()
//
//       Ex.:  vselect("Só mesas", "add", "mesa banco", 340, 180, 100, 100)
//             vselect(null, "regex", /^cadeira/i)
//
// Entrada:  array de objetos. A busca olha todas as colunas.
// Saída:    array com as linhas selecionadas (todas, se o filtro estiver vazio). Envia ao receber
//           dados, ao trocar o tipo e quando o filtro muda (na pausa da digitação ou com Enter).
//
// Cada palavra é uma expressão regular, como na DataT: "." vale qualquer caractere, e para procurar
// "c++" escreve-se "c\+\+". Espaços sobrando são descartados, porque a DataT os leria como uma
// palavra vazia, que casa com tudo. No regex, um padrão sem barras recebe a opção "i", e as opções
// "g" e "y" são descartadas, porque fariam a busca pular linhas.
//
// O ícone </> no cabeçalho abre uma janela com a chamada equivalente na DataT.
//
(function () {
  'use strict';

  var LARGURA = 340, ALTURA = 180; // tamanho inicial, quando nenhum é informado
  var PAUSA = 200;                 // ms sem digitar antes de aplicar o filtro
  var seq = 0;

  var CSS =
    '.vsl{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;color:var(--text);font-size:12px}' +
    '.vsl>select,.vsl>input{flex:none;width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--text);' +
      'background:var(--win-bg);border:1px solid var(--text);border-radius:0}' +
    '.vsl>hr{flex:none;width:100%;height:0;margin:5px 0;border:0;border-top:1px solid var(--win-border)}' +
    '.vsl>input::placeholder{color:var(--muted);opacity:1}' +
    '.vsl-info{flex:none;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    // o botão entra depois do de maximizar no DOM (o canvas procura o primeiro .win-max), mas aparece antes dele
    '.win-header-btns .vsl-abrir{order:-1;display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vsl-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vsl-css')) return;
    var s = document.createElement('style');
    s.id = 'vsl-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- cópias das funções da DataT, para o bloco funcionar também sem ela ----
  const select = function (arr, fun, arr2) {
    let newarr = [];

    for (let i = 0; i < arr.length; i++) {
      fun(newarr, arr[i], arr2);
    }

    return newarr;
  };

  const patterncheck = function (n, arr, patt) {
    let mark = false;

    for (let k = 0; k < Object.keys(arr).length; k++) {
      if (patt.test(arr[Object.keys(arr)[k]])) {
        mark = true;
      }
    }

    if (mark) {
      n.push(arr);
    }
  };

  const selectp = function (oldarray, patt) {
    return select(oldarray, patterncheck, patt);
  };

  const multipatterncheck_add = function (n, arr, patt) {
    if (patt != "" || typeof patt != "undefined") {
      let mark = false;
      let multipatt = patt.split(" ");
      let regextrans = "";

      for (let m = 0; m < multipatt.length; m++) {
        for (let k = 0; k < Object.keys(arr).length; k++) {
          regextrans = new RegExp(multipatt[m], "i");
          if (regextrans.test(arr[Object.keys(arr)[k]])) {
            mark = true;
          }
        }
      }

      if (mark) {
        n.push(arr);
      }
    } else {
      n.push(arr);
    }
  };

  const selecta = function (oldarray, str) {
    return select(oldarray, multipatterncheck_add, str);
  };

  const multipatterncheck_exclude = function (n, arr, patt) {
    if (patt != "" || typeof patt != "undefined") {
      let multipatt = patt.split(" ");
      let regextrans = "";
      let allcheck = [];
      let mark = true;

      for (let i = 0; i < multipatt.length; i++) {
        allcheck[multipatt[i]] = false;
      }

      for (let k = 0; k < Object.keys(arr).length; k++) {
        for (let m = 0; m < multipatt.length; m++) {
          regextrans = new RegExp(multipatt[m], "i");
          if (regextrans.test(arr[Object.keys(arr)[k]])) {
            allcheck[multipatt[m]] = true;
          }
        }
      }

      for (let i = 0; i < multipatt.length; i++) {
        if (allcheck[multipatt[i]] == false) {
          mark = false;
        }
      }

      if (mark) {
        n.push(arr);
      }
    } else {
      n.push(arr);
    }
  };

  const selecte = function (oldarray, str) {
    return select(oldarray, multipatterncheck_exclude, str);
  };

  // preparar(texto) devolve o segundo argumento da função e como ele se escreve em código;
  // dá erro se houver uma expressão regular inválida
  function palavras(texto) {
    var t = texto.trim().replace(/\s+/g, ' ');
    t.split(' ').forEach(function (p) { new RegExp(p, 'i'); });
    return { valor: t, codigo: JSON.stringify(t) };
  }
  function regex(texto) {
    var t = texto.trim(), m = /^\/(.+)\/([dgimsuvy]*)$/.exec(t);
    var r = m ? new RegExp(m[1], m[2].replace(/[gy]/g, '')) : new RegExp(t, 'i');
    return { valor: r, codigo: String(r) };
  }
  var TIPOS = {
    exclude: { nome: 'selecte', filtrar: selecte, preparar: palavras, dica: 'all of these words' },
    add: { nome: 'selecta', filtrar: selecta, preparar: palavras, dica: 'any of these words' },
    regex: { nome: 'selectp', filtrar: selectp, preparar: regex, dica: '/pattern/i' }
  };
  function lerTipo(t, filtro) {
    if (t === undefined || t === null || t === '') return filtro instanceof RegExp ? 'regex' : 'exclude';
    t = String(t).trim().toLowerCase();
    for (var k in TIPOS) if (t === k || t === TIPOS[k].nome) return k;
    console.warn('vselect: tipo "' + t + '" desconhecido. Use "exclude", "add" ou "regex".');
    return 'exclude';
  }

  function tabular(d) {
    return Array.isArray(d) && d.length > 0 &&
      d.every(function (r) { return r !== null && typeof r === 'object' && !Array.isArray(r); });
  }

  // janela do código: só um textarea, preenchido pelo bloco que a abriu
  window.appvselectcodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vsl-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Código');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvselect = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML =
      '<div class="vsl">' +
        '<select class="vsl-tipo" aria-label="Tipo de seleção"><option value="exclude">Exclude</option><option value="add">Add</option><option value="regex">Regex</option></select>' +
        '<hr>' +
        '<input type="text" class="vsl-filtro" aria-label="Filtro" spellcheck="false" autocomplete="off" autocapitalize="off">' +
        '<div class="vsl-info" role="status"></div>' +
      '</div>';
    var q = function (c) { return el.querySelector('.vsl-' + c); };
    var elTipo = q('tipo'), elFiltro = q('filtro'), elInfo = q('info');
    elTipo.value = lerTipo(params.tipo, params.filtro);
    elFiltro.value = params.filtro === undefined || params.filtro === null ? '' : String(params.filtro);

    var dados = null, aviso = 'No Data'; // aviso: o que mostrar quando não há tabela válida
    var origemAtual = null, espera = 0;
    var enviou = false;                  // se a última saída enviada tinha linhas

    function tipo() { return TIPOS[elTipo.value]; }
    function preparar() { try { return tipo().preparar(elFiltro.value); } catch (e) { return null; } }

    // ---- filtrar e enviar ----
    function enviar(linhas) {
      if (!saida || (!linhas && !enviou)) return;
      enviou = !!linhas;
      saida.send(linhas || []);
    }
    function aplicar(dadosNovos) {
      clearTimeout(espera); espera = 0;
      elFiltro.placeholder = tipo().dica;
      atualizarCodigo();
      var p = preparar();
      if (!dados) { elInfo.textContent = aviso; return enviar(null); }
      if (!p) {
        // filtro ainda incompleto (ex.: um parêntese aberto): mantém o último resultado enquanto se
        // digita; com dados novos, esvazia, para não deixar adiante linhas dos dados antigos
        elInfo.textContent = 'Invalid Pattern';
        if (dadosNovos) enviar(null);
        return;
      }
      var r = tipo().filtrar(dados, p.valor);
      elInfo.textContent = r.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');
      enviar(r);
    }
    elTipo.addEventListener('change', function () { aplicar(false); });
    elFiltro.addEventListener('input', function () {
      clearTimeout(espera);
      espera = setTimeout(function () { aplicar(false); }, PAUSA);
    });
    elFiltro.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) aplicar(false); });

    // ---- código equivalente ----
    function acharCodigo() {
      return Array.prototype.find.call(document.querySelectorAll('.vsl-codigo'), function (t) { return t.dataset.de === win.dataset.name; });
    }
    function atualizarCodigo() {
      var ta = acharCodigo();
      if (!ta) return;
      var p = preparar();
      ta.value = p ? tipo().nome + '(arr, ' + p.codigo + ')' : '// Invalid Pattern';
    }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      if (!acharCodigo()) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvselectcodigo', { de: nome }, w, 110, x, y + h + 26); // logo abaixo do bloco
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var ta = acharCodigo(), r = ta.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== ta || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }
    var botoes = win.querySelector('.win-header-btns');
    if (botoes) {
      var bt = document.createElement('button');
      bt.className = 'win-max vsl-abrir'; // win-max: mesmo estilo dos outros botões, e o cabeçalho não arrasta a partir dele
      bt.title = 'Mostrar o código: a chamada equivalente na DataT';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      botoes.appendChild(bt);
    }

    // ---- ligações com outras janelas ----
    function receber(d) {
      dados = tabular(d) ? d : null;
      aviso = d === undefined || d === null || (Array.isArray(d) && !d.length) ? 'No Data' : 'Wrong Data Format';
      aplicar(true);
    }
    var saida = window.dataout(id, 'select');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
    aplicar(false);
  };

  window.vselect = function (titulo, tipo, filtro, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'select ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vselect: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.run(titulo, 'appvselect', { tipo: tipo, filtro: filtro }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 180; win._minH = 166;
    return win;
  };
})();

//
// -- BLOCO VISUAL: MAP ------------------------------------------------------------------
//
// Bloco do Canvas Infinito que passa cada linha dos dados por um trecho de código: recebe um array
// por datain, roda um loop em que o miolo é escrito pelo usuário e envia o resultado por dataout.
//
// Uso:  vmap(titulo, codigo, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "map 1", "map 2"...
//       codigo      miolo inicial do loop, em texto; sem ele: dataout = datain;
//       w, h, x, y  tamanho e posição, como em rundoc()
//
//       Ex.:  vmap("Preço em dólar", "datain.usd = datain.preco / 5;\ndataout = datain;")
//
// No miolo:  datain       a linha atual
//            dataout      o que vai para a saída; começa vazio em cada linha, e "", null e
//                         undefined não entram (0 e false entram)
//            i            o índice da linha; fulldatain é o array inteiro
//            blockdataout o que já foi para a saída
//            continue;    pula a linha
//
// Para filtrar, basta "if (datain.preco > 1500) dataout = datain;": as outras linhas ficam de fora.
//
// Roda 1,5 s depois da última tecla, na hora com Ctrl+Enter e a cada dado recebido. Cada execução
// usa uma cópia nova dos dados, então alterar datain não se acumula. O código roda no próprio
// ambiente do canvas (enxerga a DataT e as suas funções); um loop infinito trava a página.
//
// Atalhos: Tab / Shift+Tab = indentar · Ctrl+/ = comentar · Ctrl+Enter = rodar já
// O ícone </> na aba mostra o código completo, pronto para o editor de código.
//
(function () {
  'use strict';

  var LARGURA = 460, ALTURA = 230; // tamanho inicial, quando nenhum é informado
  var PAUSA = 1500;                // ms sem digitar antes de rodar
  var PADRAO = '// EXAMPLE\ndataout = datain;';
  var seq = 0;

  var ANTES = [
    'let fulldatain = $_DATA;',
    'let datain = "";',
    'let blockdataout = [];',
    'let blockcounter = 0;',
    'let dataout = "";',
    '',
    'for (let i=0; i<fulldatain.length; i++) {',
    '  datain = fulldatain[i];',
    '  dataout = "";',
    '  // INÍCIO DO LOOP PROGRAMADO',
    ''
  ].join('\n');
  var DEPOIS = [
    '',
    '  // FIM DO LOOP PROGRAMADO',
    '  if (typeof dataout != "undefined" && dataout != null && dataout !== "") {',
    '    blockdataout[blockcounter] = dataout;',
    '    blockcounter++;',
    '  }',
    '}',
    '$_DATAOUT = blockdataout;'
  ].join('\n');
  function completo(miolo) { // recua o miolo, a não ser que haja texto entre crases, que o recuo alteraria
    return ANTES + (miolo.indexOf('`') === -1 ? miolo.replace(/^(?=.)/gm, '  ') : miolo) + DEPOIS;
  }

  var FONTE = '"Fira Code","JetBrains Mono","SF Mono",Menlo,Consolas,"Liberation Mono",monospace';
  var CSS =
    '.vmp{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;background:var(--win-bg);color:var(--text);font-size:12px}' +
    '.vmp-area{position:relative;flex:1;min-height:0;border:1px solid var(--text);overflow:hidden}' +
    '.vmp-hl,.vmp-ta{position:absolute;inset:0;width:100%;height:100%;margin:0;border:0;padding:8px;font:13px/20px ' + FONTE + ';' +
      'tab-size:2;white-space:pre;letter-spacing:0;font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0}' +
    '.vmp-hl{overflow:hidden;pointer-events:none;padding-right:60px;padding-bottom:60px}' + // folga: acompanha a rolagem do textarea até o fim
    '.vmp-ta{overflow:auto;resize:none;outline:none;background:transparent;color:transparent;-webkit-text-fill-color:transparent;caret-color:var(--text)}' +
    '.vmp-ta::selection{background:color-mix(in srgb,var(--accent) 32%,transparent)}' +
    '.vmp-info{flex:none;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.vmp-info.erro{color:#e5484d}' +
    '.doc-tab .vmp-abrir{display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vmp-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px ' + FONTE + '}' +
    // realce: as mesmas cores do editor de código
    '.vmp .h-dt{color:var(--accent);font-weight:700}.vmp .h-com{font-style:italic}' +
    '.vmp.escuro .h-kw{color:#c792ea}.vmp.escuro .h-str{color:#c3e88d}.vmp.escuro .h-num{color:#f78c6c}.vmp.escuro .h-com{color:#7a80a3}' +
    '.vmp.escuro .h-fn,.vmp.escuro .h-prop{color:#82aaff}.vmp.escuro .h-lit{color:#ff9cac}.vmp.escuro .h-bi{color:#ffcb6b}' +
    '.vmp.claro .h-kw{color:#8250df}.vmp.claro .h-str{color:#0a7f3f}.vmp.claro .h-num{color:#b35900}.vmp.claro .h-com{color:#8a8f98}' +
    '.vmp.claro .h-fn{color:#1f5fbf}.vmp.claro .h-prop{color:#005cc5}.vmp.claro .h-lit{color:#c4314b}.vmp.claro .h-bi{color:#9a6700}';

  function injetarCSS() {
    if (document.getElementById('vmp-css')) return;
    var s = document.createElement('style');
    s.id = 'vmp-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- realce de sintaxe (o do editor de código, só com a parte de JavaScript) ----
  function conjunto(t) { var o = Object.create(null); t.split(' ').forEach(function (p) { o[p] = 1; }); return o; }
  var KW = conjunto('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return static super switch throw try typeof var void while with yield async await');
  var LIT = conjunto('true false null undefined NaN Infinity this');
  var BI = conjunto('console window document Math JSON Array Object String Number Boolean Date RegExp Map Set Symbol Error parseInt parseFloat isNaN isFinite structuredClone Intl');
  var DT = conjunto('datain dataout fulldatain blockdataout blockcounter');
  var RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)|(0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?n?)|([A-Za-z_$\u00C0-\uFFFF][\w$\u00C0-\uFFFF]*)/g;
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function realcar(src) {
    var out = '', fim = 0, m;
    RE.lastIndex = 0;
    while ((m = RE.exec(src))) {
      out += esc(src.slice(fim, m.index));
      var t = m[0], c = '';
      if (m[1]) c = 'com';
      else if (m[2]) c = 'str';
      else if (m[3]) c = 'num';
      else {
        var j = RE.lastIndex; while (src.charCodeAt(j) === 32) j++;
        var k = m.index - 1; while (k >= 0 && src.charCodeAt(k) === 32) k--;
        if (src.charAt(k) === '.' && src.charAt(k - 1) !== '.') c = src.charAt(j) === '(' ? 'fn' : 'prop';
        else if (DT[t]) c = 'dt';
        else if (KW[t]) c = 'kw';
        else if (LIT[t]) c = 'lit';
        else if (BI[t]) c = 'bi';
        else if (src.charAt(j) === '(') c = 'fn';
      }
      out += c ? '<span class="h-' + c + '">' + esc(t) + '</span>' : esc(t);
      fim = RE.lastIndex;
    }
    return out + esc(src.slice(fim));
  }
  function fundoEscuro(el) {
    var m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(getComputedStyle(el).backgroundColor);
    return !!m && 0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3] < 128;
  }

  // ---- teclas de edição (insertText mantém o desfazer do navegador) ----
  function inserir(ta, texto) {
    var ok = false;
    try { ok = document.execCommand(texto === '' ? 'delete' : 'insertText', false, texto); } catch (e) {}
    if (!ok) {
      ta.setRangeText(texto, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function mudarLinhas(ta, fn) { // aplica fn às linhas inteiras que a seleção toca
    var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    var a = v.lastIndexOf('\n', s - 1) + 1, b = v.indexOf('\n', e > s && v.charAt(e - 1) === '\n' ? e - 1 : e);
    if (b < 0) b = v.length;
    var velho = v.slice(a, b), novo = fn(velho.split('\n')).join('\n');
    if (novo === velho) return;
    ta.setSelectionRange(a, b);
    inserir(ta, novo);
    if (s === e) { var p = Math.max(a, s + novo.length - velho.length); ta.setSelectionRange(p, p); }
    else ta.setSelectionRange(a, a + novo.length);
  }
  function comentar(linhas) {
    var cheias = linhas.filter(function (l) { return /\S/.test(l); });
    var todas = cheias.every(function (l) { return /^\s*\/\//.test(l); });
    return linhas.map(function (l) {
      return !/\S/.test(l) ? l : todas ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.replace(/^(\s*)/, '$1// ');
    });
  }
  function novaLinha(ta) {
    var v = ta.value, s = ta.selectionStart;
    var antes = v.slice(v.lastIndexOf('\n', s - 1) + 1, s), recuo = /^[ \t]*/.exec(antes)[0];
    var ult = antes.trimEnd().slice(-1), par = { '{': '}', '[': ']', '(': ')' }[ult];
    if (par && v.charAt(ta.selectionEnd) === par) {
      inserir(ta, '\n' + recuo + '  \n' + recuo);
      var p = s + recuo.length + 3;
      ta.setSelectionRange(p, p);
    } else inserir(ta, '\n' + recuo + (par ? '  ' : ''));
  }

  // ---- execução ----
  function compilar(miolo) {
    return new Function('$_DATA', 'let $_DATAOUT;\n' + completo(miolo) + '\nreturn $_DATAOUT;\n//# sourceURL=vmap-miolo.js');
  }
  function linhaDe(e) { var m = /vmap-miolo\.js:(\d+)/.exec(e && e.stack || ''); return m ? +m[1] : 0; }
  var antesDoMiolo = null; // quantas linhas vêm antes do miolo na função criada (varia entre navegadores)
  function linhaDoMiolo(e) {
    if (antesDoMiolo === null) {
      try { compilar('throw new Error();')([0]); } catch (x) { antesDoMiolo = linhaDe(x) - 1; }
    }
    return linhaDe(e) - antesDoMiolo;
  }
  function mensagem(e, miolo) {
    var n = linhaDoMiolo(e), total = miolo.split('\n').length;
    var t = e instanceof Error ? e.name + ': ' + e.message : String(e);
    return (n >= 1 && n <= total && !(e instanceof SyntaxError) ? 'Linha ' + n + ' — ' : '') + t;
  }

  // janela do código completo: só um textarea, preenchido pelo bloco que a abriu
  window.appvmapcodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vmp-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.wrap = 'off';
    ta.setAttribute('aria-label', 'Código completo');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvmap = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML =
      '<div class="vmp">' +
        '<div class="vmp-area"><pre class="vmp-hl" aria-hidden="true"></pre>' +
          '<textarea class="vmp-ta" aria-label="Código do loop" wrap="off" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea></div>' +
        '<div class="vmp-info" role="status"></div>' +
      '</div>';
    var raiz = el.querySelector('.vmp'), hl = el.querySelector('.vmp-hl'), ta = el.querySelector('.vmp-ta'), elInfo = el.querySelector('.vmp-info');
    ta.value = params.codigo === undefined || params.codigo === null ? PADRAO : String(params.codigo);

    var miolo = ta.value;                // o código em vigor: só muda quando a digitação para
    var dados = null, aviso = 'No Data'; // aviso: o que mostrar quando não há dados válidos
    var origemAtual = null, espera = 0;
    var enviou = false;                  // se a última saída enviada veio de uma execução

    // ---- editor ----
    function rolar() { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; }
    function pintar() {
      var escuro = fundoEscuro(raiz);
      raiz.classList.toggle('escuro', escuro);
      raiz.classList.toggle('claro', !escuro);
      hl.innerHTML = realcar(ta.value) + '\n';
      rolar();
    }
    ta.addEventListener('scroll', rolar);
    ta.addEventListener('input', function () {
      pintar();
      clearTimeout(espera);
      espera = setTimeout(usarTexto, PAUSA);
    });
    ta.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (e.isComposing) return;
      if (mod && e.key === 'Enter') { e.preventDefault(); usarTexto(); }
      else if (mod && (e.key === '/' || e.code === 'Slash')) { e.preventDefault(); mudarLinhas(ta, comentar); }
      else if (e.key === 'Tab' && !mod && !e.altKey) {
        e.preventDefault();
        if (e.shiftKey) mudarLinhas(ta, function (ls) { return ls.map(function (l) { return l.replace(/^( {1,2}|\t)/, ''); }); });
        else if (ta.selectionStart === ta.selectionEnd) inserir(ta, '  ');
        else mudarLinhas(ta, function (ls) { return ls.map(function (l) { return l && '  ' + l; }); });
      }
      else if (e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) { e.preventDefault(); novaLinha(ta); }
    });
    // o tema do canvas mudou: refaz o realce com as cores do tema novo
    new MutationObserver(function (_, obs) { if (el.isConnected) pintar(); else obs.disconnect(); })
      .observe(document.documentElement, { attributes: true });

    // ---- rodar e enviar ----
    function info(t, erro) { elInfo.textContent = elInfo.title = t; elInfo.classList.toggle('erro', !!erro); }
    function esvaziar() { if (enviou) { enviou = false; saida.send([]); } }
    function usarTexto() {
      clearTimeout(espera); espera = 0;
      miolo = ta.value;
      atualizarCodigo();
      rodar(false);
    }
    function rodar(dadosNovos) {
      var r;
      try {
        var fn = compilar(miolo);
        if (!dados) { info(aviso); esvaziar(); return; }
        r = fn(structuredClone(dados)) || [];
      } catch (e) {
        // código com erro: mantém o último resultado enquanto se digita; com dados novos, esvazia,
        // para não deixar adiante o resultado dos dados antigos
        info(mensagem(e, miolo), true);
        if (dadosNovos) esvaziar();
        return;
      }
      if (saida.send(r) === false) { info('dataout não pode conter funções nem elementos do DOM', true); if (dadosNovos) esvaziar(); return; }
      enviou = true;
      info(dados.length + ' → ' + r.length + (r.length === 1 ? ' linha' : ' linhas'));
    }

    // ---- código completo ----
    function acharCodigo() {
      return Array.prototype.find.call(document.querySelectorAll('.vmp-codigo'), function (t) { return t.dataset.de === win.dataset.name; });
    }
    function atualizarCodigo() { var t = acharCodigo(); if (t) t.value = completo(miolo); }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      if (!acharCodigo()) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvmapcodigo', { de: nome }, Math.max(w, 620), 470, x, y + h + 26); // logo abaixo do bloco
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var t = acharCodigo(), r = t.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== t || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }
    var aba = win.querySelector('.doc-tab');
    if (aba) {
      var bt = document.createElement('button');
      bt.className = 'win-max vmp-abrir'; // win-max: mesmo estilo dos outros botões, e a aba não arrasta a partir dele
      bt.title = 'Mostrar o código completo, com o loop';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      aba.appendChild(bt);
    }

    // ---- ligações com outras janelas ----
    function receber(d) {
      dados = Array.isArray(d) && d.length ? d : null;
      aviso = d === undefined || d === null || Array.isArray(d) ? 'No Data' : 'Wrong Data Format';
      rodar(true);
    }
    var saida = window.dataout(id, 'map');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
    pintar();
    rodar(false);
  };

  window.vmap = function (titulo, codigo, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'map ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vmap: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.rundoc(titulo, 'appvmap', { codigo: codigo }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 200; win._minH = 130;
    return win;
  };
})();

//
// -- BLOCO VISUAL: BFILTER --------------------------------------------------------------
//
// Versão visual da bfilter() da DataT para o Canvas Infinito: recebe dados tabulares por datain,
// elimina as linhas sem dado na coluna escolhida e envia as demais por dataout.
//
// Uso:  vbfilter(titulo, col, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "bfilter 1", "bfilter 2"...
//       col         coluna inicial; se não existir nos dados recebidos, vale a primeira
//       w, h, x, y  tamanho e posição, como em run()
//
//       Ex.:  vbfilter("Com cor", "cor", 340, 120, 100, 100)
//
// Entrada:  array de objetos. As linhas não precisam ter todas os mesmos elementos: o select lista
//           as colunas encontradas em qualquer uma, e elemento ausente conta como sem dado.
// Saída:    array com as linhas que têm dado na coluna. Envia ao receber dados e ao trocar de coluna.
//
// Conta como sem dado: "", null e undefined. Os valores 0 e false são dados e ficam. Isso depende da
// comparação !== "" na bfilter; versões da DataT com != "" eliminam também 0 e false.
//
// O ícone </> no cabeçalho abre uma janela com a chamada equivalente na DataT.
//
(function () {
  'use strict';

  var LARGURA = 340, ALTURA = 120; // tamanho inicial, quando nenhum é informado
  var seq = 0;

  var CSS =
    '.vbl{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;color:var(--text);font-size:12px}' +
    '.vbl>select{flex:none;width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--text);' +
      'background:var(--win-bg);border:1px solid var(--text);border-radius:0}' +
    '.vbl>select:disabled{opacity:.4}' +
    '.vbl-info{flex:none;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    // o botão entra depois do de maximizar no DOM (o canvas procura o primeiro .win-max), mas aparece antes dele
    '.win-header-btns .vbl-abrir{order:-1;display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vbl-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vbl-css')) return;
    var s = document.createElement('style');
    s.id = 'vbl-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- cópia da bfilter() da DataT, para o bloco funcionar também sem ela ----
  const bfilter = function (arr, crit) {
    let newarr = [];
    let c = 0;
    for (let k = 0; k < arr.length; k++) {
      if (arr[k][crit] !== "" && arr[k][crit] != undefined) {
        newarr[c] = {};
        newarr[c] = arr[k];
        c++;
      }
    }
    return newarr;
  };

  // colunas encontradas em qualquer linha, ou null se não for um array de objetos
  function colunas(d) {
    if (!Array.isArray(d)) return null;
    var achadas = new Set();
    for (var i = 0; i < d.length; i++) {
      var r = d[i];
      if (r === null || typeof r !== 'object' || Array.isArray(r)) return null;
      for (var k of Object.keys(r)) achadas.add(k);
    }
    return achadas.size ? Array.from(achadas) : null;
  }

  // janela do código: só um textarea, preenchido pelo bloco que a abriu
  window.appvbfiltercodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vbl-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Código');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvbfilter = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML = '<div class="vbl"><select class="vbl-col" aria-label="Coluna" disabled></select><div class="vbl-info" role="status">No Data</div></div>';
    var elCol = el.querySelector('.vbl-col'), elInfo = el.querySelector('.vbl-info');

    var dados = null; // última tabela válida
    var col = params.col === undefined || params.col === null ? null : String(params.col);
    var origemAtual = null;
    var enviou = false; // se a última saída enviada veio de uma tabela válida

    // ---- filtrar e enviar ----
    function aplicar() {
      var r = bfilter(dados, col);
      elInfo.textContent = r.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');
      atualizarCodigo();
      enviou = true;
      saida.send(r);
    }
    function semTabela(msg) {
      dados = null;
      elCol.textContent = '';
      elCol.disabled = true;
      elInfo.textContent = msg;
      atualizarCodigo();
      if (enviou) { enviou = false; saida.send([]); } // não deixa adiante o resultado dos dados antigos
    }
    function receber(d) {
      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');
      var cols = colunas(d);
      if (!cols) return semTabela('Wrong Data Format');
      dados = d;
      if (cols.indexOf(col) === -1) col = cols[0]; // a coluna escolhida continua valendo se ainda existir
      elCol.textContent = '';
      cols.forEach(function (c) { elCol.add(new Option(c, c)); });
      elCol.value = col;
      elCol.disabled = false;
      aplicar();
    }
    elCol.addEventListener('change', function () { col = elCol.value; aplicar(); });

    // ---- código equivalente ----
    function acharCodigo() {
      return Array.prototype.find.call(document.querySelectorAll('.vbl-codigo'), function (t) { return t.dataset.de === win.dataset.name; });
    }
    function atualizarCodigo() {
      var ta = acharCodigo();
      if (ta) ta.value = dados ? 'bfilter(arr, ' + JSON.stringify(col) + ')' : '// ' + elInfo.textContent;
    }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      if (!acharCodigo()) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvbfiltercodigo', { de: nome }, w, 110, x, y + h + 26); // logo abaixo do bloco
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var ta = acharCodigo(), r = ta.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== ta || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }
    var botoes = win.querySelector('.win-header-btns');
    if (botoes) {
      var bt = document.createElement('button');
      bt.className = 'win-max vbl-abrir'; // win-max: mesmo estilo dos outros botões, e o cabeçalho não arrasta a partir dele
      bt.title = 'Mostrar o código: a chamada equivalente na DataT';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      botoes.appendChild(bt);
    }

    // ---- ligações com outras janelas ----
    var saida = window.dataout(id, 'bfilter');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
  };

  window.vbfilter = function (titulo, col, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'bfilter ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vbfilter: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.run(titulo, 'appvbfilter', { col: col }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 180; win._minH = 110;
    return win;
  };
})();

//
// -- BLOCO VISUAL: CFILTER --------------------------------------------------------------
//
// Versão visual da cfilter() da DataT para o Canvas Infinito: recebe dados tabulares por datain,
// mantém as linhas em que a coluna escolhida contém o texto (ou casa com a expressão regular) e
// as envia por dataout.
//
// Uso:  vcfilter(titulo, col, filtro, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "cfilter 1", "cfilter 2"...
//       col         coluna inicial; se não existir nos dados recebidos, vale a primeira
//       filtro      filtro inicial: texto ou expressão regular
//       w, h, x, y  tamanho e posição, como em run()
//
//       Ex.:  vcfilter("Aprovados", "status", "(.*)ok", 340, 180, 100, 100)
//             vcfilter(null, "produto", /^mesa/i)
//
// Entrada:  array de objetos. As linhas não precisam ter todas os mesmos elementos: o select lista
//           as colunas encontradas em qualquer uma.
// Saída:    array com as linhas selecionadas. Envia ao receber dados, ao trocar de coluna e quando o
//           filtro muda (na pausa da digitação ou com Enter).
//
// O texto é sempre lido como expressão regular, sem diferenciar maiúsculas, como na cfilter: "."
// vale qualquer caractere, e para procurar "c++" escreve-se "c\+\+". Também pode ser digitado entre
// barras, /^mesa/; as opções depois da barra são ignoradas, porque a cfilter sempre usa só "i".
//
// Linhas sem dado na coluna ("", null e undefined) ficam sempre de fora, mesmo com o filtro vazio.
// Os valores 0 e false são dados. Isso depende da comparação !== "" na cfilter; versões da DataT com
// != "" eliminam também 0 e false.
//
// O ícone </> no cabeçalho abre uma janela com a chamada equivalente na DataT.
//
(function () {
  'use strict';

  var LARGURA = 340, ALTURA = 180; // tamanho inicial, quando nenhum é informado
  var PAUSA = 200;                 // ms sem digitar antes de aplicar o filtro
  var seq = 0;

  var CSS =
    '.vcf{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;color:var(--text);font-size:12px}' +
    '.vcf>select,.vcf>input{flex:none;width:100%;height:28px;margin:0;padding:0 6px;font:inherit;color:var(--text);' +
      'background:var(--win-bg);border:1px solid var(--text);border-radius:0}' +
    '.vcf>select:disabled{opacity:.4}' +
    '.vcf>input::placeholder{color:var(--muted);opacity:1}' +
    '.vcf>hr{flex:none;width:100%;height:0;margin:5px 0;border:0;border-top:1px solid var(--win-border)}' +
    '.vcf-info{flex:none;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    // o botão entra depois do de maximizar no DOM (o canvas procura o primeiro .win-max), mas aparece antes dele
    '.win-header-btns .vcf-abrir{order:-1;display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vcf-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vcf-css')) return;
    var s = document.createElement('style');
    s.id = 'vcf-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- cópia da cfilter() da DataT, para o bloco funcionar também sem ela ----
  const cfilter = function (arr, crit, regex) {
    let newarr = [];

    let patt = new RegExp(regex, "i");

    let c = 0;
    for (let k = 0; k < arr.length; k++) {
      if (
        arr[k][crit] !== "" &&
        arr[k][crit] != undefined &&
        patt.test(arr[k][crit])
      ) {
        newarr[c] = {};
        newarr[c] = arr[k];
        c++;
      }
    }
    return newarr;
  };

  // o filtro digitado e como ele se escreve em código; null se a expressão regular for inválida
  function lerFiltro(texto) {
    var m = /^\s*\/(.+)\/[a-z]*\s*$/.exec(texto);
    try {
      var r = new RegExp(m ? m[1] : texto, 'i');
      return { valor: m ? m[1] : texto, codigo: m ? String(r) : JSON.stringify(texto) };
    } catch (e) { return null; }
  }

  // colunas encontradas em qualquer linha, ou null se não for um array de objetos
  function colunas(d) {
    if (!Array.isArray(d)) return null;
    var achadas = new Set();
    for (var i = 0; i < d.length; i++) {
      var r = d[i];
      if (r === null || typeof r !== 'object' || Array.isArray(r)) return null;
      for (var k of Object.keys(r)) achadas.add(k);
    }
    return achadas.size ? Array.from(achadas) : null;
  }

  // janela do código: só um textarea, preenchido pelo bloco que a abriu
  window.appvcfiltercodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vcf-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', 'Código');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvcfilter = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML = '<div class="vcf"><select class="vcf-col" aria-label="Coluna" disabled></select><hr>' +
      '<input type="text" class="vcf-filtro" aria-label="Filtro" placeholder="text or /regex/" spellcheck="false" autocomplete="off" autocapitalize="off">' +
      '<div class="vcf-info" role="status">No Data</div></div>';
    var elCol = el.querySelector('.vcf-col'), elFiltro = el.querySelector('.vcf-filtro'), elInfo = el.querySelector('.vcf-info');
    elFiltro.value = params.filtro === undefined || params.filtro === null ? '' : String(params.filtro);

    var dados = null; // última tabela válida
    var col = params.col === undefined || params.col === null ? null : String(params.col);
    var origemAtual = null, espera = 0;
    var enviou = false; // se a última saída enviada veio de uma tabela válida

    // ---- filtrar e enviar ----
    function esvaziar() { if (enviou) { enviou = false; saida.send([]); } } // não deixa adiante o resultado dos dados antigos
    function aplicar(dadosNovos) {
      clearTimeout(espera); espera = 0;
      var f = lerFiltro(elFiltro.value);
      if (dados && !f) {
        // filtro ainda incompleto (ex.: um parêntese aberto): mantém o último resultado enquanto se digita
        elInfo.textContent = 'Invalid Pattern';
        atualizarCodigo();
        if (dadosNovos) esvaziar();
        return;
      }
      if (!dados) return;
      var r = cfilter(dados, col, f.valor);
      elInfo.textContent = r.length + ' de ' + dados.length + (dados.length === 1 ? ' linha' : ' linhas');
      atualizarCodigo();
      enviou = true;
      saida.send(r);
    }
    function semTabela(msg) {
      dados = null;
      elCol.textContent = '';
      elCol.disabled = true;
      elInfo.textContent = msg;
      atualizarCodigo();
      esvaziar();
    }
    function receber(d) {
      if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return semTabela('No Data');
      var cols = colunas(d);
      if (!cols) return semTabela('Wrong Data Format');
      dados = d;
      if (cols.indexOf(col) === -1) col = cols[0]; // a coluna escolhida continua valendo se ainda existir
      elCol.textContent = '';
      cols.forEach(function (c) { elCol.add(new Option(c, c)); });
      elCol.value = col;
      elCol.disabled = false;
      aplicar(true);
    }
    elCol.addEventListener('change', function () { col = elCol.value; aplicar(false); });
    elFiltro.addEventListener('input', function () {
      clearTimeout(espera);
      espera = setTimeout(function () { aplicar(false); }, PAUSA);
    });
    elFiltro.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) aplicar(false); });

    // ---- código equivalente ----
    function acharCodigo() {
      return Array.prototype.find.call(document.querySelectorAll('.vcf-codigo'), function (t) { return t.dataset.de === win.dataset.name; });
    }
    function atualizarCodigo() {
      var ta = acharCodigo();
      var f = lerFiltro(elFiltro.value);
      if (ta) ta.value = dados && f ? 'cfilter(arr, ' + JSON.stringify(col) + ', ' + f.codigo + ')' : '// ' + elInfo.textContent;
    }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      if (!acharCodigo()) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvcfiltercodigo', { de: nome }, w, 110, x, y + h + 26); // logo abaixo do bloco
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var ta = acharCodigo(), r = ta.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== ta || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }
    var botoes = win.querySelector('.win-header-btns');
    if (botoes) {
      var bt = document.createElement('button');
      bt.className = 'win-max vcf-abrir'; // win-max: mesmo estilo dos outros botões, e o cabeçalho não arrasta a partir dele
      bt.title = 'Mostrar o código: a chamada equivalente na DataT';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      botoes.appendChild(bt);
    }

    // ---- ligações com outras janelas ----
    var saida = window.dataout(id, 'cfilter');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
  };

  window.vcfilter = function (titulo, col, filtro, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'cfilter ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vcfilter: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.run(titulo, 'appvcfilter', { col: col, filtro: filtro }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 180; win._minH = 166;
    return win;
  };
})();

//
// -- BLOCO VISUAL: RESCALE --------------------------------------------------------------
//
// Versão visual da rescale() da DataT para o Canvas Infinito: converte valores de uma escala para
// outra. Cada linha é uma escala; as duas bolinhas de cada linha são o par de referências, e o
// polígono liga as referências correspondentes. Recebe dados por datain e envia o resultado por dataout.
//
// Uso:  vrescale(titulo, de, para, col, w, h, x, y)      (todos opcionais; null = padrão)
//
//       titulo      título da janela; sem ele: "rescale 1", "rescale 2"...
//       de          par de referências da escala de origem (linha de cima); sem ele: [0, 100]
//       para        par de referências da escala de destino (linha de baixo); sem ele: [0, 100]
//       col         coluna a converter, quando a entrada for uma tabela; se não existir nos dados,
//                   vale a primeira coluna numérica
//       w, h, x, y  tamanho e posição, como em rundoc()
//
//       Ex.:  vrescale("Preço em %", [0, 3000], [0, 100], "preco")
//             vrescale(null, [0, 100], [250, 260])      50 -> 255, 200 -> 270
//
// Entrada e saída:
//   um número              -> o número convertido; o gráfico mostra o valor e o resultado
//   array de números       -> array com cada número convertido
//   array de objetos       -> as mesmas linhas, com a coluna escolhida convertida
// Valores vazios ("", null, undefined) passam como estão. Texto numérico ("12.5") é convertido e sai
// como número. Qualquer outro valor dá "Wrong Data Format"; referências de origem iguais, "Invalid Scale".
//
// Nas bolinhas: arrastar muda a referência; clicar no número e digitar também. As linhas se
// reajustam ao soltar. As duas linhas usam a mesma régua, do menor ao maior dos quatro valores
// (e do valor e do resultado, quando a entrada é um número), para mostrar a diferença entre as escalas.
//
// O ícone </> na aba abre uma janela com o código equivalente na DataT, com o loop quando for o caso.
//
(function () {
  'use strict';

  var LARGURA = 460, ALTURA = 230; // tamanho inicial, quando nenhum é informado
  var PAD = 10;                    // distância das pontas das linhas às bordas (cabe a bolinha)
  var TOPO = 30;                   // distância das linhas às bordas de cima e de baixo (cabem os números)
  var seq = 0;

  var CSS =
    '.vrs{position:absolute;inset:0;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:hidden;' +
      'color:var(--text);font-size:12px;user-select:none;-webkit-user-select:none}' +
    '.vrs [hidden]{display:none!important}' +
    '.vrs-col{flex:none;width:100%;height:26px;padding:0 6px;font:inherit;color:var(--text);background:var(--win-bg);' +
      'border:1px solid var(--text);border-radius:0}' +
    '.vrs-palco{position:relative;flex:1;min-height:80px;touch-action:none;overflow:hidden}' +
    '.vrs-palco>svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible}' +
    '.vrs-rot{position:absolute;inset:0;pointer-events:none}' +
    '.vrs-rot>*{position:absolute;height:18px;line-height:16px;font:inherit;font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '.vrs-ref{pointer-events:auto;padding:0 2px;color:var(--accent);background:transparent;border:1px solid transparent;' +
      'border-radius:0;outline:none;text-align:center;cursor:text}' +
    '.vrs-ref:hover{border-bottom-color:var(--accent)}' +
    '.vrs-ref:focus{color:var(--text);background:var(--win-bg);border-color:var(--text);user-select:text;-webkit-user-select:text}' +
    '.vrs-val{padding:1px 3px;font-weight:600}' +
    '.vrs-info{flex:none;line-height:16px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.doc-tab .vrs-abrir{display:flex;align-items:center;justify-content:center;padding:0}' +
    '.vrs-codigo{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:8px;border:0;outline:none;resize:none;' +
      'background:transparent;color:var(--text);font:13px/20px "Fira Code","JetBrains Mono",Menlo,Consolas,monospace}';

  function injetarCSS() {
    if (document.getElementById('vrs-css')) return;
    var s = document.createElement('style');
    s.id = 'vrs-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---- cópia da rescale() da DataT, para o bloco funcionar também sem ela ----
  const rescale = function ([a, b], [c, d]) {
    return function (e) {
      return ((e - a) / (b - a)) * (d - c) + c;
    };
  };

  // número de verdade ou texto que é inteiramente um número ("12.5"); senão NaN
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    if (typeof v === 'string' && /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) return parseFloat(v);
    return NaN;
  }
  function vazio(v) { return v === '' || v === null || v === undefined; }
  function serve(v) { return vazio(v) || !isNaN(num(v)); }
  function texto(v) { return String(Number(v.toPrecision(12))); }
  // número por extenso, sem expoente, para o código gerado
  function literal(v) { return v.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }); }

  function lerPar(p, nome) {
    if (p === undefined || p === null) return [0, 100];
    if (Array.isArray(p) && p.length === 2 && !isNaN(num(p[0])) && !isNaN(num(p[1]))) return [num(p[0]), num(p[1])];
    console.warn('vrescale: "' + nome + '" deve ser um par de números, como [0, 100]. Usando [0, 100].');
    return [0, 100];
  }

  // número, lista de valores simples, tabela (array de objetos), vazio ou errado
  function classificar(d) {
    if (d === undefined || d === null || (Array.isArray(d) && !d.length)) return 'vazio';
    if (!Array.isArray(d)) return isNaN(num(d)) ? 'errado' : 'numero';
    if (d.every(function (v) { return v === null || typeof v !== 'object'; })) return 'lista';
    if (d.every(function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); })) return 'tabela';
    return 'errado';
  }
  function colunas(d) {
    var achadas = new Set();
    d.forEach(function (r) { Object.keys(r).forEach(function (k) { achadas.add(k); }); });
    return Array.from(achadas);
  }
  function colunaNumerica(d, c) {
    return d.every(function (r) { return serve(r[c]); }) && d.some(function (r) { return !vazio(r[c]); });
  }

  // janela do código: só um textarea, preenchido pelo bloco que a abriu
  window.appvrescalecodigo = function (id, p) {
    injetarCSS();
    var el = document.getElementById(id), ta = document.createElement('textarea');
    el.style.position = 'relative';
    ta.className = 'vrs-codigo';
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.wrap = 'off';
    ta.setAttribute('aria-label', 'Código');
    ta.dataset.de = p.de;
    el.appendChild(ta);
  };

  window.appvrescale = function (id, params) {
    params = params || {};
    var el = document.getElementById(id), win = el.closest('.win');
    injetarCSS();
    el.style.position = 'relative';
    el.innerHTML =
      '<div class="vrs">' +
        '<select class="vrs-col" aria-label="Coluna" hidden></select>' +
        '<div class="vrs-palco"><svg aria-hidden="true"></svg><div class="vrs-rot">' +
          '<input class="vrs-ref" aria-label="Origem, referência 1" spellcheck="false" autocomplete="off">' +
          '<input class="vrs-ref" aria-label="Origem, referência 2" spellcheck="false" autocomplete="off">' +
          '<input class="vrs-ref" aria-label="Destino, referência 1" spellcheck="false" autocomplete="off">' +
          '<input class="vrs-ref" aria-label="Destino, referência 2" spellcheck="false" autocomplete="off">' +
          '<span class="vrs-val" hidden></span><span class="vrs-val" hidden></span>' +
        '</div></div>' +
        '<div class="vrs-info" role="status">No Data</div>' +
      '</div>';
    var elCol = el.querySelector('.vrs-col'), palco = el.querySelector('.vrs-palco'), svg = palco.querySelector('svg');
    var elInfo = el.querySelector('.vrs-info');
    var rotRef = el.querySelectorAll('.vrs-ref'), rotVal = el.querySelectorAll('.vrs-val');

    var refs = [lerPar(params.de, 'de'), lerPar(params.para, 'para')]; // [linha][bolinha]
    var dom = [[0, 1], [0, 1]];          // trecho mostrado em cada linha (o mesmo nas duas)
    var dado, tipo = 'vazio', col = params.col === undefined || params.col === null ? null : String(params.col);
    var origemAtual = null, enviou = false, arrasto = null, quadro = 0, editando = -1, antesDeEditar = 0;

    function escalaValida() { return refs[0][0] !== refs[0][1]; }
    function conv() { return rescale(refs[0], refs[1]); }
    function dadoValido() {
      if (tipo === 'numero') return true;
      if (tipo === 'lista') return dado.every(serve);
      if (tipo === 'tabela') return dado.every(function (r) { return serve(r[col]); });
      return false;
    }
    // valor de entrada e resultado, quando a entrada é um número
    function valorUnico() {
      if (tipo !== 'numero' || !escalaValida()) return null;
      var v = num(dado);
      return [v, conv()(v)];
    }

    // ---- escala das linhas ----
    // as duas linhas usam a mesma régua, do menor ao maior dos quatro valores de referência (e do
    // valor e do resultado, quando a entrada é um número), para o polígono mostrar a diferença
    // entre as escalas
    function ajustar() {
      var u = valorUnico(), vs = refs[0].concat(refs[1], u || []);
      var lo = Math.min.apply(null, vs), hi = Math.max.apply(null, vs);
      var amp = hi - lo || Math.abs(hi) || 1;
      dom[0] = dom[1] = [lo - amp * 0.06, hi + amp * 0.06];
    }
    function largura() { return palco.offsetWidth; }
    function X(l, v) { var d = dom[l]; return PAD + (v - d[0]) / (d[1] - d[0]) * (largura() - 2 * PAD); }
    function Y(l) { return l === 0 ? TOPO : palco.offsetHeight - TOPO; }

    // ---- desenho ----
    function colocar(itens, topo, W) { // números lado a lado, sem se sobrepor, dentro do palco
      itens.forEach(function (i) { i.w = i.el.offsetWidth; i.x = i.cx - i.w / 2; });
      itens.sort(function (a, b) { return a.cx - b.cx; });
      var k, lim;
      for (k = 1; k < itens.length; k++) itens[k].x = Math.max(itens[k].x, itens[k - 1].x + itens[k - 1].w + 4);
      for (k = itens.length - 1, lim = W; k >= 0; k--) { itens[k].x = Math.min(itens[k].x, lim - itens[k].w); lim = itens[k].x - 4; }
      for (k = 0, lim = 0; k < itens.length; k++) { itens[k].x = Math.max(itens[k].x, lim); lim = itens[k].x + itens[k].w + 4; }
      itens.forEach(function (i) { i.el.style.left = i.x + 'px'; i.el.style.top = topo + 'px'; });
    }
    function desenhar() {
      var W = largura(), H = palco.offsetHeight;
      if (!W || !H) return;
      var y0 = Y(0), y1 = Y(1), u = valorUnico();
      var a = refs[0].map(function (v) { return X(0, v); }), b = refs[1].map(function (v) { return X(1, v); });
      var p = id + '-pat', s = '';
      s += '<defs><pattern id="' + p + '" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
        '<rect width="1" height="4" style="fill:var(--accent)"/></pattern></defs>';
      s += '<polygon points="' + [a[0], y0, a[1], y0, b[1], y1, b[0], y1].join(' ') + '" fill="url(#' + p + ')" ' +
        'style="stroke:var(--accent);stroke-width:1;stroke-linejoin:round"/>';
      s += '<line x1="' + PAD + '" x2="' + (W - PAD) + '" y1="' + y0 + '" y2="' + y0 + '" style="stroke:var(--text);stroke-width:1"/>';
      s += '<line x1="' + PAD + '" x2="' + (W - PAD) + '" y1="' + y1 + '" y2="' + y1 + '" style="stroke:var(--text);stroke-width:1"/>';
      if (u) {
        var ux = [X(0, u[0]), X(1, u[1])];
        s += '<line x1="' + ux[0] + '" y1="' + y0 + '" x2="' + ux[1] + '" y2="' + y1 + '" style="stroke:var(--text);stroke-width:2.5"/>';
        ux.forEach(function (x, l) { s += '<circle cx="' + x + '" cy="' + Y(l) + '" r="5" style="fill:var(--text);stroke:var(--win-bg);stroke-width:1.5"/>'; });
      }
      [a, b].forEach(function (xs, l) {
        xs.forEach(function (x) { s += '<circle cx="' + x + '" cy="' + Y(l) + '" r="6" style="fill:var(--accent);stroke:var(--win-bg);stroke-width:1.5"/>'; });
      });
      svg.innerHTML = s;

      // números: referências em cor de destaque (editáveis), valor e resultado em negrito
      rotRef.forEach(function (r, i) {
        if (i !== editando) r.value = texto(refs[i >> 1][i & 1]);
        r.style.width = Math.max(2, r.value.length) + 1.5 + 'ch';
      });
      rotVal.forEach(function (r, l) { r.hidden = !u; if (u) r.textContent = texto(u[l]); });
      [0, 1].forEach(function (l) {
        var itens = [0, 1].map(function (k) { return { el: rotRef[l * 2 + k], cx: X(l, refs[l][k]) }; });
        if (u) itens.push({ el: rotVal[l], cx: X(l, u[l]) });
        colocar(itens, l === 0 ? y0 - 24 : y1 + 6, W);
      });
    }

    // ---- resultado ----
    function esvaziar() { if (enviou) { enviou = false; saida.send([]); } }
    function aplicar(dadosNovos) {
      if (quadro) { cancelAnimationFrame(quadro); quadro = 0; }
      var msg = tipo === 'vazio' ? 'No Data' : !dadoValido() ? 'Wrong Data Format' : !escalaValida() ? 'Invalid Scale' : null;
      atualizarCodigo();
      if (msg) {
        elInfo.textContent = msg;
        // escala inválida durante a edição: mantém o último resultado; com dados novos, esvazia
        if (msg !== 'Invalid Scale' || dadosNovos) esvaziar();
        return;
      }
      var f = conv(), r;
      if (tipo === 'numero') {
        r = f(num(dado));
        elInfo.textContent = texto(num(dado)) + ' → ' + texto(r);
      } else if (tipo === 'lista') {
        r = dado.map(function (v) { return vazio(v) ? v : f(num(v)); });
        elInfo.textContent = r.length + (r.length === 1 ? ' valor' : ' valores');
      } else {
        r = dado.map(function (linha) {
          var n = Object.assign({}, linha);
          if (!vazio(linha[col])) n[col] = f(num(linha[col]));
          return n;
        });
        elInfo.textContent = r.length + (r.length === 1 ? ' linha' : ' linhas');
      }
      enviou = true;
      saida.send(r);
    }
    // durante o arraste, no máximo um envio por quadro de tela
    function agendar() { if (!quadro) quadro = requestAnimationFrame(function () { quadro = 0; aplicar(false); }); }

    // ---- arrastar as bolinhas ----
    function ponto(e) {
      var r = palco.getBoundingClientRect(), s = palco.offsetWidth / r.width; // desconta o zoom do canvas
      return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s };
    }
    function bolinha(e) {
      var p = ponto(e), melhor = null, dist = e.pointerType === 'touch' ? 22 : 12;
      [0, 1].forEach(function (l) {
        [0, 1].forEach(function (k) {
          var d = Math.hypot(p.x - X(l, refs[l][k]), p.y - Y(l));
          if (d < dist) { dist = d; melhor = [l, k]; }
        });
      });
      return melhor;
    }
    function arred(v, l) { // passo menor que 1px da linha
      var amp = dom[l][1] - dom[l][0];
      var c = Math.min(15, -Math.floor(Math.log10(amp / (largura() - 2 * PAD))));
      var f = Math.pow(10, Math.abs(c));
      return c < 0 ? Math.round(v / f) * f : Number(v.toFixed(c));
    }
    palco.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || arrasto || e.target.tagName === 'INPUT') return;
      var b = bolinha(e);
      if (!b) return;
      e.preventDefault();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      palco.setPointerCapture(e.pointerId);
      arrasto = { id: e.pointerId, l: b[0], k: b[1] };
    });
    palco.addEventListener('pointermove', function (e) {
      if (!arrasto) { palco.style.cursor = bolinha(e) ? 'ew-resize' : ''; return; }
      if (e.pointerId !== arrasto.id) return;
      var l = arrasto.l, d = dom[l], x = ponto(e).x;
      var v = d[0] + (x - PAD) / (largura() - 2 * PAD) * (d[1] - d[0]);
      v = arred(Math.max(d[0], Math.min(d[1], v)), l);
      if (v === refs[l][arrasto.k]) return;
      refs[l][arrasto.k] = v;
      desenhar();
      agendar();
    });
    function soltar(e) {
      if (!arrasto || e.pointerId !== arrasto.id) return;
      arrasto = null;
      ajustar(); // a linha se reajusta às referências novas
      desenhar();
      aplicar(false);
    }
    palco.addEventListener('pointerup', soltar);
    palco.addEventListener('pointercancel', soltar);

    // ---- digitar nos números ----
    rotRef.forEach(function (r, i) {
      var l = i >> 1, k = i & 1;
      r.addEventListener('focus', function () { editando = i; antesDeEditar = refs[l][k]; r.select(); });
      r.addEventListener('input', function () {
        var v = num(r.value);
        if (isNaN(v)) return;
        refs[l][k] = v; // a bolinha pula para o valor digitado
        ajustar(); desenhar(); aplicar(false);
      });
      r.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') r.blur();
        else if (e.key === 'Escape') { refs[l][k] = antesDeEditar; r.blur(); }
      });
      r.addEventListener('blur', function () { editando = -1; ajustar(); desenhar(); aplicar(false); });
    });

    // ---- código equivalente ----
    function codigo() {
      var c = 'let conv = rescale([' + refs[0].map(literal).join(', ') + '], [' + refs[1].map(literal).join(', ') + ']);';
      if (!escalaValida() || tipo === 'vazio' || !dadoValido()) return c;
      if (tipo === 'numero') return c + '\nlet result = conv(n);';
      var lp = '\nlet newarr = [];\nfor (let i = 0; i < arr.length; i++) {\n';
      if (tipo === 'lista') return c + lp + '  newarr[i] = arr[i] === "" || arr[i] == null ? arr[i] : conv(arr[i]);\n}';
      var v = 'arr[i][' + JSON.stringify(col) + ']';
      return c + lp + '  newarr[i] = Object.assign({}, arr[i]);\n' +
        '  if (' + v + ' !== "" && ' + v + ' != undefined) newarr[i][' + JSON.stringify(col) + '] = conv(' + v + ');\n}';
    }
    function acharCodigo() {
      return Array.prototype.find.call(document.querySelectorAll('.vrs-codigo'), function (t) { return t.dataset.de === win.dataset.name; });
    }
    function atualizarCodigo() { var t = acharCodigo(); if (t) t.value = codigo(); }
    function abrirCodigo() {
      var nome = win.dataset.name, titulo = 'Código ' + nome;
      if (!acharCodigo()) {
        var g = win.classList.contains('maximized') && win._restore ? win._restore : win.style;
        var x = parseFloat(g.left), y = parseFloat(g.top), w = parseFloat(g.width), h = parseFloat(g.height);
        window.run(titulo, 'appvrescalecodigo', { de: nome }, Math.max(w, 560), 170, x, y + h + 26); // logo abaixo do bloco
        if (window.connect) window.connect(nome, titulo);
      }
      atualizarCodigo();
      // traz para a vista se estiver fora da tela, atrás de outra janela ou sob o bloco maximizado
      var t = acharCodigo(), r = t.getBoundingClientRect();
      var topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (window.center && (topo !== t || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) window.center(titulo);
    }
    var aba = win.querySelector('.doc-tab');
    if (aba) {
      var bt = document.createElement('button');
      bt.className = 'win-max vrs-abrir'; // win-max: mesmo estilo dos outros botões, e a aba não arrasta a partir dele
      bt.title = 'Mostrar o código: a rescale da DataT com os parâmetros atuais';
      bt.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/></svg>';
      bt.addEventListener('click', function (e) { e.stopPropagation(); abrirCodigo(); });
      aba.appendChild(bt);
    }

    // ---- dados recebidos ----
    function receber(d) {
      dado = d;
      tipo = classificar(d);
      elCol.hidden = tipo !== 'tabela';
      if (tipo === 'tabela') {
        var cols = colunas(d);
        if (cols.indexOf(col) === -1) col = cols.filter(function (c) { return colunaNumerica(d, c); })[0] || cols[0];
        elCol.textContent = '';
        cols.forEach(function (c) { elCol.add(new Option(c, c)); });
        elCol.value = col;
      }
      ajustar();
      desenhar();
      aplicar(true);
    }
    elCol.addEventListener('change', function () { col = elCol.value; aplicar(false); });

    var saida = window.dataout(id, 'rescale');
    var entrada = window.datain(id, {
      data: function (d, origem) { origemAtual = origem.title; receber(d); },
      disconnect: function (origem) {
        if (origem.title !== origemAtual) return;
        // se houver outra janela ligada, passa a usar o dado dela
        var resto = entrada.all(), t = Object.keys(resto).pop();
        origemAtual = t === undefined ? null : t;
        receber(t === undefined ? undefined : resto[t]);
      }
    });
    new ResizeObserver(desenhar).observe(palco);
    ajustar();
    desenhar();
  };

  window.vrescale = function (titulo, de, para, col, w, h, x, y) {
    var existe = function (t) { return window.exist && window.exist(t); };
    titulo = titulo === undefined || titulo === null ? '' : String(titulo).trim();
    if (!titulo) { do { titulo = 'rescale ' + (++seq); } while (existe(titulo)); }
    else if (existe(titulo)) { // títulos iguais confundiriam linkdata, connect e a janela do código
      var base = titulo, k = 1;
      do { titulo = base + ' ' + (++k); } while (existe(titulo));
      console.warn('vrescale: já existe uma janela "' + base + '"; a nova se chama "' + titulo + '".');
    }
    var pos = [w, h, x, y].map(function (v) { return v === null ? undefined : v; });
    var semPos = pos.every(function (v) { return v === undefined; });
    if (!semPos) {
      if (pos[0] === undefined) pos[0] = LARGURA;
      if (pos[1] === undefined) pos[1] = ALTURA;
    }
    var win = window.rundoc(titulo, 'appvrescale', { de: de, para: para, col: col }, pos[0], pos[1], pos[2], pos[3]);
    // sem tamanho informado nem posição já gravada para este título: abre compacta, no mesmo centro
    var gravada = null;
    try { gravada = localStorage.getItem('infcanvas:' + titulo.toLowerCase()); } catch (e) {}
    if (semPos && !gravada) {
      var s = win.style;
      s.left = parseFloat(s.left) + (parseFloat(s.width) - LARGURA) / 2 + 'px';
      s.top = parseFloat(s.top) + (parseFloat(s.height) - ALTURA) / 2 + 'px';
      s.width = LARGURA + 'px';
      s.height = ALTURA + 'px';
    }
    win._minW = 220; win._minH = 150;
    return win;
  };
})();