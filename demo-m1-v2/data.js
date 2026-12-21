// GovOps · M1 Proposta v2.1 — Fluxo Orientado a Fila + Desburocratização + Aditivos/Apostilamentos Reais
// Baseado em dados reais coletados no PNCP e TCE-PI (Demerval Lobão, Teresina e Boa Hora - PI · M1.03, M1.05 e M1.07)
window.M1_V2_DATA = {
  tenant: {
    nome: "Prefeitura Municipal de Demerval Lobão - PI (com amostras reais PI)",
    cnpj: "06.554.885/0001-57"
  },

  // Padrões memorizados do município (evita responder a mesma coisa 50 vezes)
  padroesMunicipio: {
    prazoPagamentoConflito: "30 dias após liquidação (Cláusula 5.10 + TR)",
    dataBaseReajusteOmissa: "Data do Edital / Orçamento Estimado"
  },

  // Cadastro temporal e por escopo de Portarias (Core 02 + M1.08)
  portariasCadastradas: [
    {
      id: "port-042",
      numero: "Portaria nº 042/2026",
      fiscal: "Gleyce Carolyne Moraes Lima",
      escopo: "SECRETARIA",
      escopoLabel: "Toda a Secretaria (Educação, Esporte & Adm.)",
      secretaria: "Educação, Esporte e Administração",
      vigencia: "01/01/2026 a 31/12/2026",
      dataInicio: "01/01/2026",
      dataFim: "31/12/2026",
      status: "VENCENDO",
      diasRestantes: 12,
      publicacaoDom: "DOM-PI Ed. 1102 (05/01/2026)",
      arquivo: "Portaria_042_2026_Designacao_Fiscal.pdf"
    },
    {
      id: "port-019",
      numero: "Portaria nº 019/2026",
      fiscal: "Genilza Macedo dos Santos",
      escopo: "SECRETARIA",
      escopoLabel: "Toda a Secretaria (SEMA / Gestão)",
      secretaria: "Administração / SEMA",
      vigencia: "01/01/2026 a 31/12/2027",
      dataInicio: "01/01/2026",
      dataFim: "31/12/2027",
      status: "VIGENTE",
      diasRestantes: 377,
      publicacaoDom: "DOM-PI Ed. 1105 (08/01/2026)",
      arquivo: "Portaria_019_2026_Gestora_Contratos.pdf"
    },
    {
      id: "port-058",
      numero: "Portaria nº 058/2026",
      fiscal: "Carlos Eduardo Mendes (Eng. Fiscal)",
      escopo: "MULTI_CONTRATO",
      escopoLabel: "Multi-Contrato (Obras, Frota & Serviços)",
      secretaria: "Infraestrutura e Serviços",
      vigencia: "01/02/2026 a 31/12/2027",
      dataInicio: "01/02/2026",
      dataFim: "31/12/2027",
      status: "VIGENTE",
      diasRestantes: 377,
      publicacaoDom: "DOP Ed. 1140 (03/02/2026)",
      arquivo: "Portaria_058_2026_Fiscal_Servicos.pdf"
    },
    {
      id: "port-010-old",
      numero: "Portaria nº 010/2024",
      fiscal: "João Batista Silva (ex-servidor)",
      escopo: "SECRETARIA",
      escopoLabel: "Toda a Secretaria (SEMA / Gestão)",
      secretaria: "Administração / SEMA",
      vigencia: "01/01/2024 a 31/12/2025",
      dataInicio: "01/01/2024",
      dataFim: "31/12/2025",
      status: "ENCERRADA",
      diasRestantes: 0,
      publicacaoDom: "DOM-PI Ed. 812 (04/01/2024) · Revogada pela Portaria 019/2026",
      arquivo: "Portaria_010_2024_Historico.pdf"
    }
  ],

  // Exemplo de leitura de recorte de Diário Oficial (DOM-PI / DOP · schema portaria@1)
  domSampleExtraction: {
    arquivo: "DOM_PI_ED_1420_PORTARIA_115_2026.pdf",
    edicaoDom: "DOM-PI Ed. 1420 (18/12/2026) · 3 municípios na página (filtrado p/ Demerval Lobão)",
    numeroPortaria: "Portaria nº 115/2026",
    revogaPortariaId: "port-042",
    revogaPortariaNumero: "Portaria nº 042/2026",
    novoFiscal: "Maria Clara Alves",
    escopo: "SECRETARIA",
    escopoLabel: "Toda a Secretaria (Educação, Esporte & Adm.)",
    secretaria: "Educação, Esporte e Administração",
    dataInicio: "01/01/2027",
    dataFim: "31/12/2027",
    resumoIA: "Art. 1º Fica designada a servidora Maria Clara Alves como Fiscal dos contratos da Secretaria de Educação, Esporte e Administração para o exercício 2027, revogando-se a Portaria nº 042/2026 a partir de 01/01/2027."
  },

  // Fila de Importação (Inbox) — mix realista incluindo contratos limpos, aditivados, apostilados e delta em contrato já no M2
  initialQueue: [
    // 1. DELTA DE 1 CLIQUE: Novo Aditivo detectado nos portais para um contrato QUE JÁ ESTÁ ATIVO NO M2 (CW-027372/26 · Teresina)
    {
      processoId: "delta-cw027372",
      isDelta: true,
      originMode: "PORTAIS",
      modalidade: "ADITIVO_DELTA",
      modalidadeLabel: "Novo Termo em Contrato Ativo",
      ano: "2026",
      numero: "02/2025 FMC",
      certame: "1º Termo Aditivo → Contrato 02/2025 FMC (já ativo no M2)",
      pa: "02/2025",
      objeto: "Prorrogação de vigência por +12 meses (03/07/2026 → 03/07/2027) · Novo ciclo anual R$ 41.130,00 (0% no teto Art. 125)",
      pncpControle: null,
      tceLw: "CW-027372/26",
      valorEstimado: 39300.00,
      valorHomologado: 41130.00,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      queueState: "TERMO_DELTA",
      progress: 100,
      progressLabel: "Pronto p/ aplicar em 1 clique",
      versao: 1,
      custoIaBrl: "0,04",
      triagemResumo: "Extraído de incidentes[] (TCE-PI MURALCON API)",
      deltaInfo: {
        contratoAlvo: "Contrato 02/2025 FMC (CW-027372/26)",
        fornecedor: "LAIS G DE SOUSA (39.853.645/0001-02)",
        tipoTermo: "Termo Aditivo nº 1",
        efeito: "Prorrogação de Vigência (Art. 107 — 2º ciclo anual)",
        vigenciaAnterior: "03/07/2025 a 03/07/2026",
        vigenciaNova: "03/07/2026 a 03/07/2027",
        valorCicloAnterior: 39300.00,
        valorNovoCiclo: 41130.00,
        notaTce: "TCE-PI somou R$ 80.430,00 (ciclo 1 + ciclo 2); a IA classificou corretamente como renovação anual (0% no teto de 25%)."
      },
      arquivos: [],
      instrumentos: [
        {
          id: "inst-delta-02",
          numero: "Contrato 02/2025 FMC",
          tipo: "CONTRATO",
          regime: "Fornecimento Contínuo",
          tceCw: "CW-027372/26",
          fornecedor: "LAIS G DE SOUSA",
          cnpj: "39.853.645/0001-02",
          email: "contato@cmoka.com.br",
          vigencia: "03/07/2026 a 03/07/2027",
          valorGlobal: 41130.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Água mineral natural sem gás garrafão 20L (2º ciclo anual)", und: "UND", marca: "-", qtd: 4113, unit: 10.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },

    // 2. CASO REAL ADITIVADO (Teresina · VOX Ambiental — 5 Termos Aditivos · Acréscimo +5,49% e Supressão -3,16% no mesmo termo!)
    {
      processoId: "proc-vox106",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2025",
      numero: "106/2025",
      certame: "Contrato 106/2025 — Coleta de Resíduos (5 Aditivos · Posição Atual)",
      pa: "00051.002290/2025-65",
      objeto: "Prestação de serviços de coleta, transporte e destinação final de resíduos sólidos urbanos e de saúde (Teresina/PI)",
      pncpControle: "06554869000164-2-000095/2025",
      tceLw: "PNCP /termos (5 PDFs)",
      valorEstimado: 21447012.24,
      valorHomologado: 23337469.53,
      convenio: "Recursos Próprios · SDU",
      fontesRecurso: ["500 — Recursos Próprios"],
      queueState: "PRONTO_PENDENCIAS",
      progress: 100,
      progressLabel: "Consolidado na posição vigente (1 pendência)",
      versao: 1,
      custoIaBrl: "0,92",
      triagemResumo: "48 págs nativas (pypdfium2) · 6 págs OCR · 5 termos ordenados por dataAssinatura",
      capasPortais: {
        pncp: {
          chave: "06554869000164-2-000095/2025",
          modalidade: "Pregão Eletrônico · Serviço Contínuo",
          valorHomologado: "Capa congelada em R$ 21.447.012,24 (atualizado via /termos para R$ 23.337.469,53)",
          publicacao: "14/08/2025"
        },
        tcepi: {
          chave: "Sincronizado via PNCP /termos (5 PDFs oficiais)",
          modalidade: "Serviços Contínuos",
          valorHomologado: "R$ 23.337.469,53",
          publicacao: "18/11/2026"
        }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-vox-ta1",
          nome: "ADITIVOVOXCOMPUBLI.pdf (TA 01-2026)",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API (/termos/1)",
          tipo: "Termo Aditivo",
          paginas: 4,
          confianca: "97%",
          resumo: "Acréscimo qualitativo (+5,49% = R$ 98.142,00) + Supressão quantitativa (-3,16% = R$ 56.424,00) no mesmo termo sem compensação.",
          campos: [
            { campo: "Acréscimo / Supressão (Art. 125)", valor: "+5,49% (R$ 98.142,00) / -3,16% (R$ 56.424,00)" },
            { campo: "Alerta VAL-08 (Extenso)", valor: "R$ 98.142,00 escrito por extenso com 'e trinta e cinco centavos'" }
          ]
        },
        {
          docId: "doc-vox-ta5",
          nome: "ADITIVOVOX04merged.pdf (TA 04 · Repactuação 2026)",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API (/termos/5)",
          tipo: "Termo Aditivo (Repactuação)",
          paginas: 6,
          confianca: "96%",
          resumo: "Repactuação Art. 135 (CCT 2026). Novo valor global vigente: R$ 23.337.469,53.",
          campos: [
            { campo: "Valor Vigente Atual", valor: "R$ 23.337.469,53 (não consome teto de 25%)" }
          ]
        }
      ],
      instrumentos: [
        {
          id: "inst-vox-106",
          numero: "Contrato 106/2025",
          tipo: "CONTRATO",
          regime: "Serviço Contínuo (Aditivado)",
          tceCw: "PNCP 000095/2025",
          fornecedor: "VOX AMBIENTAL LTDA",
          cnpj: "33.099.400/0001-55",
          email: "contratos@voxambiental.com.br",
          vigencia: "14/08/2026 a 14/08/2027 (Prorrogado)",
          valorInicial: 21447012.24,
          valorGlobal: 23337469.53,
          fiscalSugerido: "Carlos Eduardo Mendes (Eng. Fiscal)",
          portariaId: "port-058",
          fiscalHistorico: {
            capaAntiga: "Roberto Carlos Nogueira (na assinatura em 08/2025 — mudou de secretaria)",
            linhaTempo: [
              { periodo: "08/2025 a 01/2026", fiscal: "Roberto Carlos Nogueira", portaria: "Portaria nº 014/2025 (encerrada)", status: "ENCERRADA" },
              { periodo: "02/2026 a atual", fiscal: "Carlos Eduardo Mendes (Eng. Fiscal)", portaria: "Portaria nº 058/2026 (vigente)", status: "VIGENTE" }
            ]
          },
          temSaldoLegado: true,
          status: "PENDENTE",
          termosResumo: {
            acrescimoPct: 5.49,
            supressaoPct: 3.16,
            limitePct: 25,
            apostilamentosAdminOcultos: 0,
            itens: [
              { ordem: 1, tipo: "ADITIVO", numero: "TA 01-2026", data: "09/03/2026", resumo: "Acréscimo qualitativo (+5,49% · R$ 98.142,00) + Supressão quantitativa (-3,16% · R$ 56.424,00) — sem compensação", impactoTeto: "+5,49% acr / 3,16% sup", adminOnly: false },
              { ordem: 2, tipo: "ADITIVO", numero: "TA 01/2026", data: "23/03/2026", resumo: "Inclusão de coleta manual (+R$ 365.224,00)", impactoTeto: "Qualitativo", adminOnly: false },
              { ordem: 3, tipo: "ADITIVO", numero: "TA 02", data: "02/06/2026", resumo: "Repactuação CCT 2025 (Art. 135)", impactoTeto: "Atualiza base (0%)", adminOnly: false },
              { ordem: 4, tipo: "ADITIVO", numero: "TA 03", data: "14/08/2026", resumo: "Prorrogação de vigência +12 meses (até 14/08/2027)", impactoTeto: "Prazo (0%)", adminOnly: false },
              { ordem: 5, tipo: "ADITIVO", numero: "TA 04", data: "18/11/2026", resumo: "Repactuação CCT 2026 → Valor Vigente Atual R$ 23.337.469,53", impactoTeto: "Atualiza base (0%)", adminOnly: false }
            ]
          },
          divergencias: [
            {
              id: "div-vox-1",
              categoria: "PORTAL",
              critica: true,
              campo: "Campo 'valorAcrescido' no PNCP (TA 04) trouxe o valor global inteiro",
              bboxId: "blk-vox-ta5",
              descricao: "No PNCP, o operador lançou R$ 23.337.469,53 em 'valorAcrescido'. O PDF mostra que este é o Valor Global Atualizado após Repactuação CCT 2026 (e não um acréscimo de +100%).",
              opcoes: [
                { fonte: "PDF_CONTRATO", label: "PDF TA 04 (Recomendado)", valor: "Valor Vigente = R$ 23.337.469,53 (Repactuação)" },
                { fonte: "PNCP_API", label: "PNCP Literal", valor: "Somar +R$ 23,33M como acréscimo" }
              ],
              escolhido: null,
              alertaM5: true
            }
          ],
          itens: [
            { num: 1, desc: "Coleta, transporte e destinação de resíduos sólidos urbanos (mensal vigente)", und: "MÊS", marca: "-", qtd: 12, unit: 1620000.00, saldoLegado: 4, nota: "Preço vigente pós-CCT 2026" },
            { num: 2, desc: "Coleta de resíduos de serviços de saúde (mensal vigente)", und: "MÊS", marca: "-", qtd: 12, unit: 245000.00, saldoLegado: 4, nota: "" },
            { num: 3, desc: "Coleta manual com caminhão basculante toco 6m³ (incluído TA 01)", und: "MÊS", marca: "-", qtd: 12, unit: 79789.1275, saldoLegado: 4, nota: "Acréscimo qualitativo TA 01" }
          ],
          evidencias: [
            { id: "blk-vox-ta5", titulo: "TA 04 (18/11/2026) · Cláusula 1ª e 3ª", texto: "Repactuação prevista na Lei 14.133/21, art. 135, com base na CCT 2026. Novo valor global anual vigente: R$ 23.337.469,53." }
          ]
        }
      ]
    },

    // 3. CASO REAL COM 10 APOSTILAMENTOS DE DOTAÇÃO + 1 ADITIVO DE PRAZO (1ª Classe · Teresina) — PRONTO LIMPO!
    {
      processoId: "proc-1aclasse",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2024",
      numero: "09/2024",
      certame: "Contrato 09/2024 — Agenciamento de Viagens (1 Aditivo + 10 Apostilamentos)",
      pa: "00042.006609/2024-75",
      objeto: "Serviços de agenciamento de viagens e passagens aéreas (10 apostilamentos de dotação auto-registrados)",
      pncpControle: "06554869000164-2-000011/2024",
      tceLw: "PNCP /termos (12 PDFs)",
      valorEstimado: 1282507.00,
      valorHomologado: 1282507.00,
      convenio: "Múltiplas Secretarias (SEMA, SEMCASPI, SEMDEC, SECOM...)",
      fontesRecurso: ["500 — Recursos Próprios", "1660400 — FNAS"],
      queueState: "PRONTO_LIMPO",
      progress: 100,
      progressLabel: "Limpo · 10 apostilamentos de dotação auto-registrados",
      versao: 1,
      custoIaBrl: "0,44",
      triagemResumo: "Termos ordenados por dataAssinatura · 10 apostilamentos sem impacto financeiro recolhidos",
      capasPortais: {
        pncp: {
          chave: "06554869000164-2-000011/2024",
          modalidade: "Pregão Eletrônico · Serviço Contínuo",
          valorHomologado: "R$ 1.282.507,00",
          publicacao: "12/11/2024"
        },
        tcepi: {
          chave: "Consolidado PNCP (12 termos ordenados cronologicamente)",
          modalidade: "Pregão",
          valorHomologado: "R$ 1.282.507,00",
          publicacao: "02/09/2026"
        }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-1a-ta1",
          nome: "1TermoAditivoContrato092024SEMA.pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API",
          tipo: "Termo Aditivo (Prazo)",
          paginas: 3,
          confianca: "99%",
          resumo: "Prorrogação de vigência por 12 meses sem alteração de valor.",
          campos: [{ campo: "Nova Vigência", valor: "11/11/2025 a 11/11/2026" }]
        },
        {
          docId: "doc-1a-ap7",
          nome: "7ApostilamentoContrato092024eExtratoDOM.pdf (+9 apostilamentos de dotação)",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API",
          tipo: "Termos de Apostilamento (Dotação)",
          paginas: 20,
          confianca: "98%",
          resumo: "10 apostilamentos de inclusão de dotação por secretaria (SECOM, SEMCASPI, SEMDEC...). Sem impacto em valor/teto — auto-registrados sem exigir clique.",
          campos: [{ campo: "Impacto Financeiro", valor: "R$ 0,00 (apenas dotações orçamentárias)" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-1aclasse",
          numero: "Contrato 09/2024",
          tipo: "CONTRATO",
          regime: "Serviço Contínuo (Prorrogado)",
          tceCw: "PNCP 000011/2024",
          fornecedor: "1A CLASSE VIAGENS E TURISMO LTDA",
          cnpj: "00.702.030/0001-40",
          email: "atendimento@1aclasseviagens.com.br",
          vigencia: "11/11/2025 a 11/11/2026 (Prorrogado)",
          valorInicial: 1282507.00,
          valorGlobal: 1282507.00,
          fiscalSugerido: "Genilza Macedo dos Santos",
          portariaId: "port-019",
          fiscalHistorico: {
            capaAntiga: "João Batista Silva (na assinatura em 11/2024 — não atua mais na prefeitura)",
            linhaTempo: [
              { periodo: "11/2024 a 12/2025", fiscal: "João Batista Silva (ex-servidor)", portaria: "Portaria nº 010/2024 (revogada)", status: "ENCERRADA" },
              { periodo: "01/2026 a atual", fiscal: "Genilza Macedo dos Santos", portaria: "Portaria nº 019/2026 (Escopo: Secretaria)", status: "VIGENTE" }
            ]
          },
          temSaldoLegado: false,
          status: "PENDENTE",
          termosResumo: {
            acrescimoPct: 0,
            supressaoPct: 0,
            limitePct: 25,
            apostilamentosAdminOcultos: 10,
            itens: [
              { ordem: 1, tipo: "APOSTILAMENTO", numero: "AP 01 a 10", data: "2025–2026", resumo: "10 apostilamentos de inclusão de dotação orçamentária (SECOM, SEMCASPI, SEMDEC...) — auto-registrados sem revisão manual", impactoTeto: "Dotação (0%)", adminOnly: true },
              { ordem: 2, tipo: "ADITIVO", numero: "TA 01", data: "11/11/2025", resumo: "Prorrogação de vigência por +12 meses (até 11/11/2026)", impactoTeto: "Prazo (0%)", adminOnly: false }
            ]
          },
          divergencias: [],
          itens: [
            { num: 1, desc: "Fornecimento de passagens aéreas nacionais e internacionais (repasse)", und: "VB", marca: "-", qtd: 1, unit: 1270000.00, saldoLegado: 0, nota: "" },
            { num: 2, desc: "Taxa de agenciamento de viagens (RAV)", und: "UND", marca: "-", qtd: 25014, unit: 0.50, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },

    // 4. PRONTO LIMPO — Contrato 116/2026 Demerval Lobão (pode ativar em massa direto na fila!)
    {
      processoId: "proc-pe036",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "036/2026",
      certame: "Pregão Eletrônico nº 036/2026 — Alimentação Eventos",
      pa: "105/2026",
      objeto: "Contratação de empresa para fornecimento de lanches, refeições e coffee break para eventos institucionais",
      pncpControle: "06554885000157-1-000036/2026",
      tceLw: "LW-011213/26",
      valorEstimado: 582000.00,
      valorHomologado: 509690.10,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      queueState: "PRONTO_LIMPO",
      progress: 100,
      progressLabel: "Convergente · pronto para ativação rápida",
      versao: 1,
      custoIaBrl: "0,42",
      triagemResumo: "34 págs nativas (pypdfium2) · 4 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-1-000036/2026", modalidade: "Pregão Eletrônico · SRP", valorHomologado: "R$ 509.690,10", publicacao: "17/12/2026" },
        tcepi: { chave: "LW-011213/26 + CW-027571/26", modalidade: "Pregão · 46 itens · Finalizada", valorHomologado: "R$ 509.690,10", publicacao: "17/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-c116",
          nome: "CONTRATO.0116.pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "98%",
          resumo: "100% convergente com PNCP e MURALCON. Fiscal e Gestora extraídos da API.",
          campos: [{ campo: "Contrato / Valor", valor: "116/2026 · R$ 509.690,10 · 15/12/2026 a 15/12/2027" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-116",
          numero: "Contrato 116/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Parcelado",
          tceCw: "CW-027571/26",
          fornecedor: "SABOR & CIA ALIMENTACAO LTDA",
          cnpj: "29.418.771/0001-12",
          email: "financeiro@saborcia.com.br",
          vigencia: "15/12/2026 a 15/12/2027",
          valorGlobal: 509690.10,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Torta de chocolate média 500g", und: "UND", marca: "própria", qtd: 50, unit: 244.20, saldoLegado: 0, nota: "" },
            { num: 2, desc: "Kit lanche eventos institucionais", und: "KIT", marca: "própria", qtd: 15000, unit: 18.50, saldoLegado: 0, nota: "" },
            { num: 3, desc: "Refeição pronta marmitex 650g", und: "UND", marca: "própria", qtd: 9074, unit: 24.00, saldoLegado: 0, nota: "" },
            { num: 4, desc: "Coffee break completo p/ capacitações", und: "SRV", marca: "própria", qtd: 10, unit: 220.41, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },

    // 5. PREGÃO 1:3 (Demerval Lobão · PE 030/2026) — Com padrão do município já pré-selecionado para evitar cliques repetidos!
    {
      processoId: "proc-pe030",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "030/2026",
      certame: "Pregão Eletrônico nº 030/2026 — Materiais Esportivos (3 Contratos)",
      pa: "096/2026",
      objeto: "Aquisição de materiais esportivos e uniformes destinados às atividades esportivas de Demerval Lobão/PI",
      pncpControle: "06554885000157-1-000030/2026",
      tceLw: "LW-009492/26",
      valorEstimado: 300400.00,
      valorHomologado: 185935.52,
      convenio: "Convênio Min. do Esporte · Inst. 982120",
      fontesRecurso: ["500 — Recursos Próprios", "700 — Convênios União"],
      queueState: "PRONTO_PENDENCIAS",
      progress: 100,
      progressLabel: "3 contratos · apenas exceções reais pendentes",
      versao: 1,
      custoIaBrl: "0,78",
      triagemResumo: "71 págs nativas (pypdfium2) · 16 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-1-000030/2026", modalidade: "Pregão Eletrônico · Menor Preço por Item", valorHomologado: "R$ 185.935,52", publicacao: "06/10/2026" },
        tcepi: { chave: "LW-009492/26 (MURALIC) + 3 CWs (MURALCON API)", modalidade: "Pregão · 18 itens · 3 vencedores", valorHomologado: "R$ 185.935,52", publicacao: "08/10/2026" }
      },
      missingDoc: {
        key: "homologacao",
        opcional: true,
        titulo: "Termo de Homologação ausente nos portais (opcional — não bloqueia)",
        motivo: "Se quiser, anexe para complementar telefones/e-mails do M3. Você já pode ativar os contratos normalmente.",
        demoFile: "TERMO_DE_HOMOLOGACAO_PE030.pdf"
      },
      arquivos: [
        {
          docId: "doc-edital-pe030",
          nome: "EDITAL RETIFICADO - PE030 MAT ESPORTIVO.pdf",
          fonte: "TCEPI_MURALIC_API",
          fonteLabel: "TCE-PI MURALIC API",
          tipo: "Edital / Termo de Referência",
          paginas: 52,
          confianca: "98%",
          resumo: "Edital Retificado priorizado. Minuta em branco ignorada.",
          campos: [{ campo: "Item 16 (Squeeze 500ml)", valor: "Material exigido no TR: ALUMÍNIO" }]
        },
        {
          docId: "doc-c086",
          nome: "CONTRATO.086.100 ETIQUETAS.pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 11,
          confianca: "94%",
          resumo: "Data-base IGP-M e conflito 5.1×5.10 resolvidos automaticamente pelo padrão do município.",
          campos: [{ campo: "Contrato / Valor", valor: "086/2026 · R$ 160.222,00" }]
        },
        {
          docId: "doc-c087",
          nome: "CONTRATO.087 -LEANDRO COMERCIO .pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "91%",
          resumo: "Alerta intra-documento: signatário da pág. 10 diverge da capa.",
          campos: [{ campo: "Contrato / Valor", valor: "087/2026 · R$ 6.231,00" }]
        },
        {
          docId: "doc-c088",
          nome: "CONTRATO.088 -UNIFARDAS .pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "95%",
          resumo: "Item 16 contratado como PLASTICA vs. ALUMÍNIO no TR.",
          campos: [{ campo: "Contrato / Valor", valor: "088/2026 · R$ 19.482,52" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-086",
          numero: "Contrato 086/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Parcelado",
          tceCw: "CW-023263/26",
          fornecedor: "100 ETIQUETAS CALCADOS E SPORTS LTDA",
          cnpj: "57.629.855/0001-01",
          email: "100etiquetaslicitacao@gmail.com",
          vigencia: "05/10/2026 a 05/10/2027",
          valorGlobal: 160222.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          autoResolvidosMunicipio: [
            "Prazo de pagamento (5.1 × 5.10): aplicado padrão do município (30 dias após liquidação)",
            "Data-base IGP-M omissa: aplicado padrão do município (Edital 31/08/2026)"
          ],
          divergencias: [
            {
              id: "div-086-1",
              categoria: "CONFORMIDADE",
              critica: true,
              campo: "Marca do Item 4 (Bola de vôlei mirim)",
              bboxId: "blk-086-item4",
              descricao: "Homologação registrou 'petrin', mas o Contrato 086 (pág. 2) trouxe 'convoy'.",
              opcoes: [
                { fonte: "HOMOLOGACAO", label: "Homologação", valor: "petrin (exigir entrega correta)" },
                { fonte: "PDF_CONTRATO", label: "Contrato PDF", valor: "convoy (manter c/ ressalva)" }
              ],
              escolhido: null,
              alertaM5: false
            }
          ],
          itens: [
            { num: 2, desc: "Bico para bomba de ar (borracha c/ ponta metal)", und: "UND", marca: "convoy", qtd: 10, unit: 14.00, saldoLegado: 0, nota: "" },
            { num: 3, desc: "Bola de futebol de campo 68–70cm PU", und: "UND", marca: "brasports", qtd: 40, unit: 140.00, saldoLegado: 0, nota: "Modelo 90° lido via OCR" },
            { num: 4, desc: "Bola de vôlei mirim 60–63cm PU", und: "UND", marca: "convoy", qtd: 20, unit: 110.00, saldoLegado: 0, nota: "⚠ Marca divergente (petrin × convoy)" },
            { num: 7, desc: "Kit bolas futsal/handebol/basquete oficial (lote)", und: "KIT", marca: "brasports", qtd: 50, unit: 617.24, saldoLegado: 0, nota: "" },
            { num: 11, desc: "Kit uniforme futebol c/ 22 unidades dry fit", und: "KIT", marca: "trb", qtd: 30, unit: 1890.00, saldoLegado: 0, nota: "" },
            { num: 13, desc: "Chuteira trava fixa cabedal couro", und: "PAR", marca: "newstillus", qtd: 653, unit: 60.00, saldoLegado: 0, nota: "" },
            { num: 15, desc: "Kimono trançado judô algodão A1/A2/A3", und: "UND", marca: "torah", qtd: 100, unit: 244.00, saldoLegado: 0, nota: "" },
            { num: 18, desc: "Troféu 80cm metalizado", und: "UND", marca: "jebs", qtd: 6, unit: 190.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-086-item4", titulo: "Contrato 086 · Pág. 2 · Item 4", texto: "Item 4 | Bola de vôlei mirim 60–63cm PU | und | marca: convoy | modelo (90°): volei | qtde: 20 | Unit: 110,00 | Total: R$ 2.200,00" }
          ]
        },
        {
          id: "inst-087",
          numero: "Contrato 087/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Parcelado",
          tceCw: "CW-023265/26",
          fornecedor: "LEANDRO COMERCIO E SERVICOS ESPORTIVOS LTDA",
          cnpj: "36.140.831/0001-06",
          email: "comprasgrupoviana@outlook.com",
          vigencia: "05/10/2026 a 05/10/2027",
          valorGlobal: 6231.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [
            {
              id: "div-087-1",
              categoria: "PORTAL",
              critica: false,
              campo: "Inversão Nº Contrato ↔ PA no TCE-PI (já corrigido pelo PDF)",
              bboxId: "blk-087-capa",
              descricao: "TCE-PI cadastrou Contrato 096 e PA 087 invertidos. IA pré-selecionou PDF + PNCP (Contrato 087/2026 · PA 096/2026).",
              opcoes: [
                { fonte: "PDF_CONTRATO", label: "PDF + PNCP (Pré-selecionado)", valor: "Contrato 087/2026 · PA 096/2026" },
                { fonte: "TCEPI_API", label: "TCE-PI (Invertido)", valor: "Contrato 096/2026 · PA 087/2026" }
              ],
              escolhido: "PDF_CONTRATO",
              alertaM5: true
            },
            {
              id: "div-087-2",
              categoria: "CONFORMIDADE",
              critica: true,
              campo: "Signatário divergente (Capa × Pág. 10)",
              bboxId: "blk-087-ass",
              descricao: "Capa traz 'Francisco Pedro Primo', mas pág. 10 colou 'Danilo Estavao Amaral' (do Contrato 086).",
              opcoes: [
                { fonte: "CAPA", label: "Capa Pág. 1 (Correto)", valor: "Francisco Pedro Primo (066.770.963-00)" },
                { fonte: "ASSINATURA", label: "Pág. 10 (Copy-paste)", valor: "Danilo Estavao Amaral" }
              ],
              escolhido: null,
              alertaM5: false
            }
          ],
          itens: [
            { num: 1, desc: "Apito em plástico resistente com cordão", und: "UND", marca: "rocket", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "" },
            { num: 6, desc: "Kit cartões arbitragem", und: "UND", marca: "pangue", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "" },
            { num: 8, desc: "Medalha personalizada Zamac 70mm", und: "UND", marca: "crespar", qtd: 853, unit: 7.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-087-capa", titulo: "Contrato 087 · Pág. 1 · Capa", texto: "CONTRATO Nº 087/2026 | PA 096/2026 | Responsável: Francisco Pedro Primo, CPF 066.770.963-00" },
            { id: "blk-087-ass", titulo: "Contrato 087 · Pág. 10 · Assinaturas", texto: "Responsável: Danilo Estavao Amaral | CPF: 066.770.963-00 (⚠ divergente da capa)" }
          ]
        },
        {
          id: "inst-088",
          numero: "Contrato 088/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Parcelado",
          tceCw: "CW-023269/26",
          fornecedor: "UNIFARDAS SPORT LTDA",
          cnpj: "08.412.479/0001-85",
          email: "unifardassport@yahoo.com.br",
          vigencia: "05/10/2026 a 05/10/2027",
          valorGlobal: 19482.52,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [
            {
              id: "div-088-1",
              categoria: "CONFORMIDADE",
              critica: true,
              campo: "Material do Item 16 (Squeeze 500ml)",
              bboxId: "blk-088-item16",
              descricao: "TR Retificado (pág. 24) exige ALUMÍNIO, mas o Contrato 088 contratou PLASTICA, 500ML.",
              opcoes: [
                { fonte: "EDITAL_TR", label: "TR Retificado", valor: "Alumínio 500ml (abrir diligência)" },
                { fonte: "PDF_CONTRATO", label: "Contrato 088", valor: "PLASTICA, 500ML (registrar ressalva)" }
              ],
              escolhido: null,
              alertaM5: false
            }
          ],
          itens: [
            { num: 16, desc: "Squeeze/garrafa 500 ml", und: "UND", marca: "própria", qtd: 853, unit: 22.84, saldoLegado: 0, nota: "⚠ TR exigia alumínio; contrato trouxe PLASTICA" }
          ],
          evidencias: [
            { id: "blk-088-item16", titulo: "Contrato 088 · Pág. 2 · Item 16", texto: "Item 16 | Squeeze/garrafa 500 ml | modelo (90°): PLASTICA, 500ML | qtde: 853 | Unit: 22,84 | Total: R$ 19.482,52" }
          ]
        }
      ]
    },

    // 6. PROCESSANDO EM BACKGROUND (Boa Hora · PE 010/2026 — entra como PRONTO LIMPO)
    {
      processoId: "proc-pe010",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "010/2026",
      certame: "Pregão Eletrônico nº 010/2026 — Informática",
      pa: "045/2026",
      objeto: "Registro de preços para fornecimento de equipamentos, periféricos e acessórios de informática",
      pncpControle: "06554885000157-1-000010/2026",
      tceLw: "LW-011263/26",
      valorEstimado: 398000.00,
      valorHomologado: 355100.42,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      queueState: "PROCESSANDO",
      targetStateAfterDone: "PRONTO_LIMPO",
      progress: 62,
      progressLabel: "Extraindo PDFs no Motor Python (DBOS)...",
      versao: 1,
      custoIaBrl: "0,36",
      triagemResumo: "22 págs nativas (pypdfium2) · 3 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-1-000010/2026", modalidade: "Pregão Eletrônico · SRP", valorHomologado: "R$ 355.100,42", publicacao: "17/12/2026" },
        tcepi: { chave: "LW-011263/26 + CW-027450/26", modalidade: "Pregão · Finalizada", valorHomologado: "R$ 355.100,42", publicacao: "17/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-ata010",
          nome: "02. ATA DE RP 01.1412-2026 - PE 010-2026.pdf",
          fonte: "TCEPI_MURALIC_API",
          fonteLabel: "TCE-PI MURALIC API",
          tipo: "Ata de Registro de Preços",
          paginas: 14,
          confianca: "97%",
          resumo: "Ata SRP e itens extraídos sem divergências.",
          campos: [{ campo: "Instrumento", valor: "ARP 01.1412/2026 · R$ 355.100,42" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-010",
          numero: "Contrato 01.1412/2026",
          tipo: "ARP",
          regime: "Ata de Registro de Preços (SRP)",
          tceCw: "CW-027450/26",
          fornecedor: "A Y R DA CRUZ NETO",
          cnpj: "40.161.071/0001-90",
          email: "licitacao@ayrinformatica.com.br",
          vigencia: "14/12/2026 a 14/12/2027",
          valorGlobal: 355100.42,
          fiscalSugerido: "Genilza Macedo dos Santos",
          portariaId: "port-019",
          fiscalHistorico: {
            capaAntiga: "João Batista Silva (na assinatura em 11/2024 — não atua mais na prefeitura)",
            linhaTempo: [
              { periodo: "11/2024 a 12/2025", fiscal: "João Batista Silva (ex-servidor)", portaria: "Portaria nº 010/2024 (revogada)", status: "ENCERRADA" },
              { periodo: "01/2026 a atual", fiscal: "Genilza Macedo dos Santos", portaria: "Portaria nº 019/2026 (Escopo: Secretaria)", status: "VIGENTE" }
            ]
          },
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Notebook 8GB RAM, SSD 512GB, Tela 15,6\"", und: "UND", marca: "Lenovo", qtd: 10, unit: 3920.00, saldoLegado: 0, nota: "" },
            { num: 2, desc: "Computador Desktop i5 16GB SSD 512GB + Monitor 24\"", und: "UND", marca: "Dell", qtd: 50, unit: 4480.00, saldoLegado: 0, nota: "" },
            { num: 3, desc: "Impressora Multifuncional Laser Monocromática", und: "UND", marca: "Brother", qtd: 35, unit: 2600.00, saldoLegado: 0, nota: "" },
            { num: 4, desc: "Nobreak 1200VA Senoidal", und: "UND", marca: "SMS", qtd: 2, unit: 450.21, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },

    // 7. INSTRUMENTO SUBSTITUTIVO — ART. 95 (Nota de Empenho c/ força de contrato · PNCP tipoContrato.id = 7)
    {
      processoId: "proc-ne412",
      originMode: "PORTAIS",
      modalidade: "DISPENSA",
      modalidadeLabel: "Dispensa · Art. 95",
      ano: "2026",
      numero: "NE 412/2026",
      certame: "Nota de Empenho nº 412/2026 — Dispensa nº 028/2026 (Art. 95)",
      pa: "084/2026",
      objeto: "Aquisição com entrega imediata de 5 computadores completos para informatização das escolas municipais (sem contrato formal — Art. 95)",
      pncpControle: "06554885000157-2-000412/2026",
      tceLw: "PNCP tipoContrato.id = 7",
      valorEstimado: 23500.00,
      valorHomologado: 22400.00,
      convenio: "Recursos Próprios · Educação",
      fontesRecurso: ["500 — Recursos Próprios", "Dotação 12.361.0004.2015"],
      queueState: "PRONTO_LIMPO",
      targetStateAfterDone: "PRONTO_LIMPO",
      progress: 100,
      progressLabel: "Pronto · Art. 95 enxuto (sem exceções)",
      versao: 1,
      custoIaBrl: "0,09",
      triagemResumo: "2 págs nativas (schema empenho@1) · 0 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-2-000412/2026 (tipoContrato.id=7)", modalidade: "Dispensa Art. 75, II · Empenho Art. 95", valorHomologado: "R$ 22.400,00", publicacao: "18/12/2026" },
        tcepi: { chave: "Remessa M5 (IN 02/2026)", modalidade: "Empenho c/ Força de Contrato", valorHomologado: "R$ 22.400,00", publicacao: "18/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-ne412",
          nome: "NE_412_2026_DISPENSA_028_INFORMATICA.pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API (tipoContrato.id=7)",
          tipo: "Instrumento Substitutivo (Art. 95)",
          paginas: 2,
          confianca: "99%",
          resumo: "Nota de Empenho nº 412/2026 extraída via schema empenho@1 (entrega imediata em até 15 dias, sem obrigações futuras).",
          campos: [
            { campo: "Nº Empenho / Base Legal", valor: "NE 412/2026 · Art. 95, I e II (Lei 14.133/2021)" },
            { campo: "Credor", valor: "A Y R DA CRUZ NETO (40.161.071/0001-90)" },
            { campo: "Dotação / Valor", valor: "12.361.0004.2015 (Fonte 500) · R$ 22.400,00" }
          ]
        }
      ],
      instrumentos: [
        {
          id: "inst-ne412",
          numero: "NE 412/2026",
          tipo: "ART95",
          regime: "Instrumento Substitutivo · Art. 95, I e II",
          art95: {
            subtipo: "Nota de Empenho",
            baseLegal: "Art. 95, I (Dispensa ≤ R$ 65.492,11) + Inc. II (Entrega Imediata ≤ 30d)",
            modoEntrega: "UNICA_IMEDIATA",
            prazoEntregaDias: 15,
            exigeOfExtra: false,
            recebimentoSimplificado: true,
            empenhoNumero: "412/2026",
            neSintetica: false
          },
          tceCw: "PNCP tipoContrato.id = 7",
          fornecedor: "A Y R DA CRUZ NETO",
          cnpj: "40.161.071/0001-90",
          email: "licitacao@ayrinformatica.com.br",
          vigencia: "Entrega imediata (até 15 dias)",
          valorGlobal: 22400.00,
          fiscalSugerido: "Edivane de Jesus Silva",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Computador Desktop i5 16GB SSD 512GB + Monitor 24\" Full HD", und: "UND", marca: "Dell", qtd: 5, unit: 4480.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    }
  ],

  // Catálogo adicional pesquisável nos Portais (PNCP + TCE-PI) para enfileiramento múltiplo em 1 clique
  portalCatalog: [
    {
      processoId: "proc-pe041",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "041/2026",
      certame: "Pregão Eletrônico nº 041/2026 — Merenda Escolar",
      pa: "118/2026",
      objeto: "Aquisição parcelada de gêneros alimentícios destinados à merenda escolar da rede municipal de ensino",
      pncpControle: "06554885000157-1-000041/2026",
      tceLw: "LW-012014/26",
      valorEstimado: 245000.00,
      valorHomologado: 214500.00,
      convenio: "PNAE · FNDE",
      fontesRecurso: ["552 — PNAE Merenda Escolar"],
      targetStateAfterDone: "PRONTO_LIMPO",
      versao: 1,
      custoIaBrl: "0,39",
      triagemResumo: "26 págs nativas (pypdfium2) · 2 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-1-000041/2026", modalidade: "Pregão Eletrônico", valorHomologado: "R$ 214.500,00", publicacao: "10/12/2026" },
        tcepi: { chave: "LW-012014/26 + CW-028102/26", modalidade: "Pregão · Finalizada", valorHomologado: "R$ 214.500,00", publicacao: "11/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-c121",
          nome: "CONTRATO_121_2026_MERENDA.pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 12,
          confianca: "98%",
          resumo: "Extração limpa e 100% convergente com PNCP e TCE-PI.",
          campos: [{ campo: "Contrato / Valor", valor: "121/2026 · R$ 214.500,00" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-121",
          numero: "Contrato 121/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Parcelado",
          tceCw: "CW-028102/26",
          fornecedor: "DISTRIBUIDORA ALIMENTOS PIAUI LTDA",
          cnpj: "18.920.331/0001-44",
          email: "vendas@alimentospi.com.br",
          vigencia: "10/12/2026 a 10/12/2027",
          valorGlobal: 214500.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Arroz branco tipo 1 pacote 5kg", und: "PCT", marca: "Tio João", qtd: 2500, unit: 28.00, saldoLegado: 0, nota: "" },
            { num: 2, desc: "Feijão carioca tipo 1 pacote 1kg", und: "KG", marca: "Kicaldo", qtd: 5000, unit: 8.90, saldoLegado: 0, nota: "" },
            { num: 3, desc: "Peito de frango congelado sem osso", und: "KG", marca: "Sadia", qtd: 5000, unit: 20.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },
    {
      processoId: "proc-pe044",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "044/2026",
      certame: "Pregão Eletrônico nº 044/2026 — Manutenção de Frota (Híbrido)",
      pa: "124/2026",
      objeto: "Manutenção preventiva e corretiva da frota municipal com fornecimento de peças e mão de obra",
      pncpControle: "06554885000157-1-000044/2026",
      tceLw: "LW-012199/26",
      valorEstimado: 220000.00,
      valorHomologado: 198400.00,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      targetStateAfterDone: "PRONTO_PENDENCIAS",
      versao: 1,
      custoIaBrl: "0,48",
      triagemResumo: "31 págs nativas (pypdfium2) · 5 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-1-000044/2026", modalidade: "Pregão Eletrônico", valorHomologado: "R$ 198.400,00", publicacao: "12/12/2026" },
        tcepi: { chave: "LW-012199/26 + CW-028311/26", modalidade: "Pregão · Finalizada", valorHomologado: "R$ 198.400,00", publicacao: "12/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-c124",
          nome: "CONTRATO_124_2026_FROTA_HIBRIDO.pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API",
          tipo: "Contrato Assinado",
          paginas: 14,
          confianca: "94%",
          resumo: "Regime híbrido detectado (R01): grupos separados de Peças e Mão de Obra.",
          campos: [{ campo: "Regime Detectado", valor: "Híbrido (Peças × Mão de Obra · R01)" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-124",
          numero: "Contrato 124/2026",
          tipo: "CONTRATO",
          regime: "Híbrido (Peças × Mão de Obra)",
          tceCw: "CW-028311/26",
          fornecedor: "AUTO MECANICA CENTRO SUL LTDA",
          cnpj: "14.552.890/0001-03",
          email: "oficina@centrosulpi.com.br",
          vigencia: "12/12/2026 a 12/12/2027",
          valorGlobal: 198400.00,
          fiscalSugerido: "Carlos Eduardo Mendes (Eng. Fiscal)",
          portariaId: "port-058",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [
            {
              id: "div-124-1",
              categoria: "PORTAL",
              critica: true,
              campo: "Vigência final divergente (PNCP × PDF)",
              bboxId: "blk-124-vig",
              descricao: "PNCP registrou término em 31/12/2026, mas o Contrato assinado prevê 12 meses até 12/12/2027.",
              opcoes: [
                { fonte: "PDF_CONTRATO", label: "Contrato PDF (Recomendado)", valor: "12/12/2027 (12 meses)" },
                { fonte: "PNCP_API", label: "PNCP", valor: "31/12/2026" }
              ],
              escolhido: null,
              alertaM5: true
            }
          ],
          itens: [
            { num: 1, desc: "[PEÇAS] Fornecimento de peças genuínas c/ desconto tabela Audatex", und: "VB", marca: "Genuína", qtd: 1, unit: 138400.00, saldoLegado: 0, nota: "Grupo de saldo: PEÇAS" },
            { num: 2, desc: "[MÃO DE OBRA] Hora técnica mecânica/elétrica veículos leves e pesados", und: "HORA", marca: "-", qtd: 500, unit: 120.00, saldoLegado: 0, nota: "Grupo de saldo: MÃO DE OBRA" }
          ],
          evidencias: [
            { id: "blk-124-vig", titulo: "Contrato 124 · Pág. 3 · Cláusula 3ª", texto: "3.1. Prazo de vigência de 12 (doze) meses: 12/12/2026 a 12/12/2027." }
          ]
        }
      ]
    },
    {
      processoId: "proc-disp051",
      originMode: "PORTAIS",
      modalidade: "DISPENSA",
      modalidadeLabel: "Dispensa de Licitação",
      ano: "2026",
      numero: "051/2026",
      certame: "Dispensa de Licitação nº 051/2026 — Locação de Gerador",
      pa: "131/2026",
      objeto: "Locação de gerador de energia 180 kVA para eventos culturais do município",
      pncpControle: "06554885000157-2-000051/2026",
      tceLw: "LW-012410/26",
      valorEstimado: 48000.00,
      valorHomologado: 42000.00,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      targetStateAfterDone: "PRONTO_LIMPO",
      versao: 1,
      custoIaBrl: "0,22",
      triagemResumo: "12 págs nativas (pypdfium2) · 1 pág OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-2-000051/2026", modalidade: "Dispensa · Art. 75, II", valorHomologado: "R$ 42.000,00", publicacao: "15/12/2026" },
        tcepi: { chave: "LW-012410/26 + CW-028590/26", modalidade: "Dispensa · Finalizada", valorHomologado: "R$ 42.000,00", publicacao: "15/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-c131",
          nome: "CONTRATO_131_2026_GERADOR.pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 8,
          confianca: "97%",
          resumo: "Extração completa sem divergências.",
          campos: [{ campo: "Contrato / Valor", valor: "131/2026 · R$ 42.000,00" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-131",
          numero: "Contrato 131/2026",
          tipo: "CONTRATO",
          regime: "Serviço sob Demanda",
          tceCw: "CW-028590/26",
          fornecedor: "ENERGIA EVENTOS LOCACOES LTDA",
          cnpj: "33.711.204/0001-77",
          email: "comercial@energiaeventos.com.br",
          vigencia: "15/12/2026 a 15/12/2027",
          valorGlobal: 42000.00,
          fiscalSugerido: "Carlos Eduardo Mendes (Eng. Fiscal)",
          portariaId: "port-058",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Diária de locação de gerador 180 kVA silenciado c/ operador", und: "DIÁRIA", marca: "-", qtd: 12, unit: 3500.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    },
    {
      processoId: "proc-ac089",
      originMode: "PORTAIS",
      modalidade: "DISPENSA",
      modalidadeLabel: "Autorização de Compra · Art. 95",
      ano: "2026",
      numero: "AC 089/2026",
      certame: "Autorização de Compra nº 089/2026 — Materiais de Expediente (Art. 95)",
      pa: "136/2026",
      objeto: "Compra direta com entrega imediata e integral de papel A4 e insumos de expediente para secretarias municipais",
      pncpControle: "06554885000157-2-000089/2026",
      tceLw: "PNCP tipoContrato.id = 7",
      valorEstimado: 15800.00,
      valorHomologado: 14950.00,
      convenio: "Recursos Próprios · Administração",
      fontesRecurso: ["500 — Recursos Próprios"],
      targetStateAfterDone: "PRONTO_LIMPO",
      versao: 1,
      custoIaBrl: "0,08",
      triagemResumo: "2 págs nativas (schema empenho@1) · 0 págs OCR",
      capasPortais: {
        pncp: { chave: "06554885000157-2-000089/2026 (tipoContrato.id=7)", modalidade: "Dispensa Art. 75, II · Art. 95", valorHomologado: "R$ 14.950,00", publicacao: "19/12/2026" },
        tcepi: { chave: "Remessa M5 (IN 02/2026)", modalidade: "Autorização de Compra", valorHomologado: "R$ 14.950,00", publicacao: "19/12/2026" }
      },
      missingDoc: null,
      arquivos: [
        {
          docId: "doc-ac089",
          nome: "AUTORIZACAO_COMPRA_089_2026_PAPELARIA.pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API (tipoContrato.id=7)",
          tipo: "Instrumento Substitutivo (Art. 95)",
          paginas: 2,
          confianca: "99%",
          resumo: "Autorização de Compra e Nota de Empenho nº 445/2026 extraídas sem divergências.",
          campos: [{ campo: "Instrumento / Valor", valor: "AC 089/2026 (NE 445/2026) · R$ 14.950,00" }]
        }
      ],
      instrumentos: [
        {
          id: "inst-ac089",
          numero: "AC 089/2026",
          tipo: "ART95",
          regime: "Instrumento Substitutivo · Art. 95, I e II",
          art95: {
            subtipo: "Autorização de Compra",
            baseLegal: "Art. 95, I (Dispensa ≤ R$ 65.492,11) + Inc. II (Entrega Imediata ≤ 30d)",
            modoEntrega: "UNICA_IMEDIATA",
            prazoEntregaDias: 10,
            exigeOfExtra: false,
            recebimentoSimplificado: true,
            empenhoNumero: "445/2026",
            neSintetica: false
          },
          tceCw: "PNCP tipoContrato.id = 7",
          fornecedor: "PAPELARIA CENTRAL PIAUIENSE LTDA",
          cnpj: "14.882.310/0001-25",
          email: "vendas@papelariacentralpi.com.br",
          vigencia: "Entrega imediata (até 10 dias)",
          valorGlobal: 14950.00,
          fiscalSugerido: "Genilza Macedo dos Santos",
          portariaId: "port-019",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [],
          itens: [
            { num: 1, desc: "Caixa de papel sulfite A4 75g/m² c/ 10 resmas (5.000 fls)", und: "CX", marca: "Report", qtd: 50, unit: 245.00, saldoLegado: 0, nota: "" },
            { num: 2, desc: "Toner compatível laser monocromático 3.000 págs", und: "UND", marca: "Brother", qtd: 30, unit: 90.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: []
        }
      ]
    }
  ]
};
