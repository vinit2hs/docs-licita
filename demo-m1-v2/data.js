// GovOps · M1 Proposta v2 — Dados realistas baseados em Demerval Lobão - PI (M1.03 & M1.05)
window.M1_V2_DATA = {
  tenant: {
    nome: "Prefeitura Municipal de Demerval Lobão - PI",
    cnpj: "06.554.885/0001-57"
  },

  // Cadastro reaproveitável de Portarias (Core 02 — evita subir o mesmo PDF 50x)
  portariasCadastradas: [
    {
      id: "port-042",
      numero: "Portaria nº 042/2026",
      fiscal: "Gleyce Carolyne Moraes Lima",
      vigencia: "01/01/2026 a 31/12/2026",
      arquivo: "Portaria_042_2026_Designacao_Fiscal.pdf"
    },
    {
      id: "port-019",
      numero: "Portaria nº 019/2026",
      fiscal: "Genilza Macedo dos Santos",
      vigencia: "01/01/2026 a 31/12/2026",
      arquivo: "Portaria_019_2026_Gestora_Contratos.pdf"
    },
    {
      id: "port-058",
      numero: "Portaria nº 058/2026",
      fiscal: "Carlos Eduardo Mendes (Eng. Fiscal)",
      vigencia: "01/02/2026 a 31/12/2026",
      arquivo: "Portaria_058_2026_Fiscal_Servicos.pdf"
    }
  ],

  // Processos já presentes na Fila de Importação ao abrir a demo (mostra escala e estados reais)
  initialQueue: [
    {
      processoId: "proc-pe030",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "030/2026",
      certame: "Pregão Eletrônico nº 030/2026",
      pa: "096/2026",
      objeto: "Aquisição de materiais esportivos e uniformes destinados às atividades esportivas do Município de Demerval Lobão/PI",
      pncpControle: "06554885000157-1-000030/2026",
      tceLw: "LW-009492/26",
      valorEstimado: 300400.00,
      valorHomologado: 185935.52,
      convenio: "Convênio Min. do Esporte · Inst. 982120",
      fontesRecurso: ["500 — Recursos Próprios", "700 — Convênios União"],
      queueState: "PRONTO_PENDENCIAS", // PROCESSANDO | FALTA_ARQUIVO | PRONTO_PENDENCIAS | PRONTO_LIMPO | ATIVADO
      progress: 100,
      progressLabel: "Extração concluída (v1)",
      versao: 1,
      custoIaBrl: "0,78",
      triagemResumo: "71 págs nativas (pypdfium2) · 16 págs OCR",
      capasPortais: {
        pncp: {
          chave: "06554885000157-1-000030/2026",
          modalidade: "Pregão Eletrônico · Menor Preço por Item",
          valorHomologado: "R$ 185.935,52",
          publicacao: "06/10/2026"
        },
        tcepi: {
          chave: "LW-009492/26 (MURALIC) + 3 CWs (MURALCON API)",
          modalidade: "Pregão · 18 itens · 3 vencedores",
          valorHomologado: "R$ 185.935,52",
          publicacao: "08/10/2026"
        }
      },
      missingDoc: {
        key: "homologacao",
        titulo: "Termo de Homologação não localizado nos portais",
        motivo: "Opcional para complementar contatos (e-mail/tel para o M3) e validar marcas homologadas contra os 3 contratos.",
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
          resumo: "Edital Retificado (31/08/2026) priorizado. Minuta em branco (págs. 44–52) ignorada.",
          campos: [
            { campo: "Forma de Fornecimento", valor: "Parcelado · entrega em 5 dias da OF" },
            { campo: "Recebimento Definitivo", valor: "10 dias úteis após Nota Fiscal" },
            { campo: "Item 16 (Squeeze 500ml)", valor: "Material exigido no TR: ALUMÍNIO" }
          ]
        },
        {
          docId: "doc-c086",
          nome: "CONTRATO.086.100 ETIQUETAS.pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 11,
          confianca: "94%",
          resumo: "Extraídos itens não-sequenciais, dotação com convênio federal e fiscal sugerido.",
          campos: [
            { campo: "Contrato / Valor", valor: "086/2026 · R$ 160.222,00 · 05/10/2026 a 05/10/2027" },
            { campo: "Marca Item 4", valor: "convoy (conferir com Homologação)" },
            { campo: "Reajuste", valor: "IGP-M anual · data-base omissa" }
          ]
        },
        {
          docId: "doc-c087",
          nome: "CONTRATO.087 -LEANDRO COMERCIO .pdf",
          fonte: "TCEPI_MURALCON_API",
          fonteLabel: "TCE-PI MURALCON API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "91%",
          resumo: "Alerta intra-documento: signatário da pág. 10 diverge da capa (pág. 1).",
          campos: [
            { campo: "Contrato / PA / Valor", valor: "087/2026 · PA 096/2026 · R$ 6.231,00" },
            { campo: "Capa × Assinatura", valor: "Francisco Pedro Primo (pág. 1) × Danilo Estavao Amaral (pág. 10)" }
          ]
        },
        {
          docId: "doc-c088",
          nome: "CONTRATO.088 -UNIFARDAS .pdf",
          fonte: "PNCP_API",
          fonteLabel: "PNCP API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "95%",
          resumo: "Item 16 extraído com divergência de material em relação ao TR.",
          campos: [
            { campo: "Contrato / Valor", valor: "088/2026 · R$ 19.482,52 · 05/10/2026 a 05/10/2027" },
            { campo: "Item 16 (Squeeze)", valor: "853 UND × R$ 22,84 · Modelo PLASTICA, 500ML" }
          ]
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
          divergencias: [
            {
              id: "div-086-1",
              categoria: "CONFORMIDADE",
              campo: "Marca do Item 4 (Bola de vôlei mirim)",
              bboxId: "blk-086-item4",
              descricao: "Homologação registrou 'petrin', mas o Contrato 086 (pág. 2) trouxe 'convoy'.",
              opcoes: [
                { fonte: "HOMOLOGACAO", label: "Homologação", valor: "petrin (exigir entrega correta)" },
                { fonte: "PDF_CONTRATO", label: "Contrato PDF", valor: "convoy (manter c/ ressalva)" }
              ],
              escolhido: null,
              alertaM5: false
            },
            {
              id: "div-086-2",
              categoria: "CONFORMIDADE",
              campo: "Data-base do Reajuste (IGP-M)",
              bboxId: "blk-086-cl6",
              descricao: "Cláusula 6.1 remete à data do orçamento estimado, mas omite o dia exato.",
              opcoes: [
                { fonte: "ORCAMENTO", label: "Orçamento (ETP)", valor: "20/08/2026" },
                { fonte: "EDITAL", label: "Edital Retificado", valor: "31/08/2026" },
                { fonte: "ASSINATURA", label: "Assinatura", valor: "05/10/2026" }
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
            { num: 15, desc: "Kimono trançado judô algodão A1/A2/A3", und: "UND", marca: "torah", qtd: 100, unit: 244.00, saldoLegado: 0, nota: "Tabela pág. 2→3 unificada" },
            { num: 18, desc: "Troféu 80cm metalizado", und: "UND", marca: "jebs", qtd: 6, unit: 190.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-086-item4", titulo: "Contrato 086 · Pág. 2 · Item 4", texto: "Item 4 | Bola de vôlei mirim 60–63cm PU | und | marca: convoy | modelo (90°): volei | qtde: 20 | Unit: 110,00 | Total: R$ 2.200,00" },
            { id: "blk-086-cl6", titulo: "Contrato 086 · Pág. 4 · Cláusula 6ª", texto: "6.1. Fixos e irreajustáveis por 1 ano contado da data do orçamento estimado. 6.2. Índice Geral de Preços de Mercado – IGP-M." }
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
              campo: "Inversão Nº Contrato ↔ PA no TCE-PI",
              bboxId: "blk-087-capa",
              descricao: "No TCE-PI (CW-023265/26), cadastraram Contrato 096/2026 e PA 087/2026 (invertidos em relação ao PDF e PNCP).",
              opcoes: [
                { fonte: "PDF_CONTRATO", label: "PDF + PNCP (Recomendado)", valor: "Contrato 087/2026 · PA 096/2026" },
                { fonte: "TCEPI_API", label: "TCE-PI (Invertido)", valor: "Contrato 096/2026 · PA 087/2026" }
              ],
              escolhido: "PDF_CONTRATO",
              alertaM5: true
            },
            {
              id: "div-087-2",
              categoria: "CONFORMIDADE",
              campo: "Signatário divergente (Capa × Pág. 10)",
              bboxId: "blk-087-ass",
              descricao: "Capa traz 'Francisco Pedro Primo', mas pág. 10 colou 'Danilo Estavao Amaral' (do Contrato 086) com o CPF de Francisco.",
              opcoes: [
                { fonte: "CAPA", label: "Capa Pág. 1 (Correto)", valor: "Francisco Pedro Primo (066.770.963-00)" },
                { fonte: "ASSINATURA", label: "Pág. 10 (Copy-paste)", valor: "Danilo Estavao Amaral" }
              ],
              escolhido: null,
              alertaM5: false
            }
          ],
          itens: [
            { num: 1, desc: "Apito em plástico resistente com cordão", und: "UND", marca: "rocket", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "Garantia 90d · Entrega 5d úteis" },
            { num: 6, desc: "Kit cartões arbitragem", und: "UND", marca: "pangue", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "" },
            { num: 8, desc: "Medalha personalizada Zamac 70mm", und: "UND", marca: "crespar", qtd: 853, unit: 7.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-087-capa", titulo: "Contrato 087 · Pág. 1 · Capa", texto: "CONTRATO Nº 087/2026 | PA 096/2026 | LEANDRO COMERCIO | Responsável: Francisco Pedro Primo, CPF 066.770.963-00" },
            { id: "blk-087-ass", titulo: "Contrato 087 · Pág. 10 · Assinaturas", texto: "LEANDRO COMERCIO | Responsável: Danilo Estavao Amaral | CPF: 066.770.963-00 (⚠ divergente da capa)" }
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
            { id: "blk-088-item16", titulo: "Contrato 088 · Pág. 2 · Item 16", texto: "Item 16 | Squeeze/garrafa 500 ml | und | modelo (90°): PLASTICA, 500ML | qtde: 853 | Unit: 22,84 | Total: R$ 19.482,52" }
          ]
        }
      ]
    },

    // PROCESSO 2 — PRONTO LIMPO (mostra a velocidade de 2 cliques!)
    {
      processoId: "proc-pe036",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "036/2026",
      certame: "Pregão Eletrônico nº 036/2026",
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
      progressLabel: "Convergente (PNCP × TCE-PI × PDF)",
      versao: 1,
      custoIaBrl: "0,42",
      triagemResumo: "34 págs nativas (pypdfium2) · 4 págs OCR",
      capasPortais: {
        pncp: {
          chave: "06554885000157-1-000036/2026",
          modalidade: "Pregão Eletrônico · SRP",
          valorHomologado: "R$ 509.690,10",
          publicacao: "17/12/2026"
        },
        tcepi: {
          chave: "LW-011213/26 + CW-027571/26",
          modalidade: "Pregão · 46 itens · Finalizada",
          valorHomologado: "R$ 509.690,10",
          publicacao: "17/12/2026"
        }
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
          campos: [
            { campo: "Contrato / Valor", valor: "116/2026 · R$ 509.690,10 · 15/12/2026 a 15/12/2027" },
            { campo: "Regime Jurídico", valor: "Lei nº 14.133/21 · Pagamento Parcelado" }
          ]
        },
        {
          docId: "doc-hom116",
          nome: "TERMO DE HOMOLOGAÇÃO.pdf",
          fonte: "TCEPI_MURALIC_API",
          fonteLabel: "TCE-PI MURALIC API",
          tipo: "Termo de Homologação",
          paginas: 4,
          confianca: "99%",
          resumo: "Homologação validada. Marcas e valores batem 100% com o Contrato 116.",
          campos: [
            { campo: "Valor Homologado", valor: "R$ 509.690,10 (diferença R$ 0,00)" }
          ]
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

    // PROCESSO 3 — FALTA ARQUIVO (Upload Direto só com Contrato, sem TR)
    {
      processoId: "proc-disp034",
      originMode: "UPLOAD_DIRETO",
      modalidade: "DISPENSA",
      modalidadeLabel: "Dispensa de Licitação",
      ano: "2026",
      numero: "034/2026",
      certame: "Dispensa de Licitação nº 034/2026",
      pa: "0101/2026",
      objeto: "Aquisição de brinquedos diversos para realização da Festa das Crianças do Município de Demerval Lobão - PI",
      pncpControle: null,
      tceLw: "LW-010468/26",
      valorEstimado: 36621.35,
      valorHomologado: 34931.00,
      convenio: "Recursos Próprios",
      fontesRecurso: ["500 — Recursos Próprios"],
      queueState: "FALTA_ARQUIVO",
      progress: 100,
      progressLabel: "Extraído · falta Termo de Referência",
      versao: 1,
      custoIaBrl: "0,18",
      triagemResumo: "6 págs nativas (pypdfium2) · 3 págs OCR",
      capasPortais: null,
      missingDoc: {
        key: "edital_tr",
        titulo: "Termo de Referência / Edital não anexado",
        motivo: "A tabela do Contrato 095 omitiu a coluna 'Unidade' (UND) e remete prazos de recebimento ao TR (Cláusula 4.1). Anexe para completar automaticamente ou siga mesmo assim.",
        demoFile: "EDITAL_E_TERMO_DE_REFERENCIA_034.pdf"
      },
      arquivos: [
        {
          docId: "doc-c095",
          nome: "CONTRATO.095-BRINQUEDOS.pdf",
          fonte: "UPLOAD_DIRETO",
          fonteLabel: "Upload Direto",
          tipo: "Contrato Administrativo",
          paginas: 9,
          confianca: "95%",
          resumo: "Itens extraídos sem coluna Unidade. Folha de assinatura sem rubrica visual (aviso não-bloqueante).",
          campos: [
            { campo: "Contrato / Origem", valor: "095/2026 · Dispensa 034/2026 · PA 0101/2026" },
            { campo: "Contratado", valor: "PASSOS E GALVAO LTDA · CNPJ Filial 03.474.477/0002-88" },
            { campo: "Dotação", valor: "02 08 01 · 04.122.0008.2008.0000 · 3.3.90.30" }
          ]
        }
      ],
      instrumentos: [
        {
          id: "inst-095",
          numero: "Contrato 095/2026",
          tipo: "CONTRATO",
          regime: "Fornecimento Integral",
          tceCw: "CW-023723/26",
          fornecedor: "PASSOS E GALVAO LTDA (ZILDA VARIEDADES)",
          cnpj: "03.474.477/0002-88",
          email: "contato@zildavariedades.com.br",
          vigencia: "14/10/2026 a 14/10/2027",
          valorGlobal: 34931.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaId: "port-042",
          temSaldoLegado: false,
          status: "PENDENTE",
          divergencias: [
            {
              id: "div-095-1",
              categoria: "CONFORMIDADE",
              campo: "Prazo de Pagamento (Cláusula 5.1 × 5.10)",
              bboxId: "blk-095-cl5",
              descricao: "Conflito interno no PDF: Cláusula 5.1 diz 10 dias após fatura; 5.10 diz 30 dias após liquidação.",
              opcoes: [
                { fonte: "CL_5_10", label: "Cláusula 5.10 (Recomendado)", valor: "30 dias após liquidação" },
                { fonte: "CL_5_1", label: "Cláusula 5.1", valor: "10 dias após fatura" }
              ],
              escolhido: "CL_5_10",
              alertaM5: false
            }
          ],
          itens: [
            { num: 1, desc: "Batedeira na solapa MPV 0076L", und: "?", marca: "-", qtd: 100, unit: 12.50, saldoLegado: 0, nota: "⚠ Unidade ausente (falta TR)" },
            { num: 2, desc: "Bola Master", und: "?", marca: "Master", qtd: 500, unit: 6.65, saldoLegado: 0, nota: "⚠ Unidade ausente" },
            { num: 3, desc: "Boneca Totsy 113 frases c/ cabelo 331", und: "?", marca: "Totsy", qtd: 5, unit: 65.50, saldoLegado: 0, nota: "" },
            { num: 4, desc: "Brinquedo boneca de plástico ZD10215", und: "?", marca: "-", qtd: 450, unit: 29.99, saldoLegado: 0, nota: "" },
            { num: 5, desc: "Brinquedo boneca fashion 809A ZD10032", und: "?", marca: "-", qtd: 400, unit: 11.00, saldoLegado: 0, nota: "" },
            { num: 6, desc: "Carrinho controle remoto infantil", und: "?", marca: "Polibrinq", qtd: 200, unit: 38.00, saldoLegado: 0, nota: "" },
            { num: 7, desc: "Jogo educativo de montar 100 peças", und: "?", marca: "Big Star", qtd: 100, unit: 45.33, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-095-cl5", titulo: "Contrato 095 · Pág. 3 · Cláusula 5ª", texto: "5.1. Pagamento em até 10 dias após fatura... 5.10. Pagamento em até 30 dias da liquidação." }
          ]
        }
      ]
    },

    // PROCESSO 4 — PROCESSANDO EM BACKGROUND (conclui sozinho enquanto o usuário trabalha!)
    {
      processoId: "proc-pe010",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "010/2026",
      certame: "Pregão Eletrônico nº 010/2026",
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
      progress: 58,
      progressLabel: "Extraindo PDFs no Motor Python (DBOS)...",
      versao: 1,
      custoIaBrl: "0,36",
      triagemResumo: "22 págs nativas (pypdfium2) · 3 págs OCR",
      capasPortais: {
        pncp: {
          chave: "06554885000157-1-000010/2026",
          modalidade: "Pregão Eletrônico · SRP",
          valorHomologado: "R$ 355.100,42",
          publicacao: "17/12/2026"
        },
        tcepi: {
          chave: "LW-011263/26 + CW-027450/26",
          modalidade: "Pregão · Finalizada",
          valorHomologado: "R$ 355.100,42",
          publicacao: "17/12/2026"
        }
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
          resumo: "Ata SRP e itens extraídos sem divergências. Itens 'SEM VENCEDOR' descartados.",
          campos: [
            { campo: "Instrumento", valor: "ARP 01.1412/2026 · R$ 355.100,42 · 14/12/2026 a 14/12/2027" }
          ]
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
    }
  ],

  // Catálogo adicional pesquisável nos Portais (PNCP + TCE-PI) para demonstrar enfileiramento múltiplo em 1 clique!
  portalCatalog: [
    {
      processoId: "proc-pe041",
      originMode: "PORTAIS",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "041/2026",
      certame: "Pregão Eletrônico nº 041/2026",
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
      certame: "Pregão Eletrônico nº 044/2026",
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
          resumo: "Regime híbrido detectado (R01): grupos separados de Peças (R$ 138.400,00) e Mão de Obra (R$ 60.000,00).",
          campos: [
            { campo: "Regime Detectado", valor: "Híbrido (Peças × Mão de Obra · R01)" },
            { campo: "Valor Global", valor: "R$ 198.400,00" }
          ]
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
              campo: "Vigência final divergente (PNCP × PDF)",
              bboxId: "blk-124-vig",
              descricao: "PNCP registrou término em 31/12/2026 (exercício), mas o Contrato assinado prevê 12 meses até 12/12/2027.",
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
            { id: "blk-124-vig", titulo: "Contrato 124 · Pág. 3 · Cláusula 3ª", texto: "3.1. O prazo de vigência da contratação é de 12 (doze) meses contados de 12/12/2026 a 12/12/2027, na forma do Art. 106 da Lei 14.133/2021." }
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
      certame: "Dispensa de Licitação nº 051/2026",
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
    }
  ]
};
