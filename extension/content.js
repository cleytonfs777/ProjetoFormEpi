/* CBMMG - Controle de EPIs v2.1
   - Injeta item "Controle EPIs" no menu da intranet.
   - Clique redireciona para /dashboard; após reload, monta o formulário.
   - Layout em duas colunas; cada item de EPI agrupado visualmente. */

(() => {
  "use strict";
  const FLAG = "cbmmg_epi_abrir";
  const DASHBOARD = "https://intranet.bombeiros.mg.gov.br/dashboard";

  // ======================== OPÇÕES ========================
  const OPT_PG = [
    ["SD","SD - Soldado de 1ª Classe"],["CB","CB - Cabo"],
    ["3S","3S - 3º Sargento"],["2S","2S - 2º Sargento"],["1S","1S - 1º Sargento"],
    ["SUBT","SUBT - Subtenente"],["ASP","ASP - Aspirante"],
    ["2TEN","2TEN - 2º Tenente"],["1TEN","1TEN - 1º Tenente"],["CAP","CAP - Capitão"],
    ["MAJ","MAJ - Major"],["TC","TC - Tenente-Coronel"],["CEL","CEL - Coronel"],
  ];
  const OPT_COTURNO   = ["36","37","38","39","40","41","42","43","44","45","46"];
  const OPT_LUVA      = ["5 - XPP","6 - PP","7 - P","8 - M","9 - G","10 - GG"];
  const OPT_POSSUI    = ["POSSUI","NÃO POSSUI"];
  const OPT_CONSERV   = ["ÓTIMO","BOM","RAZOÁVEL","RUIM"];
  const OPT_COR_CAP   = ["AMARELO","VERMELHO","BRANCO"];
  const OPT_COR_CIURB = ["GOLD","PRETO"];

  // ======================== CAMPOS ========================
  // Readonly (identificação)
  const READONLY = [
    { key:"num_bm",             label:"Nº BM",              type:"text" },
    { key:"posto_grad",         label:"P/G",                 type:"select", options:OPT_PG },
    { key:"descricao_quadro",   label:"Descrição / Quadro",  type:"text" },
    { key:"nome_completo",      label:"Nome completo",       type:"text" },
    { key:"ativo_inativo",      label:"Ativo/Inativo",       type:"text" },
    { key:"situacao_funcional", label:"Situação Funcional",  type:"text" },
    { key:"unidade_principal",  label:"Unidade Principal",   type:"text" },
    { key:"unidade_lotacao",    label:"Unidade / Lotação",   type:"text" },
  ];

  // Dados gerais (editáveis)
  const DADOS_GERAIS = [
    { key:"tam_coturno",          label:"Tam. Coturno",              type:"select", options:OPT_COTURNO },
    { key:"tam_luva_salvamento",  label:"Tam. Luva de Salvamento",   type:"select", options:OPT_LUVA },
    { key:"tam_luva_incendio",    label:"Tam. Luva de Incêndio",     type:"select", options:OPT_LUVA },
    { key:"altura_cm",            label:"Altura (cm)",               type:"number" },
    { key:"peito_cm",             label:"Peito (cm)",                type:"number" },
    { key:"cintura_cm",           label:"Cintura (cm)",              type:"number" },
    { key:"quadril_cm",           label:"Quadril (cm)",              type:"number" },
  ];

  // Itens de EPI agrupados: [item_key, label, corOptions|null]
  const GRUPOS = [
    { titulo: "MULTIMISSÃO", itens: [
      { key:"multimissao_conjunto",  label:"Conjunto Multimissão",  cor:null },
      { key:"multimissao_bota",      label:"Bota Multimissão",      cor:null },
      { key:"multimissao_capacete",  label:"Capacete Multimissão",  cor:OPT_COR_CAP },
    ]},
    { titulo: "CIURB", itens: [
      { key:"ciurb_capacete_incendio", label:"Capacete de Incêndio", cor:OPT_COR_CAP },
      { key:"ciurb_conjunto",          label:"Conjunto CIUrb",       cor:OPT_COR_CIURB },
      { key:"ciurb_luvas",             label:"Luvas CIUrb",          cor:null },
      { key:"ciurb_balaclava",         label:"Balaclava",            cor:null },
    ]},
    { titulo: "OUTROS", itens: [
      { key:"outros_luvas_vaqueta",       label:"Luvas de vaqueta",                cor:null },
      { key:"outros_luvas_csv",           label:"Luvas CSV",                       cor:null },
      { key:"outros_lanterna_cabeca",     label:"Lanterna de cabeça",              cor:null },
      { key:"outros_oculos_univet",       label:"Óculos de Ampla Visão (UNIVET)",  cor:null },
      { key:"outros_conjunto_impermeavel",label:"Conjunto impermeável",            cor:null },
    ]},
  ];

  // Mapas rápidos para validação
  const DG_LABEL   = Object.fromEntries(DADOS_GERAIS.map(f => [f.key, f.label]));
  const ITEM_LABEL = {};
  GRUPOS.forEach(g => g.itens.forEach(i => { ITEM_LABEL[i.key] = i.label; }));

  // ======================== HELPERS ========================
  function selHtml(arr, sel, attrs) {
    const o = arr.map(v => {
      const [val, lbl] = Array.isArray(v) ? v : [v, v];
      return `<option value="${val}" ${val===sel?"selected":""}>${lbl}</option>`;
    }).join("");
    return `<select class="fi-input" ${attrs}><option value="">Selecione</option>${o}</select>`;
  }

  // ======================== API ========================
  async function getCfg() { return chrome.storage.sync.get(["apiUrl","secret"]); }

  async function apiPut(numBm, payload, c) {
    const r = await fetch(`${c.apiUrl}/militar/${encodeURIComponent(numBm)}`, {
      method: "PUT",
      headers: { "Content-Type":"application/json", "X-Secret-Code": c.secret },
      body: JSON.stringify(payload),
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(()=>({})) };
  }

  // ======================== MENU ========================
  function injetarMenu() {
    const menu = document.querySelector(
      "#navbar-nav > div.simplebar-wrapper > div.simplebar-mask > div > div > div");
    if (!menu || menu.querySelector("#cbmmg-epi-menu")) return;
    const li = document.createElement("li");
    li.className = "nav-item"; li.id = "cbmmg-epi-menu";
    li.innerHTML = `<a class="nav-link menu-link" href="javascript:void(0);">
      <i class="fa fa-hand-paper-o" aria-hidden="true"></i>
      <span data-key="t-widgets">Controle EPIs</span></a>`;
    li.addEventListener("click", () => {
      sessionStorage.setItem(FLAG, "1");
      if (location.href.replace(/\/$/,"") === DASHBOARD.replace(/\/$/,""))
        montarFormulario();
      else location.href = DASHBOARD;
    });
    menu.appendChild(li);
  }

  // ======================== BOTÃO / ATALHO (abre o formulário) ========================
  function montarFormularioInline() {
    const formTargetSelectors = [
      String.raw`body > div.fi-layout > div.fi-main-ctn.fi-main-ctn-sidebar-open > main > div > div.fi-page-header-main-ctn > div > div`,
      'main > div > div > div',
      'main div.fi-page-header-main-ctn > div',
    ];
    let formTarget = null;
    for (const sel of formTargetSelectors) {
      formTarget = document.querySelector(sel);
      if (formTarget) break;
    }
    if (!formTarget) { console.error("[EPI] Destino do formulário não encontrado."); return; }
    const existing = formTarget.querySelector('#cbmmg-epi-root');
    if (existing) existing.remove();
    formTarget.innerHTML = '';
    montarFormulario(formTarget);
    aplicarTituloEPI(formTarget);
  }

  function injetarBotaoEPI() {
    try {
      if (location.hostname !== "intranet.bombeiros.mg.gov.br") return;

      const targetSelectors = [
        String.raw`body > div.fi-layout > div.fi-main-ctn.fi-main-ctn-sidebar-open > main > div > div.fi-page-header-main-ctn > div > div > div.fi-wi-widget.fi-grid-col.lg\:fi-grid-col-span > section > div > div > div.atalhos-scroll-wrapper > div`,
        String.raw`body > div.fi-layout > div.fi-main-ctn.fi-main-ctn-sidebar-open > main > div > div.fi-page-header-main-ctn > div > div > div > div.space-y-6 > div.grid.gap-4.grid-cols-\[repeat\(auto-fit\,minmax\(150px\,1fr\)\)\]`,
        'div.atalhos-scroll-wrapper > div',
        String.raw`div.grid.gap-4.grid-cols-\[repeat\(auto-fit\,minmax\(150px\,1fr\)\)\]`,
        'div.grid.gap-4',
        'main div.atalhos-scroll-wrapper > div',
        'main section div.atalhos-scroll-wrapper > div',
      ];

      let target = null;
      for (const s of targetSelectors) {
        target = document.querySelector(s);
        if (target) break;
      }
      if (!target) return; // área de atalhos ainda não existe nesta página

      if (target.querySelector('[data-epi-atalho]')) return; // já inserido

      const html = `
<a
  href="javascript:void(0);"
  data-epi-atalho="1"
  class="transition-all duration-300 flex flex-col items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 p-6 bg-white dark:bg-gray-800 cursor-pointer hover:shadow-lg hover:border-gray-300 dark:hover:border-gray-600 hover:scale-105">
  <span
    class="inline-flex items-center justify-center [&>svg]:w-full [&>svg]:h-full w-16 h-16 object-contain mb-3"
    title="Controle de EPIs" role="img" aria-label="Controle de EPIs">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" height="24" width="24">
      <path d="M5.2 13.5 4 20.4a1 1 0 0 0 .986 1.1h14.028A1 1 0 0 0 20 20.4l-1.2-6.9Z" fill="#5ca3e3" stroke-width="1"></path>
      <path d="M3.5 14.5C3.5 8.977 7.306 4.5 12 4.5s8.5 4.477 8.5 10Z" fill="#5ca3e3" stroke-width="1"></path>
      <path d="M6.3 13.5C6.781 9.452 9.019 6.6 12 5.6c-1.567 2.023-2.2 4.424-2.2 7.9Z" fill="#c2f3ff" stroke-width="1"></path>
      <path d="M9.5 5.2h5v9.3h-5Z" fill="#5ca3e3" stroke-width="1"></path>
      <path d="M12 7.2 15 8.5v3.2c0 2.2-1.34 3.75-3 4.6-1.66-.85-3-2.4-3-4.6V8.5Z" fill="#c2f3ff" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" stroke-width="1"></path>
      <path d="M12 9.2v4.5" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
      <path d="M9.9 11.45h4.2" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
      <path d="M1.5 14.5h21l-.9 2.7a1 1 0 0 1-.949.7H3.349a1 1 0 0 1-.949-.7Z" fill="#5ca3e3" stroke-width="1"></path>
      <path d="M3.5 14.5C3.5 8.977 7.306 4.5 12 4.5s8.5 4.477 8.5 10" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
      <path d="M9.5 5.2h5v9.3" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
      <path d="M1.5 14.5h21l-.9 2.7a1 1 0 0 1-.949.7H3.349a1 1 0 0 1-.949-.7Z" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
      <path d="M5.2 13.5 4 20.4a1 1 0 0 0 .986 1.1h14.028A1 1 0 0 0 20 20.4l-1.2-6.9" stroke="#00303e" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width="1"></path>
    </svg>
  </span>
  <div class="text-sm font-medium text-center w-full break-words leading-tight text-gray-800 dark:text-gray-200">Controle de EPIs</div>
</a>`;

      target.insertAdjacentHTML("afterbegin", html);
      const botao = target.querySelector('[data-epi-atalho]');
      if (botao) {
        botao.addEventListener('click', (ev) => {
          ev.preventDefault();
          montarFormularioInline();
        });
      }
    } catch (e) {
      console.error("injetarBotaoEPI erro:", e);
    }
  }

  // Aplica o título APENAS após o clique no botão. Não persiste: ao recarregar
  // a página, o título volta ao original (não rodamos isto no observer/boot).
  const TITULO_EPI = "FORMULÁRIO DE CONTROLE DE EPIS";

  function aplicarTituloEPI(formTarget) {
    if (location.hostname !== "intranet.bombeiros.mg.gov.br") return;

    const pathParts = location.pathname.split("/").filter(Boolean);
    const single = pathParts.length === 1;
    const isService = pathParts.length > 1 && pathParts[pathParts.length - 1] === "service";

    if (isService) {
      // Página "/<qualquer-coisa>/service": altera o h1 já existente.
      const h1 = document.querySelector("h1.fi-header-heading")
        || document.querySelector("body > div.fi-layout > div.fi-main-ctn.fi-main-ctn-sidebar-open > main > div > div.fi-page-header-main-ctn > header > div > h1")
        || document.querySelector("main h1");
      if (h1) h1.textContent = TITULO_EPI;
      return;
    }

    if (single) {
      // Página "/<qualquer-coisa>": cria o h1, pois não existe nativamente.
      let h1 = document.querySelector("h1[data-epi-title]");
      if (!h1) {
        h1 = document.createElement("h1");
        h1.className = "fi-header-heading text-2xl font-bold tracking-tight text-gray-950 dark:text-white sm:text-3xl";
        h1.setAttribute("data-epi-title", "1");
        const host = formTarget || document.querySelector("main > div");
        if (host) host.insertAdjacentElement("afterbegin", h1);
      }
      h1.textContent = TITULO_EPI;
    }
  }

  // ======================== FORMULÁRIO ========================
  function alvoConteudo() {
    return document.querySelector(
      "#layout-wrapper > div.main-content > div > div > div:nth-child(1) > div")
      || document.querySelector(
      "#layout-wrapper > div.main-content.nao-veterano > div > div > div:nth-child(1) > div");
  }

  function montarFormulario(externalTarget) {
    const alvo = externalTarget || alvoConteudo();
    if (!alvo) { console.error("[EPI] destino não encontrado"); return; }

    function createSection(title, contentHtml) {
      return `
        <div class="fi-grid-col" style="--col-span-default: span 12 / span 12;">
          <section class="fi-section fi-sc-component rounded-xl bg-white shadow-sm ring-1 ring-gray-950/5 dark:bg-gray-900 dark:ring-white/10">
            <header class="fi-section-header flex flex-col gap-3 px-6 py-4">
              <h3 class="fi-section-header-heading text-base font-semibold leading-6 text-gray-950 dark:text-white">
                ${title}
              </h3>
            </header>
            <div class="fi-section-content-ctn border-t border-gray-200 dark:border-white/10">
              <div class="fi-section-content p-6">
                <div class="fi-sc fi-sc-has-gap fi-grid lg:fi-grid-cols" style="--cols-default: repeat(1, minmax(0, 1fr)); --cols-lg: repeat(12, minmax(0, 1fr));">
                  ${contentHtml}
                </div>
              </div>
            </div>
          </section>
        </div>
      `;
    }

    // ---- Seção: Identificação (readonly, 3 colunas) ----
    const roHtml = READONLY.map(f => {
      let ctrl;
      if (f.type === "select") {
        ctrl = selHtml(f.options, "", `data-ro="${f.key}" disabled`);
      } else {
        ctrl = `<input type="text" class="fi-input" data-ro="${f.key}" readonly>`;
      }
      return `<div class="fi-grid-col md:fi-grid-col-span lg:fi-grid-col-span" style="--col-span-default: span 12 / span 12; --col-span-md: span 6 / span 6; --col-span-lg: span 4 / span 4;"><div class="fi-sc-component"><div class="fi-fo-field"><div class="fi-fo-field-label-col"><div class="fi-fo-field-label-ctn"><label class="fi-fo-field-label"><span class="fi-fo-field-label-content">${f.label}</span></label></div></div><div class="fi-fo-field-content-col"><div class="fi-input-wrp fi-fo-text-input"><div class="fi-input-wrp-content-ctn">${ctrl}</div></div></div></div></div></div>`;
    }).join("");
    const roSection = createSection("Identificação", roHtml);

    // ---- Seção: Dados gerais (editáveis, 3 colunas) ----
    const dgHtml = DADOS_GERAIS.map(f => {
      let ctrl;
      if (f.type === "select") {
        ctrl = selHtml(f.options, "", `data-dg="${f.key}"`);
      } else {
        ctrl = `<input type="number" class="fi-input" data-dg="${f.key}">`;
      }
      return `<div class="fi-grid-col md:fi-grid-col-span lg:fi-grid-col-span" style="--col-span-default: span 12 / span 12; --col-span-md: span 6 / span 6; --col-span-lg: span 4 / span 4;"><div class="fi-sc-component"><div class="fi-fo-field"><div class="fi-fo-field-label-col"><div class="fi-fo-field-label-ctn"><label class="fi-fo-field-label"><span class="fi-fo-field-label-content">${f.label} <span title="Obrigatório" class="text-danger-600 dark:text-danger-400">*</span></span></label></div></div><div class="fi-fo-field-content-col"><div class="fi-input-wrp fi-fo-text-input"><div class="fi-input-wrp-content-ctn">${ctrl}</div></div></div></div></div></div>`;
    }).join("");
    const dgSection = createSection("Dados Gerais", dgHtml);

    // ---- Seção: Itens de EPI (cards) ----
    const gruposSections = GRUPOS.map(g => {
      const cards = g.itens.map(item => {
        // Sub-campos do item
        let campos = `
          <div class="fi-grid-col md:fi-grid-col-span lg:fi-grid-col-span" style="--col-span-default: span 12 / span 12; --col-span-md: span 4 / span 4; --col-span-lg: span 4 / span 4;">
            <div class="fi-sc-component"><div class="fi-fo-field"><div class="fi-fo-field-label-col"><div class="fi-fo-field-label-ctn"><label class="fi-fo-field-label"><span class="fi-fo-field-label-content">Possui?</span></label></div></div><div class="fi-fo-field-content-col"><div class="fi-input-wrp fi-fo-text-input"><div class="fi-input-wrp-content-ctn">${selHtml(OPT_POSSUI, "", `data-item="${item.key}" data-attr="possui"`)}</div></div></div></div></div>
          </div>`;

        if (item.cor) {
          campos += `
          <div class="fi-grid-col md:fi-grid-col-span lg:fi-grid-col-span" style="--col-span-default: span 12 / span 12; --col-span-md: span 4 / span 4; --col-span-lg: span 4 / span 4;">
            <div class="fi-sc-component"><div class="fi-fo-field"><div class="fi-fo-field-label-col"><div class="fi-fo-field-label-ctn"><label class="fi-fo-field-label"><span class="fi-fo-field-label-content">Cor</span></label></div></div><div class="fi-fo-field-content-col"><div class="fi-input-wrp fi-fo-text-input"><div class="fi-input-wrp-content-ctn">${selHtml(item.cor, "", `data-item="${item.key}" data-attr="cor"`)}</div></div></div></div></div>
          </div>`;
        }

        campos += `
          <div class="fi-grid-col md:fi-grid-col-span lg:fi-grid-col-span" style="--col-span-default: span 12 / span 12; --col-span-md: span 4 / span 4; --col-span-lg: span 4 / span 4;">
            <div class="fi-sc-component"><div class="fi-fo-field"><div class="fi-fo-field-label-col"><div class="fi-fo-field-label-ctn"><label class="fi-fo-field-label"><span class="fi-fo-field-label-content">Estado de conservação</span></label></div></div><div class="fi-fo-field-content-col"><div class="fi-input-wrp fi-fo-text-input"><div class="fi-input-wrp-content-ctn">${selHtml(OPT_CONSERV, "", `data-item="${item.key}" data-attr="conservacao" disabled`)}</div></div></div></div></div>
          </div>`;

        return `
          <div class="fi-grid-col" style="--col-span-default: span 12 / span 12;">
            <div class="fi-sc-component rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-white/10 dark:bg-white/5">
              <h4 class="text-sm font-semibold text-gray-950 dark:text-white mb-4 uppercase tracking-wide">${item.label}</h4>
              <div class="fi-sc fi-sc-has-gap fi-grid lg:fi-grid-cols" style="--cols-default: repeat(1, minmax(0, 1fr)); --cols-lg: repeat(12, minmax(0, 1fr));">
                ${campos}
              </div>
            </div>
          </div>
        `;
      }).join("");

      return createSection(g.titulo, cards);
    }).join("");

    // ---- Monta tudo ----
    alvo.innerHTML = `
      <div id="cbmmg-epi-root" class="fi-section-content">

        <!-- Modal de erros -->
        <div id="epi-modal-overlay" style="display:none; position:fixed; inset:0; z-index:99999;
             background:rgba(0,0,0,.45); align-items:center; justify-content:center;">
          <div style="background:#fff; border-radius:8px; padding:24px 28px; max-width:420px;
                      width:90%; box-shadow:0 8px 32px rgba(0,0,0,.25); font-family:sans-serif;">
            <p style="margin:0 0 4px; font-weight:600; font-size:1rem;">⚠️ Campos obrigatórios</p>
            <div id="epi-modal-body" style="margin-bottom:16px; font-size:.9rem;"></div>
            <div style="display:flex; gap:8px; justify-content:flex-end;">
              <button id="epi-modal-ok" type="button"
                style="padding:6px 18px; border-radius:6px; border:none;
                       background:#e53e3e; color:#fff; cursor:pointer; font-size:.9rem;">OK</button>
              <button id="epi-modal-close" type="button"
                style="padding:6px 18px; border-radius:6px; border:1px solid #ccc;
                       background:#fff; cursor:pointer; font-size:.9rem;">Fechar</button>
            </div>
          </div>
        </div>

        <div class="fi-stack fi-stack-gap-y-6">
          <div class="fi-sc fi-sc-has-gap fi-grid" style="--cols-default: repeat(1, minmax(0, 1fr));">
            ${roSection}
            ${dgSection}
            ${gruposSections}

            <div class="fi-grid-col" style="--col-span-default: span 12 / span 12;">
              <div class="fi-sc-component" style="display: flex; justify-content: flex-end; align-items: center;">
                <span id="epi-status" class="text-sm font-medium mr-4"></span>
                <button class="fi-btn fi-color-custom fi-size-lg fi-btn-color-primary" 
                        style="--c-400:var(--primary-400);--c-500:var(--primary-500);--c-600:var(--primary-600); background-color: var(--primary-600); color: white; padding: 0.5rem 1.5rem; border-radius: 0.5rem; font-weight: 600; cursor: pointer; border: none; transition: background-color 0.2s;"
                        onmouseover="this.style.backgroundColor='var(--primary-500)'"
                        onmouseout="this.style.backgroundColor='var(--primary-600)'"
                        id="epi-enviar" type="button">
                  Enviar Formulário
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    // ---- Bindings ----
    const $ = (sel) => alvo.querySelector(sel);
    const $$ = (sel) => alvo.querySelectorAll(sel);

    function status(msg, isErr) {
      const s = $("#epi-status");
      s.textContent = msg || "";
      s.className = "small " + (isErr ? "text-danger" : "text-success");
    }

    // ---- Modal de erros ----
    function mostrarErro(campos) {
      const overlay = $("#epi-modal-overlay");
      const body = $("#epi-modal-body");
      body.innerHTML = `<p style="margin:0 0 8px;">Os campos a seguir devem ser preenchidos:</p>
        <ul style="margin:0;padding-left:20px;">${campos.map(c => `<li>${c}</li>`).join("")}</ul>`;
      overlay.style.display = "flex";
    }
    function fecharModal() { $("#epi-modal-overlay").style.display = "none"; }
    $("#epi-modal-close").addEventListener("click", fecharModal);
    $("#epi-modal-ok").addEventListener("click", fecharModal);
    $("#epi-modal-overlay").addEventListener("click", (e) => {
      if (e.target === e.currentTarget) fecharModal();
    });

    // ---- Possui -> habilita/desabilita conservação ----
    window._epiPossuiChange = function(sel, key) {
      const cons = alvo.querySelector(`[data-item="${key}"][data-attr="conservacao"]`);
      if (!cons) return;
      if (sel.value === "POSSUI") {
        cons.disabled = false;
      } else {
        cons.value = "";
        cons.disabled = true;
      }
    };

    // ---- Coletar payload ----
    function coletar() {
      const p = { itens: [] };
      DADOS_GERAIS.forEach(f => {
        const v = $(`[data-dg="${f.key}"]`).value.trim();
        p[f.key] = f.type === "number" ? (v === "" ? null : Number(v)) : v;
      });
      GRUPOS.forEach(g => g.itens.forEach(item => {
        const get = (a) => $(`[data-item="${item.key}"][data-attr="${a}"]`)?.value.trim() || "";
        const possui = get("possui"), cor = get("cor"), cons = get("conservacao");
        p.itens.push({ item_key: item.key, possui, cor, conservacao: cons });
      }));
      return p;
    }

    // ---- Validar no cliente ----
    function validar(p) {
      const faltando = [];
      DADOS_GERAIS.forEach(f => {
        const v = p[f.key];
        if (v === null || v === undefined || String(v).trim() === "")
          faltando.push(f.label);
      });
      p.itens.forEach(it => {
        if (it.possui === "POSSUI" && !it.conservacao)
          faltando.push(`Estado de conservação de '${ITEM_LABEL[it.item_key]}'`);
      });
      return faltando;
    }

    // ---- Enviar ----
    async function enviar() {
      const bm = $('[data-ro="num_bm"]')?.value.trim();
      if (!bm) return mostrarErro(["Nº BM não preenchido. Carregue os dados do militar."]);
      const p = coletar();
      const faltando = validar(p);
      if (faltando.length) {
        mostrarErro(faltando);
        return;
      }
      const c = await getCfg();
      if (!c.apiUrl || !c.secret) return mostrarErro(["Configure a extensão (URL da API e secret)."]);
      status("Enviando...");
      const r = await apiPut(bm, p, c);
      if (!r.ok) {
        const det = r.data.detail;
        if (det && det.missing_fields) { mostrarErro(det.missing_fields); }
        else if (det && det.message) { mostrarErro([det.message]); }
        else mostrarErro(["Erro ao enviar: " + (r.data.detail || r.status)]);
        return;
      }
      status(r.data.message || "Salvo com sucesso.");
    }

    $("#epi-enviar").addEventListener("click", enviar);

    // ---- Função global para popular o formulário via API externa ----
    // Uso: window.cbmmgEpiPopular({ num_bm:"12345", nome_completo:"Fulano", ... , itens:[...] })
    window.cbmmgEpiPopular = function(data) {
      if (!data) return;
      READONLY.forEach(f => {
        const el = $(`[data-ro="${f.key}"]`);
        if (el && data[f.key] != null) el.value = data[f.key];
      });
      DADOS_GERAIS.forEach(f => {
        const el = $(`[data-dg="${f.key}"]`);
        if (el && data[f.key] != null) el.value = data[f.key];
      });
      if (Array.isArray(data.itens)) {
        const byKey = Object.fromEntries(data.itens.map(i => [i.item_key, i]));
        GRUPOS.forEach(g => g.itens.forEach(item => {
          const it = byKey[item.key] || {};
          ["possui","cor","conservacao"].forEach(attr => {
            const el = $(`[data-item="${item.key}"][data-attr="${attr}"]`);
            if (el && it[attr] != null) el.value = it[attr];
          });
          // Aplica regra: NÃO POSSUI -> conservação desabilitada
          const possuiEl = $(`[data-item="${item.key}"][data-attr="possui"]`);
          if (possuiEl) window._epiPossuiChange(possuiEl, item.key);
        }));
      }
      status("Dados carregados.");
    };
  }

  // ======================== BOOT ========================
  function boot() {
    injetarMenu();
    injetarBotaoEPI();
    if (sessionStorage.getItem(FLAG) === "1" &&
        location.href.replace(/\/$/,"") === DASHBOARD.replace(/\/$/,"")) {
      sessionStorage.removeItem(FLAG);
      const tentar = (n = 0) => {
        if (alvoConteudo()) montarFormulario();
        else if (n < 40) setTimeout(() => tentar(n + 1), 250);
      };
      tentar();
    }
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();

  // ---- Flag para evitar re-entrada no observer ----
  let _observerBusy = false;

  const pageObserver = new MutationObserver(() => {
    if (_observerBusy) return;
    _observerBusy = true;
    pageObserver.disconnect();
    try {
      injetarMenu();
      injetarBotaoEPI();
    } finally {
      pageObserver.observe(document.body, { childList: true, subtree: true });
      _observerBusy = false;
    }
  });
  pageObserver.observe(document.body, { childList: true, subtree: true });
})();