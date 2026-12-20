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

    return `
      <div class="queue-row ${rowClass}">
        <div class="queue-row-check">
          ${isClean ? `<input type="checkbox" data-clean-cb="${esc(p.processoId)}" ${isChecked ? "checked" : ""} title="Selecionar para ativação rápida" />` : ""}
          <div style="min-width:0; flex:1;">
            <div class="q-title-line">
              <span class="q-title">${esc(p.certame)}</span>
              ${originTag}
              ${!p.isDelta ? `<span class="tag tag-neutral">${instTotal} contrato${instTotal > 1 ? "s" : ""}</span>` : ""}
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

  function renderAddManualHTML() {
    const count = state.manualFiles.length;
    return `
      <div class="card">
        <div class="card-head">
          <div>
            <div class="card-title">Upload Direto de PDFs (Zero Digitação)</div>
            <div class="card-sub">Use apenas quando o processo não existe no PNCP nem no TCE-PI. Anexe Contrato/ARP + Edital/TR (ou Homologação) e envie para a fila.</div>
          </div>
          <span class="tag ${count > 0 ? "tag-blue" : "tag-neutral"}">${count} arquivo(s)</span>
        </div>

        <div class="card-body">
          <div class="dropzone" id="dz-manual">
            <div style="font-size:26px;">📄</div>
            <div class="dropzone-title">Arraste os PDFs deste processo ou clique para selecionar</div>
            <div class="dropzone-sub">Suporta upload real de arquivos PDF/JPG/PNG · Extração IA rodará em background na fila</div>
            <input type="file" id="inp-manual" multiple accept=".pdf,.png,.jpg,.jpeg" class="hidden" />
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; align-items:center;">
            <span style="font-size:12px; color:var(--muted);">Atalhos rápidos para testar:</span>
            <button class="btn btn-ghost btn-xs" id="btn-demo-man-incomplete">+ Só Contrato (testa alerta de falta)</button>
            <button class="btn btn-ghost btn-xs" id="btn-demo-man-complete">+ Contrato + Termo de Referência (completo)</button>
          </div>

          ${
            count > 0
              ? `
                <div class="file-list" style="margin-top:16px;">
                  ${state.manualFiles
                    .map((f, idx) => {
                      const cls = classifyFilename(f.name);
                      return `
                        <div class="file-row">
                          <div class="file-info">
                            <div class="file-name">📄 ${esc(f.name)}</div>
                            <div class="file-meta">${esc(cls.label)} · ${formatBytes(f.size)}</div>
                          </div>
                          <button class="btn btn-ghost btn-icon" data-rm-man="${idx}">×</button>
                        </div>
                      `;
                    })
                    .join("")}
                </div>
              `
              : ""
          }

          <div style="margin-top:20px; padding-top:16px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <span style="font-size:12.5px; color:var(--muted);">
              ${count === 0 ? "Anexe pelo menos 1 arquivo para enfileirar." : "Se a IA detectar falta de TR ou Contrato, o processo ficará sinalizado na fila para complemento."}
            </span>
            <button class="btn btn-primary" id="btn-enqueue-manual" ${count === 0 ? "disabled" : ""}>
              ➕ Adicionar à Fila de Importação →
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function bindAddManual(root) {
    bindDropzone("dz-manual", "inp-manual", (files) => {
      files.forEach((file) => {
        state.manualFiles.push({
          id: "man-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
          name: file.name,
          size: file.size,
          mimeType: file.type || "application/pdf",
          objectUrl: URL.createObjectURL(file)
        });
      });
      renderAdd(root);
    });

    document.getElementById("btn-demo-man-incomplete").addEventListener("click", () => {
      state.manualFiles = [
        { id: "m-c1", name: "CONTRATO_140_2026_LIMPEZA.pdf", size: 410000, mimeType: "application/pdf", objectUrl: null }
      ];
      renderAdd(root);
    });

    document.getElementById("btn-demo-man-complete").addEventListener("click", () => {
      state.manualFiles = [
        { id: "m-c1", name: "CONTRATO_140_2026_LIMPEZA.pdf", size: 410000, mimeType: "application/pdf", objectUrl: null },
        { id: "m-tr1", name: "TERMO_DE_REFERENCIA_140_2026.pdf", size: 680000, mimeType: "application/pdf", objectUrl: null }
      ];
      renderAdd(root);
    });

    root.querySelectorAll("[data-rm-man]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.manualFiles.splice(Number(btn.getAttribute("data-rm-man")), 1);
        renderAdd(root);
      });
    });

    document.getElementById("btn-enqueue-manual").addEventListener("click", () => {
      const hasTR = state.manualFiles.some((f) => classifyFilename(f.name).key === "edital_tr");
      const uid = "proc-manual-" + Date.now().toString().slice(-4);
      const docs = state.manualFiles.map((f) => {
        const cls = classifyFilename(f.name);
        return {
          docId: f.id,
          nome: f.name,
          fonte: "UPLOAD_DIRETO",
          fonteLabel: "Upload Direto",
          tipo: cls.label,
          paginas: 10,
          confianca: "95%",
          resumo: `Documento (${cls.label}) extraído via pypdfium2 + OCR seletivo.`,
          campos: [{ campo: "Arquivo", valor: `${f.name} (${formatBytes(f.size)})` }],
          objectUrl: f.objectUrl,
          mimeType: f.mimeType
        };
      });

      const newProc = {
        processoId: uid,
        originMode: "UPLOAD_DIRETO",
        modalidade: "MANUAL",
        modalidadeLabel: "Upload Direto",
        ano: "2026",
        numero: "140/2026",
        certame: "Contrato 140/2026 (Upload Direto)",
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
        progressLabel: "Validando PDFs (ClamAV + pikepdf)...",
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

      state.queue.unshift(newProc);
      state.manualFiles = [];
      state.queueFilter = "TODOS";
      toast("Processo enviado para a Fila de Importação (extração IA em background).");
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

    const ctaLabel = isActivated
      ? "✓ Já ativado no M2"
      : nextTarget
      ? `✓ Ativar e abrir próximo →`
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
          <div class="s-metric-label">Vigência & Regime</div>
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
