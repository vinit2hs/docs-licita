// GovOps · M1 Proposta v2 — Fluxo Orientado a Fila (Inbox + Tela Única de Revisão)
// Sem lotes · Sem demo 10 min · Sem stepper de 7 passos

(function () {
  "use strict";

  const deepClone = (obj) => JSON.parse(JSON.stringify(obj));

  let state = createInitialState();
  let bgInterval = null;

  function createInitialState() {
    const initial = deepClone(window.M1_V2_DATA);
    return {
      view: "queue", // "queue" | "add" | "review" | "portarias"
      queueFilter: "TODOS", // TODOS | PENDENCIAS | LIMPOS | DELTA | FALTA | PROCESSANDO | ATIVADOS
      selectedCleanIds: [],
      queue: initial.initialQueue,
      portalCatalog: initial.portalCatalog,
      portarias: initial.portariasCadastradas,
      domSample: initial.domSampleExtraction,
      domExtractedDraft: null,
      domLoading: false,

      // Tela "Adicionar à Fila"
      addMode: "PORTAIS", // "PORTAIS" | "UPLOAD_DIRETO"
      filters: {
        modalidade: "TODAS",
        ano: "2026",
        numero: "",
        palavra: ""
      },
      selectedPortalIds: [],
      manualProfileId: "PREGAO_CONTRATO",
      manualSlotFiles: {},
      manualBlockedAlert: null,
      manualFiles: [],

      // Tela Única de Revisão
      activeProcessId: null,
      activeInstrumentId: null,
      activeBboxId: null,
      applyPortariaToAllInCertame: true,
      incrementalLoading: false,

      // Drawer de Arquivos & Capas (sob demanda)
      drawerOpen: false,
      drawerTab: "ARQUIVOS", // "ARQUIVOS" | "CAPAS" | "TECNICO"
      drawerSelectedDocId: null
    };
  }

  // ==================== HELPERS ====================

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

  function classifyFilename(filename) {
    const lower = (filename || "").toLowerCase();
    if (lower.includes("homolog")) return { key: "homologacao", label: "Termo de Homologação" };
    if (lower.includes("edital") || lower.includes("termo") || lower.includes("referencia") || /(^|[\s._-])tr([\s._-]|$)/.test(lower)) {
      return { key: "edital_tr", label: "Edital / Termo de Referência" };
    }
    if (lower.includes("cnd") || lower.includes("certidao") || lower.includes("dop")) {
      return { key: "cnd_dop", label: "Certidão / DOP" };
    }
    if (lower.includes("ata") || lower.includes("arp")) return { key: "ata", label: "Ata de Registro de Preços" };
    if (
      lower.includes("empenho") ||
      lower.includes("autorizacao") ||
      lower.includes("autorização") ||
      lower.includes("art95") ||
      /(^|[\s._-])(ne|ac|of)([\s._-]|$)/.test(lower)
    ) {
      return { key: "art95", label: "Instrumento Substitutivo (Art. 95)" };
    }
    if (lower.includes("contrato") || lower.includes("ct")) return { key: "contrato", label: "Contrato Assinado" };
    return { key: "outro", label: "Documento Complementar" };
  }

  function calcInstrumentMath(inst) {
    const sum = (inst.itens || []).reduce((acc, it) => acc + Number(it.qtd || 0) * Number(it.unit || 0), 0);
    const roundedSum = Math.round(sum * 100) / 100;
    const globalVal = Math.round(Number(inst.valorGlobal || 0) * 100) / 100;
    const diff = Math.round((roundedSum - globalVal) * 100) / 100;
    const tolerance = Math.max(0.05, 0.01 * (inst.itens || []).length);
    const ok = Math.abs(diff) <= tolerance;
    return { sum: roundedSum, globalVal, diff, ok };
  }

  function countOpenDivergences(inst) {
    return (inst.divergencias || []).filter((d) => !d.escolhido).length;
  }

  function countOpenCriticalDivergences(inst) {
    return (inst.divergencias || []).filter((d) => !d.escolhido && d.critica !== false).length;
  }

  function countProcessPendingDivergences(proc) {
    return (proc.instrumentos || []).reduce((s, inst) => {
      if (inst.status === "ATIVADO") return s;
      return s + countOpenCriticalDivergences(inst);
    }, 0);
  }

  function recomputeProcessState(proc) {
    if (proc.queueState === "PROCESSANDO") return;
    if (proc.isDelta) {
      const done = proc.instrumentos.every((i) => i.status === "ATIVADO");
      proc.queueState = done ? "ATIVADO" : "TERMO_DELTA";
      proc.progressLabel = done ? "Termo aplicado ao contrato no M2" : "Pronto p/ aplicar em 1 clique";
      return;
    }
    const allActivated = proc.instrumentos.every((i) => i.status === "ATIVADO");
    if (allActivated) {
      proc.queueState = "ATIVADO";
      proc.progressLabel = "Todos os contratos ativados no M2";
      return;
    }
    if (proc.missingDoc && !proc.missingDoc.opcional && proc.missingDoc.key === "edital_tr") {
      proc.queueState = "FALTA_ARQUIVO";
      proc.progressLabel = "Extraído · falta Termo de Referência";
      return;
    }
    const openDivs = countProcessPendingDivergences(proc);
    if (openDivs > 0) {
      proc.queueState = "PRONTO_PENDENCIAS";
      proc.progressLabel = `${openDivs} pendência(s) para decidir`;
    } else {
      proc.queueState = "PRONTO_LIMPO";
      proc.progressLabel = "Pronto · sem pendências";
    }
  }

  function getActiveProcess() {
    return state.queue.find((p) => p.processoId === state.activeProcessId) || null;
  }

  function getActiveInstrument(proc) {
    if (!proc) return null;
    return proc.instrumentos.find((i) => i.id === state.activeInstrumentId) || proc.instrumentos[0] || null;
  }

  function findNextPendingTarget(excludeInstId) {
    // 1. Primeiro procura outro contrato pendente no mesmo processo (Pregão 1:N)
    const currProc = getActiveProcess();
    if (currProc) {
      const sibling = currProc.instrumentos.find((i) => i.status !== "ATIVADO" && i.id !== excludeInstId);
      if (sibling) return { proc: currProc, inst: sibling, sameProcess: true };
    }
    // 2. Depois procura o próximo processo pronto na Fila (pula deltas de 1 clique e itens em processamento)
    for (const p of state.queue) {
      if (p.queueState === "PROCESSANDO" || p.queueState === "ATIVADO" || p.isDelta) continue;
      const nextInst = p.instrumentos.find((i) => i.status !== "ATIVADO" && i.id !== excludeInstId);
      if (nextInst) return { proc: p, inst: nextInst, sameProcess: false };
    }
    return null;
  }

  // ==================== BACKGROUND QUEUE SIMULATOR ====================

  function startBackgroundWorker() {
    if (bgInterval) clearInterval(bgInterval);
    bgInterval = setInterval(() => {
      let changed = false;
      state.queue.forEach((p) => {
        if (p.queueState !== "PROCESSANDO") return;
        changed = true;
        p.progress = Math.min(100, (p.progress || 10) + 22);

        if (p.progress < 40) {
          p.progressLabel = p.originMode === "PORTAIS"
            ? "Coletando capas PNCP + TCE-PI (REST)..."
            : "Validando PDFs (ClamAV + pikepdf)...";
        } else if (p.progress < 75) {
          p.progressLabel = p.originMode === "PORTAIS"
            ? "Baixando PDFs oficiais para S3..."
            : "Triagem pypdfium2 + OCR seletivo...";
        } else if (p.progress < 100) {
          p.progressLabel = "Extraindo cláusulas e itens (DBOS + LiteLLM)...";
        } else {
          p.queueState = p.targetStateAfterDone || "PRONTO_LIMPO";
          recomputeProcessState(p);
          toast(`✓ "${p.certame}" concluído na fila e pronto para revisão!`);
        }
      });

      if (changed) {
        renderTopNav();
        if (state.view === "queue") renderQueue(document.getElementById("app-root"));
      }
    }, 950);
  }

  // ==================== NAVIGATION & TOP BAR ====================

  function openQueue() {
    state.view = "queue";
    state.drawerOpen = false;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openAdd(mode) {
    if (mode) state.addMode = mode;
    state.view = "add";
    state.drawerOpen = false;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openPortarias() {
    state.view = "portarias";
    state.drawerOpen = false;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function countContractsByPortaria(portariaId) {
    let total = 0;
    [...state.queue, ...state.portalCatalog].forEach((p) => {
      (p.instrumentos || []).forEach((inst) => {
        if (inst.portariaId === portariaId) total += 1;
      });
    });
    return total;
  }

  function applyMassPortariaSubstitution({ oldPortariaId, newNumero, newFiscal, newInicio, newFim, newDom, newArquivo, newEscopo, newEscopoLabel, newSecretaria }) {
    const oldPt = state.portarias.find((pt) => pt.id === oldPortariaId);
    const newId = "port-" + Date.now();
    const created = {
      id: newId,
      numero: newNumero,
      fiscal: newFiscal,
      escopo: newEscopo || oldPt?.escopo || "SECRETARIA",
      escopoLabel: newEscopoLabel || oldPt?.escopoLabel || "Toda a Secretaria",
      secretaria: newSecretaria || oldPt?.secretaria || "Geral",
      vigencia: `${newInicio} a ${newFim}`,
      dataInicio: newInicio,
      dataFim: newFim,
      status: "VIGENTE",
      diasRestantes: 365,
      publicacaoDom: newDom || "Publicado no DOM-PI",
      arquivo: newArquivo || `${newNumero.replace(/\W+/g, "_")}.pdf`
    };

    if (oldPt) {
      oldPt.status = "ENCERRADA";
      oldPt.diasRestantes = 0;
      oldPt.publicacaoDom = `${oldPt.publicacaoDom} · Substituída por ${newNumero}`;
    }
    state.portarias.unshift(created);

    let updatedCount = 0;
    [...state.queue, ...state.portalCatalog].forEach((p) => {
      (p.instrumentos || []).forEach((inst) => {
        if (inst.portariaId !== oldPortariaId) return;
        updatedCount += 1;
        if (!inst.fiscalHistorico) {
          inst.fiscalHistorico = {
            capaAntiga: `${inst.fiscalSugerido} (${oldPt ? oldPt.numero : "designação anterior"})`,
            linhaTempo: [
              {
                periodo: oldPt ? oldPt.vigencia : "Período anterior",
                fiscal: inst.fiscalSugerido,
                portaria: oldPt ? `${oldPt.numero} (encerrada)` : "Anterior",
                status: "ENCERRADA"
              }
            ]
          };
        } else {
          inst.fiscalHistorico.linhaTempo.forEach((row) => {
            if (row.status === "VIGENTE") {
              row.status = "ENCERRADA";
              row.periodo = oldPt ? oldPt.vigencia : row.periodo;
            }
          });
        }
        inst.fiscalHistorico.linhaTempo.push({
          periodo: `${newInicio} a atual`,
          fiscal: newFiscal,
          portaria: `${newNumero} (${created.escopoLabel})`,
          status: "VIGENTE"
        });
        inst.portariaId = newId;
        inst.fiscalSugerido = newFiscal;
      });
    });

    return { created, updatedCount };
  }

  function openReview(processoId, instrumentId) {
    const proc = state.queue.find((p) => p.processoId === processoId);
    if (!proc) return;
    if (proc.queueState === "PROCESSANDO") {
      toast("Este processo ainda está em extração na fila. Aguarde alguns segundos.");
      return;
    }
    state.activeProcessId = proc.processoId;
    const firstPending = proc.instrumentos.find((i) => i.status !== "ATIVADO") || proc.instrumentos[0];
    state.activeInstrumentId = instrumentId || firstPending?.id || null;
    state.activeBboxId = null;
    state.drawerOpen = false;
    state.view = "review";
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderTopNav() {
    const nav = document.getElementById("top-nav");
    if (!nav) return;
    const pendingCount = state.queue.filter((p) => p.queueState !== "ATIVADO").length;
    const expiringPortarias = state.portarias.filter((pt) => pt.status === "VENCENDO").length;

    nav.innerHTML = `
      <button class="nav-pill ${state.view === "queue" || state.view === "review" ? "active" : ""}" id="nav-queue">
        📥 Fila de Importação
        <span class="nav-count">${pendingCount}</span>
      </button>
      <button class="nav-pill ${state.view === "add" ? "active" : ""}" id="nav-add">
        ➕ Adicionar à Fila
      </button>
      <button class="nav-pill ${state.view === "portarias" ? "active" : ""}" id="nav-portarias">
        📜 Portarias & DOM
        ${expiringPortarias > 0 ? `<span class="nav-count nav-count-amber">${expiringPortarias} vencendo</span>` : ""}
      </button>
    `;

    document.getElementById("nav-queue").addEventListener("click", openQueue);
    document.getElementById("nav-add").addEventListener("click", () => openAdd());
    document.getElementById("nav-portarias").addEventListener("click", openPortarias);
  }

  // ==================== VIEW 1: FILA DE IMPORTAÇÃO (INBOX) ====================

  function renderQueue(root) {
    const counts = {
      TODOS: state.queue.length,
      PENDENCIAS: state.queue.filter((p) => p.queueState === "PRONTO_PENDENCIAS").length,
      LIMPOS: state.queue.filter((p) => p.queueState === "PRONTO_LIMPO").length,
      DELTA: state.queue.filter((p) => p.queueState === "TERMO_DELTA").length,
      FALTA: state.queue.filter((p) => p.queueState === "FALTA_ARQUIVO").length,
      PROCESSANDO: state.queue.filter((p) => p.queueState === "PROCESSANDO").length,
      ATIVADOS: state.queue.filter((p) => p.queueState === "ATIVADO").length
    };

    const cleanProcs = state.queue.filter((p) => p.queueState === "PRONTO_LIMPO");
    state.selectedCleanIds = state.selectedCleanIds.filter((id) => cleanProcs.some((p) => p.processoId === id));

    const filtered = state.queue.filter((p) => {
      if (state.queueFilter === "TODOS") return true;
      if (state.queueFilter === "PENDENCIAS") return p.queueState === "PRONTO_PENDENCIAS";
      if (state.queueFilter === "LIMPOS") return p.queueState === "PRONTO_LIMPO";
      if (state.queueFilter === "DELTA") return p.queueState === "TERMO_DELTA";
      if (state.queueFilter === "FALTA") return p.queueState === "FALTA_ARQUIVO";
      if (state.queueFilter === "PROCESSANDO") return p.queueState === "PROCESSANDO";
      if (state.queueFilter === "ATIVADOS") return p.queueState === "ATIVADO";
      return true;
    });

    const totalActivatedContracts = state.queue.reduce(
      (s, p) => s + p.instrumentos.filter((i) => i.status === "ATIVADO").length,
      0
    );
    const totalContracts = state.queue.reduce((s, p) => s + p.instrumentos.length, 0);
    const expiringPortaria = state.portarias.find((pt) => pt.status === "VENCENDO");

    root.innerHTML = `
      <div class="compare-strip">
        <div>
          <strong>Proposta v2 · Zero Burocracia:</strong>
          a máquina resolve o óbvio em background (incluindo apostilamentos de dotação e padrões do município). Ative <strong>🟢 limpos em massa</strong>, aplique <strong>🟣 novos termos em 1 clique</strong> e abra a Tela Única <strong>só nas exceções reais</strong>.
        </div>
        <span class="tag tag-blue">${totalActivatedContracts}/${totalContracts} ativo(s) no M2</span>
      </div>

      ${
        expiringPortaria
          ? `
            <div class="notice notice-amber" style="margin-bottom:18px;">
              <div class="notice-body">
                <span>⏰</span>
                <div>
                  <strong>Radar de Portarias (Core 04):</strong> <strong>${esc(expiringPortaria.numero)}</strong> (${esc(expiringPortaria.fiscal)}) vence em <strong>${expiringPortaria.diasRestantes} dias (${esc(expiringPortaria.dataFim)})</strong> — afeta <strong>${countContractsByPortaria(expiringPortaria.id)} contrato(s)</strong>.
                </div>
              </div>
              <div class="notice-actions">
                <button class="btn btn-warning btn-xs" id="btn-go-renew-portaria">🔄 Renovar / Ler DOM em massa →</button>
              </div>
            </div>
          `
          : ""
      }

      <div class="page-head">
        <div>
          <div class="page-eyebrow">Módulo M1 · Inbox Operacional</div>
          <h1 class="page-title">Fila de Importação</h1>
          <p class="page-desc">Enfileire quantos processos quiser dos Portais ou Upload Manual. Sem lotes, sem 7 passos e sem revisão manual do que já veio 100% convergente.</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-ghost" id="btn-quick-upload">📄 Upload Manual</button>
          <button class="btn btn-primary" id="btn-quick-portals">🏛️ Buscar nos Portais</button>
        </div>
      </div>

      <div class="queue-filters">
        ${[
          { key: "TODOS", label: "Todos", num: counts.TODOS },
          { key: "LIMPOS", label: "🟢 Prontos Limpos", num: counts.LIMPOS },
          { key: "DELTA", label: "🟣 Novos Termos (1 clique)", num: counts.DELTA },
          { key: "PENDENCIAS", label: "🟡 C/ Exceções", num: counts.PENDENCIAS },
          { key: "FALTA", label: "🟠 Falta Documento", num: counts.FALTA },
          { key: "PROCESSANDO", label: "🔵 Processando", num: counts.PROCESSANDO },
          { key: "ATIVADOS", label: "✓ Ativados", num: counts.ATIVADOS }
        ]
          .map(
            (c) => `
              <button class="q-chip ${state.queueFilter === c.key ? "active" : ""}" data-qfilter="${c.key}">
                <span>${c.label}</span>
                <span class="q-chip-num">${c.num}</span>
              </button>
            `
          )
          .join("")}
      </div>

      ${
        cleanProcs.length > 0 && state.queueFilter !== "ATIVADOS" && state.queueFilter !== "PROCESSANDO"
          ? `
            <div class="quick-activate-bar">
              <div style="font-size:13px; color:#065f46;">
                <strong>⚡ ${cleanProcs.length} processo(s) 🟢 100% convergente(s)</strong> (sem divergências, soma fechada ao centavo). Você não precisa abrir um por um!
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                ${
                  state.selectedCleanIds.length > 0
                    ? `<button class="btn btn-success btn-sm" id="btn-activate-selected-clean">✓ Ativar ${state.selectedCleanIds.length} selecionado(s) no M2</button>`
                    : `<button class="btn btn-success btn-sm" id="btn-activate-all-clean">✓ Ativar todos os ${cleanProcs.length} limpos em 1 clique</button>`
                }
              </div>
            </div>
          `
          : ""
      }

      <div class="queue-list">
        ${
          filtered.length === 0
            ? `
              <div class="card">
                <div class="card-body" style="text-align:center; padding:36px 20px; color:var(--muted);">
                  Nenhum processo neste filtro. Clique em <strong>Buscar nos Portais</strong> ou <strong>Upload Manual</strong> para enfileirar novos processos.
                </div>
              </div>
            `
            : filtered.map((p) => renderQueueRowHTML(p)).join("")
        }
      </div>
    `;

    document.getElementById("btn-quick-portals").addEventListener("click", () => openAdd("PORTAIS"));
    document.getElementById("btn-quick-upload").addEventListener("click", () => openAdd("UPLOAD_DIRETO"));
    const btnRenew = document.getElementById("btn-go-renew-portaria");
    if (btnRenew) btnRenew.addEventListener("click", openPortarias);

    root.querySelectorAll("[data-qfilter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.queueFilter = btn.getAttribute("data-qfilter");
        renderQueue(root);
      });
    });

    root.querySelectorAll("[data-clean-cb]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.getAttribute("data-clean-cb");
        if (cb.checked) {
          if (!state.selectedCleanIds.includes(id)) state.selectedCleanIds.push(id);
        } else {
          state.selectedCleanIds = state.selectedCleanIds.filter((x) => x !== id);
        }
        renderQueue(root);
      });
    });

    const activateCleanList = (ids) => {
      let countContracts = 0;
      state.queue.forEach((p) => {
        if (!ids.includes(p.processoId)) return;
        p.instrumentos.forEach((i) => {
          if (i.status !== "ATIVADO") {
            i.status = "ATIVADO";
            countContracts += 1;
          }
        });
        recomputeProcessState(p);
      });
      state.selectedCleanIds = [];
      toast(`⚡ ${countContracts} contrato(s) limpo(s) ativado(s) no M2 em 1 clique!`);
      renderAll();
    };

    const btnAllClean = document.getElementById("btn-activate-all-clean");
    if (btnAllClean) btnAllClean.addEventListener("click", () => activateCleanList(cleanProcs.map((p) => p.processoId)));

    const btnSelClean = document.getElementById("btn-activate-selected-clean");
    if (btnSelClean) btnSelClean.addEventListener("click", () => activateCleanList([...state.selectedCleanIds]));

    root.querySelectorAll("[data-apply-delta]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proc = state.queue.find((p) => p.processoId === btn.getAttribute("data-apply-delta"));
        if (!proc) return;
        proc.instrumentos.forEach((i) => (i.status = "ATIVADO"));
        recomputeProcessState(proc);
        toast(`✓ ${proc.deltaInfo?.tipoTermo || "Termo"} aplicado direto ao ${proc.deltaInfo?.contratoAlvo || "contrato"} no M2!`);
        renderAll();
      });
    });

    root.querySelectorAll("[data-view-delta]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proc = state.queue.find((p) => p.processoId === btn.getAttribute("data-view-delta"));
        if (proc) openDeltaModal(proc);
      });
    });

    root.querySelectorAll("[data-open-proc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openReview(btn.getAttribute("data-open-proc"));
      });
    });
  }

  function renderQueueRowHTML(p) {
    const instTotal = p.instrumentos.length;
    const instDone = p.instrumentos.filter((i) => i.status === "ATIVADO").length;
    const openDivs = countProcessPendingDivergences(p);
    const hasTermos = p.instrumentos.some((i) => i.termosResumo);
    const isClean = p.queueState === "PRONTO_LIMPO";
    const isChecked = state.selectedCleanIds.includes(p.processoId);

    let statusBadge = "";
    let actionBtn = "";
    let rowClass = "";

    if (p.queueState === "TERMO_DELTA") {
      rowClass = "is-delta";
      statusBadge = `
        <span class="tag tag-purple">🟣 Novo Termo · Contrato já no M2</span>
        <span style="font-size:11.5px; color:var(--muted);">Vigência até 03/07/2027 · 0% teto Art. 125</span>
      `;
      actionBtn = `
        <button class="btn btn-ghost btn-sm" data-view-delta="${esc(p.processoId)}">Ver delta</button>
        <button class="btn btn-success btn-sm" data-apply-delta="${esc(p.processoId)}">✓ Aplicar em 1 clique</button>
      `;
    } else if (p.queueState === "PROCESSANDO") {
      rowClass = "is-processing";
      statusBadge = `
        <span class="tag tag-blue">🔵 Extraindo IA · ${p.progress}%</span>
        <div class="mini-progress"><div class="mini-progress-fill" style="width:${p.progress}%;"></div></div>
        <span style="font-size:11.5px; color:var(--muted);">${esc(p.progressLabel)}</span>
      `;
      actionBtn = `<button class="btn btn-ghost btn-sm" disabled>Em background...</button>`;
    } else if (p.queueState === "FALTA_ARQUIVO") {
      statusBadge = `
        <span class="tag tag-amber">🟠 Falta documento</span>
        <span style="font-size:11.5px; color:var(--muted);">${esc(p.missingDoc?.titulo || "Anexo pendente")}</span>
      `;
      actionBtn = `<button class="btn btn-warning btn-sm" data-open-proc="${esc(p.processoId)}">Anexar & Revisar →</button>`;
    } else if (p.queueState === "PRONTO_PENDENCIAS") {
      statusBadge = `
        <span class="tag tag-red">🟡 ${openDivs} exceção(ões) real(is)</span>
        <span style="font-size:11.5px; color:var(--muted);">${instDone}/${instTotal} contrato(s) ativado(s)</span>
      `;
      actionBtn = `<button class="btn btn-primary btn-sm" data-open-proc="${esc(p.processoId)}">Revisar & Ativar →</button>`;
    } else if (p.queueState === "PRONTO_LIMPO") {
      statusBadge = `
        <span class="tag tag-green">🟢 Pronto · Sem exceções</span>
        <span style="font-size:11.5px; color:var(--muted);">${esc(p.progressLabel)}</span>
      `;
      actionBtn = `<button class="btn btn-ghost btn-sm" data-open-proc="${esc(p.processoId)}">Conferir →</button>`;
    } else {
      rowClass = "is-done";
      statusBadge = `
        <span class="tag tag-green">✓ Ativado no M2</span>
        <span style="font-size:11.5px; color:var(--muted);">${p.isDelta ? "Termo aplicado ao contrato" : `${instDone}/${instTotal} contrato(s) ativo(s)`}</span>
      `;
      actionBtn = p.isDelta
        ? `<button class="btn btn-ghost btn-sm" data-view-delta="${esc(p.processoId)}">Ver registro</button>`
        : `<button class="btn btn-ghost btn-sm" data-open-proc="${esc(p.processoId)}">Ver resumo</button>`;
    }

    const originTag =
      p.originMode === "PORTAIS"
        ? `<span class="tag tag-blue">PNCP + TCE-PI</span>`
        : `<span class="tag tag-purple">Upload Direto</span>`;

    const isArt95Proc = p.instrumentos.length === 1 && p.instrumentos[0].tipo === "ART95";
    const art95Sub = isArt95Proc ? (p.instrumentos[0].art95?.subtipo || "Nota de Empenho") : "";
    const instCountTag = p.isDelta
      ? ""
      : isArt95Proc
      ? `<span class="tag tag-teal">Art. 95 · ${esc(art95Sub)}</span>`
      : `<span class="tag tag-neutral">${instTotal} contrato${instTotal > 1 ? "s" : ""}</span>`;

    return `
      <div class="queue-row ${rowClass}">
        <div class="queue-row-check">
          ${isClean ? `<input type="checkbox" data-clean-cb="${esc(p.processoId)}" ${isChecked ? "checked" : ""} title="Selecionar para ativação rápida" />` : ""}
          <div style="min-width:0; flex:1;">
            <div class="q-title-line">
              <span class="q-title">${esc(p.certame)}</span>
              ${originTag}
              ${instCountTag}
              ${hasTermos ? `<span class="tag tag-purple">Aditivado / Apostilado</span>` : ""}
            </div>
            <div class="q-obj">${esc(p.objeto)}</div>
            <div class="q-meta">
              <span>PA ${esc(p.pa)}</span>
              <span>Valor Vigente: <strong>${brl(p.valorHomologado)}</strong></span>
              ${p.tceLw ? `<span>Chave: ${esc(p.tceLw)}</span>` : `<span>Sem vínculo portal</span>`}
              ${p.arquivos.length > 0 ? `<span>${p.arquivos.length} PDF(s)</span>` : ""}
            </div>
          </div>
        </div>

        <div class="q-status-col">
          ${statusBadge}
        </div>

        <div class="q-actions">
          ${actionBtn}
        </div>
      </div>
    `;
  }

  // ==================== VIEW 2: ADICIONAR À FILA (PORTAIS + UPLOAD MANUAL) ====================

  function renderAdd(root) {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-eyebrow">Momento 1 · Entrada na Fila</div>
          <h1 class="page-title">Adicionar Processos à Fila de Importação</h1>
          <p class="page-desc">Selecione 1 ou vários processos dos portais (ou anexe PDFs manualmente). Eles entram na fila e são processados em background sem travar seu trabalho.</p>
        </div>
        <button class="btn btn-ghost btn-sm" id="btn-back-queue">← Voltar à Fila</button>
      </div>

      <div class="mode-tabs">
        <button class="mode-tab ${state.addMode === "PORTAIS" ? "active" : ""}" data-add-mode="PORTAIS">
          🏛️ Portais Oficiais (PNCP + TCE-PI)
        </button>
        <button class="mode-tab ${state.addMode === "UPLOAD_DIRETO" ? "active" : ""}" data-add-mode="UPLOAD_DIRETO">
          📄 Upload Manual (sem portais)
        </button>
      </div>

      <div id="add-mode-body">
        ${state.addMode === "PORTAIS" ? renderAddPortalsHTML() : renderAddManualHTML()}
      </div>
    `;

    document.getElementById("btn-back-queue").addEventListener("click", openQueue);
    root.querySelectorAll("[data-add-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.addMode = btn.getAttribute("data-add-mode");
        renderAdd(root);
      });
    });

    if (state.addMode === "PORTAIS") bindAddPortals(root);
    else bindAddManual(root);
  }

  function getFilteredPortalItems() {
    const queuedIds = new Set(state.queue.map((p) => p.processoId));
    // Combina novos do catálogo + os dos portais que já estão na fila (mostrando deduplicação!)
    const allPortalItems = [
      ...state.portalCatalog.map((p) => ({ ...p, alreadyQueued: queuedIds.has(p.processoId) })),
      ...state.queue
        .filter((p) => p.originMode === "PORTAIS")
        .map((p) => ({ ...p, alreadyQueued: true }))
    ];

    const f = state.filters;
    const numQ = f.numero.trim().toLowerCase();
    const kwQ = f.palavra.trim().toLowerCase();

    return allPortalItems.filter((p) => {
      if (f.modalidade !== "TODAS" && p.modalidade !== f.modalidade) return false;
      if (f.ano !== "TODOS" && p.ano !== f.ano) return false;
      if (numQ) {
        const hay = `${p.numero} ${p.pa} ${p.tceLw || ""} ${p.pncpControle || ""} ${p.certame}`.toLowerCase();
        if (!hay.includes(numQ)) return false;
      }
      if (kwQ) {
        const hay = `${p.objeto} ${p.certame} ${p.convenio || ""}`.toLowerCase();
        if (!hay.includes(kwQ)) return false;
      }
      return true;
    });
  }

  function renderAddPortalsHTML() {
    const list = getFilteredPortalItems();
    const availableCount = list.filter((p) => !p.alreadyQueued).length;
    const selectedCount = state.selectedPortalIds.length;

    return `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Pesquisar nos Portais (PNCP + TCE-PI simultaneamente)</div>
            <div class="card-sub">Marque 1 ou vários processos e clique em "Adicionar à fila". Processos já importados ficam bloqueados automaticamente.</div>
          </div>
          ${
            availableCount > 0
              ? `<button class="btn btn-ghost btn-sm" id="btn-select-all-new">Selecionar todos os novos (${availableCount})</button>`
              : `<span class="tag tag-green">Todos os processos deste filtro já estão na fila</span>`
          }
        </div>

        <div class="card-body">
          <div class="filter-grid" style="margin-bottom:20px;">
            <div class="field" style="margin-bottom:0;">
              <label>Modalidade</label>
              <select class="input" id="flt-mod">
                <option value="TODAS" ${state.filters.modalidade === "TODAS" ? "selected" : ""}>Todas</option>
                <option value="PREGAO" ${state.filters.modalidade === "PREGAO" ? "selected" : ""}>Pregão Eletrônico</option>
                <option value="DISPENSA" ${state.filters.modalidade === "DISPENSA" ? "selected" : ""}>Dispensa</option>
              </select>
            </div>
            <div class="field" style="margin-bottom:0;">
              <label>Ano</label>
              <select class="input" id="flt-ano">
                <option value="2026" ${state.filters.ano === "2026" ? "selected" : ""}>2026</option>
                <option value="TODOS" ${state.filters.ano === "TODOS" ? "selected" : ""}>Todos</option>
              </select>
            </div>
            <div class="field" style="margin-bottom:0;">
              <label>Nº, PA ou Chave TCE/PNCP</label>
              <input class="input" id="flt-num" placeholder="Ex: 041/2026, LW-012..." value="${esc(state.filters.numero)}" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label>Palavra-chave no objeto</label>
              <input class="input" id="flt-kw" placeholder="Ex: merenda, frota, gerador..." value="${esc(state.filters.palavra)}" />
            </div>
            <button class="btn btn-ghost" id="btn-clear-flt">Limpar</button>
          </div>

          ${
            list.length === 0
              ? `<div style="text-align:center; padding:28px; color:var(--muted);">Nenhum processo encontrado com esses filtros.</div>`
              : list
                  .map((p) => {
                    const isChecked = state.selectedPortalIds.includes(p.processoId);
                    return `
                      <label class="portal-pick-row ${isChecked ? "checked" : ""} ${p.alreadyQueued ? "already" : ""}">
                        <input
                          type="checkbox"
                          data-pick-cb="${esc(p.processoId)}"
                          ${isChecked ? "checked" : ""}
                          ${p.alreadyQueued ? "disabled" : ""}
                        />
                        <div style="flex:1; min-width:0;">
                          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <strong style="font-size:14px;">${esc(p.certame)}</strong>
                            <span class="tag tag-neutral">${p.instrumentos.length} contrato(s)</span>
                            ${
                              p.alreadyQueued
                                ? `<span class="tag tag-green">✓ Já na fila</span>`
                                : `<span class="tag tag-blue">Novo · PNCP + TCE-PI</span>`
                            }
                          </div>
                          <div style="font-size:13px; color:var(--text-2); margin-top:3px;">${esc(p.objeto)}</div>
                          <div style="font-size:12px; color:var(--muted); margin-top:4px;">
                            PA ${esc(p.pa)} · Homologado: <strong>${brl(p.valorHomologado)}</strong> · TCE-PI: ${esc(p.tceLw)}
                          </div>
                        </div>
                      </label>
                    `;
                  })
                  .join("")
          }

          ${
            selectedCount > 0
              ? `
                <div class="bulk-bar">
                  <div>
                    <strong>${selectedCount} processo(s) selecionado(s)</strong>
                    <div style="font-size:12px; color:#d1d5db;">Capas, download de PDFs e extração IA rodarão automaticamente na fila em background.</div>
                  </div>
                  <button class="btn btn-primary" id="btn-enqueue-selected">
                    ➕ Adicionar ${selectedCount} à Fila de Importação →
                  </button>
                </div>
              `
              : ""
          }
        </div>
      </div>
    `;
  }

  function bindAddPortals(root) {
    document.getElementById("flt-mod").addEventListener("change", (e) => {
      state.filters.modalidade = e.target.value;
      renderAdd(root);
    });
    document.getElementById("flt-ano").addEventListener("change", (e) => {
      state.filters.ano = e.target.value;
      renderAdd(root);
    });
    document.getElementById("flt-num").addEventListener("input", (e) => {
      state.filters.numero = e.target.value;
      renderAdd(root);
    });
    document.getElementById("flt-kw").addEventListener("input", (e) => {
      state.filters.palavra = e.target.value;
      renderAdd(root);
    });
    document.getElementById("btn-clear-flt").addEventListener("click", () => {
      state.filters = { modalidade: "TODAS", ano: "2026", numero: "", palavra: "" };
      renderAdd(root);
    });

    const selAll = document.getElementById("btn-select-all-new");
    if (selAll) {
      selAll.addEventListener("click", () => {
        const list = getFilteredPortalItems().filter((p) => !p.alreadyQueued);
        state.selectedPortalIds = list.map((p) => p.processoId);
        renderAdd(root);
      });
    }

    root.querySelectorAll("[data-pick-cb]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.getAttribute("data-pick-cb");
        if (cb.checked) {
          if (!state.selectedPortalIds.includes(id)) state.selectedPortalIds.push(id);
        } else {
          state.selectedPortalIds = state.selectedPortalIds.filter((x) => x !== id);
        }
        renderAdd(root);
      });
    });

    const enqueueBtn = document.getElementById("btn-enqueue-selected");
    if (enqueueBtn) {
      enqueueBtn.addEventListener("click", () => {
        const toAdd = state.portalCatalog.filter((p) => state.selectedPortalIds.includes(p.processoId));
        toAdd.forEach((item, idx) => {
          const clone = deepClone(item);
          clone.queueState = "PROCESSANDO";
          clone.progress = Math.max(8, 25 - idx * 8);
          clone.progressLabel = "Na fila · iniciando coleta PNCP + TCE-PI...";
          state.queue.unshift(clone);
        });
        state.portalCatalog = state.portalCatalog.filter((p) => !state.selectedPortalIds.includes(p.processoId));
        state.selectedPortalIds = [];
        state.queueFilter = "TODOS";
        toast(`${toAdd.length} processo(s) enviado(s) para a Fila de Importação!`);
        openQueue();
      });
    }
  }

  const UPLOAD_PROFILES = {
    PREGAO_CONTRATO: {
      id: "PREGAO_CONTRATO",
      icon: "⚖️",
      shortTitle: "Pregão / Concorrência",
      badge: "Contrato 1:N",
      desc: "1 certame gerando 1 ou vários contratos de compras ou serviços",
      modalidade: "PREGAO",
      modalidadeLabel: "Upload Direto · Pregão/Concorrência",
      slots: [
        {
          key: "contrato",
          label: "Contrato(s) Assinado(s)",
          level: "OBRIGATORIO",
          multiple: true,
          accept: ".pdf",
          schema: "contrato@1",
          hint: "Único documento obrigatório · pode subir 1 ou vários contratos do mesmo certame (1:N)"
        },
        {
          key: "edital_tr",
          label: "Edital Retificado / Termo de Referência (TR)",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".pdf",
          schema: "termo_referencia@1",
          hint: "Máx. 1 PDF · traz especificações, unidades e prazos de recebimento (E6 descarta minuta em branco)"
        },
        {
          key: "homologacao",
          label: "Termo de Homologação",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".pdf",
          schema: "termo_homologacao@1",
          hint: "Máx. 1 PDF · extrai e-mail/telefone p/ o M3 e confere marcas homologadas"
        },
        {
          key: "aditivo",
          label: "Termo(s) Aditivo(s) / Apostilamento(s)",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf",
          schema: "aditivo@1",
          hint: "Somente se o contrato já estiver em andamento com alterações vigentes"
        },
        {
          key: "complementar",
          label: "Anexo de Itens / Recibo TCE (LW/CW) / Extrato DOP",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf",
          schema: "extrato_diario_oficial@1",
          hint: "Opcional · chaves TCE-PI, tabela de itens anexa ou recorte de publicação"
        }
      ],
      blockedNote: "Bloqueados: DFD, ETP avulso, cotações, atas de lances, habilitação/empresas, diligências, parecer jurídico e .zip/.docx."
    },
    DISPENSA_CONTRATO: {
      id: "DISPENSA_CONTRATO",
      icon: "📋",
      shortTitle: "Dispensa / Inexigibilidade",
      badge: "Contrato 1:1",
      desc: "Contratação direta formalizada por Termo de Contrato",
      modalidade: "DISPENSA",
      modalidadeLabel: "Upload Direto · Dispensa/Inexigibilidade",
      slots: [
        {
          key: "contrato",
          label: "Contrato Assinado",
          level: "OBRIGATORIO",
          multiple: false,
          accept: ".pdf",
          schema: "contrato@1",
          hint: "Único documento obrigatório · 1 PDF do instrumento contratual"
        },
        {
          key: "edital_tr",
          label: "Termo de Referência (TR) / Aviso",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".pdf",
          schema: "termo_referencia@1",
          hint: "Máx. 1 PDF · complementa unidades de medida e prazos de recebimento"
        },
        {
          key: "aditivo",
          label: "Termo(s) Aditivo(s) / Apostilamento(s)",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf",
          schema: "aditivo@1",
          hint: "Somente se já houver alterações vigentes no contrato"
        },
        {
          key: "complementar",
          label: "Recibo TCE (CW) / Extrato DOP",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf",
          schema: "extrato_diario_oficial@1",
          hint: "Sem slot de Termo de Homologação nesta modalidade"
        }
      ],
      blockedNote: "Bloqueados: DFD, ETP, cotações perdedoras, parecer jurídico, habilitação e .zip/.docx."
    },
    ARP_SRP: {
      id: "ARP_SRP",
      icon: "📑",
      shortTitle: "Ata de Registro (SRP)",
      badge: "ARP Própria",
      desc: "Ata de Registro de Preços própria do município (A01)",
      modalidade: "SRP",
      modalidadeLabel: "Upload Direto · ARP / SRP",
      slots: [
        {
          key: "ata",
          label: "Ata de Registro de Preços (ARP) Assinada",
          level: "OBRIGATORIO",
          multiple: true,
          accept: ".pdf",
          schema: "arp@1",
          hint: "Único documento obrigatório · pode anexar 1 ou várias ARPs do mesmo pregão SRP"
        },
        {
          key: "edital_tr",
          label: "Edital Retificado / Termo de Referência (TR)",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".pdf",
          schema: "termo_referencia@1",
          hint: "Máx. 1 PDF · regras de adesão (carona) e especificações dos itens"
        },
        {
          key: "homologacao",
          label: "Termo de Homologação",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".pdf",
          schema: "termo_homologacao@1",
          hint: "Máx. 1 PDF · extrai contatos do fornecedor e cadastro de reserva"
        },
        {
          key: "aditivo",
          label: "Termo de Prorrogação / Aditivo da ARP",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf",
          schema: "aditivo@1",
          hint: "Opcional · renovação de vigência/saldo da Ata (Lei 14.133 Art. 84)"
        }
      ],
      blockedNote: "Bloqueados: DFD, ETP, cotações, atas de disputa, habilitação, parecer e .zip/.docx."
    },
    ART95: {
      id: "ART95",
      icon: "⚡",
      shortTitle: "Art. 95 (Empenho / AC)",
      badge: "Modo Enxuto",
      desc: "Nota de Empenho, Autorização de Compra, OS ou Carta-Contrato",
      modalidade: "ART95",
      modalidadeLabel: "Upload Direto · Art. 95",
      slots: [
        {
          key: "art95",
          label: "Nota de Empenho (NE) / Autorização de Compra / OS / Carta-Contrato",
          level: "OBRIGATORIO",
          multiple: false,
          accept: ".pdf",
          schema: "empenho@1",
          hint: "Único documento obrigatório · NE sintética gera 1 item consolidado automaticamente"
        },
        {
          key: "edital_tr",
          label: "Proposta Vencedora ou Termo de Referência (TR)",
          level: "OPCIONAL",
          multiple: false,
          accept: ".pdf",
          schema: "termo_referencia@1",
          hint: "Opcional · anexe somente se a NE for sintética e você quiser detalhar os itens"
        }
      ],
      blockedNote: "Fluxo enxuto Art. 95 (A02) · bloqueados DFD, cotações perdedoras, parecer e .zip/.docx."
    },
    OBRA: {
      id: "OBRA",
      icon: "🏗️",
      shortTitle: "Obras e Engenharia",
      badge: "Onda 1 + Onda 2",
      desc: "Contrato de obra em PDF + Planilha Orçamentária .xlsx (SINAPI-PI)",
      modalidade: "OBRA",
      modalidadeLabel: "Upload Direto · Obra Pública",
      slots: [
        {
          key: "contrato",
          label: "Contrato de Obra Assinado",
          level: "OBRIGATORIO",
          multiple: false,
          accept: ".pdf",
          schema: "contrato@1",
          hint: "Único documento obrigatório na Onda 1 · PDF do contrato assinado"
        },
        {
          key: "planilha_obra",
          label: "Planilha Orçamentária (.xlsx — SINAPI-PI / Caixa / OrçaFascio)",
          level: "RECOMENDADO",
          multiple: false,
          accept: ".xlsx",
          schema: "obra_xlsx@1",
          hint: "Parser determinístico (Onda 2 · TRUNC_CAIXA / BDI) — sem custo de OCR/LLM"
        },
        {
          key: "aditivo",
          label: "Aditivo(s) / Planilha Readequada / ART",
          level: "OPCIONAL",
          multiple: true,
          accept: ".pdf,.xlsx",
          schema: "aditivo@1",
          hint: "Opcional · termos aditivos de obra ou planilha readequada"
        }
      ],
      blockedNote: "Bloqueados: projetos CAD/DWG, .zip/.rar, DFD/ETP pré-obra e documentos de habilitação."
    }
  };

  function validateUploadFile(file, slot) {
    const name = (file.name || "").trim();
    const lower = name.toLowerCase();
    const ext = lower.includes(".") ? "." + lower.split(".").pop() : "";
    const allowedExts = slot.accept.split(",").map((s) => s.trim().toLowerCase());

    if (!allowedExts.includes(ext)) {
      return `Arquivo "${name}" bloqueado: este slot aceita somente ${allowedExts.join(" / ").toUpperCase()} (formatos .zip, .rar, .docx e imagens soltas não entram no motor IA).`;
    }

    const blockedRules = [
      { re: /(^|[\s._-])dfd([\s._-]|$)/, reason: "DFD (Documento de Formalização da Demanda) é fase preparatória pré-licitação." },
      { re: /(^|[\s._-])etp([\s._-]|$)|estudo.?tecnico/, reason: "ETP avulso é fase preparatória e não entra na execução pós-contrato." },
      { re: /cotac|orcamento.?estim|planilha.?media/, reason: "Cotações / pesquisa de preços pré-licitatória não entram no M1." },
      { re: /parecer.?jurid|despacho/, reason: "Parecer jurídico / despachos internos são descartados para evitar custo e ruído de IA." },
      { re: /habilitac|balanco|contrato.?social|diligencia|atestado|cnh/, reason: "Documentos de habilitação/diligência (~95% do ruído em Pregões) não entram no M1." },
      { re: /ata.?de.?lances|ata.?pregao|ata.?sessao|ata.?propostas/, reason: "Ata de sessão/lances é fase de disputa — use o Termo de Homologação." }
    ];

    for (const rule of blockedRules) {
      if (rule.re.test(lower)) {
        return `Arquivo "${name}" bloqueado automaticamente: ${rule.reason}`;
      }
    }
    return null;
  }

  function getActiveManualProfile() {
    return UPLOAD_PROFILES[state.manualProfileId] || UPLOAD_PROFILES.PREGAO_CONTRATO;
  }

  function getAllManualSlotFiles() {
    const profile = getActiveManualProfile();
    const list = [];
    profile.slots.forEach((slot) => {
      const files = state.manualSlotFiles[slot.key] || [];
      files.forEach((f) => list.push({ ...f, slotKey: slot.key, slotLabel: slot.label, schema: slot.schema }));
    });
    return list;
  }

  function renderAddManualHTML() {
    const profile = getActiveManualProfile();
    const allFiles = getAllManualSlotFiles();
    const requiredSlot = profile.slots.find((s) => s.level === "OBRIGATORIO");
    const hasRequired = requiredSlot && (state.manualSlotFiles[requiredSlot.key] || []).length > 0;

    const levelTag = (level) => {
      if (level === "OBRIGATORIO") return `<span class="tag tag-blue">Obrigatório</span>`;
      if (level === "RECOMENDADO") return `<span class="tag tag-green">Recomendado</span>`;
      return `<span class="tag tag-neutral">Opcional</span>`;
    };

    return `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Upload Direto Guiado por Modalidade + Tipo (Zero Digitação)</div>
            <div class="card-sub">Selecione o perfil do processo para exibir <strong>somente os documentos úteis ao pós-contrato</strong> — elimina 85%–95% de ruído, reduz custo de IA e já envia <code>tipo_esperado</code> ao Motor Python.</div>
          </div>
          <span class="tag ${allFiles.length > 0 ? "tag-blue" : "tag-neutral"}">${allFiles.length} arquivo(s)</span>
        </div>

        <div class="card-body">
          <div style="font-size:12px; font-weight:700; color:var(--text-2); text-transform:uppercase; letter-spacing:0.04em; margin-bottom:8px;">
            1. Escolha o perfil (Modalidade + Tipo de Instrumento)
          </div>

          <div class="profile-grid">
            ${Object.values(UPLOAD_PROFILES)
              .map(
                (p) => `
                  <button type="button" class="profile-card ${p.id === profile.id ? "active" : ""}" data-select-profile="${p.id}">
                    <div class="profile-card-top">
                      <span class="profile-card-icon">${p.icon}</span>
                      <span class="tag ${p.id === profile.id ? "tag-blue" : "tag-neutral"}" style="font-size:10.5px;">${esc(p.badge)}</span>
                    </div>
                    <div class="profile-card-title">${esc(p.shortTitle)}</div>
                    <div class="profile-card-sub">${esc(p.desc)}</div>
                  </button>
                `
              )
              .join("")}
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
            <div style="font-size:12px; font-weight:700; color:var(--text-2); text-transform:uppercase; letter-spacing:0.04em;">
              2. Anexe apenas os documentos permitidos para ${esc(profile.shortTitle)}
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-ghost btn-xs" id="btn-demo-profile-full">+ Simular pacote completo</button>
              ${profile.id === "PREGAO_CONTRATO" || profile.id === "DISPENSA_CONTRATO" ? `<button type="button" class="btn btn-ghost btn-xs" id="btn-demo-profile-only-ct">+ Só Contrato (testa alerta TR)</button>` : ""}
              <button type="button" class="btn btn-ghost btn-xs" id="btn-demo-profile-blocked">🧪 Testar bloqueio (DFD / .zip)</button>
            </div>
          </div>

          <div class="slot-list">
            ${profile.slots
              .map((slot) => {
                const files = state.manualSlotFiles[slot.key] || [];
                const canAddMore = slot.multiple || files.length === 0;
                return `
                  <div class="slot-row ${slot.level === "OBRIGATORIO" ? "required-slot" : ""} ${files.length > 0 ? "has-files" : ""}" data-slot-drop="${slot.key}">
                    <div class="slot-head">
                      <div class="slot-title-wrap">
                        <div class="slot-title-line">
                          <span class="slot-title">${esc(slot.label)}</span>
                          ${levelTag(slot.level)}
                          <span class="tag tag-neutral" style="font-size:10.5px;">${esc(slot.accept.toUpperCase())}</span>
                          <span style="font-size:11px; color:var(--muted);"><code>${esc(slot.schema)}</code></span>
                        </div>
                        <div class="slot-hint">${esc(slot.hint)}</div>
                      </div>
                      <div style="display:flex; align-items:center; gap:8px;">
                        <input type="file" id="inp-slot-${slot.key}" ${slot.multiple ? "multiple" : ""} accept="${slot.accept}" class="hidden" />
                        <button type="button" class="btn ${slot.level === "OBRIGATORIO" && files.length === 0 ? "btn-primary" : "btn-ghost"} btn-sm" data-pick-slot="${slot.key}">
                          ${files.length === 0 ? "📎 Selecionar" : canAddMore ? "+ Adicionar outro" : "↻ Substituir"}
                        </button>
                      </div>
                    </div>

                    ${
                      files.length > 0
                        ? `
                          <div class="slot-files">
                            ${files
                              .map(
                                (f, idx) => `
                                  <div class="file-row">
                                    <div class="file-info">
                                      <div class="file-name">📄 ${esc(f.name)}</div>
                                      <div class="file-meta">tipo_esperado: <code>${esc(slot.key)}</code> (${esc(slot.schema)}) · ${formatBytes(f.size)}</div>
                                    </div>
                                    <button type="button" class="btn btn-ghost btn-icon" data-rm-slot="${slot.key}" data-rm-idx="${idx}">×</button>
                                  </div>
                                `
                              )
                              .join("")}
                          </div>
                        `
                        : ""
                    }
                  </div>
                `;
              })
              .join("")}
          </div>

          ${
            state.manualBlockedAlert
              ? `
                <div class="blocked-banner">
                  <div><strong>🚫 Arquivo bloqueado na entrada:</strong> ${esc(state.manualBlockedAlert)}</div>
                  <button type="button" class="btn btn-ghost btn-xs" id="btn-dismiss-blocked">Ok</button>
                </div>
              `
              : ""
          }

          <div class="guardrail-strip">
            <span><strong>🛡 Trava anti-ruído:</strong> ${esc(profile.blockedNote)}</span>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-go-portarias-from-upload">📜 Portarias &amp; DOM-PI têm aba própria →</button>
          </div>

          <div style="margin-top:18px; padding-top:16px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <span style="font-size:12.5px; color:var(--muted);">
              ${
                !hasRequired
                  ? `Anexe o documento obrigatório (<strong>${esc(requiredSlot.label)}</strong>) para liberar o envio à fila.`
                  : `Pronto para enfileirar (${allFiles.length} arquivo(s) tipados) · E6 valida automaticamente caso algum arquivo tenha sido colocado no slot errado.`
              }
            </span>
            <button type="button" class="btn btn-primary" id="btn-enqueue-manual" ${!hasRequired ? "disabled" : ""}>
              ➕ Adicionar à Fila de Importação →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function addFilesToSlot(slot, fileList, root) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    state.manualBlockedAlert = null;
    if (!state.manualSlotFiles[slot.key]) state.manualSlotFiles[slot.key] = [];

    const valid = [];
    for (const file of incoming) {
      const err = validateUploadFile(file, slot);
      if (err) {
        state.manualBlockedAlert = err;
        toast("Arquivo bloqueado pela política de documentos.");
      } else {
        valid.push({
          id: "man-" + slot.key + "-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
          name: file.name,
          size: file.size,
          mimeType: file.type || (file.name.toLowerCase().endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf"),
          objectUrl: file instanceof File ? URL.createObjectURL(file) : null
        });
      }
    }

    if (valid.length > 0) {
      if (slot.multiple) state.manualSlotFiles[slot.key].push(...valid);
      else state.manualSlotFiles[slot.key] = [valid[0]];
    }
    renderAdd(root);
  }

  function bindAddManual(root) {
    const profile = getActiveManualProfile();

    root.querySelectorAll("[data-select-profile]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextId = btn.getAttribute("data-select-profile");
        if (nextId === state.manualProfileId) return;
        state.manualProfileId = nextId;
        state.manualSlotFiles = {};
        state.manualBlockedAlert = null;
        renderAdd(root);
      });
    });

    profile.slots.forEach((slot) => {
      const input = document.getElementById(`inp-slot-${slot.key}`);
      const pickBtn = root.querySelector(`[data-pick-slot="${slot.key}"]`);
      const dropZone = root.querySelector(`[data-slot-drop="${slot.key}"]`);

      if (pickBtn && input) {
        pickBtn.addEventListener("click", () => input.click());
        input.addEventListener("change", (e) => {
          addFilesToSlot(slot, e.target.files, root);
          input.value = "";
        });
      }

      if (dropZone) {
        dropZone.addEventListener("dragover", (e) => {
          e.preventDefault();
          dropZone.classList.add("drag-over");
        });
        dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
        dropZone.addEventListener("drop", (e) => {
          e.preventDefault();
          dropZone.classList.remove("drag-over");
          addFilesToSlot(slot, e.dataTransfer?.files, root);
        });
      }
    });

    root.querySelectorAll("[data-rm-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-rm-slot");
        const idx = Number(btn.getAttribute("data-rm-idx"));
        if (state.manualSlotFiles[key]) state.manualSlotFiles[key].splice(idx, 1);
        renderAdd(root);
      });
    });

    const btnDismiss = document.getElementById("btn-dismiss-blocked");
    if (btnDismiss) {
      btnDismiss.addEventListener("click", () => {
        state.manualBlockedAlert = null;
        renderAdd(root);
      });
    }

    const btnGoPortarias = document.getElementById("btn-go-portarias-from-upload");
    if (btnGoPortarias) btnGoPortarias.addEventListener("click", openPortarias);

    document.getElementById("btn-demo-profile-full").addEventListener("click", () => {
      state.manualBlockedAlert = null;
      if (profile.id === "PREGAO_CONTRATO") {
        state.manualSlotFiles = {
          contrato: [
            { id: "m-ct1", name: "CONTRATO_140_2026_LIMPA_BEM.pdf", size: 420000, mimeType: "application/pdf", objectUrl: null },
            { id: "m-ct2", name: "CONTRATO_141_2026_APOIO_SUL.pdf", size: 395000, mimeType: "application/pdf", objectUrl: null }
          ],
          edital_tr: [{ id: "m-tr1", name: "EDITAL_RETIFICADO_PE042_2026_TR.pdf", size: 980000, mimeType: "application/pdf", objectUrl: null }],
          homologacao: [{ id: "m-hm1", name: "TERMO_DE_HOMOLOGACAO_PE042_2026.pdf", size: 185000, mimeType: "application/pdf", objectUrl: null }]
        };
      } else if (profile.id === "DISPENSA_CONTRATO") {
        state.manualSlotFiles = {
          contrato: [{ id: "m-c1", name: "CONTRATO_140_2026_DISPENSA_LIMPEZA.pdf", size: 410000, mimeType: "application/pdf", objectUrl: null }],
          edital_tr: [{ id: "m-tr1", name: "TERMO_DE_REFERENCIA_DISPENSA_044_2026.pdf", size: 680000, mimeType: "application/pdf", objectUrl: null }]
        };
      } else if (profile.id === "ARP_SRP") {
        state.manualSlotFiles = {
          ata: [{ id: "m-arp1", name: "ATA_RP_018_2026_MATERIAL_EXPEDIENTE.pdf", size: 510000, mimeType: "application/pdf", objectUrl: null }],
          edital_tr: [{ id: "m-tr1", name: "EDITAL_PE025_2026_SRP_TR.pdf", size: 840000, mimeType: "application/pdf", objectUrl: null }],
          homologacao: [{ id: "m-hm1", name: "TERMO_DE_HOMOLOGACAO_PE025_2026.pdf", size: 190000, mimeType: "application/pdf", objectUrl: null }]
        };
      } else if (profile.id === "ART95") {
        state.manualSlotFiles = {
          art95: [{ id: "m-ne1", name: "NE_488_2026_COMPRA_DIRETA_ART95.pdf", size: 145000, mimeType: "application/pdf", objectUrl: null }]
        };
      } else if (profile.id === "OBRA") {
        state.manualSlotFiles = {
          contrato: [{ id: "m-ob1", name: "CONTRATO_OBRA_022_2026_PAVIMENTACAO.pdf", size: 640000, mimeType: "application/pdf", objectUrl: null }],
          planilha_obra: [{ id: "m-xl1", name: "PLANILHA_SINAPI_PI_PAVIMENTACAO_BDI.xlsx", size: 215000, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", objectUrl: null }]
        };
      }
      renderAdd(root);
    });

    const btnOnlyCt = document.getElementById("btn-demo-profile-only-ct");
    if (btnOnlyCt) {
      btnOnlyCt.addEventListener("click", () => {
        state.manualBlockedAlert = null;
        state.manualSlotFiles = {
          contrato: [{ id: "m-c1", name: "CONTRATO_140_2026_LIMPEZA.pdf", size: 410000, mimeType: "application/pdf", objectUrl: null }]
        };
        renderAdd(root);
      });
    }

    document.getElementById("btn-demo-profile-blocked").addEventListener("click", () => {
      const sampleBad =
        profile.id === "OBRA"
          ? { name: "PROJETOS_CAD_E_HABILITACAO.zip", size: 4200000 }
          : { name: "01_DFD_E_COTACOES_PERDEDORAS.pdf", size: 890000 };
      const firstSlot = profile.slots[0];
      state.manualBlockedAlert = validateUploadFile(sampleBad, firstSlot);
      toast("Bloqueio demonstrado: arquivo pré-licitatório / formato não permitido.");
      renderAdd(root);
    });

    document.getElementById("btn-enqueue-manual").addEventListener("click", () => {
      const allFiles = getAllManualSlotFiles();
      const hasTR = (state.manualSlotFiles.edital_tr || []).length > 0;
      const uid = "proc-manual-" + Date.now().toString().slice(-4);
      const docs = allFiles.map((f) => ({
        docId: f.id,
        nome: f.name,
        fonte: "UPLOAD_DIRETO",
        fonteLabel: "Upload Direto",
        tipo: `${f.slotLabel} (${f.schema})`,
        paginas: f.slotKey === "art95" ? 2 : f.slotKey === "planilha_obra" ? 1 : 10,
        confianca: f.slotKey === "planilha_obra" ? "100% determinístico" : f.slotKey === "art95" ? "98%" : "96%",
        resumo:
          f.slotKey === "art95"
            ? `Instrumento Substitutivo (Art. 95) extraído via schema empenho@1. NE sintética sem tabela de itens → gerado 1 item consolidado automaticamente.`
            : f.slotKey === "planilha_obra"
            ? `Planilha de Obra (.xlsx) validada via POST /v1/planilhas-obra (openpyxl + Decimal · TRUNC_CAIXA) sem custo de OCR/LLM.`
            : `Documento tipado na entrada (${f.slotKey} → ${f.schema}) extraído via pypdfium2 + OCR seletivo.`,
        campos: [
          { campo: "Perfil", valor: `${profile.shortTitle} (${profile.badge})` },
          { campo: "Arquivo", valor: `${f.name} (${formatBytes(f.size)})` }
        ],
        objectUrl: f.objectUrl,
        mimeType: f.mimeType
      }));

      let newProc;
      if (profile.id === "ART95") {
        newProc = {
          processoId: uid,
          originMode: "UPLOAD_DIRETO",
          modalidade: "DISPENSA",
          modalidadeLabel: "Upload Direto · Art. 95",
          ano: "2026",
          numero: "NE 488/2026",
          certame: "Nota de Empenho nº 488/2026 (Upload Direto · Art. 95)",
          pa: "148/2026",
          objeto: "Aquisição direta com entrega imediata de materiais elétricos para manutenção de prédios públicos (NE sintética)",
          pncpControle: null,
          tceLw: null,
          valorEstimado: 18500.00,
          valorHomologado: 17850.00,
          convenio: "Recursos Próprios · Infraestrutura",
          fontesRecurso: ["500 — Recursos Próprios", "Dotação 15.451.0008.2033"],
          queueState: "PROCESSANDO",
          targetStateAfterDone: "PRONTO_LIMPO",
          progress: 28,
          progressLabel: "Extraindo Nota de Empenho (schema empenho@1)...",
          versao: 1,
          custoIaBrl: "0,08",
          triagemResumo: "2 págs nativas (empenho@1) · 0 págs OCR",
          capasPortais: null,
          missingDoc: null,
          arquivos: docs,
          instrumentos: [
            {
              id: "inst-" + uid,
              numero: "NE 488/2026",
              tipo: "ART95",
              regime: "Instrumento Substitutivo · Art. 95, I e II",
              art95: {
                subtipo: "Nota de Empenho",
                baseLegal: "Art. 95, I (Dispensa ≤ R$ 65.492,11) + Inc. II (Entrega Imediata ≤ 30d)",
                modoEntrega: "UNICA_IMEDIATA",
                prazoEntregaDias: 15,
                exigeOfExtra: false,
                recebimentoSimplificado: true,
                empenhoNumero: "488/2026",
                neSintetica: true
              },
              tceCw: "Publicação M5 (Art. 94)",
              fornecedor: "ELETRO PIAUI MATERIAIS ELETRICOS LTDA",
              cnpj: "29.418.770/0001-63",
              email: "vendas@eletropiaui.com.br",
              vigencia: "Entrega imediata (até 15 dias)",
              valorGlobal: 17850.00,
              fiscalSugerido: "Carlos Eduardo Mendes (Eng. Fiscal)",
              portariaId: "port-058",
              temSaldoLegado: false,
              status: "PENDENTE",
              divergencias: [],
              itens: [
                {
                  num: 1,
                  desc: "Fornecimento consolidado conforme Nota de Empenho nº 488/2026 (materiais elétricos — entrega única)",
                  und: "UN",
                  marca: "-",
                  qtd: 1,
                  unit: 17850.00,
                  saldoLegado: 0,
                  nota: "NE sintética (sem tabela de itens no PDF)"
                }
              ],
              evidencias: []
            }
          ]
        };
      } else if (profile.id === "ARP_SRP") {
        newProc = {
          processoId: uid,
          originMode: "UPLOAD_DIRETO",
          modalidade: "PREGAO",
          modalidadeLabel: "Upload Direto · ARP / SRP",
          ano: "2026",
          numero: "ARP 018/2026",
          certame: "Ata de Registro de Preços nº 018/2026 (PE 025/2026 · SRP)",
          pa: "112/2026",
          objeto: "Registro de preços para eventual aquisição de material de expediente e suprimentos de informática",
          pncpControle: null,
          tceLw: null,
          valorEstimado: 142000.00,
          valorHomologado: 118500.00,
          convenio: "Recursos Próprios · Educação & Administração",
          fontesRecurso: ["500 — Recursos Próprios", "540 — FUNDEB"],
          queueState: "PROCESSANDO",
          targetStateAfterDone: "PRONTO_LIMPO",
          progress: 26,
          progressLabel: "Extraindo ARP (schema arp@1) + Homologação...",
          versao: 1,
          custoIaBrl: "0,19",
          triagemResumo: "12 págs nativas (arp@1 + homologacao@1) · 0 págs OCR",
          capasPortais: null,
          missingDoc: null,
          arquivos: docs,
          instrumentos: [
            {
              id: "inst-" + uid,
              numero: "ARP 018/2026",
              tipo: "ARP",
              regime: "Ata de Registro de Preços (Art. 82–86 · Permite Carona)",
              tceCw: "Pendente M5",
              fornecedor: "PAPELARIA CENTRAL DO PIAUI LTDA",
              cnpj: "14.229.881/0001-42",
              email: "licitacoes@papelariacentralpi.com.br",
              vigencia: "10/12/2026 a 10/12/2027 (prorrogável +12m)",
              valorGlobal: 118500.00,
              fiscalSugerido: "Gleyce Carolyne Moraes Lima",
              portariaId: "port-019",
              temSaldoLegado: false,
              status: "PENDENTE",
              divergencias: [],
              itens: [
                { num: 1, desc: "Papel sulfite A4 75g/m² caixa c/ 10 resmas", und: "CX", marca: "Report", qtd: 250, unit: 294.00, saldoLegado: 0, nota: "" },
                { num: 2, desc: "Toner laser compatível alto rendimento", und: "UN", marca: "Chinamate", qtd: 180, unit: 250.00, saldoLegado: 0, nota: "" }
              ],
              evidencias: []
            }
          ]
        };
      } else if (profile.id === "OBRA") {
        newProc = {
          processoId: uid,
          originMode: "UPLOAD_DIRETO",
          modalidade: "CONCORRENCIA",
          modalidadeLabel: "Upload Direto · Obra Pública",
          ano: "2026",
          numero: "Obra 022/2026",
          certame: "Contrato de Obra nº 022/2026 — Pavimentação em Paralelepípedo",
          pa: "131/2026",
          objeto: "Execução de pavimentação em paralelepípedo com drenagem superficial em vias urbanas (SINAPI-PI + BDI 24,80%)",
          pncpControle: null,
          tceLw: null,
          valorEstimado: 485000.00,
          valorHomologado: 462800.00,
          convenio: "Convênio Caixa / Transferegov · Obra Pública",
          fontesRecurso: ["700 — Convênios União", "500 — Contrapartida Municipal"],
          queueState: "PROCESSANDO",
          targetStateAfterDone: "PRONTO_LIMPO",
          progress: 30,
          progressLabel: "Validando Contrato (PDF) + Planilha SINAPI-PI (.xlsx TRUNC_CAIXA)...",
          versao: 1,
          custoIaBrl: "0,14",
          triagemResumo: "Contrato PDF (contrato@1) + Planilha .xlsx determinística (Onda 2)",
          capasPortais: null,
          missingDoc: null,
          arquivos: docs,
          instrumentos: [
            {
              id: "inst-" + uid,
              numero: "Contrato Obra 022/2026",
              tipo: "CONTRATO",
              regime: "Obra Pública · Empreitada por Preço Unitário (M4)",
              tceCw: "Pendente M5 / ObrasWeb",
              fornecedor: "CONSTRUTORA SERTAO ENGENHARIA LTDA",
              cnpj: "31.908.412/0001-19",
              email: "engenharia@sertaoeng.com.br",
              vigencia: "15/12/2026 a 15/06/2027 (180 dias)",
              valorGlobal: 462800.00,
              fiscalSugerido: "Carlos Eduardo Mendes (Eng. Fiscal)",
              portariaId: "port-058",
              temSaldoLegado: false,
              status: "PENDENTE",
              divergencias: [],
              itens: [
                { num: 1, desc: "1.1 — Serviços Preliminares e Mobilização de Canteiro (SINAPI-PI)", und: "VB", marca: "BDI 24,8%", qtd: 1, unit: 28800.00, saldoLegado: 0, nota: "TRUNC_CAIXA validado" },
                { num: 2, desc: "2.1 — Pavimentação em Paralelepípedo sobre colchão de areia", und: "M²", marca: "BDI 24,8%", qtd: 2800, unit: 155.00, saldoLegado: 0, nota: "TRUNC_CAIXA validado" }
              ],
              evidencias: []
            }
          ]
        };
      } else {
        newProc = {
          processoId: uid,
          originMode: "UPLOAD_DIRETO",
          modalidade: profile.modalidade,
          modalidadeLabel: profile.modalidadeLabel,
          ano: "2026",
          numero: "140/2026",
          certame:
            profile.id === "PREGAO_CONTRATO"
              ? "Pregão 042/2026 — Contrato 140/2026 (Upload Direto)"
              : "Dispensa 044/2026 — Contrato 140/2026 (Upload Direto)",
          pa: "140/2026",
          objeto: "Serviços contínuos de limpeza, conservação e apoio operacional em prédios públicos municipais",
          pncpControle: null,
          tceLw: null,
          valorEstimado: 96000.00,
          valorHomologado: 88800.00,
          convenio: "Recursos Próprios",
          fontesRecurso: ["500 — Recursos Próprios"],
          queueState: "PROCESSANDO",
          targetStateAfterDone: hasTR ? "PRONTO_LIMPO" : "FALTA_ARQUIVO",
          progress: 22,
          progressLabel: `Validando PDFs tipados (${profile.shortTitle})...`,
          versao: 1,
          custoIaBrl: "0,24",
          triagemResumo: "14 págs nativas (pypdfium2) · 2 págs OCR",
          capasPortais: null,
          missingDoc: hasTR
            ? null
            : {
                key: "edital_tr",
                titulo: "Termo de Referência não encontrado no pacote",
                motivo: "Anexe o Termo de Referência para preencher automaticamente unidades e prazos de recebimento, ou confirme para seguir.",
                demoFile: "TERMO_DE_REFERENCIA_140_2026.pdf"
              },
          arquivos: docs,
          instrumentos: [
            {
              id: "inst-" + uid,
              numero: "Contrato 140/2026",
              tipo: "CONTRATO",
              regime: "Serviço Contínuo",
              tceCw: "Pendente M5",
              fornecedor: "LIMPA BEM SERVICOS TERCEIRIZADOS LTDA",
              cnpj: "22.345.678/0001-91",
              email: "contratos@limpabem.com.br",
              vigencia: "01/12/2026 a 01/12/2027",
              valorGlobal: 88800.00,
              fiscalSugerido: "Genilza Macedo dos Santos",
              portariaId: "port-019",
              temSaldoLegado: false,
              status: "PENDENTE",
              divergencias: [],
              itens: [
                { num: 1, desc: "Posto de auxiliar de serviços gerais 44h semanais", und: hasTR ? "MÊS" : "?", marca: "-", qtd: 12, unit: 4800.00, saldoLegado: 0, nota: hasTR ? "" : "⚠ Unidade ausente (falta TR)" },
                { num: 2, desc: "Insumos e materiais de limpeza mensal", und: hasTR ? "MÊS" : "?", marca: "-", qtd: 12, unit: 2600.00, saldoLegado: 0, nota: "" }
              ],
              evidencias: []
            }
          ]
        };
      }

      state.queue.unshift(newProc);
      state.manualSlotFiles = {};
      state.manualBlockedAlert = null;
      state.queueFilter = "TODOS";
      toast(`Processo (${profile.shortTitle}) enviado para a Fila de Importação!`);
      openQueue();
    });
  }

  // ==================== VIEW 3: TELA ÚNICA DE REVISÃO & ATIVAÇÃO ====================

  function renderReview(root) {
    const proc = getActiveProcess();
    const inst = getActiveInstrument(proc);
    if (!proc || !inst) return openQueue();

    const math = calcInstrumentMath(inst);
    const openDivs = countOpenCriticalDivergences(inst);
    const hasPortaria = Boolean(inst.portariaId);
    const isActivated = inst.status === "ATIVADO";
    const nextTarget = findNextPendingTarget(inst.id);

    // Hard Block SOMENTE para erro matemático ou exceção crítica (Portaria vira aviso leve — não trava!)
    let blocker = null;
    if (openDivs > 0) blocker = { targetId: "sec-divergencias", label: `⚠️ Resolver ${openDivs} exceção(ões)` };
    else if (!math.ok) blocker = { targetId: "sec-itens", label: `⚠️ Corrigir diferença (${brl(math.diff)})` };

    if (inst.evidencias.length > 0 && (!state.activeBboxId || !inst.evidencias.find((e) => e.id === state.activeBboxId))) {
      state.activeBboxId = inst.evidencias[0].id;
    }

    const totalCertameContracts = proc.instrumentos.reduce((s, i) => s + Number(i.valorGlobal || 0), 0);
    const certameCloses = Math.abs(totalCertameContracts - Number(proc.valorHomologado || 0)) < 0.02;

    const isArt95 = inst.tipo === "ART95";
    const ctaLabel = isActivated
      ? "✓ Já ativado no M2"
      : nextTarget
      ? `✓ Ativar e abrir próximo →`
      : isArt95
      ? `✓ Ativar Art. 95 no M2`
      : `✓ Ativar contrato no M2`;

    root.innerHTML = `
      <!-- Sticky Action Header -->
      <div class="review-topbar">
        <div class="review-topbar-left">
          <button class="btn btn-ghost btn-sm" id="btn-rev-back">← Fila</button>
          <div style="min-width:0;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong style="font-size:15px;">${esc(proc.certame)}</strong>
              <span class="tag ${proc.originMode === "PORTAIS" ? "tag-blue" : "tag-purple"}">${proc.originMode === "PORTAIS" ? "PNCP + TCE-PI" : "Upload Direto"}</span>
              ${isArt95 ? `<span class="tag tag-teal">Art. 95 · ${esc(inst.art95?.subtipo || "Substitutivo")}</span>` : ""}
              <span class="tag tag-neutral">IA v${proc.versao}</span>
              ${isActivated ? `<span class="tag tag-green">✓ Ativado no M2</span>` : ""}
            </div>
            <div style="font-size:12px; color:var(--muted); margin-top:2px;">
              PA ${esc(proc.pa)} · ${esc(inst.numero)} · ${esc(inst.fornecedor)}
            </div>
          </div>
        </div>

        <div class="review-topbar-actions">
          <button class="btn btn-ghost btn-sm" id="btn-open-drawer">📄 Arquivos & Capas (${proc.arquivos.length})</button>
          <button class="btn btn-ghost btn-sm" id="btn-attach-inline">📎 Anexar PDF</button>
          ${
            isActivated
              ? nextTarget
                ? `<button class="btn btn-primary btn-sm" id="btn-jump-next-only">Abrir próximo pendente →</button>`
                : ""
              : blocker
              ? `<button class="btn btn-warning btn-sm" data-scroll-to="${blocker.targetId}">${blocker.label}</button>`
              : `<button class="btn btn-success btn-sm" data-activate-now="1">${ctaLabel}</button>`
          }
        </div>
      </div>

      <!-- Multi-Contract Switcher (1:N Pregão) -->
      ${
        proc.instrumentos.length > 1
          ? `
            <div class="contract-pills">
              <div class="pills-group">
                ${proc.instrumentos
                  .map((item) => {
                    const od = countOpenDivergences(item);
                    const badge =
                      item.status === "ATIVADO"
                        ? `<span class="tag tag-green">✓ Ativado</span>`
                        : od > 0
                        ? `<span class="tag tag-red">${od} pend.</span>`
                        : `<span class="tag tag-green">Pronto</span>`;
                    return `
                      <button class="c-pill ${item.id === inst.id ? "active" : ""}" data-switch-inst="${item.id}">
                        <span>${esc(item.numero)}</span>
                        ${badge}
                      </button>
                    `;
                  })
                  .join("")}
              </div>
              <span class="tag ${certameCloses ? "tag-green" : "tag-amber"}">
                ${certameCloses ? "✓" : "⚠"} Fechamento do Certame: Σ ${proc.instrumentos.length} contratos = ${brl(totalCertameContracts)}
              </span>
            </div>
          `
          : ""
      }

      <!-- Inline Missing Document Banner (when applicable) -->
      ${
        state.incrementalLoading
          ? `
            <div class="notice notice-blue">
              <div class="notice-body">
                <span>⏳</span>
                <div><strong>Processando documento complementar...</strong> Extraindo dados incrementalmente no Motor Python sem perder suas revisões.</div>
              </div>
            </div>
          `
          : proc.missingDoc
          ? `
            <div class="notice notice-amber">
              <div class="notice-body">
                <span>⚠️</span>
                <div>
                  <strong>${esc(proc.missingDoc.titulo)}</strong><br/>
                  <span>${esc(proc.missingDoc.motivo)}</span>
                </div>
              </div>
              <div class="notice-actions">
                <button class="btn btn-ghost btn-xs" id="btn-sim-missing">+ Simular anexo (${esc(proc.missingDoc.demoFile)})</button>
                <button class="btn btn-warning btn-xs" id="btn-upload-missing">📎 Anexar agora</button>
                <button class="btn btn-ghost btn-xs" id="btn-dismiss-missing">Seguir sem anexar</button>
              </div>
            </div>
          `
          : ""
      }

      <!-- Compact Summary Strip (Capa Consolidada) -->
      <div class="summary-strip">
        <div>
          <div class="s-metric-label">Fornecedor & CNPJ</div>
          <div class="s-metric-val">${esc(inst.fornecedor)}</div>
          <div class="s-metric-sub">${esc(inst.cnpj)} · ${esc(inst.email)}</div>
        </div>
        <div>
          <div class="s-metric-label">${isArt95 ? "Prazo & Enquadramento (Art. 95)" : "Vigência & Regime"}</div>
          <div class="s-metric-val">${esc(inst.vigencia)}</div>
          <div class="s-metric-sub">${esc(inst.regime)}</div>
        </div>
        <div>
          <div class="s-metric-label">Chaves & Dotação</div>
          <div class="s-metric-val">${esc(inst.tceCw)}</div>
          <div class="s-metric-sub">${esc(proc.convenio)}</div>
        </div>
        <div>
          <div class="s-metric-label">${inst.valorInicial ? "Valor Vigente Atual" : "Valor Global"}</div>
          <div class="s-metric-val" style="font-size:15px;">${brl(inst.valorGlobal)}</div>
          <div class="s-metric-sub">${inst.valorInicial ? `Inicial: ${brl(inst.valorInicial)}` : proc.fontesRecurso.join(" · ")}</div>
        </div>
        <div>
          <div class="s-metric-label">Validação Matemática</div>
          <div class="s-metric-val" style="color:${math.ok ? "var(--green)" : "var(--red)"};">
            ${math.ok ? "✓ Fechado (R$ 0,00)" : `✗ Dif. ${brl(math.diff)}`}
          </div>
          <div class="s-metric-sub">Soma: ${brl(math.sum)}</div>
        </div>
      </div>

      <!-- BLOCO CONDICIONAL: INSTRUMENTO SUBSTITUTIVO ART. 95 (MODO ENXUTO NO M2) -->
      ${
        isArt95 && inst.art95
          ? `
            <div class="art95-box">
              <div class="art95-box-head">
                <div>
                  <div style="font-weight:700; font-size:14px; color:#115e59;">
                    ⚡ Instrumento Substitutivo de Contrato — ${esc(inst.art95.subtipo)} (Modo Enxuto no M2)
                  </div>
                  <div style="font-size:12px; color:#0f766e; margin-top:2px;">
                    ${esc(inst.art95.baseLegal)} · Mesmo motor de entrega, recebimento (Art. 140) e Caixa Documental da Contabilidade — sem burocracia de contrato formal.
                  </div>
                </div>
                <span class="tag tag-teal">${inst.art95.neSintetica ? "NE sintética (1 item consolidado)" : "Entrega imediata · sem contrato formal"}</span>
              </div>
              <div class="art95-toggles">
                <label class="art95-toggle">
                  <input type="checkbox" id="chk-art95-no-of" ${!inst.art95.exigeOfExtra ? "checked" : ""} ${isActivated ? "disabled" : ""} />
                  Própria ${esc(inst.art95.subtipo)} já vale como pedido (não exigir OF extra no M2)
                </label>
                <label class="art95-toggle">
                  <input type="checkbox" id="chk-art95-fast-receipt" ${inst.art95.recebimentoSimplificado ? "checked" : ""} ${isActivated ? "disabled" : ""} />
                  Recebimento direto em 1 clique no M2 (TRP + TRD consolidados)
                </label>
              </div>
            </div>
          `
          : ""
      }

      <!-- BLOCO CONDICIONAL: HISTÓRICO DE TERMOS (ADITIVOS & APOSTILAMENTOS — RECOLHIDO POR PADRÃO!) -->
      ${
        inst.termosResumo
          ? `
            <details class="termos-box">
              <summary class="termos-summary">
                <div>
                  <div style="font-weight:700; font-size:14px;">
                    📜 Histórico Consolidado na Posição Atual (${inst.termosResumo.itens.length} registro(s) · clique para expandir)
                  </div>
                  <div style="font-size:12px; color:var(--muted); margin-top:2px;">
                    ${
                      inst.termosResumo.apostilamentosAdminOcultos > 0
                        ? `${inst.termosResumo.apostilamentosAdminOcultos} apostilamentos de dotação/cadastrais auto-registrados sem exigir revisão manual.`
                        : "Ordenado por data de assinatura · grade de itens abaixo já reflete o valor vigente hoje."
                    }
                  </div>
                </div>
                <div class="termos-gauges">
                  <span class="gauge-pill">Acréscimos Art. 125: <strong>${inst.termosResumo.acrescimoPct.toFixed(2).replace(".", ",")}% / ${inst.termosResumo.limitePct}%</strong></span>
                  <span class="gauge-pill">Supressões: <strong>${inst.termosResumo.supressaoPct.toFixed(2).replace(".", ",")}% / 25%</strong></span>
                </div>
              </summary>
              <div class="termos-list">
                ${inst.termosResumo.itens
                  .map(
                    (t) => `
                      <div class="termo-row ${t.adminOnly ? "is-admin" : ""}">
                        <div>
                          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span class="tag ${t.tipo === "ADITIVO" ? "tag-blue" : "tag-neutral"}">${esc(t.tipo)}</span>
                            <strong>${esc(t.numero)}</strong>
                            <span style="font-size:12px; color:var(--muted);">${esc(t.data)}</span>
                          </div>
                          <div style="margin-top:4px;">${esc(t.resumo)}</div>
                        </div>
                        <span class="tag tag-neutral">${esc(t.impactoTeto)}</span>
                      </div>
                    `
                  )
                  .join("")}
              </div>
            </details>
          `
          : ""
      }

      <!-- MEMÓRIA DO MUNICÍPIO (Regras repetidas auto-resolvidas sem clique!) -->
      ${
        inst.autoResolvidosMunicipio && inst.autoResolvidosMunicipio.length > 0
          ? `
            <div class="notice notice-blue">
              <div class="notice-body">
                <span>🧠</span>
                <div>
                  <strong>${inst.autoResolvidosMunicipio.length} pendência(s) repetida(s) da minuta resolvida(s) automaticamente pelo padrão do município:</strong>
                  <div style="font-size:12px; margin-top:3px;">${inst.autoResolvidosMunicipio.map((x) => `• ${esc(x)}`).join("<br/>")}</div>
                </div>
              </div>
            </div>
          `
          : ""
      }

      <!-- SEÇÃO 1: PENDÊNCIAS & DIVERGÊNCIAS (Gestão por Exceção) -->
      <div id="sec-divergencias" style="margin-bottom:18px;">
        ${
          inst.divergencias.length === 0
            ? `
              <div class="notice notice-green" style="margin-bottom:0;">
                <div class="notice-body">
                  <span>✓</span>
                  <div><strong>Sem divergências:</strong> todos os campos críticos convergem entre PNCP, TCE-PI e PDF assinado. Você pode apenas conferir os itens/portaria e ativar.</div>
                </div>
              </div>
            `
            : `
              <div class="card">
                <div class="card-head">
                  <div>
                    <div class="card-title">
                      1. Pendências para Decisão Humana
                      <span class="tag ${openDivs > 0 ? "tag-red" : "tag-green"}">${openDivs > 0 ? `${openDivs} pendente(s)` : "✓ Tudo decidido"}</span>
                    </div>
                    <div class="card-sub">Mostrando apenas exceções (divergências de portais ou alertas internos). Clique no card para destacar o trecho exato no PDF.</div>
                  </div>
                </div>
                <div class="card-body">
                  <div class="split">
                    <div>
                      ${inst.divergencias
                        .map((div) => {
                          const resolved = Boolean(div.escolhido);
                          const catTag =
                            div.categoria === "PORTAL"
                              ? `<span class="tag tag-purple">Divergência de Portal</span>`
                              : `<span class="tag tag-amber">Conformidade Interna</span>`;
                          return `
                            <div class="div-card ${resolved ? "fixed" : "open"}" data-focus-bbox="${esc(div.bboxId)}">
                              <div class="div-top">
                                <div class="div-title">${esc(div.campo)}</div>
                                <div style="display:flex; gap:6px; align-items:center;">
                                  ${catTag}
                                  <span class="tag ${resolved ? "tag-green" : "tag-red"}">${resolved ? "✓ Decidido" : "Pendente"}</span>
                                </div>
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
                              ${
                                div.categoria === "PORTAL"
                                  ? `
                                    <label class="m5-check">
                                      <input type="checkbox" data-m5-alert="${esc(div.id)}" ${div.alertaM5 ? "checked" : ""} />
                                      Gerar alerta de retificação no M5 para o portal desatualizado
                                    </label>
                                  `
                                  : ""
                              }
                            </div>
                          `;
                        })
                        .join("")}
                    </div>

                    <div class="sticky-doc">
                      <div class="doc-sheet">
                        <div class="doc-sheet-head">
                          <strong>Evidência no PDF (bbox)</strong>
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
                </div>
              </div>
            `
        }
      </div>

      <!-- SEÇÃO 2: ITENS, VALORES & SALDO LEGADO -->
      <div class="card" id="sec-itens">
        <div class="card-head">
          <div>
            <div class="card-title">
              ${inst.divergencias.length > 0 ? "2." : "1."} Itens, Valores e Saldo
              <span class="tag tag-neutral">${inst.itens.length} item(ns)</span>
            </div>
            <div class="card-sub">Edite inline se precisar corrigir algo. A soma fecha automaticamente contra o Valor Global.</div>
          </div>
          <label style="display:flex; align-items:center; gap:7px; font-size:12.5px; font-weight:500; color:var(--text-2); cursor:pointer;">
            <input type="checkbox" id="chk-saldo-legado" ${inst.temSaldoLegado ? "checked" : ""} />
            Contrato em andamento (informar Saldo Legado)
          </label>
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
                ${inst.temSaldoLegado ? `<th class="num">Já Executado (Legado)</th>` : ""}
                <th>Observação</th>
              </tr>
            </thead>
            <tbody>
              ${inst.itens
                .map((it, idx) => {
                  const rowTotal = Number(it.qtd || 0) * Number(it.unit || 0);
                  return `
                    <tr>
                      <td><strong>#${it.num}</strong></td>
                      <td style="min-width:210px;">${esc(it.desc)}</td>
                      <td><input class="cell-input" style="width:62px;" value="${esc(it.und)}" data-it-field="und" data-it-idx="${idx}" ${isActivated ? "disabled" : ""} /></td>
                      <td><input class="cell-input" style="width:92px;" value="${esc(it.marca)}" data-it-field="marca" data-it-idx="${idx}" ${isActivated ? "disabled" : ""} /></td>
                      <td class="num"><input class="cell-input num" style="width:72px;" type="number" min="0" value="${it.qtd}" data-it-field="qtd" data-it-idx="${idx}" ${isActivated ? "disabled" : ""} /></td>
                      <td class="num"><input class="cell-input num" style="width:92px;" type="number" step="0.01" min="0" value="${it.unit}" data-it-field="unit" data-it-idx="${idx}" ${isActivated ? "disabled" : ""} /></td>
                      <td class="num"><strong>${brl(rowTotal)}</strong></td>
                      ${
                        inst.temSaldoLegado
                          ? `<td class="num"><input class="cell-input num" style="width:80px;" type="number" min="0" value="${it.saldoLegado}" data-it-field="saldoLegado" data-it-idx="${idx}" ${isActivated ? "disabled" : ""} /></td>`
                          : ""
                      }
                      <td style="font-size:12px; color:${it.nota.includes("⚠") ? "var(--amber)" : "var(--muted)"};">${esc(it.nota || "—")}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="math-bar ${math.ok ? "ok" : "err"}">
          <div>
            <strong>${math.ok ? "✓ Conferência Matemática OK" : "✗ Hard Block Matemático"}:</strong>
            Soma dos Itens <strong>${brl(math.sum)}</strong> × Valor Global <strong>${brl(math.globalVal)}</strong>
          </div>
          <div><strong>Diferença: ${brl(math.diff)}</strong></div>
        </div>
      </div>

      <!-- SEÇÃO 3: FISCAL & PORTARIA (Reaproveitável do Core 02) -->
      <div class="card" id="sec-fiscal">
        <div class="card-head">
          <div>
            <div class="card-title">
              ${inst.divergencias.length > 0 ? "3." : "2."} Fiscal & Portaria de Designação (Art. 7º)
              ${!hasPortaria ? `<span class="tag tag-amber">Opcional agora · não bloqueia ativação</span>` : `<span class="tag tag-green">✓ Portaria vinculada</span>`}
            </div>
            <div class="card-sub">Selecione uma Portaria já cadastrada no Core (ou ative agora e vincule a portaria depois no painel de pendências).</div>
          </div>
          ${
            proc.instrumentos.length > 1 && !isActivated
              ? `
                <label style="display:flex; align-items:center; gap:7px; font-size:12.5px; color:var(--text-2); cursor:pointer;">
                  <input type="checkbox" id="chk-apply-all-portaria" ${state.applyPortariaToAllInCertame ? "checked" : ""} />
                  Aplicar aos demais contratos deste certame
                </label>
              `
              : ""
          }
        </div>

        <div class="card-body">
          <div class="fiscal-grid">
            <div class="field" style="margin-bottom:0;">
              <label>Fiscal Designado (sugerido pela IA)</label>
              <input class="input" id="inp-fiscal" value="${esc(inst.fiscalSugerido)}" ${isActivated ? "disabled" : ""} />
            </div>

            <div class="field" style="margin-bottom:0;">
              <label>Portaria Vigente Cadastrada (Core 02)</label>
              <select class="input" id="sel-portaria" ${isActivated ? "disabled" : ""}>
                <option value="">Sem portaria vinculada (pode vincular depois)</option>
                ${state.portarias
                  .filter((pt) => pt.status !== "ENCERRADA" || pt.id === inst.portariaId)
                  .map(
                    (pt) => `
                      <option value="${esc(pt.id)}" ${inst.portariaId === pt.id ? "selected" : ""}>
                        ${esc(pt.numero)} · ${esc(pt.fiscal)} [${pt.status === "VENCENDO" ? `⚠ vence ${pt.dataFim}` : pt.escopoLabel}]
                      </option>
                    `
                  )
                  .join("")}
              </select>
            </div>

            <button class="btn btn-ghost" id="btn-new-portaria" ${isActivated ? "disabled" : ""}>+ Nova Portaria</button>
          </div>

          ${
            inst.fiscalHistorico
              ? `
                <details class="timeline-mini">
                  <summary>
                    🕒 Foco no HOJE · Na capa original constava <strong>${esc(inst.fiscalHistorico.capaAntiga)}</strong> — ver linha do tempo completa (Auditoria TCE-PI)
                  </summary>
                  <div class="timeline-mini-list">
                    ${inst.fiscalHistorico.linhaTempo
                      .map(
                        (row) => `
                          <div class="timeline-mini-item">
                            <div>
                              <strong>${esc(row.fiscal)}</strong> · <span style="color:var(--muted);">${esc(row.portaria)}</span>
                            </div>
                            <div style="display:flex; gap:8px; align-items:center;">
                              <span style="color:var(--muted);">${esc(row.periodo)}</span>
                              <span class="tag ${row.status === "VIGENTE" ? "tag-green" : "tag-neutral"}">${row.status === "VIGENTE" ? "Vigente hoje" : "Histórico"}</span>
                            </div>
                          </div>
                        `
                      )
                      .join("")}
                  </div>
                </details>
              `
              : ""
          }
        </div>
      </div>

      <!-- Bottom Action Bar -->
      <div style="margin-top:22px; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <button class="btn btn-ghost" id="btn-bottom-back">← Voltar para a Fila</button>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          ${
            !isActivated && nextTarget
              ? `<span style="font-size:12.5px; color:var(--muted);">Próximo da fila: <strong>${esc(nextTarget.inst.numero)}</strong></span>`
              : ""
          }
          ${
            isActivated
              ? nextTarget
                ? `<button class="btn btn-primary" id="btn-bottom-next">Abrir próximo pendente →</button>`
                : `<button class="btn btn-primary" id="btn-bottom-queue">Concluir e voltar à Fila</button>`
              : blocker
              ? `<button class="btn btn-warning" data-scroll-to="${blocker.targetId}">${blocker.label}</button>`
              : `<button class="btn btn-success" data-activate-now="1">${ctaLabel}</button>`
          }
        </div>
      </div>

      <input type="file" id="inp-inline-upload" multiple accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
    `;

    bindReviewEvents(root, proc, inst, nextTarget);
  }

  function bindReviewEvents(root, proc, inst, nextTarget) {
    document.getElementById("btn-rev-back").addEventListener("click", openQueue);
    document.getElementById("btn-bottom-back").addEventListener("click", openQueue);

    document.getElementById("btn-open-drawer").addEventListener("click", () => {
      state.drawerOpen = true;
      state.drawerTab = "ARQUIVOS";
      if (!state.drawerSelectedDocId && proc.arquivos.length > 0) {
        state.drawerSelectedDocId = proc.arquivos[0].docId;
      }
      renderDrawer();
    });

    const hiddenUpload = document.getElementById("inp-inline-upload");
    const triggerUpload = () => hiddenUpload.click();
    document.getElementById("btn-attach-inline").addEventListener("click", triggerUpload);

    const btnUploadMissing = document.getElementById("btn-upload-missing");
    if (btnUploadMissing) btnUploadMissing.addEventListener("click", triggerUpload);

    hiddenUpload.addEventListener("change", () => {
      if (!hiddenUpload.files || hiddenUpload.files.length === 0) return;
      const files = Array.from(hiddenUpload.files);
      hiddenUpload.value = "";
      runIncrementalAttachment(proc, files.map((f) => ({
        name: f.name,
        size: f.size,
        mimeType: f.type || "application/pdf",
        objectUrl: URL.createObjectURL(f)
      })));
    });

    const btnSimMissing = document.getElementById("btn-sim-missing");
    if (btnSimMissing && proc.missingDoc) {
      btnSimMissing.addEventListener("click", () => {
        runIncrementalAttachment(proc, [{
          name: proc.missingDoc.demoFile,
          size: 380000,
          mimeType: "application/pdf",
          objectUrl: null
        }]);
      });
    }

    const btnDismissMissing = document.getElementById("btn-dismiss-missing");
    if (btnDismissMissing) {
      btnDismissMissing.addEventListener("click", () => {
        proc.missingDoc = null;
        recomputeProcessState(proc);
        toast("Aviso dispensado. Seguindo com os documentos atuais.");
        renderAll();
      });
    }

    // Troca de contrato em Pregão 1:N
    root.querySelectorAll("[data-switch-inst]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeInstrumentId = btn.getAttribute("data-switch-inst");
        state.activeBboxId = null;
        renderAll();
      });
    });

    // Decisão de divergências
    root.querySelectorAll("[data-choice]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const divId = el.getAttribute("data-div-id");
        const choice = el.getAttribute("data-choice");
        const bbox = el.getAttribute("data-bbox");
        const target = inst.divergencias.find((d) => d.id === divId);
        if (target) {
          target.escolhido = choice;
          state.activeBboxId = bbox;
          recomputeProcessState(proc);
          toast("Decisão registrada em staging.");
          renderAll();
        }
      });
    });

    root.querySelectorAll("[data-m5-alert]").forEach((cb) => {
      cb.addEventListener("change", (e) => {
        e.stopPropagation();
        const target = inst.divergencias.find((d) => d.id === cb.getAttribute("data-m5-alert"));
        if (target) target.alertaM5 = cb.checked;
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

    // Itens & Saldo Legado
    document.getElementById("chk-saldo-legado").addEventListener("change", (e) => {
      inst.temSaldoLegado = e.target.checked;
      renderAll();
    });

    const chkArt95NoOf = document.getElementById("chk-art95-no-of");
    if (chkArt95NoOf && inst.art95) {
      chkArt95NoOf.addEventListener("change", (e) => {
        inst.art95.exigeOfExtra = !e.target.checked;
        toast(inst.art95.exigeOfExtra ? "Modo parcelado: exigirá OFs parciais contra o saldo da NE no M2." : "Modo enxuto: própria NE/AC já vale como pedido único no M2.");
      });
    }

    const chkArt95Fast = document.getElementById("chk-art95-fast-receipt");
    if (chkArt95Fast && inst.art95) {
      chkArt95Fast.addEventListener("change", (e) => {
        inst.art95.recebimentoSimplificado = e.target.checked;
      });
    }

    root.querySelectorAll("[data-it-field]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const idx = Number(inp.getAttribute("data-it-idx"));
        const field = inp.getAttribute("data-it-field");
        const isNum = field === "qtd" || field === "unit" || field === "saldoLegado";
        inst.itens[idx][field] = isNum ? Number(inp.value) || 0 : inp.value;
        renderAll();
      });
    });

    // Fiscal & Portaria
    document.getElementById("inp-fiscal").addEventListener("input", (e) => {
      inst.fiscalSugerido = e.target.value;
    });

    document.getElementById("sel-portaria").addEventListener("change", (e) => {
      inst.portariaId = e.target.value;
      const found = state.portarias.find((pt) => pt.id === e.target.value);
      if (found) inst.fiscalSugerido = found.fiscal;
      if (state.applyPortariaToAllInCertame) {
        proc.instrumentos.forEach((other) => {
          if (other.status !== "ATIVADO") {
            other.portariaId = inst.portariaId;
            if (found) other.fiscalSugerido = found.fiscal;
          }
        });
      }
      renderAll();
    });

    const applyAllCb = document.getElementById("chk-apply-all-portaria");
    if (applyAllCb) {
      applyAllCb.addEventListener("change", (e) => {
        state.applyPortariaToAllInCertame = e.target.checked;
      });
    }

    document.getElementById("btn-new-portaria").addEventListener("click", () => openNewPortariaModal(proc, inst));

    // Scroll para bloqueio
    root.querySelectorAll("[data-scroll-to]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const el = document.getElementById(btn.getAttribute("data-scroll-to"));
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    // Ativar e abrir próximo (sem tela morta de Done!)
    root.querySelectorAll("[data-activate-now]").forEach((btn) => {
      btn.addEventListener("click", () => {
        inst.status = "ATIVADO";
        recomputeProcessState(proc);
        toast(`✓ ${inst.numero} ativado no M2!`);

        const next = findNextPendingTarget(inst.id);
        if (next) {
          openReview(next.proc.processoId, next.inst.id);
        } else {
          toast("🎉 Todos os contratos prontos da fila foram ativados no M2!");
          openQueue();
        }
      });
    });

    const jumpNext = document.getElementById("btn-jump-next-only");
    if (jumpNext && nextTarget) jumpNext.addEventListener("click", () => openReview(nextTarget.proc.processoId, nextTarget.inst.id));
    const botNext = document.getElementById("btn-bottom-next");
    if (botNext && nextTarget) botNext.addEventListener("click", () => openReview(nextTarget.proc.processoId, nextTarget.inst.id));
    const botQueue = document.getElementById("btn-bottom-queue");
    if (botQueue) botQueue.addEventListener("click", openQueue);
  }

  function runIncrementalAttachment(proc, files) {
    state.incrementalLoading = true;
    renderAll();

    setTimeout(() => {
      files.forEach((f) => {
        const cls = classifyFilename(f.name);
        proc.arquivos.push({
          docId: "comp-" + Date.now() + "-" + Math.random().toString(16).slice(2, 5),
          nome: f.name,
          fonte: "UPLOAD_COMPLEMENTAR",
          fonteLabel: "Upload Complementar",
          tipo: cls.label,
          paginas: cls.key === "edital_tr" ? 24 : 4,
          confianca: "97%",
          resumo: cls.key === "edital_tr"
            ? "Termo de Referência processado incrementalmente: unidades 'UND' preenchidas automaticamente na grade de itens."
            : "Documento complementar processado e cruzado com os contratos sem reprocessar arquivos anteriores.",
          campos: [
            { campo: "Arquivo Anexado", valor: `${f.name} (${formatBytes(f.size)})` },
            { campo: "Processamento", valor: "Extração incremental (POST /v1/processos/{id}/documentos)" }
          ],
          objectUrl: f.objectUrl,
          mimeType: f.mimeType
        });

        // Se era o TR faltante, completa as unidades "?" dos itens automaticamente!
        if (cls.key === "edital_tr") {
          proc.instrumentos.forEach((inst) => {
            inst.itens.forEach((it) => {
              if (it.und === "?") it.und = "UND";
              if (it.nota && it.nota.includes("Unidade ausente")) it.nota = "✓ Unidade herdada do TR";
            });
          });
        }
      });

      proc.versao += 1;
      proc.missingDoc = null;
      state.incrementalLoading = false;
      recomputeProcessState(proc);
      toast(`✓ Extração incremental (v${proc.versao}) concluída! Dados atualizados.`);
      renderAll();
    }, 900);
  }

  // ==================== SLIDE-OVER DRAWER (ARQUIVOS, CAPAS & REPROCESSAR) ====================

  function renderDrawer() {
    const root = document.getElementById("drawer-root");
    const proc = getActiveProcess();
    if (!state.drawerOpen || !proc) {
      root.classList.add("hidden");
      root.innerHTML = "";
      return;
    }

    const selectedDoc = proc.arquivos.find((d) => d.docId === state.drawerSelectedDocId) || proc.arquivos[0];
    root.classList.remove("hidden");

    root.innerHTML = `
      <div class="drawer-panel">
        <div class="drawer-head">
          <div>
            <div style="font-weight:700; font-size:15px;">Auditoria de Arquivos & Capas</div>
            <div style="font-size:12px; color:var(--muted);">${esc(proc.certame)} · IA v${proc.versao} · Custo: R$ ${esc(proc.custoIaBrl)}</div>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-ghost btn-sm" id="btn-drawer-reprocess">↻ Reprocessar IA</button>
            <button class="btn btn-ghost btn-icon" id="btn-close-drawer">×</button>
          </div>
        </div>

        <div class="drawer-body">
          <div class="inner-tabs">
            <button class="inner-tab ${state.drawerTab === "ARQUIVOS" ? "active" : ""}" data-dtab="ARQUIVOS">📄 Arquivos Extraídos (${proc.arquivos.length})</button>
            <button class="inner-tab ${state.drawerTab === "CAPAS" ? "active" : ""}" data-dtab="CAPAS">🏛️ Capas PNCP × TCE-PI</button>
            <button class="inner-tab ${state.drawerTab === "TECNICO" ? "active" : ""}" data-dtab="TECNICO">⚙️ Pipeline Python</button>
          </div>

          ${
            state.drawerTab === "ARQUIVOS"
              ? `
                <div class="file-list" style="margin-top:0; margin-bottom:16px;">
                  ${proc.arquivos
                    .map(
                      (d) => `
                        <div class="file-row" style="cursor:pointer; ${selectedDoc && d.docId === selectedDoc.docId ? "border-color:var(--blue); background:var(--blue-soft);" : ""}" data-dpick="${esc(d.docId)}">
                          <div class="file-info">
                            <div class="file-name">📄 ${esc(d.nome)}</div>
                            <div class="file-meta">${esc(d.tipo)} · ${d.paginas} págs · Confiança ${esc(d.confianca)}</div>
                          </div>
                          <span class="tag ${d.fonte.includes("PNCP") ? "tag-blue" : d.fonte.includes("TCEPI") ? "tag-purple" : "tag-green"}">${esc(d.fonteLabel)}</span>
                        </div>
                      `
                    )
                    .join("")}
                </div>

                ${
                  selectedDoc
                    ? `
                      <div class="card">
                        <div class="card-head">
                          <div>
                            <div class="card-title">${esc(selectedDoc.nome)}</div>
                            <div class="card-sub">Origem: ${esc(selectedDoc.fonte)} · ${selectedDoc.paginas} págs</div>
                          </div>
                          <button class="btn btn-ghost btn-xs" id="btn-reprocess-one">↻ Reprocessar este arquivo</button>
                        </div>
                        <div class="card-body">
                          <div class="notice notice-blue" style="margin-bottom:12px;">
                            <div class="notice-body"><span>🤖</span><div>${esc(selectedDoc.resumo)}</div></div>
                          </div>
                          <div class="kv-list">
                            ${(selectedDoc.campos || [])
                              .map((c) => `<div class="kv-row"><span class="kv-key">${esc(c.campo)}</span><span class="kv-val">${esc(c.valor)}</span></div>`)
                              .join("")}
                          </div>
                          ${
                            selectedDoc.objectUrl
                              ? `
                                <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border);">
                                  <a href="${selectedDoc.objectUrl}" target="_blank" class="btn btn-ghost btn-xs" style="text-decoration:none;">Abrir arquivo real em nova aba ↗</a>
                                </div>
                              `
                              : ""
                          }
                        </div>
                      </div>
                    `
                    : ""
                }
              `
              : state.drawerTab === "CAPAS"
              ? proc.capasPortais
                ? `
                  <div class="grid-2">
                    <div class="card">
                      <div class="card-head"><div class="card-title">Capa PNCP</div><span class="tag tag-blue">PNCP API</span></div>
                      <div class="card-body">
                        <div class="kv-list">
                          <div class="kv-row"><span class="kv-key">Chave</span><span class="kv-val">${esc(proc.capasPortais.pncp.chave)}</span></div>
                          <div class="kv-row"><span class="kv-key">Modalidade</span><span class="kv-val">${esc(proc.capasPortais.pncp.modalidade)}</span></div>
                          <div class="kv-row"><span class="kv-key">Homologado</span><span class="kv-val"><strong>${esc(proc.capasPortais.pncp.valorHomologado)}</strong></span></div>
                          <div class="kv-row"><span class="kv-key">Publicação</span><span class="kv-val">${esc(proc.capasPortais.pncp.publicacao)}</span></div>
                        </div>
                      </div>
                    </div>
                    <div class="card">
                      <div class="card-head"><div class="card-title">Capa TCE-PI</div><span class="tag tag-purple">MURALIC + MURALCON API</span></div>
                      <div class="card-body">
                        <div class="kv-list">
                          <div class="kv-row"><span class="kv-key">Chaves</span><span class="kv-val">${esc(proc.capasPortais.tcepi.chave)}</span></div>
                          <div class="kv-row"><span class="kv-key">Modalidade</span><span class="kv-val">${esc(proc.capasPortais.tcepi.modalidade)}</span></div>
                          <div class="kv-row"><span class="kv-key">Homologado</span><span class="kv-val"><strong>${esc(proc.capasPortais.tcepi.valorHomologado)}</strong></span></div>
                          <div class="kv-row"><span class="kv-key">Publicação</span><span class="kv-val">${esc(proc.capasPortais.tcepi.publicacao)}</span></div>
                        </div>
                      </div>
                    </div>
                  </div>
                `
                : `<div class="notice notice-blue"><div class="notice-body"><span>ℹ️</span><div>Processo importado via <strong>Upload Direto</strong> (sem vínculo com PNCP/TCE-PI; regra VAL-16 pulada).</div></div></div>`
              : `
                <div class="card">
                  <div class="card-body">
                    <div class="kv-list">
                      <div class="kv-row"><span class="kv-key">Protocolo Ida</span><span class="kv-val">POST /v1/processos (Laravel Horizon → FastAPI/DBOS)</span></div>
                      <div class="kv-row"><span class="kv-key">Triagem de Páginas</span><span class="kv-val">${esc(proc.triagemResumo)}</span></div>
                      <div class="kv-row"><span class="kv-key">Protocolo Volta</span><span class="kv-val">Outbox → Amazon SQS FIFO (extracao-eventos)</span></div>
                      <div class="kv-row"><span class="kv-key">Custo Estimado</span><span class="kv-val">R$ ${esc(proc.custoIaBrl)} (v${proc.versao})</span></div>
                    </div>
                  </div>
                </div>
              `
          }
        </div>
      </div>
    `;

    document.getElementById("btn-close-drawer").addEventListener("click", () => {
      state.drawerOpen = false;
      renderDrawer();
    });

    root.querySelectorAll("[data-dtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.drawerTab = btn.getAttribute("data-dtab");
        renderDrawer();
      });
    });

    root.querySelectorAll("[data-dpick]").forEach((row) => {
      row.addEventListener("click", () => {
        state.drawerSelectedDocId = row.getAttribute("data-dpick");
        renderDrawer();
      });
    });

    document.getElementById("btn-drawer-reprocess").addEventListener("click", () => openReprocessModal(proc, null));
    const repOne = document.getElementById("btn-reprocess-one");
    if (repOne && selectedDoc) repOne.addEventListener("click", () => openReprocessModal(proc, selectedDoc.nome));
  }

  // ==================== VIEW 4: PORTARIAS TEMPORAIS, MASSA & LEITURA DE DOM-PI ====================

  function renderPortarias(root) {
    const vigentes = state.portarias.filter((pt) => pt.status !== "ENCERRADA");
    const encerradas = state.portarias.filter((pt) => pt.status === "ENCERRADA");
    const draft = state.domExtractedDraft;

    root.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-eyebrow">Core 02 + M1.08 · Gestão Temporal de Portarias</div>
          <h1 class="page-title">Portarias, Substituição em Massa & Diários Oficiais</h1>
          <p class="page-desc">Cadastre Portarias por Secretaria (herdadas automaticamente no M1), renove/substitua dezenas de contratos em 1 clique preservando o histórico, ou suba o PDF do DOM-PI/DOP para a IA aplicar sozinha.</p>
        </div>
        <button class="btn btn-ghost btn-sm" id="btn-port-back">← Voltar à Fila</button>
      </div>

      <!-- CARD 1: LEITURA IA DE PORTARIA / DIÁRIO OFICIAL (DOM-PI / DOP) -->
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">📰 Importar Portaria ou Recorte do Diário Oficial (DOM-PI / DOP)</div>
            <div class="card-sub">A IA (schema <code>portaria@1</code>) filtra o município na página multi-município, detecta revogações e aplica a troca em massa em 1 clique.</div>
          </div>
          <span class="tag tag-purple">Motor Python · portaria@1</span>
        </div>
        <div class="card-body">
          <div class="dropzone" id="dz-dom" style="padding:20px;">
            <div style="font-size:22px;">📰</div>
            <div class="dropzone-title">Arraste o PDF da Portaria ou da página do Diário Oficial (DOM-PI / DOP)</div>
            <div class="dropzone-sub">Suporta PDF real · a IA extrai nº da portaria, edição do DOM, revogação e secretarias/contratos atingidos</div>
            <input type="file" id="inp-dom" accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
          </div>

          <div style="margin-top:10px; display:flex; justify-content:flex-end;">
            <button class="btn btn-ghost btn-xs" id="btn-sim-dom">
              + Simular recorte DOM-PI Ed. 1420 (substitui Portaria 042/2026 em massa)
            </button>
          </div>

          ${
            state.domLoading
              ? `<div class="notice notice-blue" style="margin-top:14px; margin-bottom:0;"><div class="notice-body"><span>⏳</span><div><strong>Extraindo ato do Diário Oficial (filtrando por Demerval Lobão - PI)...</strong></div></div></div>`
              : draft
              ? `
                <div class="dom-preview-card">
                  <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
                    <div>
                      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        <span class="tag tag-purple">🤖 Extraído do DOM-PI</span>
                        <strong style="font-size:15px;">${esc(draft.numeroPortaria)}</strong>
                        <span class="tag tag-blue">${esc(draft.escopoLabel)}</span>
                      </div>
                      <div style="font-size:12.5px; color:var(--muted); margin-top:4px;">${esc(draft.edicaoDom)} · Arquivo: ${esc(draft.arquivo)}</div>
                    </div>
                    <button class="btn btn-success btn-sm" id="btn-apply-dom-draft">
                      ✓ Aplicar em massa (${countContractsByPortaria(draft.revogaPortariaId)} contrato(s))
                    </button>
                  </div>

                  <div style="font-size:13px; color:var(--text-2); margin-top:10px; padding:10px 12px; background:#fff; border:1px solid var(--border); border-radius:8px;">
                    "${esc(draft.resumoIA)}"
                  </div>

                  <div style="display:flex; gap:16px; flex-wrap:wrap; margin-top:10px; font-size:12.5px; color:var(--text-2);">
                    <span><strong>Novo Fiscal:</strong> ${esc(draft.novoFiscal)}</span>
                    <span><strong>Vigência:</strong> ${esc(draft.dataInicio)} a ${esc(draft.dataFim)}</span>
                    <span><strong>Revoga:</strong> ${esc(draft.revogaPortariaNumero)} (preservando histórico!)</span>
                  </div>
                </div>
              `
              : ""
          }
        </div>
      </div>

      <!-- CARD 2: PORTARIAS VIGENTES (COM SUBSTITUIÇÃO EM MASSA) -->
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Portarias Vigentes (${vigentes.length})</div>
            <div class="card-sub">Atue sobre a Portaria (e nunca em 40 contratos um por um). Contratos de cada secretaria herdam automaticamente no M1.</div>
          </div>
        </div>
        <div class="card-body">
          ${vigentes
            .map((pt) => {
              const cnt = countContractsByPortaria(pt.id);
              const isExp = pt.status === "VENCENDO";
              return `
                <div class="portaria-card ${isExp ? "is-expiring" : ""}">
                  <div style="flex:1; min-width:260px;">
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      <strong style="font-size:14.5px;">${esc(pt.numero)}</strong>
                      <span class="tag ${isExp ? "tag-amber" : "tag-green"}">${isExp ? `⚠️ Vence em ${pt.diasRestantes} dias` : "✓ Vigente"}</span>
                      <span class="tag tag-blue">${esc(pt.escopoLabel)}</span>
                      <span class="tag tag-neutral">${cnt} contrato(s) vinculado(s)</span>
                    </div>
                    <div style="font-size:13px; color:var(--text-2); margin-top:4px;">
                      Fiscal: <strong>${esc(pt.fiscal)}</strong> · Vigência: <strong>${esc(pt.vigencia)}</strong>
                    </div>
                    <div style="font-size:12px; color:var(--muted); margin-top:3px;">
                      Publicação: ${esc(pt.publicacaoDom)} · PDF: ${esc(pt.arquivo)}
                    </div>
                  </div>
                  <button class="btn ${isExp ? "btn-warning" : "btn-ghost"} btn-sm" data-replace-port="${esc(pt.id)}">
                    🔄 Substituir / Renovar em massa
                  </button>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <!-- CARD 3: HISTÓRICO DE PORTARIAS ENCERRADAS / REVOGADAS (AUDITORIA TCE-PI) -->
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Histórico de Portarias Encerradas / Revogadas (${encerradas.length})</div>
            <div class="card-sub">Preservadas na trilha WORM para auditorias do TCE-PI sobre períodos anteriores.</div>
          </div>
        </div>
        <div class="card-body">
          ${encerradas
            .map(
              (pt) => `
                <div class="portaria-card is-closed">
                  <div>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      <strong>${esc(pt.numero)}</strong>
                      <span class="tag tag-neutral">Encerrada</span>
                      <span class="tag tag-neutral">${esc(pt.escopoLabel)}</span>
                    </div>
                    <div style="font-size:13px; color:var(--text-2); margin-top:4px;">
                      Fiscal no período: <strong>${esc(pt.fiscal)}</strong> · Vigência: ${esc(pt.vigencia)}
                    </div>
                    <div style="font-size:12px; color:var(--muted); margin-top:2px;">${esc(pt.publicacaoDom)}</div>
                  </div>
                </div>
              `
            )
            .join("")}
        </div>
      </div>
    `;

    document.getElementById("btn-port-back").addEventListener("click", openQueue);

    const runDomExtract = (fileName) => {
      state.domLoading = true;
      state.domExtractedDraft = null;
      renderPortarias(root);
      setTimeout(() => {
        state.domLoading = false;
        const sample = deepClone(state.domSample);
        if (fileName) sample.arquivo = fileName;
        // Se port-042 já foi substituída, aponta para a primeira vigente
        if (!state.portarias.some((p) => p.id === sample.revogaPortariaId && p.status !== "ENCERRADA")) {
          const firstVig = state.portarias.find((p) => p.status !== "ENCERRADA");
          if (firstVig) {
            sample.revogaPortariaId = firstVig.id;
            sample.revogaPortariaNumero = firstVig.numero;
          }
        }
        state.domExtractedDraft = sample;
        toast("🤖 Portaria extraída do recorte do DOM-PI! Confira e aplique em 1 clique.");
        renderPortarias(root);
      }, 650);
    };

    bindDropzone("dz-dom", "inp-dom", (files) => {
      if (files[0]) runDomExtract(files[0].name);
    });

    document.getElementById("btn-sim-dom").addEventListener("click", () => runDomExtract(null));

    const btnApplyDom = document.getElementById("btn-apply-dom-draft");
    if (btnApplyDom && draft) {
      btnApplyDom.addEventListener("click", () => {
        const res = applyMassPortariaSubstitution({
          oldPortariaId: draft.revogaPortariaId,
          newNumero: draft.numeroPortaria,
          newFiscal: draft.novoFiscal,
          newInicio: draft.dataInicio,
          newFim: draft.dataFim,
          newDom: draft.edicaoDom,
          newArquivo: draft.arquivo,
          newEscopo: draft.escopo,
          newEscopoLabel: draft.escopoLabel,
          newSecretaria: draft.secretaria
        });
        state.domExtractedDraft = null;
        toast(`✓ ${res.created.numero} aplicada em massa em ${res.updatedCount} contrato(s)! Histórico anterior preservado.`);
        renderAll();
      });
    }

    root.querySelectorAll("[data-replace-port]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pt = state.portarias.find((x) => x.id === btn.getAttribute("data-replace-port"));
        if (pt) openMassReplacePortariaModal(pt);
      });
    });
  }

  function openMassReplacePortariaModal(oldPt) {
    const modal = document.getElementById("modal-root");
    const affected = countContractsByPortaria(oldPt.id);
    modal.classList.remove("hidden");

    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">🔄 Substituir / Renovar ${esc(oldPt.numero)} em Massa</div>
            <div class="card-sub">Atualiza <strong>${affected} contrato(s)</strong> de uma vez e preserva ${esc(oldPt.fiscal)} no histórico TCE-PI.</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-mrep">×</button>
        </div>
        <div class="card-body">
          <div class="field">
            <label>Nº da Nova Portaria</label>
            <input class="input" id="mr-num" value="Portaria nº 120/2027" />
          </div>
          <div class="field">
            <label>Novo Fiscal (ou manter o mesmo se for renovação)</label>
            <input class="input" id="mr-fiscal" value="${esc(oldPt.fiscal)}" />
          </div>
          <div class="grid-2">
            <div class="field" style="margin-bottom:0;">
              <label>Início da Vigência</label>
              <input class="input" id="mr-ini" value="01/01/2027" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label>Fim da Vigência</label>
              <input class="input" id="mr-fim" value="31/12/2027" />
            </div>
          </div>
          <div class="field" style="margin-top:14px; margin-bottom:0;">
            <label>Publicação no Diário Oficial (DOM-PI / DOP)</label>
            <input class="input" id="mr-dom" value="DOM-PI Ed. 1425 (02/01/2027)" />
          </div>
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-ghost btn-sm" id="btn-cancel-mrep">Cancelar</button>
          <button class="btn btn-success btn-sm" id="btn-confirm-mrep">✓ Aplicar em ${affected} contrato(s)</button>
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-mrep").addEventListener("click", close);
    document.getElementById("btn-cancel-mrep").addEventListener("click", close);
    document.getElementById("btn-confirm-mrep").addEventListener("click", () => {
      const res = applyMassPortariaSubstitution({
        oldPortariaId: oldPt.id,
        newNumero: document.getElementById("mr-num").value.trim() || "Portaria nº 120/2027",
        newFiscal: document.getElementById("mr-fiscal").value.trim() || oldPt.fiscal,
        newInicio: document.getElementById("mr-ini").value.trim() || "01/01/2027",
        newFim: document.getElementById("mr-fim").value.trim() || "31/12/2027",
        newDom: document.getElementById("mr-dom").value.trim() || "DOM-PI"
      });
      close();
      toast(`✓ ${res.created.numero} aplicada em massa em ${res.updatedCount} contrato(s)! Histórico anterior preservado.`);
      renderAll();
    });
  }

  // ==================== MODALS (DELTA 1-CLIQUE, NOVA PORTARIA & REPROCESSAR) ====================

  function openDeltaModal(proc) {
    const modal = document.getElementById("modal-root");
    const d = proc.deltaInfo;
    if (!d) return;
    const isDone = proc.queueState === "ATIVADO";
    modal.classList.remove("hidden");

    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">🟣 ${esc(d.tipoTermo)} → ${esc(d.contratoAlvo)}</div>
            <div class="card-sub">Detectado automaticamente nos portais para um contrato que já está ativo no M2</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-delta">×</button>
        </div>
        <div class="card-body">
          <div class="kv-list">
            <div class="kv-row"><span class="kv-key">Fornecedor</span><span class="kv-val">${esc(d.fornecedor)}</span></div>
            <div class="kv-row"><span class="kv-key">Efeito Classificado (IA)</span><span class="kv-val"><strong>${esc(d.efeito)}</strong></span></div>
            <div class="kv-row"><span class="kv-key">Vigência</span><span class="kv-val">${esc(d.vigenciaAnterior)} → <strong>${esc(d.vigenciaNova)}</strong></span></div>
            <div class="kv-row"><span class="kv-key">Valor do Ciclo</span><span class="kv-val">${brl(d.valorCicloAnterior)} → <strong>${brl(d.valorNovoCiclo)}</strong></span></div>
          </div>
          <div class="notice notice-blue" style="margin-top:14px; margin-bottom:0;">
            <div class="notice-body"><span>🤖</span><div>${esc(d.notaTce)}</div></div>
          </div>
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-ghost btn-sm" id="btn-cancel-delta">Fechar</button>
          ${
            !isDone
              ? `<button class="btn btn-success btn-sm" id="btn-confirm-delta">✓ Aplicar termo ao contrato no M2</button>`
              : `<span class="tag tag-green">✓ Já aplicado ao M2</span>`
          }
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-delta").addEventListener("click", close);
    document.getElementById("btn-cancel-delta").addEventListener("click", close);
    const btnApply = document.getElementById("btn-confirm-delta");
    if (btnApply) {
      btnApply.addEventListener("click", () => {
        proc.instrumentos.forEach((i) => (i.status = "ATIVADO"));
        recomputeProcessState(proc);
        close();
        toast(`✓ ${d.tipoTermo} aplicado ao ${d.contratoAlvo} no M2!`);
        renderAll();
      });
    }
  }

  function openNewPortariaModal(proc, inst) {
    const modal = document.getElementById("modal-root");
    modal.classList.remove("hidden");

    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">📜 Cadastrar Nova Portaria (Core 02)</div>
            <div class="card-sub">Fica salva para reaproveitar em todos os próximos contratos sem reenviar PDF.</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-modal">×</button>
        </div>
        <div class="card-body">
          <div class="field">
            <label>Nº da Portaria</label>
            <input class="input" id="np-num" placeholder="Ex: Portaria nº 099/2026" />
          </div>
          <div class="field">
            <label>Servidor / Fiscal Designado</label>
            <input class="input" id="np-fiscal" value="${esc(inst.fiscalSugerido)}" />
          </div>
          <div class="field" style="margin-bottom:0;">
            <label>Arquivo PDF da Portaria</label>
            <input class="input" type="file" id="np-file" accept=".pdf,.png,.jpg" style="padding-top:6px;" />
          </div>
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-ghost btn-sm" id="btn-cancel-np">Cancelar</button>
          <button class="btn btn-primary btn-sm" id="btn-save-np">Salvar e vincular</button>
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-modal").addEventListener("click", close);
    document.getElementById("btn-cancel-np").addEventListener("click", close);
    document.getElementById("btn-save-np").addEventListener("click", () => {
      const num = document.getElementById("np-num").value.trim() || "Portaria nº 099/2026";
      const fiscal = document.getElementById("np-fiscal").value.trim() || inst.fiscalSugerido;
      const fileInp = document.getElementById("np-file");
      const fname = fileInp.files?.[0]?.name || `${num.replace(/\W+/g, "_")}.pdf`;
      const newPt = {
        id: "port-" + Date.now(),
        numero: num,
        fiscal,
        escopo: "SECRETARIA",
        escopoLabel: "Toda a Secretaria",
        secretaria: "Geral",
        vigencia: "01/01/2027 a 31/12/2027",
        dataInicio: "01/01/2027",
        dataFim: "31/12/2027",
        status: "VIGENTE",
        diasRestantes: 365,
        publicacaoDom: "Cadastro manual",
        arquivo: fname
      };
      state.portarias.unshift(newPt);
      inst.portariaId = newPt.id;
      inst.fiscalSugerido = fiscal;
      if (state.applyPortariaToAllInCertame) {
        proc.instrumentos.forEach((other) => {
          if (other.status !== "ATIVADO") {
            other.portariaId = newPt.id;
            other.fiscalSugerido = fiscal;
          }
        });
      }
      close();
      toast(`✓ ${num} cadastrada no Core e vinculada!`);
      renderAll();
    });
  }

  function openReprocessModal(proc, targetFileName) {
    const modal = document.getElementById("modal-root");
    modal.classList.remove("hidden");

    modal.innerHTML = `
      <div class="modal-box">
        <div class="card-head">
          <div>
            <div class="card-title">↻ Reprocessar com IA (v${proc.versao + 1})</div>
            <div class="card-sub">${targetFileName ? `Alvo: ${esc(targetFileName)}` : "Alvo: Todos os arquivos do processo"}</div>
          </div>
          <button class="btn btn-ghost btn-icon" id="btn-close-rep">×</button>
        </div>
        <div class="card-body">
          <div class="field">
            <label>Estratégia no Motor Python (POST /v1/processos/{id}/reprocessar)</label>
            <select class="input" id="rep-strat">
              <option value="ocr-forte">Forçar Mistral OCR 3 (400 DPI) nas páginas de tabela</option>
              <option value="llm-fb">Reexecutar extração com LLM Fallback</option>
              <option value="rot90">Corrigir texto rotacionado 90° em colunas</option>
            </select>
          </div>
          <div class="field" style="margin-bottom:0;">
            <label>Instrução opcional</label>
            <textarea class="input" rows="2" placeholder="Ex.: reler tabela de itens da página 2"></textarea>
          </div>
        </div>
        <div class="card-head" style="border-top:1px solid var(--border); border-bottom:none; justify-content:flex-end;">
          <button class="btn btn-ghost btn-sm" id="btn-cancel-rep">Cancelar</button>
          <button class="btn btn-primary btn-sm" id="btn-confirm-rep">Enviar para fila (v${proc.versao + 1})</button>
        </div>
      </div>
    `;

    const close = () => modal.classList.add("hidden");
    document.getElementById("btn-close-rep").addEventListener("click", close);
    document.getElementById("btn-cancel-rep").addEventListener("click", close);
    document.getElementById("btn-confirm-rep").addEventListener("click", () => {
      proc.versao += 1;
      proc.targetStateAfterDone = proc.queueState === "ATIVADO" ? "PRONTO_LIMPO" : proc.queueState;
      proc.queueState = "PROCESSANDO";
      proc.progress = 20;
      proc.progressLabel = `Reprocessando v${proc.versao} em background...`;
      state.drawerOpen = false;
      close();
      toast(`↻ Reprocessamento v${proc.versao} enviado para a fila!`);
      openQueue();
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
    renderTopNav();
    const root = document.getElementById("app-root");
    if (!root) return;

    if (state.view === "queue") renderQueue(root);
    else if (state.view === "add") renderAdd(root);
    else if (state.view === "portarias") renderPortarias(root);
    else renderReview(root);

    renderDrawer();
  }

  function resetDemo() {
    state = createInitialState();
    toast("Protótipo v2 reiniciado.");
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("btn-reset-demo").addEventListener("click", resetDemo);

    const drawerRoot = document.getElementById("drawer-root");
    drawerRoot.addEventListener("click", (e) => {
      if (e.target === drawerRoot) {
        state.drawerOpen = false;
        renderDrawer();
      }
    });

    const modalRoot = document.getElementById("modal-root");
    modalRoot.addEventListener("click", (e) => {
      if (e.target === modalRoot) modalRoot.classList.add("hidden");
    });

    renderAll();
    startBackgroundWorker();
  });
})();
