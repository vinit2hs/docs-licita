// GovOps · Protótipo Interativo do Fluxo Contínuo M1
// Sem menu lateral · 2 caminhos contínuos (Portais com Filtros + Upload Manual sem digitação)

(function () {
  "use strict";

  const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

  const PORTAL_STEPS = [
    { id: "portal-search", num: 1, label: "Buscar Processo", sub: "Filtros nos portais" },
    { id: "portal-basics", num: 2, label: "Dados Básicos", sub: "Capas PNCP × TCE-PI" },
    { id: "portal-files", num: 3, label: "Arquivos", sub: "Portais + faltantes" },
    { id: "extracting", num: 4, label: "Extração IA", sub: "Motor Python" },
    { id: "review", num: 5, label: "Dados & Divergências", sub: "Por arquivo + revisão" },
    { id: "items", num: 6, label: "Itens e Valores", sub: "Planilha e saldo" },
    { id: "activate", num: 7, label: "Ativação M2", sub: "Fiscal e portaria" }
  ];

  const MANUAL_STEPS = [
    { id: "manual-upload", num: 1, label: "Upload de Arquivos", sub: "Apenas anexar PDFs" },
    { id: "extracting", num: 2, label: "Extração IA", sub: "Motor Python" },
    { id: "manual-check", num: 3, label: "Checagem", sub: "Arquivos faltantes" },
    { id: "review", num: 4, label: "Dados Extraídos", sub: "Por arquivo + alertas" },
    { id: "items", num: 5, label: "Itens e Valores", sub: "Planilha e saldo" },
    { id: "activate", num: 6, label: "Ativação M2", sub: "Fiscal e portaria" }
  ];

  let state = createInitialState();
  let runTimers = [];

  function createInitialState() {
    const initial = deepClone(window.M1_INITIAL_DATA);
    return {
      mode: "PORTAIS", // "PORTAIS" | "UPLOAD_DIRETO"
      stepId: "portal-search",
      maxStepIndex: 0,

      // Filtros de busca nos Portais
      filters: {
        modalidade: "TODAS",
        ano: "2026",
        numero: "",
        palavra: ""
      },
      searchExecuted: false,
      searchLoading: false,
      searchResults: [],

      // Processos disponíveis nos portais
      portalProcesses: initial.portalProcesses,
      aiConfig: initial.aiConfig,

      // Processo ativo no fluxo atual (seja dos portais ou criado via upload manual)
      activeProcess: null,
      activeInstrumentId: null,

      // Arquivos buscados dos portais + complementares
      portalFilesLoading: false,
      portalFilesLoaded: false,
      portalExtraFiles: [],

      // Upload manual (sem campos de digitação)
      manualFiles: [],
      manualMissingConfirmed: false,

      // Motor de Extração IA
      extractingPhase: 0, // 0..4
      extractingDone: false,
      extractingLogs: [],
      extractingReason: "initial", // "initial" | "reprocess" | "incremental"
      extractingTargetFile: null,

      // Tela de Dados Extraídos & Divergências
      reviewTab: "ARQUIVOS", // "ARQUIVOS" | "DIVERGENCIAS"
      selectedDocId: null,
      activeBboxId: null
    };
  }

  function clearTimers() {
    runTimers.forEach((t) => clearTimeout(t));
    runTimers = [];
  }

  function getSteps() {
    return state.mode === "PORTAIS" ? PORTAL_STEPS : MANUAL_STEPS;
  }

  function getStepIndex(stepId) {
    const steps = getSteps();
    if (stepId === "done") return steps.length;
    return steps.findIndex((s) => s.id === stepId);
  }

  function goToStep(stepId) {
    clearTimers();
    state.stepId = stepId;
    const idx = getStepIndex(stepId);
    if (idx > state.maxStepIndex) state.maxStepIndex = idx;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function brl(val) {
    const num = Number(val) || 0;
    return num.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function formatBytes(bytes) {
    if (!bytes) return "Simulado";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function toast(msg) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function getActiveInstrument() {
    if (!state.activeProcess) return null;
    const list = state.activeProcess.instrumentos || [];
    return list.find((i) => i.id === state.activeInstrumentId) || list[0] || null;
  }

  function classifyFilename(filename) {
    const lower = (filename || "").toLowerCase();
    if (lower.includes("homolog")) return { key: "homologacao", label: "Termo de Homologação" };
    if (lower.includes("edital") || lower.includes("termo") || lower.includes("referencia") || /(^|[\s._-])tr([\s._-]|$)/.test(lower)) {
      return { key: "edital_tr", label: "Edital / Termo de Referência" };
    }
    if (lower.includes("cnd") || lower.includes("certidao") || lower.includes("fgts") || lower.includes("dop") || lower.includes("diario")) {
      return { key: "cnd_dop", label: "Certidão / Publicação DOP" };
    }
    if (lower.includes("portaria")) return { key: "portaria", label: "Portaria de Fiscal" };
    if (lower.includes("ata") || lower.includes("arp")) return { key: "ata", label: "Ata de Registro de Preços" };
    if (lower.includes("contrato") || lower.includes("ct")) return { key: "contrato", label: "Contrato Assinado" };
    return { key: "outro", label: "Documento do Processo" };
  }

  function buildExtractedDocFromUpload(fileItem, originLabel, originCode) {
    const cls = classifyFilename(fileItem.name);
    let resumo = "Documento analisado pelo motor Python. Campos principais estruturados em staging.";
    let campos = [
      { campo: "Tipo Identificado pela IA", valor: cls.label },
      { campo: "Arquivo Original", valor: `${fileItem.name} (${formatBytes(fileItem.size)})` },
      { campo: "Triagem de Páginas", valor: "Leitura nativa + OCR seletivo (escada v4)" }
    ];

    if (cls.key === "homologacao") {
      resumo = "Termo de Homologação processado: e-mails/telefones dos vencedores e marcas homologadas vinculados aos contratos.";
      campos = [
        { campo: "Vencedores Identificados", valor: "100 Etiquetas · Leandro Comércio · Unifardas Sport" },
        { campo: "Contatos Extraídos (para M3)", valor: "3 e-mails e 3 telefones comerciais validados" },
        { campo: "Marca Homologada (Item 4)", valor: "petrin (cruzada automaticamente com Contrato 086)" },
        { campo: "Valor Total Homologado", valor: "R$ 185.935,52" }
      ];
    } else if (cls.key === "edital_tr") {
      resumo = "Termo de Referência extraído com sucesso. Unidades de medida, prazos de entrega e regras de recebimento foram vinculados ao contrato.";
      campos = [
        { campo: "Unidade dos Itens", valor: "UND (preenchida na planilha onde o contrato omitia)" },
        { campo: "Forma de Entrega (TR)", valor: "Parcelada conforme Ordem de Fornecimento · Prazo 5 dias úteis" },
        { campo: "Recebimento Definitivo", valor: "Até 10 dias úteis após conferência da Nota Fiscal" },
        { campo: "Minuta em Branco", valor: "Seção de minuta ignorada automaticamente pela triagem" }
      ];
    } else if (cls.key === "contrato") {
      resumo = "Contrato administrativo estruturado. Identificados fornecedor, vigência, valor global, tabela de itens e cláusulas de pagamento/reajuste.";
      campos = [
        { campo: "Instrumento / Processo", valor: "Contrato 095/2026 · PA 0101/2026 (extraído automaticamente)" },
        { campo: "Fornecedor / CNPJ", valor: "PASSOS E GALVAO LTDA · 03.474.477/0002-88" },
        { campo: "Valor Global / Vigência", valor: "R$ 34.931,00 · 14/10/2026 a 14/10/2027" },
        { campo: "Fiscal Sugerido (Capa)", valor: "Gleyce Carolyne Moraes Lima" },
        { campo: "Alerta Interno Detectado", valor: "Cláusula 5.1 (10d) conflita com Cláusula 5.10 (30d); data-base IGP-M omissa" }
      ];
    } else if (cls.key === "cnd_dop") {
      resumo = "Certidão/publicação identificada. Datas de validade preparadas para o monitor automático do M2.";
      campos = [
        { campo: "Documento", valor: cls.label },
        { campo: "Validação CNPJ", valor: "Raiz 03.474.477 compatível (Matriz × Filial validada)" },
        { campo: "Validade Extraída", valor: "Válida por 180 dias · alerta agendado no M2" }
      ];
    }

    return {
      docId: fileItem.id,
      nome: fileItem.name,
      portal: originLabel,
      fonte: originCode,
      tipo: cls.label,
      tipoKey: cls.key,
      paginas: fileItem.pages || Math.max(2, Math.min(28, Math.round((fileItem.size || 180000) / 45000))),
      confianca: fileItem.isSimulated ? "96%" : "94%",
      triagem: fileItem.isSimulated ? "8 págs nativas · 2 págs OCR" : "Triagem automática nativo + OCR",
      resumoIA: resumo,
      camposExtraidos: campos,
      objectUrl: fileItem.objectUrl || null,
      mimeType: fileItem.mimeType || "application/pdf",
      isUploaded: true
    };
  }

  function getAllExtractedDocs() {
    if (!state.activeProcess) return [];
    const baseDocs = (state.activeProcess.arquivosEncontrados || []).map((d) => ({
      ...d,
      tipoKey: classifyFilename(d.nome).key
    }));
    const extraDocs = (state.portalExtraFiles || []).map((f) =>
      buildExtractedDocFromUpload(f, "Upload complementar", "UPLOAD_COMPLEMENTAR")
    );
    return [...baseDocs, ...extraDocs];
  }

  function buildManualProcessFromFiles() {
    const docs = state.manualFiles.map((f) =>
      buildExtractedDocFromUpload(f, "Upload direto", "UPLOAD_DIRETO")
    );
    const hasTR = docs.some((d) => d.tipoKey === "edital_tr");

    return {
      processoId: "proc-manual-01",
      modalidade: "MANUAL",
      modalidadeLabel: "Upload Direto (Sem Portais)",
      ano: "2026",
      numero: "095/2026",
      certame: "Processo importado via Upload Direto",
      pa: "0101/2026",
      objeto: "Aquisição de materiais e bens diversos conforme documentos anexados pela Prefeitura",
      pncpControle: null,
      tceLw: null,
      valorEstimado: "36.621,35",
      valorHomologado: "34.931,00",
      convenio: "Recursos Próprios (extraído da Cláusula 8ª)",
      fontesRecurso: ["500 — Recursos Próprios"],
      paginasNativas: docs.reduce((s, d) => s + Math.max(1, d.paginas - 2), 0),
      paginasOcr: docs.reduce((s, d) => s + Math.min(2, d.paginas), 0),
      custoIaBrl: (docs.length * 0.16).toFixed(2).replace(".", ","),
      versao: state.activeProcess ? state.activeProcess.versao : 1,
      arquivosEncontrados: docs,
      instrumentos: [
        {
          id: "inst-manual-01",
          numero: "Contrato 095/2026",
          tceCw: "Sem vínculo TCE-PI",
          fornecedor: "PASSOS E GALVAO LTDA",
          cnpj: "03.474.477/0002-88",
          email: "contato@zildavariedades.com.br",
          valorGlobal: 34931.0,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaNumero: "",
          portariaArquivo: null,
          status: "EM_REVISAO",
          divergencias: [
            {
              id: "div-man-1",
              campo: "Conflito interno no Prazo de Pagamento (Cláusula 5.1 × 5.10)",
              bboxId: "blk-man-cl5",
              descricao: "No próprio PDF do contrato, a cláusula 5.1 cita 10 dias após fatura e a 5.10 define 30 dias após liquidação.",
              opcoes: [
                { fonte: "CL_5_1", label: "Cláusula 5.1 (PDF)", valor: "10 dias após fatura" },
                { fonte: "CL_5_10", label: "Cláusula 5.10 (PDF)", valor: "30 dias após liquidação" }
              ],
              escolhido: "CL_5_10"
            },
            {
              id: "div-man-2",
              campo: "Data-base do Reajuste (IGP-M) omissa no PDF",
              bboxId: "blk-man-cl6",
              descricao: "A Cláusula 6.1 remete à data do orçamento estimado, mas o documento não traz o dia exato.",
              opcoes: [
                { fonte: "ORCAMENTO", label: "Data do Orçamento", valor: "01/10/2026" },
                { fonte: "ASSINATURA", label: "Data da Assinatura", valor: "14/10/2026" }
              ],
              escolhido: null
            }
          ],
          itens: [
            { num: 1, desc: "Batedeira na solapa MPV 0076L", und: hasTR ? "UND" : "?", marca: "-", qtd: 100, unit: 12.5, saldoLegado: 0, nota: hasTR ? "Unidade completada via TR" : "⚠ Unidade ausente (TR não anexado)" },
            { num: 2, desc: "Bola Master", und: hasTR ? "UND" : "?", marca: "Master", qtd: 500, unit: 6.65, saldoLegado: 0, nota: hasTR ? "Unidade completada via TR" : "⚠ Unidade ausente" },
            { num: 3, desc: "Boneca Totsy 113 frases c/ cabelo 331", und: hasTR ? "UND" : "?", marca: "Totsy", qtd: 5, unit: 65.5, saldoLegado: 0, nota: "" },
            { num: 4, desc: "Brinquedo boneca de plástico ZD10215", und: hasTR ? "UND" : "?", marca: "-", qtd: 450, unit: 29.99, saldoLegado: 0, nota: "" },
            { num: 5, desc: "Brinquedo boneca fashion 809A ZD10032", und: hasTR ? "UND" : "?", marca: "-", qtd: 400, unit: 11.0, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-man-cl5", titulo: "Contrato Anexado · Pág. 3 · Cláusula 5ª", texto: "5.1. O pagamento será efetivado em até 10 dias após apresentação da fatura... 5.10. O pagamento será efetuado em até 30 dias da liquidação." },
            { id: "blk-man-cl6", titulo: "Contrato Anexado · Pág. 3 · Cláusula 6ª", texto: "6.1. Preços fixos e irreajustáveis pelo prazo de 1 ano contado da data do orçamento estimado. 6.2. Índice IGP-M." }
          ]
        }
      ]
    };
  }

  function detectManualMissingFiles() {
    const keys = state.manualFiles.map((f) => classifyFilename(f.name).key);
    const missing = [];
    if (!keys.includes("contrato") && !keys.includes("ata")) {
      missing.push({
        key: "contrato",
        titulo: "Contrato Administrativo ou Ata (ARP) não encontrado",
        motivo: "A IA não identificou um termo de contrato/ata no pacote enviado. Ele é essencial para extrair fornecedor, CNPJ, vigência e valor contratado."
      });
    }
    if (!keys.includes("edital_tr")) {
      missing.push({
        key: "edital_tr",
        titulo: "Termo de Referência / Edital não encontrado",
        motivo: "O contrato referencia o Termo de Referência (Cláusula 4.1) para unidades de medida dos itens e prazos de recebimento provisório/definitivo."
      });
    }
    return missing;
  }

  // ==================== HEADER & PROGRESS BAR ====================

  function renderProgressBar() {
    const bar = document.getElementById("progress-bar");
    const steps = getSteps();
    const currIdx = getStepIndex(state.stepId);

    bar.innerHTML = steps
      .map((s, idx) => {
        const isDone = currIdx > idx;
        const isActive = state.stepId === s.id;
        const isClickable = idx <= state.maxStepIndex && state.stepId !== "extracting" && s.id !== "extracting";

        return `
          <button
            class="p-step ${isActive ? "active" : ""} ${isDone ? "done" : ""} ${isClickable ? "clickable" : ""}"
            data-jump="${s.id}"
            ${isClickable ? "" : "disabled"}
          >
            <div class="p-num">${isDone ? "✓" : s.num}</div>
            <div>
              <div class="p-label">${esc(s.label)}</div>
              <div class="p-sub">${esc(s.sub)}</div>
            </div>
          </button>
        `;
      })
      .join("");

    bar.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-jump");
        if (target) goToStep(target);
      });
    });

    const badge = document.getElementById("cfg-ver-badge");
    if (badge) badge.textContent = state.aiConfig.versaoAtiva;
  }

  function renderModeCards() {
    return `
      <div class="mode-cards">
        <button class="mode-card ${state.mode === "PORTAIS" ? "active" : ""}" data-switch-mode="PORTAIS">
          <div class="mode-card-title">
            <span>🏛️ Importação com Portais (PNCP + TCE-PI)</span>
            <span class="tag ${state.mode === "PORTAIS" ? "tag-blue" : "tag-neutral"}">Recomendado</span>
          </div>
          <div class="mode-card-desc">
            Pesquise por filtros, confira as capas dos portais, baixe os anexos (com upload complementar se faltar algo) e cruze tudo com IA.
          </div>
        </button>

        <button class="mode-card ${state.mode === "UPLOAD_DIRETO" ? "active" : ""}" data-switch-mode="UPLOAD_DIRETO">
          <div class="mode-card-title">
            <span>📄 Importação com Upload Manual</span>
            <span class="tag ${state.mode === "UPLOAD_DIRETO" ? "tag-blue" : "tag-neutral"}">Sem portais</span>
          </div>
          <div class="mode-card-desc">
            Apenas anexe os arquivos PDF do processo — sem digitar nada. A IA extrai tudo e avisa se detectar algum documento faltando.
          </div>
        </button>
      </div>
    `;
  }

  function bindModeCards(container) {
    container.querySelectorAll("[data-switch-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-switch-mode");
        if (nextMode === state.mode) return;
        clearTimers();
        state.mode = nextMode;
        state.maxStepIndex = 0;
        state.activeProcess = null;
        state.activeInstrumentId = null;
        state.portalFilesLoaded = false;
        state.portalFilesLoading = false;
        state.portalExtraFiles = [];
        state.manualMissingConfirmed = false;
        state.stepId = nextMode === "PORTAIS" ? "portal-search" : "manual-upload";
        renderAll();
      });
    });
  }

  // ==================== PORTAIS STEP 1: BUSCA COM FILTROS ====================

  function runPortalSearch() {
    state.searchLoading = true;
    state.searchExecuted = true;
    renderAll();

    const timer = setTimeout(() => {
      const f = state.filters;
      const numQ = f.numero.trim().toLowerCase();
      const kwQ = f.palavra.trim().toLowerCase();

      state.searchResults = state.portalProcesses.filter((p) => {
        if (f.modalidade !== "TODAS" && p.modalidade !== f.modalidade) return false;
        if (f.ano && f.ano !== "TODOS" && p.ano !== f.ano) return false;
        if (numQ) {
          const hay = `${p.numero} ${p.pa} ${p.tceLw} ${p.pncpControle} ${p.certame}`.toLowerCase();
          if (!hay.includes(numQ)) return false;
        }
        if (kwQ) {
          const hay = `${p.objeto} ${p.certame} ${p.convenio}`.toLowerCase();
          if (!hay.includes(kwQ)) return false;
        }
        return true;
      });

      state.searchLoading = false;
      renderAll();
    }, 320);
    runTimers.push(timer);
  }

  function selectPortalProcess(processoId) {
    const found = state.portalProcesses.find((p) => p.processoId === processoId);
    if (!found) return;
    state.activeProcess = deepClone(found);
    state.activeInstrumentId = state.activeProcess.instrumentos[0]?.id || null;
    state.portalFilesLoaded = false;
    state.portalFilesLoading = false;
    state.portalExtraFiles = [];
    state.selectedDocId = null;
    state.reviewTab = "ARQUIVOS";
    goToStep("portal-basics");
  }

  function renderPortalSearch(root) {
    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Etapa 1 · Entrada do Processo</div>
          <h1 class="stage-title">Como deseja iniciar a importação?</h1>
          <p class="stage-desc">Use os filtros abaixo para localizar um processo no PNCP e TCE-PI, ou mude para Upload Manual se o processo não estiver nos portais.</p>
        </div>
      </div>

      ${renderModeCards()}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Filtrar Processos nos Portais (PNCP + TCE-PI)</div>
            <div class="card-sub">Pesquise pelo número, modalidade ou palavra-chave sem precisar percorrer todos os processos do município.</div>
          </div>
          <span class="tag tag-neutral">Demerval Lobão - PI</span>
        </div>

        <div class="card-body">
          <div class="filter-grid">
            <div class="field" style="margin-bottom:0;">
              <label>Modalidade</label>
              <select class="input" id="flt-modalidade">
                <option value="TODAS" ${state.filters.modalidade === "TODAS" ? "selected" : ""}>Todas</option>
                <option value="PREGAO" ${state.filters.modalidade === "PREGAO" ? "selected" : ""}>Pregão Eletrônico</option>
                <option value="DISPENSA" ${state.filters.modalidade === "DISPENSA" ? "selected" : ""}>Dispensa</option>
              </select>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label>Ano</label>
              <select class="input" id="flt-ano">
                <option value="2026" ${state.filters.ano === "2026" ? "selected" : ""}>2026</option>
                <option value="2025" ${state.filters.ano === "2025" ? "selected" : ""}>2025</option>
                <option value="TODOS" ${state.filters.ano === "TODOS" ? "selected" : ""}>Todos</option>
              </select>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label>Nº Processo, PA ou Chave TCE/PNCP</label>
              <input class="input" id="flt-numero" placeholder="Ex: 030/2026, 034/2026, LW-009492" value="${esc(state.filters.numero)}" />
            </div>

            <div class="field" style="margin-bottom:0;">
              <label>Objeto / Palavra-chave</label>
              <input class="input" id="flt-palavra" placeholder="Ex: esportivos, brinquedos..." value="${esc(state.filters.palavra)}" />
            </div>

            <button class="btn btn-primary" id="btn-search-portals">
              ${state.searchLoading ? "Buscando..." : "🔍 Buscar nos Portais"}
            </button>
          </div>

          <div style="margin-top:22px; padding-top:20px; border-top:1px solid var(--border);">
            ${
              !state.searchExecuted
                ? `
                  <div style="text-align:center; padding:26px 12px; color:var(--muted);">
                    <div style="font-size:14px; font-weight:600; color:var(--text-2);">Nenhum processo listado ainda</div>
                    <div style="font-size:13px; margin-top:4px;">
                      Aplique um filtro (ou clique direto em <strong>Buscar nos Portais</strong> para consultar 2026) e selecione o processo desejado.
                    </div>
                  </div>
                `
                : state.searchLoading
                ? `<div style="text-align:center; padding:28px; color:var(--blue); font-weight:600;">Consultando API do PNCP e MURALIC/MURALCON do TCE-PI...</div>`
                : state.searchResults.length === 0
                ? `
                  <div class="notice notice-amber" style="margin-bottom:0;">
                    <span>⚠️</span>
                    <div>
                      <strong>Nenhum processo encontrado com esses filtros.</strong><br/>
                      Tente limpar os filtros ou mude para <strong>Upload Manual</strong> caso este processo não esteja publicado nos portais.
                    </div>
                  </div>
                `
                : `
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <div style="font-size:13px; font-weight:600; color:var(--text-2);">
                      ${state.searchResults.length} processo(s) encontrado(s) nos portais
                    </div>
                    <button class="btn btn-ghost btn-sm" id="btn-clear-filters">Limpar filtros</button>
                  </div>
                  ${state.searchResults
                    .map(
                      (p) => `
                        <div class="case-item" style="display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap; cursor:default;">
                          <div style="flex:1; min-width:260px;">
                            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                              <strong style="font-size:15px;">${esc(p.certame)}</strong>
                              <span class="tag tag-blue">PNCP + TCE-PI</span>
                              <span class="tag tag-neutral">${p.instrumentos.length} contrato(s)</span>
                            </div>
                            <div style="font-size:13px; color:var(--text-2); margin-top:5px;">${esc(p.objeto)}</div>
                            <div style="font-size:12px; color:var(--muted); margin-top:6px;">
                              PA ${esc(p.pa)} · Homologado: <strong>R$ ${esc(p.valorHomologado)}</strong> · TCE-PI: ${esc(p.tceLw)}
                            </div>
                          </div>
                          <button class="btn btn-primary btn-sm" data-pick-process="${p.processoId}">
                            Extrair dados básicos →
                          </button>
                        </div>
                      `
                    )
                    .join("")}
                `
            }
          </div>
        </div>
      </div>
    `;

    bindModeCards(root);

    const fltMod = document.getElementById("flt-modalidade");
    const fltAno = document.getElementById("flt-ano");
    const fltNum = document.getElementById("flt-numero");
    const fltPal = document.getElementById("flt-palavra");

    fltMod.addEventListener("change", (e) => (state.filters.modalidade = e.target.value));
    fltAno.addEventListener("change", (e) => (state.filters.ano = e.target.value));
    fltNum.addEventListener("input", (e) => (state.filters.numero = e.target.value));
    fltPal.addEventListener("input", (e) => (state.filters.palavra = e.target.value));

    [fltNum, fltPal].forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") runPortalSearch();
      });
    });

    document.getElementById("btn-search-portals").addEventListener("click", runPortalSearch);

    const clearBtn = document.getElementById("btn-clear-filters");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.filters = { modalidade: "TODAS", ano: "2026", numero: "", palavra: "" };
        runPortalSearch();
      });
    }

    root.querySelectorAll("[data-pick-process]").forEach((btn) => {
      btn.addEventListener("click", () => selectPortalProcess(btn.getAttribute("data-pick-process")));
    });
  }

  // ==================== PORTAIS STEP 2: DADOS BÁSICOS / CAPAS ====================

  function renderPortalBasics(root) {
    const p = state.activeProcess;
    if (!p) return goToStep("portal-search");
    const capas = p.capasPortais;

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Etapa 2 · Dados Básicos dos Portais</div>
          <h1 class="stage-title">${esc(p.certame)}</h1>
          <p class="stage-desc">${esc(p.objeto)}</p>
        </div>
        <span class="tag tag-green">✓ Capas extraídas das APIs</span>
      </div>

      ${
        capas.alertaCapa
          ? `
            <div class="notice notice-amber">
              <span>⚠️</span>
              <div><strong>Alerta preliminar nas capas:</strong> ${esc(capas.alertaCapa)}</div>
            </div>
          `
          : `
            <div class="notice notice-green">
              <span>✓</span>
              <div><strong>Capas consistentes:</strong> os valores e contratos básicos coincidem entre PNCP e TCE-PI.</div>
            </div>
          `
      }

      <div class="card" style="margin-bottom:20px;">
        <div class="card-head">
          <div class="card-title">Resumo Consolidado da Capa</div>
          <span class="tag tag-neutral">PA ${esc(p.pa)}</span>
        </div>
        <div class="card-body">
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Modalidade / Processo</span><span class="kv-val">${esc(p.certame)} · PA ${esc(p.pa)}</span></div>
            <div class="kv-row"><span class="kv-key">Valor Estimado × Homologado</span><span class="kv-val">Estimado R$ ${esc(p.valorEstimado)} → <strong>Homologado R$ ${esc(p.valorHomologado)}</strong></span></div>
            <div class="kv-row"><span class="kv-key">Convênio / Fontes</span><span class="kv-val">${esc(p.convenio)}</span></div>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Capa PNCP</div>
              <div class="card-sub">API Oficial de Contratações</div>
            </div>
            <span class="tag tag-blue">PNCP</span>
          </div>
          <div class="card-body">
            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Chave PNCP</span><span class="kv-val">${esc(capas.pncp.chave)}</span></div>
              <div class="kv-row"><span class="kv-key">Modalidade</span><span class="kv-val">${esc(capas.pncp.modalidade)}</span></div>
              <div class="kv-row"><span class="kv-key">Valor Homologado</span><span class="kv-val"><strong>${esc(capas.pncp.valorHomologado)}</strong></span></div>
              <div class="kv-row"><span class="kv-key">Situação</span><span class="kv-val">${esc(capas.pncp.situacao)}</span></div>
              <div class="kv-row"><span class="kv-key">Publicação</span><span class="kv-val">${esc(capas.pncp.publicacao)}</span></div>
            </div>
            <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border);">
              <div style="font-size:12px; font-weight:600; color:var(--muted); margin-bottom:8px;">Contratos vinculados no PNCP</div>
              ${capas.pncp.contratos.map((c) => `<div style="font-size:13px; padding:5px 0;">• ${esc(c)}</div>`).join("")}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Capa TCE-PI</div>
              <div class="card-sub">MURALIC + MURALCON</div>
            </div>
            <span class="tag tag-purple">TCE-PI</span>
          </div>
          <div class="card-body">
            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Chaves TCE-PI</span><span class="kv-val">${esc(capas.tcepi.chave)}</span></div>
              <div class="kv-row"><span class="kv-key">Modalidade</span><span class="kv-val">${esc(capas.tcepi.modalidade)}</span></div>
              <div class="kv-row"><span class="kv-key">Valor Homologado</span><span class="kv-val"><strong>${esc(capas.tcepi.valorHomologado)}</strong></span></div>
              <div class="kv-row"><span class="kv-key">Situação</span><span class="kv-val">${esc(capas.tcepi.situacao)}</span></div>
              <div class="kv-row"><span class="kv-key">Publicação</span><span class="kv-val">${esc(capas.tcepi.publicacao)}</span></div>
            </div>
            <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border);">
              <div style="font-size:12px; font-weight:600; color:var(--muted); margin-bottom:8px;">Contratos (CWs) no TCE-PI</div>
              ${capas.tcepi.contratos.map((c) => `<div style="font-size:13px; padding:5px 0;">• ${esc(c)}</div>`).join("")}
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <button class="btn btn-ghost" id="btn-back-search">← Voltar para busca</button>
        <button class="btn btn-primary" id="btn-fetch-files">Buscar arquivos do processo nos portais →</button>
      </div>
    `;

    document.getElementById("btn-back-search").addEventListener("click", () => goToStep("portal-search"));
    document.getElementById("btn-fetch-files").addEventListener("click", () => {
      state.portalFilesLoaded = false;
      state.portalFilesLoading = true;
      goToStep("portal-files");
      const t = setTimeout(() => {
        state.portalFilesLoading = false;
        state.portalFilesLoaded = true;
        renderAll();
      }, 480);
      runTimers.push(t);
    });
  }

  // ==================== PORTAIS STEP 3: ARQUIVOS + ALERTA DE FALTANTES ====================

  function renderPortalFiles(root) {
    const p = state.activeProcess;
    if (!p) return goToStep("portal-search");

    const foundFiles = p.arquivosEncontrados || [];
    const totalCount = foundFiles.length + state.portalExtraFiles.length;
    const hasComplement = state.portalExtraFiles.length > 0;
    const missing = p.arquivoFaltantePortal;
    const demoLabel = p.modalidade === "PREGAO" ? "TERMO_DE_HOMOLOGACAO_PE030.pdf" : "CNDs_E_COMPROVANTE_DOP_034.pdf";

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Etapa 3 · Arquivos do Processo</div>
          <h1 class="stage-title">Arquivos localizados nos portais</h1>
          <p class="stage-desc">Confira os documentos obtidos do PNCP e do TCE-PI. Se estiver faltando algum arquivo importante, você pode anexá-lo manualmente antes de enviar para a IA.</p>
        </div>
        <span class="tag tag-blue">${totalCount} arquivo(s) no pacote</span>
      </div>

      ${
        state.portalFilesLoading
          ? `
            <div class="card">
              <div class="card-body" style="text-align:center; padding:44px 20px;">
                <div style="font-size:15px; font-weight:600; color:var(--blue);">Buscando PDFs no PNCP (API) e TCE-PI (MURALIC + Scraping MURALCON)...</div>
                <div style="font-size:13px; color:var(--muted); margin-top:6px;">Verificando Editais, Termos de Referência, Contratos Assinados e Homologação.</div>
              </div>
            </div>
          `
          : `
            ${
              missing && !hasComplement
                ? `
                  <div class="notice notice-amber">
                    <span>⚠️</span>
                    <div>
                      <strong>Arquivo faltando nos portais: ${esc(missing.titulo)}</strong><br/>
                      ${esc(missing.motivo)}
                    </div>
                  </div>
                `
                : hasComplement
                ? `
                  <div class="notice notice-green">
                    <span>✓</span>
                    <div>
                      <strong>Pacote complementado manualmente!</strong> Os arquivos extras serão enviados juntos no mesmo lote para o motor de extração IA.
                    </div>
                  </div>
                `
                : ""
            }

            <div class="grid-2">
              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">Encontrados automaticamente (${foundFiles.length})</div>
                    <div class="card-sub">Baixados do PNCP e TCE-PI</div>
                  </div>
                </div>
                <div class="card-body">
                  <div class="file-list" style="margin-top:0;">
                    ${foundFiles
                      .map(
                        (f) => `
                          <div class="file-row">
                            <div class="file-info">
                              <div class="file-name">📄 ${esc(f.nome)}</div>
                              <div class="file-meta">${esc(f.tipo)} · ${f.paginas} págs</div>
                            </div>
                            <span class="tag ${f.portal.includes("PNCP") ? "tag-blue" : "tag-purple"}">${esc(f.portal)}</span>
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                </div>
              </div>

              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">Upload complementar (arquivos faltantes)</div>
                    <div class="card-sub">Opcional · anexe PDFs que não estavam nos portais</div>
                  </div>
                  <span class="tag tag-neutral">${state.portalExtraFiles.length} anexado(s)</span>
                </div>
                <div class="card-body">
                  <div class="dropzone" id="dz-portal-extra">
                    <div style="font-size:22px;">📎</div>
                    <div class="dropzone-title">Arraste os arquivos faltantes ou clique para selecionar</div>
                    <div class="dropzone-sub">Aceita PDF, PNG ou JPG reais do seu computador</div>
                    <input type="file" id="inp-portal-extra" multiple accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
                  </div>

                  <div style="margin-top:10px; display:flex; justify-content:flex-end;">
                    <button class="btn btn-ghost btn-sm" id="btn-demo-portal-extra">+ Simular anexo (${esc(demoLabel)})</button>
                  </div>

                  ${
                    state.portalExtraFiles.length > 0
                      ? `
                        <div class="file-list">
                          ${state.portalExtraFiles
                            .map(
                              (f, idx) => `
                                <div class="file-row">
                                  <div class="file-info">
                                    <div class="file-name">📎 ${esc(f.name)}</div>
                                    <div class="file-meta">Upload complementar · ${formatBytes(f.size)}</div>
                                  </div>
                                  <button class="btn btn-ghost btn-icon" data-rm-portal-extra="${idx}" title="Remover">×</button>
                                </div>
                              `
                            )
                            .join("")}
                        </div>
                      `
                      : ""
                  }
                </div>
              </div>
            </div>

            <div class="footer-bar">
              <button class="btn btn-ghost" id="btn-back-basics">← Voltar aos dados básicos</button>
              <button class="btn btn-primary" id="btn-start-portal-ai">Enviar ${totalCount} arquivo(s) para Extração IA →</button>
            </div>
          `
      }
    `;

    if (state.portalFilesLoading) return;

    bindDropzone("dz-portal-extra", "inp-portal-extra", (files) => {
      files.forEach((file) => {
        state.portalExtraFiles.push({
          id: "ext-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
          name: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
          objectUrl: URL.createObjectURL(file),
          isSimulated: false
        });
      });
      toast(`${files.length} arquivo(s) complementar(es) adicionado(s).`);
      renderAll();
    });

    document.getElementById("btn-demo-portal-extra").addEventListener("click", () => {
      state.portalExtraFiles.push({
        id: "ext-demo-" + Date.now(),
        name: demoLabel,
        size: 324000,
        pages: 4,
        mimeType: "application/pdf",
        objectUrl: null,
        isSimulated: true
      });
      toast(`Arquivo simulado "${demoLabel}" anexado ao pacote.`);
      renderAll();
    });

    root.querySelectorAll("[data-rm-portal-extra]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-rm-portal-extra"));
        state.portalExtraFiles.splice(idx, 1);
        renderAll();
      });
    });

    document.getElementById("btn-back-basics").addEventListener("click", () => goToStep("portal-basics"));
    document.getElementById("btn-start-portal-ai").addEventListener("click", () => {
      startExtractionFlow("initial");
    });
  }

  // ==================== MANUAL STEP 1: APENAS UPLOAD (ZERO DIGITAÇÃO) ====================

  function renderManualUpload(root) {
    const count = state.manualFiles.length;

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Etapa 1 · Upload Manual de Arquivos</div>
          <h1 class="stage-title">Anexe os documentos do processo</h1>
          <p class="stage-desc">Você não precisa digitar nenhum campo. Basta anexar os arquivos do processo e enviar para o motor de extração IA.</p>
        </div>
      </div>

      ${renderModeCards()}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Arquivos do Processo</div>
            <div class="card-sub">Envie Contrato, Termo de Referência / Edital, Homologação ou Certidões em PDF/imagem.</div>
          </div>
          <span class="tag ${count > 0 ? "tag-blue" : "tag-neutral"}">${count} arquivo(s) anexado(s)</span>
        </div>

        <div class="card-body">
          <div class="dropzone" id="dz-manual" style="padding:38px 24px;">
            <div style="font-size:28px;">📄</div>
            <div class="dropzone-title">Arraste os PDFs ou clique para escolher arquivos do seu computador</div>
            <div class="dropzone-sub">Upload real suportado · múltiplos arquivos podem ser selecionados de uma vez</div>
            <input type="file" id="inp-manual" multiple accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px; align-items:center;">
            <span style="font-size:12px; color:var(--muted);">Atalhos rápidos para demonstração:</span>
            <button class="btn btn-ghost btn-sm" id="btn-demo-incomplete">
              + Exemplo incompleto (só Contrato · testa alerta)
            </button>
            <button class="btn btn-ghost btn-sm" id="btn-demo-complete">
              + Exemplo completo (Contrato + Termo de Referência)
            </button>
          </div>

          ${
            count > 0
              ? `
                <div class="file-list" style="margin-top:18px;">
                  ${state.manualFiles
                    .map((f, idx) => {
                      const cls = classifyFilename(f.name);
                      return `
                        <div class="file-row">
                          <div class="file-info">
                            <div class="file-name">📄 ${esc(f.name)}</div>
                            <div class="file-meta">${esc(cls.label)} · ${formatBytes(f.size)} ${f.objectUrl ? "· Arquivo real" : "· Exemplo demo"}</div>
                          </div>
                          <button class="btn btn-ghost btn-icon" data-rm-manual="${idx}" title="Remover arquivo">×</button>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
              : ""
          }
        </div>
      </div>

      <div class="footer-bar">
        <div style="font-size:13px; color:var(--muted);">
          ${count === 0 ? "Anexe pelo menos 1 arquivo para habilitar o envio." : `Pronto: ${count} arquivo(s) no lote para extração.`}
        </div>
        <button class="btn btn-primary" id="btn-start-manual-ai" ${count === 0 ? "disabled" : ""}>
          Enviar para Extração IA →
        </button>
      </div>
    `;

    bindModeCards(root);

    bindDropzone("dz-manual", "inp-manual", (files) => {
      files.forEach((file) => {
        state.manualFiles.push({
          id: "man-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
          name: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
          objectUrl: URL.createObjectURL(file),
          isSimulated: false
        });
      });
      state.manualMissingConfirmed = false;
      toast(`${files.length} arquivo(s) anexado(s).`);
      renderAll();
    });

    document.getElementById("btn-demo-incomplete").addEventListener("click", () => {
      state.manualFiles = [
        {
          id: "man-demo-c095",
          name: "CONTRATO_095_2026_BRINQUEDOS.pdf",
          size: 420000,
          pages: 9,
          mimeType: "application/pdf",
          objectUrl: null,
          isSimulated: true
        }
      ];
      state.manualMissingConfirmed = false;
      toast("Carregado exemplo incompleto (apenas Contrato) para testar o alerta de falta.");
      renderAll();
    });

    document.getElementById("btn-demo-complete").addEventListener("click", () => {
      state.manualFiles = [
        {
          id: "man-demo-c095",
          name: "CONTRATO_095_2026_BRINQUEDOS.pdf",
          size: 420000,
          pages: 9,
          mimeType: "application/pdf",
          objectUrl: null,
          isSimulated: true
        },
        {
          id: "man-demo-tr034",
          name: "EDITAL_E_TERMO_DE_REFERENCIA_034.pdf",
          size: 890000,
          pages: 38,
          mimeType: "application/pdf",
          objectUrl: null,
          isSimulated: true
        }
      ];
      state.manualMissingConfirmed = false;
      toast("Carregado pacote completo (Contrato + Termo de Referência).");
      renderAll();
    });

    root.querySelectorAll("[data-rm-manual]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-rm-manual"));
        state.manualFiles.splice(idx, 1);
        renderAll();
      });
    });

    document.getElementById("btn-start-manual-ai").addEventListener("click", () => {
      state.activeProcess = buildManualProcessFromFiles();
      state.activeInstrumentId = state.activeProcess.instrumentos[0].id;
      startExtractionFlow("initial");
    });
  }

  // ==================== SHARED STEP: EXTRAÇÃO IA ====================

  function startExtractionFlow(reason, targetDocName) {
    clearTimers();
    state.extractingReason = reason || "initial";
    state.extractingTargetFile = targetDocName || null;
    state.extractingPhase = 0;
    state.extractingDone = false;

    if (state.mode === "UPLOAD_DIRETO") {
      state.activeProcess = buildManualProcessFromFiles();
      state.activeInstrumentId = state.activeProcess.instrumentos[0].id;
    }

    const p = state.activeProcess;
    const totalDocs = getAllExtractedDocs().length;
    const ladder = state.aiConfig.escadaOcr.filter((o) => o.ativo).map((o) => o.id).join(" → ");

    state.extractingLogs = [
      `[Laravel] POST /v1/processos (${p.processoId} · v${p.versao}) · ${totalDocs} arquivo(s) enviados ao S3`,
      reason === "reprocess"
        ? `[Python DBOS] Reprocessamento solicitado${targetDocName ? ` (${targetDocName})` : " (pacote completo)"} · config ${state.aiConfig.versaoAtiva}`
        : reason === "incremental"
        ? `[Python DBOS] Extração incremental do documento complementar adicionada ao processo ${p.processoId}`
        : `[Python DBOS] Workflow iniciado · modo=${state.mode} · config=${state.aiConfig.versaoAtiva}`,
      `[Triagem] Páginas nativas lidas com PyMuPDF (${p.paginasNativas} págs) · OCR seletivo (${p.paginasOcr} págs) via [${ladder}]`,
      `[LLM] ${state.aiConfig.llmExtracao} (fallback: ${state.aiConfig.llmFallback}) → dados estruturados por arquivo + checagem de completude`,
      `[Callback] Webhook enviado ao Laravel → staging salvo com sucesso (custo estimado: R$ ${p.custoIaBrl})`
    ];

    goToStep("extracting");

    [1, 2, 3, 4].forEach((phase, idx) => {
      const t = setTimeout(() => {
        state.extractingPhase = phase;
        if (phase === 4) {
          state.extractingDone = true;
          const allDocs = getAllExtractedDocs();
          if (!state.selectedDocId && allDocs.length > 0) {
            state.selectedDocId = allDocs[0].docId;
          }
        }
        renderAll();
      }, (idx + 1) * 480);
      runTimers.push(t);
    });
  }

  function renderExtracting(root) {
    const p = state.activeProcess;
    if (!p) return goToStep(state.mode === "PORTAIS" ? "portal-search" : "manual-upload");

    const phase = state.extractingPhase;
    const stepsInfo = [
      { n: 1, title: "Upload ao S3", desc: "Lote de arquivos gravado por processo" },
      { n: 2, title: "Triagem & OCR", desc: "Texto nativo direto + OCR só em páginas escaneadas" },
      { n: 3, title: "Extração por Arquivo", desc: "Campos, cláusulas e itens estruturados pela IA" },
      { n: 4, title: "Staging Pronto", desc: "Conferência de completude e divergências pronta" }
    ];

    const titleText =
      state.extractingReason === "reprocess"
        ? "Reprocessando com o Motor de Extração IA"
        : state.extractingReason === "incremental"
        ? "Processando arquivo complementar..."
        : "Processando arquivos com o Motor de Extração IA";

    const nextLabel =
      state.mode === "PORTAIS"
        ? "Ver dados extraídos e divergências →"
        : state.extractingReason === "reprocess"
        ? "Voltar aos dados extraídos →"
        : "Verificar arquivos faltantes →";

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Motor de Extração Python · Versão v${p.versao}</div>
          <h1 class="stage-title">${esc(titleText)}</h1>
          <p class="stage-desc">
            ${
              state.extractingDone
                ? "Extração finalizada em staging. Os dados ainda não foram gravados no banco definitivo — você revisará tudo antes de aprovar."
                : "Aguarde alguns segundos enquanto o motor lê cada PDF e estrutura os dados para revisão humana."
            }
          </p>
        </div>
        <span class="tag ${state.extractingDone ? "tag-green" : "tag-blue"}">
          ${state.extractingDone ? "✓ Extração concluída" : "⏳ Processando..."}
        </span>
      </div>

      <div class="card">
        <div class="card-body">
          <div class="timeline">
            ${stepsInfo
              .map((s) => {
                const isDone = phase >= s.n;
                const isActive = phase === s.n - 1 && !state.extractingDone;
                return `
                  <div class="t-step ${isDone ? "done" : isActive ? "active" : ""}">
                    <div class="t-status">${isDone ? "✓ Concluído" : isActive ? "Em andamento..." : "Aguardando"}</div>
                    <div class="t-title">${s.n}. ${esc(s.title)}</div>
                    <div class="t-desc">${esc(s.desc)}</div>
                  </div>
                `;
              })
              .join("")}
          </div>

          <details class="tech-box">
            <summary>Ver detalhes técnicos do pipeline (Laravel → S3 → Python DBOS → Webhook)</summary>
            <div class="log-box">
              ${state.extractingLogs
                .slice(0, Math.max(1, phase + 1))
                .map((l) => `<div>${esc(l)}</div>`)
                .join("")}
            </div>
          </details>
        </div>
      </div>

      <div class="footer-bar">
        <div style="font-size:13px; color:var(--muted);">
          Configuração ativa: <strong>${esc(state.aiConfig.llmExtracao)}</strong> (${esc(state.aiConfig.versaoAtiva)})
        </div>
        <button class="btn btn-primary" id="btn-after-extract" ${state.extractingDone ? "" : "disabled"}>
          ${nextLabel}
        </button>
      </div>
    `;

    document.getElementById("btn-after-extract").addEventListener("click", () => {
      if (state.mode === "PORTAIS") {
        state.reviewTab = "ARQUIVOS";
        goToStep("review");
      } else if (state.extractingReason === "reprocess") {
        state.reviewTab = "ARQUIVOS";
        goToStep("review");
      } else {
        goToStep("manual-check");
      }
    });
  }

  // ==================== MANUAL STEP 3: CHECAGEM DE ARQUIVOS FALTANTES ====================

  function renderManualCheck(root) {
    const missing = detectManualMissingFiles();
    const hasMissing = missing.length > 0;

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">Etapa 3 · Checagem de Completude pela IA</div>
          <h1 class="stage-title">${hasMissing ? "A IA detectou arquivo(s) faltando" : "Nenhum arquivo essencial faltando"}</h1>
          <p class="stage-desc">
            ${
              hasMissing
                ? "Após ler os documentos enviados, o motor identificou referências a documentos que não estão no pacote. Você pode anexá-los agora ou confirmar para seguir."
                : "Todos os documentos essenciais foram encontrados e processados pela IA. Você já pode inspecionar os dados extraídos de cada arquivo."
            }
          </p>
        </div>
        <span class="tag ${hasMissing ? "tag-amber" : "tag-green"}">
          ${hasMissing ? `⚠️ ${missing.length} alerta(s)` : "✓ Pacote completo"}
        </span>
      </div>

      ${
        hasMissing
          ? missing
              .map(
                (m) => `
                  <div class="notice notice-amber">
                    <span>⚠️</span>
                    <div>
                      <strong>${esc(m.titulo)}</strong><br/>
                      ${esc(m.motivo)}
                    </div>
                  </div>
                `
              )
              .join("")
          : `
            <div class="notice notice-green">
              <span>✓</span>
              <div>
                <strong>Documentos completos:</strong> Contrato e Termo de Referência/Edital identificados e vinculados entre si.
              </div>
            </div>
          `
      }

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div class="card-title">Arquivos já processados (${state.manualFiles.length})</div>
          </div>
          <div class="card-body">
            <div class="file-list" style="margin-top:0;">
              ${state.manualFiles
                .map((f) => {
                  const cls = classifyFilename(f.name);
                  return `
                    <div class="file-row">
                      <div class="file-info">
                        <div class="file-name">✓ ${esc(f.name)}</div>
                        <div class="file-meta">${esc(cls.label)} · ${formatBytes(f.size)}</div>
                      </div>
                      <span class="tag tag-green">Extraído</span>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Anexar arquivo faltante</div>
              <div class="card-sub">Ao enviar, a IA extrai apenas o novo arquivo e atualiza o pacote</div>
            </div>
          </div>
          <div class="card-body">
            <div class="dropzone" id="dz-manual-missing">
              <div style="font-size:22px;">📎</div>
              <div class="dropzone-title">Arraste o documento faltante ou clique para selecionar</div>
              <div class="dropzone-sub">Ex: Termo de Referência, Edital ou Contrato Assinado</div>
              <input type="file" id="inp-manual-missing" multiple accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
            </div>

            ${
              hasMissing
                ? `
                  <div style="margin-top:12px; display:flex; justify-content:flex-end;">
                    <button class="btn btn-ghost btn-sm" id="btn-demo-add-missing">
                      + Simular envio do ${missing[0].key === "edital_tr" ? "Termo de Referência.pdf" : "Contrato_095.pdf"}
                    </button>
                  </div>
                `
                : ""
            }
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <button class="btn btn-ghost" id="btn-back-manual-upload">← Voltar ao upload</button>
        ${
          hasMissing
            ? `
              <button class="btn btn-primary" id="btn-confirm-no-missing">
                Confirmar que não falta nenhum arquivo e ver dados →
              </button>
            `
            : `
              <button class="btn btn-primary" id="btn-go-manual-review">
                Ver dados extraídos por arquivo →
              </button>
            `
        }
      </div>
    `;

    bindDropzone("dz-manual-missing", "inp-manual-missing", (files) => {
      files.forEach((file) => {
        state.manualFiles.push({
          id: "man-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
          name: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
          objectUrl: URL.createObjectURL(file),
          isSimulated: false
        });
      });
      toast("Arquivo faltante adicionado. Executando extração incremental...");
      startExtractionFlow("incremental");
    });

    const demoBtn = document.getElementById("btn-demo-add-missing");
    if (demoBtn) {
      demoBtn.addEventListener("click", () => {
        const isTr = missing[0].key === "edital_tr";
        state.manualFiles.push({
          id: "man-demo-missing-" + Date.now(),
          name: isTr ? "EDITAL_E_TERMO_DE_REFERENCIA_034.pdf" : "CONTRATO_095_2026_BRINQUEDOS.pdf",
          size: isTr ? 890000 : 420000,
          pages: isTr ? 38 : 9,
          mimeType: "application/pdf",
          objectUrl: null,
          isSimulated: true
        });
        toast("Documento complementar anexado. Processando com IA...");
        startExtractionFlow("incremental");
      });
    }

    document.getElementById("btn-back-manual-upload").addEventListener("click", () => goToStep("manual-upload"));

    const confirmBtn = document.getElementById("btn-confirm-no-missing");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        state.manualMissingConfirmed = true;
        state.reviewTab = "ARQUIVOS";
        goToStep("review");
      });
    }

    const nextBtn = document.getElementById("btn-go-manual-review");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        state.reviewTab = "ARQUIVOS";
        goToStep("review");
      });
    }
  }

  // ==================== SHARED STEP: DADOS EXTRAÍDOS POR ARQUIVO & DIVERGÊNCIAS ====================

  function renderReview(root) {
    const p = state.activeProcess;
    const inst = getActiveInstrument();
    if (!p || !inst) return goToStep(state.mode === "PORTAIS" ? "portal-search" : "manual-upload");

    const allDocs = getAllExtractedDocs();
    if (!allDocs.find((d) => d.docId === state.selectedDocId) && allDocs.length > 0) {
      state.selectedDocId = allDocs[0].docId;
    }
    const selectedDoc = allDocs.find((d) => d.docId === state.selectedDocId) || allDocs[0];

    const totalOpenDivs = p.instrumentos.reduce(
      (sum, item) => sum + item.divergencias.filter((d) => !d.escolhido).length,
      0
    );

    const divTabTitle = state.mode === "PORTAIS" ? "Divergências" : "Alertas Internos";

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">
            ${state.mode === "PORTAIS" ? "Etapa 5 · Revisão de Extração & Divergências" : "Etapa 4 · Revisão de Dados Extraídos"}
          </div>
          <h1 class="stage-title">Dados extraídos pela IA (v${p.versao})</h1>
          <p class="stage-desc">
            Inspecione o conteúdo extraído de cada arquivo com sua origem. Se a extração não ficou boa, solicite um reprocessamento antes de avançar.
          </p>
        </div>
        <button class="btn btn-ghost" id="btn-open-reprocess">↻ Reprocessar com IA</button>
      </div>

      <div class="inner-tabs">
        <button class="inner-tab ${state.reviewTab === "ARQUIVOS" ? "active" : ""}" data-review-tab="ARQUIVOS">
          📄 Dados por Arquivo
          <span class="tag tag-neutral">${allDocs.length}</span>
        </button>
        <button class="inner-tab ${state.reviewTab === "DIVERGENCIAS" ? "active" : ""}" data-review-tab="DIVERGENCIAS">
          ⚖️ ${divTabTitle}
          <span class="tag ${totalOpenDivs > 0 ? "tag-red" : "tag-green"}">
            ${totalOpenDivs > 0 ? `${totalOpenDivs} pendente(s)` : "Resolvido"}
          </span>
        </button>
      </div>

      <div id="review-tab-content">
        ${state.reviewTab === "ARQUIVOS" ? renderReviewByFileHTML(allDocs, selectedDoc) : renderReviewDivergencesHTML(p, inst)}
      </div>

      <div class="footer-bar">
        <button class="btn btn-ghost" id="btn-back-from-review">
          ← ${state.mode === "PORTAIS" ? "Voltar aos arquivos" : "Voltar à checagem"}
        </button>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          ${
            state.reviewTab === "ARQUIVOS" && totalOpenDivs > 0
              ? `<button class="btn btn-ghost" id="btn-jump-divs">Revisar ${totalOpenDivs} ${divTabTitle.toLowerCase()} →</button>`
              : ""
          }
          <button class="btn btn-primary" id="btn-go-items">Continuar para Itens e Valores →</button>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-review-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewTab = btn.getAttribute("data-review-tab");
        renderAll();
      });
    });

    document.getElementById("btn-open-reprocess").addEventListener("click", () => openReprocessModal(null));

    document.getElementById("btn-back-from-review").addEventListener("click", () => {
      goToStep(state.mode === "PORTAIS" ? "portal-files" : "manual-check");
    });

    const jumpDivs = document.getElementById("btn-jump-divs");
    if (jumpDivs) {
      jumpDivs.addEventListener("click", () => {
        state.reviewTab = "DIVERGENCIAS";
        renderAll();
      });
    }

    document.getElementById("btn-go-items").addEventListener("click", () => goToStep("items"));

    if (state.reviewTab === "ARQUIVOS") {
      root.querySelectorAll("[data-select-doc]").forEach((el) => {
        el.addEventListener("click", () => {
          state.selectedDocId = el.getAttribute("data-select-doc");
          renderAll();
        });
      });

      const repOne = document.getElementById("btn-reprocess-single");
      if (repOne && selectedDoc) {
        repOne.addEventListener("click", () => openReprocessModal(selectedDoc.nome));
      }
    } else {
      bindDivergenceInteractions(root, p, inst);
    }
  }

  function renderReviewByFileHTML(allDocs, selectedDoc) {
    if (!selectedDoc) {
      return `<div class="card"><div class="card-body">Nenhum arquivo processado.</div></div>`;
    }

    const portalTagClass = selectedDoc.portal.includes("PNCP")
      ? "tag-blue"
      : selectedDoc.portal.includes("TCE")
      ? "tag-purple"
      : "tag-green";

    return `
      <div class="split">
        <div>
          <div style="font-size:12px; font-weight:600; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:10px;">
            Arquivos Processados (${allDocs.length})
          </div>
          ${allDocs
            .map((d) => {
              const pClass = d.portal.includes("PNCP")
                ? "tag-blue"
                : d.portal.includes("TCE")
                ? "tag-purple"
                : "tag-green";
              return `
                <div class="file-pick ${d.docId === selectedDoc.docId ? "active" : ""}" data-select-doc="${esc(d.docId)}">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                    <div style="font-weight:600; font-size:13.5px; word-break:break-word;">📄 ${esc(d.nome)}</div>
                    <span class="tag tag-neutral">${esc(d.confianca)}</span>
                  </div>
                  <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin-top:8px;">
                    <span class="tag ${pClass}">${esc(d.portal)}</span>
                    <span style="font-size:12px; color:var(--muted);">${esc(d.tipo)} · ${d.paginas} págs</span>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <div class="card sticky-doc">
          <div class="card-head">
            <div>
              <div class="card-title">${esc(selectedDoc.nome)}</div>
              <div class="card-sub">${esc(selectedDoc.tipo)} · ${esc(selectedDoc.triagem)}</div>
            </div>
            <span class="tag ${portalTagClass}">${esc(selectedDoc.portal)}</span>
          </div>
          <div class="card-body">
            <div class="notice notice-blue" style="margin-bottom:16px;">
              <span>🤖</span>
              <div><strong>Resumo da IA:</strong> ${esc(selectedDoc.resumoIA)}</div>
            </div>

            <div style="font-size:12px; font-weight:600; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:6px;">
              Conteúdo Extraído deste Arquivo
            </div>

            <div class="kv-list">
              ${selectedDoc.camposExtraidos
                .map(
                  (c) => `
                    <div class="kv-row">
                      <span class="kv-key">${esc(c.campo)}</span>
                      <span class="kv-val">${esc(c.valor)}</span>
                    </div>
                  `
                )
                .join("")}
            </div>

            ${
              selectedDoc.objectUrl
                ? `
                  <div style="margin-top:16px; padding-top:14px; border-top:1px solid var(--border);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                      <span style="font-size:12.5px; font-weight:600; color:var(--text-2);">Pré-visualização do arquivo real enviado</span>
                      <a href="${selectedDoc.objectUrl}" target="_blank" class="btn btn-ghost btn-sm" style="text-decoration:none;">Abrir em nova aba ↗</a>
                    </div>
                    ${
                      selectedDoc.mimeType.startsWith("image/")
                        ? `<img src="${selectedDoc.objectUrl}" alt="Pré-visualização" style="width:100%; max-height:220px; object-fit:contain; border:1px solid var(--border); border-radius:8px;" />`
                        : `<iframe src="${selectedDoc.objectUrl}" style="width:100%; height:220px; border:1px solid var(--border); border-radius:8px;"></iframe>`
                    }
                  </div>
                `
                : ""
            }

            <div style="margin-top:18px; padding-top:14px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
              <span style="font-size:12px; color:var(--muted);">Confiança média da extração: <strong>${esc(selectedDoc.confianca)}</strong></span>
              <button class="btn btn-ghost btn-sm" id="btn-reprocess-single">↻ Reprocessar este arquivo</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderContractPillsHTML(p, inst) {
    if (!p.instrumentos || p.instrumentos.length <= 1) return "";
    return `
      <div class="contract-pills">
        ${p.instrumentos
          .map((item) => {
            const open = item.divergencias.filter((d) => !d.escolhido).length;
            const badge =
              item.status === "ATIVADO"
                ? `<span class="tag tag-green">Ativado</span>`
                : open > 0
                ? `<span class="tag tag-red">${open} pend.</span>`
                : `<span class="tag tag-green">OK</span>`;
            return `
              <button class="c-pill ${item.id === inst.id ? "active" : ""}" data-pick-inst="${item.id}">
                <span>${esc(item.numero)}</span>
                ${badge}
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderReviewDivergencesHTML(p, inst) {
    if (!state.activeBboxId || !inst.evidencias.find((e) => e.id === state.activeBboxId)) {
      state.activeBboxId = inst.evidencias[0]?.id || null;
    }

    return `
      ${renderContractPillsHTML(p, inst)}

      <div class="split">
        <div>
          ${inst.divergencias
            .map((div) => {
              const resolved = Boolean(div.escolhido);
              return `
                <div class="div-card ${resolved ? "fixed" : "open"}" data-focus-bbox="${esc(div.bboxId)}">
                  <div class="div-top">
                    <div class="div-title">${esc(div.campo)}</div>
                    <span class="tag ${resolved ? "tag-green" : "tag-red"}">${resolved ? "✓ Resolvido" : "Pendente"}</span>
                  </div>
                  <div class="div-desc">${esc(div.descricao)}</div>
                  <div class="choices" style="grid-template-columns: repeat(${Math.min(3, div.opcoes.length)}, minmax(0, 1fr));">
                    ${div.opcoes
                      .map(
                        (opt) => `
                          <div
                            class="choice ${div.escolhido === opt.fonte ? "selected" : ""}"
                            data-div-id="${esc(div.id)}"
                            data-choice="${esc(opt.fonte)}"
                            data-bbox="${esc(div.bboxId)}"
                          >
                            <div class="choice-src">${esc(opt.label)}</div>
                            <div class="choice-val">${esc(opt.valor)}</div>
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>

        <div class="sticky-doc">
          <div class="doc-sheet">
            <div class="doc-sheet-head">
              <strong>Evidência no Documento</strong>
              <span>${esc(inst.numero)}</span>
            </div>
            ${inst.evidencias
              .map(
                (ev) => `
                  <div class="doc-excerpt ${state.activeBboxId === ev.id ? "highlight" : ""}" data-click-bbox="${esc(ev.id)}">
                    <div class="doc-excerpt-title">${esc(ev.titulo)}</div>
                    <div class="doc-excerpt-body">${esc(ev.texto)}</div>
                  </div>
                `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  function bindDivergenceInteractions(root, p, inst) {
    root.querySelectorAll("[data-pick-inst]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeInstrumentId = btn.getAttribute("data-pick-inst");
        state.activeBboxId = null;
        renderAll();
      });
    });

    root.querySelectorAll("[data-choice]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const divId = el.getAttribute("data-div-id");
        const fonte = el.getAttribute("data-choice");
        const bbox = el.getAttribute("data-bbox");
        const target = inst.divergencias.find((d) => d.id === divId);
        if (target) {
          target.escolhido = fonte;
          state.activeBboxId = bbox;
          toast("Decisão registrada em staging.");
          renderAll();
        }
      });
    });

    root.querySelectorAll("[data-focus-bbox]").forEach((card) => {
      card.addEventListener("click", () => {
        state.activeBboxId = card.getAttribute("data-focus-bbox");
        renderAll();
      });
    });

    root.querySelectorAll("[data-click-bbox]").forEach((ev) => {
      ev.addEventListener("click", () => {
        state.activeBboxId = ev.getAttribute("data-click-bbox");
        renderAll();
      });
    });
  }

  // ==================== SHARED STEP: ITENS E VALORES ====================

  function renderItems(root) {
    const p = state.activeProcess;
    const inst = getActiveInstrument();
    if (!p || !inst) return goToStep(state.mode === "PORTAIS" ? "portal-search" : "manual-upload");

    const calcTotal = inst.itens.reduce((acc, it) => acc + Number(it.qtd) * Number(it.unit), 0);

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">
            ${state.mode === "PORTAIS" ? "Etapa 6 · Itens e Valores" : "Etapa 5 · Itens e Valores"}
          </div>
          <h1 class="stage-title">${esc(inst.numero)} — ${esc(inst.fornecedor)}</h1>
          <p class="stage-desc">Revise a tabela extraída, ajuste quantidades/unidades se necessário e informe eventual saldo já executado antes do sistema (Saldo Legado).</p>
        </div>
        <span class="tag tag-neutral">CNPJ ${esc(inst.cnpj)}</span>
      </div>

      ${renderContractPillsHTML(p, inst)}

      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Planilha de Itens (${inst.itens.length} itens exibidos)</div>
            <div class="card-sub">${esc(p.convenio)} · Fontes: ${esc(p.fontesRecurso.join(" | "))}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px; color:var(--muted);">Valor Global do Contrato</div>
            <strong style="font-size:16px;" id="items-total-display">${brl(inst.valorGlobal)}</strong>
            <div style="font-size:11.5px; color:var(--muted);">Soma itens exibidos: ${brl(calcTotal)}</div>
          </div>
        </div>

        <div class="table-box">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Descrição</th>
                <th>Und</th>
                <th>Marca</th>
                <th class="num">Qtd</th>
                <th class="num">Unitário (R$)</th>
                <th class="num">Total</th>
                <th class="num">Saldo Legado</th>
                <th>Observação IA</th>
              </tr>
            </thead>
            <tbody>
              ${inst.itens
                .map((it, idx) => {
                  const rowTotal = Number(it.qtd) * Number(it.unit);
                  return `
                    <tr>
                      <td><strong>#${it.num}</strong></td>
                      <td style="min-width:220px;">${esc(it.desc)}</td>
                      <td><input class="cell-input" style="width:68px;" value="${esc(it.und)}" data-it-field="und" data-it-idx="${idx}" /></td>
                      <td><input class="cell-input" style="width:94px;" value="${esc(it.marca)}" data-it-field="marca" data-it-idx="${idx}" /></td>
                      <td class="num"><input class="cell-input num" style="width:74px;" type="number" min="0" value="${it.qtd}" data-it-field="qtd" data-it-idx="${idx}" /></td>
                      <td class="num"><input class="cell-input num" style="width:94px;" type="number" step="0.01" min="0" value="${it.unit}" data-it-field="unit" data-it-idx="${idx}" /></td>
                      <td class="num"><strong>${brl(rowTotal)}</strong></td>
                      <td class="num"><input class="cell-input num" style="width:80px;" type="number" min="0" value="${it.saldoLegado}" data-it-field="saldoLegado" data-it-idx="${idx}" /></td>
                      <td style="font-size:12px; color:${it.nota.includes("⚠") ? "var(--amber)" : "var(--muted)"};">${esc(it.nota || "—")}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="footer-bar">
        <button class="btn btn-ghost" id="btn-back-review">← Voltar para revisão</button>
        <button class="btn btn-primary" id="btn-go-activate">Continuar para Fiscal e Ativação →</button>
      </div>
    `;

    root.querySelectorAll("[data-pick-inst]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeInstrumentId = btn.getAttribute("data-pick-inst");
        renderAll();
      });
    });

    root.querySelectorAll("[data-it-field]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.getAttribute("data-it-idx"));
        const field = inp.getAttribute("data-it-field");
        const isNum = field === "qtd" || field === "unit" || field === "saldoLegado";
        inst.itens[idx][field] = isNum ? Number(inp.value) || 0 : inp.value;
        renderAll();
      });
    });

    document.getElementById("btn-back-review").addEventListener("click", () => goToStep("review"));
    document.getElementById("btn-go-activate").addEventListener("click", () => goToStep("activate"));
  }

  // ==================== SHARED STEP: FISCAL, PORTARIA & ATIVAÇÃO M2 ====================

  function renderActivate(root) {
    const p = state.activeProcess;
    const inst = getActiveInstrument();
    if (!p || !inst) return goToStep(state.mode === "PORTAIS" ? "portal-search" : "manual-upload");

    const openDivs = inst.divergencias.filter((d) => !d.escolhido).length;

    root.innerHTML = `
      <div class="stage-head">
        <div>
          <div class="stage-eyebrow">
            ${state.mode === "PORTAIS" ? "Etapa 7 · Designação e Ativação" : "Etapa 6 · Designação e Ativação"}
          </div>
          <h1 class="stage-title">Fiscal, Portaria (Art. 7º) e Ativação no M2</h1>
          <p class="stage-desc">Ao aprovar, os dados saem do staging e o contrato fica ativo para fiscalização, medições e alertas no M2.</p>
        </div>
        <span class="tag tag-blue">${esc(inst.numero)}</span>
      </div>

      ${renderContractPillsHTML(p, inst)}

      ${
        openDivs > 0
          ? `
            <div class="notice notice-amber">
              <span>⚠️</span>
              <div>
                Este contrato ainda possui <strong>${openDivs} divergência(s) pendente(s)</strong> na etapa de revisão.
                Recomendamos resolvê-las antes de ativar (ou você pode voltar rapidamente).
              </div>
            </div>
          `
          : ""
      }

      <div class="grid-2">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Fiscal do Contrato & Portaria</div>
              <div class="card-sub">Sugestão preenchida automaticamente pela IA a partir da capa</div>
            </div>
          </div>
          <div class="card-body">
            <div class="field">
              <label>Fiscal Designado</label>
              <input class="input" id="inp-fiscal" value="${esc(inst.fiscalSugerido)}" />
            </div>

            <div class="field">
              <label>Nº da Portaria de Designação (Lei 14.133, Art. 7º)</label>
              <input class="input" id="inp-portaria-num" placeholder="Ex: Portaria nº 042/2026" value="${esc(inst.portariaNumero)}" />
            </div>

            <div class="field" style="margin-bottom:0;">
              <label>PDF da Portaria Assinada (Upload real)</label>
              <div class="dropzone" id="dz-portaria" style="padding:20px;">
                <div style="font-size:20px;">📜</div>
                <div class="dropzone-title">${inst.portariaArquivo ? `✓ ${esc(inst.portariaArquivo.name)}` : "Anexar Portaria em PDF"}</div>
                <div class="dropzone-sub">${inst.portariaArquivo ? formatBytes(inst.portariaArquivo.size) : "Clique ou arraste o arquivo aqui"}</div>
                <input type="file" id="inp-portaria-file" accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
              </div>
              ${
                !inst.portariaArquivo
                  ? `
                    <div style="margin-top:8px; text-align:right;">
                      <button class="btn btn-ghost btn-sm" id="btn-demo-portaria">+ Simular anexo Portaria_042_2026.pdf</button>
                    </div>
                  `
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div class="card-title">Resumo Final antes de Gravar no Banco</div>
          </div>
          <div class="card-body">
            <div class="kv-list">
              <div class="kv-row"><span class="kv-key">Origem do Pacote</span><span class="kv-val">${state.mode === "PORTAIS" ? "PNCP + TCE-PI" + (state.portalExtraFiles.length ? " + Upload complementar" : "") : "Upload Direto (Manual)"}</span></div>
              <div class="kv-row"><span class="kv-key">Contrato</span><span class="kv-val"><strong>${esc(inst.numero)}</strong></span></div>
              <div class="kv-row"><span class="kv-key">Fornecedor</span><span class="kv-val">${esc(inst.fornecedor)}</span></div>
              <div class="kv-row"><span class="kv-key">CNPJ / E-mail M3</span><span class="kv-val">${esc(inst.cnpj)} · ${esc(inst.email)}</span></div>
              <div class="kv-row"><span class="kv-key">Valor Global</span><span class="kv-val"><strong>${brl(inst.valorGlobal)}</strong></span></div>
              <div class="kv-row"><span class="kv-key">Arquivos Auditados</span><span class="kv-val">${getAllExtractedDocs().length} documento(s) (versão IA v${p.versao})</span></div>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <button class="btn btn-ghost" id="btn-back-items">← Voltar para Itens e Valores</button>
        <button class="btn btn-success" id="btn-confirm-activate">✓ Aprovar e Ativar Contrato no M2</button>
      </div>
    `;

    root.querySelectorAll("[data-pick-inst]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeInstrumentId = btn.getAttribute("data-pick-inst");
        renderAll();
      });
    });

    document.getElementById("inp-fiscal").addEventListener("input", (e) => (inst.fiscalSugerido = e.target.value));
    document.getElementById("inp-portaria-num").addEventListener("input", (e) => (inst.portariaNumero = e.target.value));

    bindDropzone("dz-portaria", "inp-portaria-file", (files) => {
      if (files[0]) {
        inst.portariaArquivo = { name: files[0].name, size: files[0].size };
        toast(`Portaria "${files[0].name}" anexada.`);
        renderAll();
      }
    });

    const demoPortaria = document.getElementById("btn-demo-portaria");
    if (demoPortaria) {
      demoPortaria.addEventListener("click", () => {
        if (!inst.portariaNumero) inst.portariaNumero = "Portaria nº 042/2026";
        inst.portariaArquivo = { name: "Portaria_042_2026_Designacao_Fiscal.pdf", size: 185000 };
        toast("Portaria simulada anexada.");
        renderAll();
      });
    }

    document.getElementById("btn-back-items").addEventListener("click", () => goToStep("items"));
    document.getElementById("btn-confirm-activate").addEventListener("click", () => {
      inst.status = "ATIVADO";
      toast(`${inst.numero} aprovado e ativado no M2!`);
      goToStep("done");
    });
  }

  // ==================== DONE SCREEN ====================

  function renderDone(root) {
    const p = state.activeProcess;
    const inst = getActiveInstrument();
    const pendingNext = p ? p.instrumentos.find((i) => i.status !== "ATIVADO") : null;

    root.innerHTML = `
      <div class="card success-hero">
        <div class="success-icon">✓</div>
        <h1 class="stage-title">${esc(inst ? inst.numero : "Contrato")} ativado com sucesso no M2!</h1>
        <p class="stage-desc" style="margin:8px auto 0;">
          Os dados revisados foram persistidos no banco do tenant e o contrato já está pronto para fiscalização, medições e emissão de OFs.
        </p>

        <div class="summary-grid">
          <div class="summary-box">
            <div class="summary-label">Fornecedor</div>
            <div class="summary-val">${esc(inst?.fornecedor || "-")}</div>
          </div>
          <div class="summary-box">
            <div class="summary-label">Valor Global</div>
            <div class="summary-val">${brl(inst?.valorGlobal || 0)}</div>
          </div>
          <div class="summary-box">
            <div class="summary-label">Fiscal Designado</div>
            <div class="summary-val">${esc(inst?.fiscalSugerido || "-")}</div>
          </div>
          <div class="summary-box">
            <div class="summary-label">Portaria Art. 7º</div>
            <div class="summary-val">${esc(inst?.portariaNumero || "Registrada no dossiê")}</div>
          </div>
        </div>

        <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap;">
          ${
            pendingNext
              ? `<button class="btn btn-primary" id="btn-next-contract">Revisar próximo contrato (${esc(pendingNext.numero)}) →</button>`
              : ""
          }
          <button class="btn btn-ghost" id="btn-new-import">Iniciar nova importação</button>
        </div>
      </div>
    `;

    const nextBtn = document.getElementById("btn-next-contract");
    if (nextBtn && pendingNext) {
      nextBtn.addEventListener("click", () => {
        state.activeInstrumentId = pendingNext.id;
        state.reviewTab = "DIVERGENCIAS";
        goToStep("review");
      });
    }

    document.getElementById("btn-new-import").addEventListener("click", resetDemo);
  }

  // ==================== MODALS (REPROCESSAR IA & CONFIG MODELOS P1) ====================

  function openReprocessModal(targetFileName) {
    const modal = document.getElementById("modal-root");
    const p = state.activeProcess;
    if (!p) return;

    modal.classList.remove("hidden");
    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">↻ Reprocessar Extração com IA</div>
            <div class="card-sub">${targetFileName ? `Alvo: ${esc(targetFileName)}` : "Alvo: Todos os arquivos do processo"}</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-modal">×</button>
        </div>
        <div class="card-body">
          <div class="field">
            <label>Estratégia de Reprocessamento</label>
            <select class="input" id="rep-strategy">
              <option value="ocr-forte">Forçar OCR de alta resolução (Mistral OCR 3 · 400 DPI)</option>
              <option value="llm-fallback">Trocar LLM para Fallback (${esc(state.aiConfig.llmFallback)})</option>
              <option value="tabelas">Reextrair tabelas com correção de texto rotacionado (90°)</option>
            </select>
          </div>
          <div class="field" style="margin-bottom:0;">
            <label>Observação opcional para a IA (ex: "ler tabela da página 2 novamente")</label>
            <textarea class="input" id="rep-note" rows="3" placeholder="Descreva o que não ficou bom na extração anterior..."></textarea>
          </div>
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-ghost" id="btn-cancel-rep">Cancelar</button>
          <button class="btn btn-primary" id="btn-confirm-rep">Iniciar Reprocessamento (v${p.versao + 1})</button>
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-modal").addEventListener("click", close);
    document.getElementById("btn-cancel-rep").addEventListener("click", close);
    document.getElementById("btn-confirm-rep").addEventListener("click", () => {
      p.versao += 1;
      close();
      toast(`Reprocessamento v${p.versao} disparado.`);
      startExtractionFlow("reprocess", targetFileName);
    });
  }

  function openAiConfigModal() {
    const modal = document.getElementById("modal-root");
    const cfg = state.aiConfig;
    modal.classList.remove("hidden");

    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">⚙️ Painel de Modelos IA & Escada OCR (${esc(cfg.versaoAtiva)})</div>
            <div class="card-sub">Defina a ordem de execução e fallbacks do Motor Python (Decisão P1)</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-ai">×</button>
        </div>
        <div class="card-body">
          <div class="field">
            <label>LLM Principal de Extração</label>
            <select class="input" id="ai-llm-main">
              <option value="anthropic/claude-sonnet-4" ${cfg.llmExtracao === "anthropic/claude-sonnet-4" ? "selected" : ""}>Claude Sonnet 4</option>
              <option value="google/gemini-2.5-pro" ${cfg.llmExtracao === "google/gemini-2.5-pro" ? "selected" : ""}>Gemini 2.5 Pro</option>
              <option value="openai/gpt-4.1" ${cfg.llmExtracao === "openai/gpt-4.1" ? "selected" : ""}>GPT-4.1</option>
            </select>
          </div>
          <div class="field">
            <label>LLM de Fallback Automático</label>
            <select class="input" id="ai-llm-fb">
              <option value="google/gemini-2.5-pro" ${cfg.llmFallback === "google/gemini-2.5-pro" ? "selected" : ""}>Gemini 2.5 Pro</option>
              <option value="anthropic/claude-sonnet-4" ${cfg.llmFallback === "anthropic/claude-sonnet-4" ? "selected" : ""}>Claude Sonnet 4</option>
              <option value="openai/gpt-4.1" ${cfg.llmFallback === "openai/gpt-4.1" ? "selected" : ""}>GPT-4.1</option>
            </select>
          </div>
          <div style="font-size:13px; font-weight:600; color:var(--text-2); margin:16px 0 8px;">Ordem da Escada OCR</div>
          ${cfg.escadaOcr
            .map(
              (ocr, idx) => `
                <div class="ladder-row">
                  <div>
                    <div style="font-weight:600; font-size:13.5px;">${idx + 1}º · ${esc(ocr.nome)}</div>
                    <div style="font-size:12px; color:var(--muted);">${esc(ocr.custo)}</div>
                  </div>
                  <div style="display:flex; gap:6px; align-items:center;">
                    <button class="btn btn-ghost btn-icon" data-ocr-up="${idx}" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button class="btn btn-ghost btn-icon" data-ocr-down="${idx}" ${idx === cfg.escadaOcr.length - 1 ? "disabled" : ""}>↓</button>
                    <label style="font-size:12px; display:flex; align-items:center; gap:4px; margin-left:4px;">
                      <input type="checkbox" data-ocr-toggle="${idx}" ${ocr.ativo ? "checked" : ""} /> Ativo
                    </label>
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-primary" id="btn-save-ai">Salvar nova versão</button>
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-ai").addEventListener("click", close);

    modal.querySelectorAll("[data-ocr-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-ocr-up"));
        [cfg.escadaOcr[i - 1], cfg.escadaOcr[i]] = [cfg.escadaOcr[i], cfg.escadaOcr[i - 1]];
        openAiConfigModal();
      });
    });

    modal.querySelectorAll("[data-ocr-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-ocr-down"));
        [cfg.escadaOcr[i + 1], cfg.escadaOcr[i]] = [cfg.escadaOcr[i], cfg.escadaOcr[i + 1]];
        openAiConfigModal();
      });
    });

    modal.querySelectorAll("[data-ocr-toggle]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const i = Number(cb.getAttribute("data-ocr-toggle"));
        cfg.escadaOcr[i].ativo = cb.checked;
      });
    });

    document.getElementById("btn-save-ai").addEventListener("click", () => {
      cfg.llmExtracao = document.getElementById("ai-llm-main").value;
      cfg.llmFallback = document.getElementById("ai-llm-fb").value;
      const num = parseInt(cfg.versaoAtiva.replace(/\D/g, ""), 10) || 4;
      cfg.versaoAtiva = "v" + (num + 1);
      close();
      toast(`Configuração de IA salva (${cfg.versaoAtiva}).`);
      renderAll();
    });
  }

  // ==================== DROPZONE HELPER ====================

  function bindDropzone(dzId, inputId, onFiles) {
    const dz = document.getElementById(dzId);
    const inp = document.getElementById(inputId);
    if (!dz || !inp) return;

    dz.addEventListener("click", () => inp.click());
    inp.addEventListener("change", () => {
      if (inp.files && inp.files.length > 0) {
        onFiles(Array.from(inp.files));
        inp.value = "";
      }
    });

    dz.addEventListener("dragover", (e) => {
      e.preventDefault();
      dz.classList.add("dragover");
    });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", (e) => {
      e.preventDefault();
      dz.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        onFiles(Array.from(e.dataTransfer.files));
      }
    });
  }

  // ==================== MAIN RENDER & INIT ====================

  function renderAll() {
    renderProgressBar();
    const root = document.getElementById("stage-root");
    if (!root) return;

    switch (state.stepId) {
      case "portal-search":
        renderPortalSearch(root);
        break;
      case "portal-basics":
        renderPortalBasics(root);
        break;
      case "portal-files":
        renderPortalFiles(root);
        break;
      case "manual-upload":
        renderManualUpload(root);
        break;
      case "extracting":
        renderExtracting(root);
        break;
      case "manual-check":
        renderManualCheck(root);
        break;
      case "review":
        renderReview(root);
        break;
      case "items":
        renderItems(root);
        break;
      case "activate":
        renderActivate(root);
        break;
      case "done":
        renderDone(root);
        break;
      default:
        renderPortalSearch(root);
    }
  }

  function resetDemo() {
    clearTimers();
    state = createInitialState();
    toast("Fluxo reiniciado.");
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btn-open-ai-config").addEventListener("click", openAiConfigModal);
    document.getElementById("btn-reset-demo").addEventListener("click", resetDemo);

    const modalRoot = document.getElementById("modal-root");
    modalRoot.addEventListener("click", (e) => {
      if (e.target === modalRoot) modalRoot.classList.add("hidden");
    });

    renderAll();
  });
})();
