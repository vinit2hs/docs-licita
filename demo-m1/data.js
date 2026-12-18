// Dados simulados realistas (baseados nos casos empíricos de Demerval Lobão - PI · M1.05)
window.M1_INITIAL_DATA = {
  tenant: {
    nome: "Prefeitura Municipal de Demerval Lobão - PI",
    cnpj: "06.554.885/0001-57"
  },

  // Processos pesquisáveis nos Portais (PNCP + TCE-PI)
  portalProcesses: [
    {
      processoId: "proc-pe030",
      modalidade: "PREGAO",
      modalidadeLabel: "Pregão Eletrônico",
      ano: "2026",
      numero: "030/2026",
      certame: "Pregão Eletrônico nº 030/2026",
      pa: "096/2026",
      objeto: "Aquisição de materiais esportivos e uniformes destinados às atividades esportivas do Município de Demerval Lobão/PI",
      pncpControle: "06554885000157-1-000030/2026",
      tceLw: "LW-009492/26",
      valorEstimado: "300.400,00",
      valorHomologado: "185.935,52",
      convenio: "Convênio Min. do Esporte · Instrumento nº 982120 · Proposta nº 056995/2025",
      fontesRecurso: ["500 — Recursos Não Vinculados", "700 — Convênios da União"],
      paginasNativas: 71,
      paginasOcr: 16,
      custoIaBrl: "0,78",
      versao: 1,

      // Dados básicos (Capas) retornados pelas APIs antes mesmo de baixar os PDFs
      capasPortais: {
        pncp: {
          chave: "06554885000157-1-000030/2026",
          modalidade: "Pregão Eletrônico · Menor Preço por Item",
          valorHomologado: "R$ 185.935,52",
          situacao: "Homologado / 3 Contratos Publicados",
          publicacao: "06/10/2026",
          contratos: [
            "Contrato 086/2026 · 100 Etiquetas · R$ 160.222,00",
            "Contrato 087/2026 · Leandro Comércio · R$ 6.231,00",
            "Contrato 088/2026 · Unifardas Sport · R$ 19.482,52"
          ]
        },
        tcepi: {
          chave: "LW-009492/26 (MURALIC) + 3 CWs (MURALCON)",
          modalidade: "Pregão · 18 itens · 3 vencedores",
          valorHomologado: "R$ 185.935,52",
          situacao: "Finalizado em 08/10/2026",
          publicacao: "08/10/2026",
          contratos: [
            "CW-023263/26 · Contrato 086/2026 · R$ 160.222,00",
            "CW-023265/26 · Contrato 096/2026 (⚠ PA 087/2026 invertido!) · R$ 6.231,00",
            "CW-023269/26 · Contrato 088/2026 · R$ 19.482,52"
          ]
        },
        alertaCapa: "Divergência detectada já nas capas: no TCE-PI (CW-023265/26), o nº do contrato (096/2026) e o PA (087/2026) parecem estar invertidos em relação ao PNCP."
      },

      // Arquivos encontrados ao clicar em "Buscar Arquivos do Processo"
      arquivosEncontrados: [
        {
          docId: "doc-edital-pe030",
          nome: "EDITAL RETIFICADO - PE030 MAT ESPORTIVO.pdf",
          portal: "TCE-PI (MURALIC)",
          fonte: "TCEPI_MURALIC_API",
          tipo: "Edital / Termo de Referência",
          paginas: 52,
          confianca: "98%",
          triagem: "50 págs nativas · 2 págs OCR",
          resumoIA: "Edital Retificado (31/08/2026) priorizado sobre versão original. Minuta em branco (págs. 44–52) ignorada automaticamente.",
          camposExtraidos: [
            { campo: "Forma de Fornecimento", valor: "Parcelado (conforme Ordem de Fornecimento)" },
            { campo: "Prazo de Entrega (TR 14.1)", valor: "5 dias após recebimento da OF" },
            { campo: "Recebimento Definitivo (TR 17.3)", valor: "10 dias úteis após a Nota Fiscal" },
            { campo: "Especificação Item 16 (Squeeze)", valor: "Capacidade 500ml · Material: ALUMÍNIO com tampa/válvula" },
            { campo: "Dotação & Convênio", valor: "Convênio Min. Esporte 982120 · Fontes 500 e 700" }
          ]
        },
        {
          docId: "doc-c086",
          nome: "CONTRATO.086.100 ETIQUETAS.pdf",
          portal: "TCE-PI (Scraping)",
          fonte: "TCEPI_MURALCON_SCRAPER",
          tipo: "Contrato Assinado",
          paginas: 11,
          confianca: "94%",
          triagem: "8 págs nativas · 3 págs OCR (tabela 90°)",
          resumoIA: "Extraídos 14 itens não-sequenciais (itens 2 a 18), dotação com convênio federal e fiscal sugerido.",
          camposExtraidos: [
            { campo: "Contrato / Valor", valor: "086/2026 · R$ 160.222,00 · Vigência 05/10/2026 a 05/10/2027" },
            { campo: "Contratado", valor: "100 ETIQUETAS CALCADOS E SPORTS LTDA (57.629.855/0001-01)" },
            { campo: "Fiscal Sugerido (Capa)", valor: "Gleyce Carolyne Moraes Lima" },
            { campo: "Marca Item 4 (Bola Vôlei)", valor: "convoy (⚠ conferir com Homologação)" },
            { campo: "Reajuste (Cláusula 6ª)", valor: "IGP-M anual · Data-base do orçamento omissa" }
          ]
        },
        {
          docId: "doc-c087",
          nome: "CONTRATO.087 -LEANDRO COMERCIO .pdf",
          portal: "TCE-PI (Scraping)",
          fonte: "TCEPI_MURALCON_SCRAPER",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "91%",
          triagem: "8 págs nativas · 2 págs OCR",
          resumoIA: "Alerta intra-documento: nome do responsável na folha de assinaturas (pág. 10) diverge da capa (pág. 1).",
          camposExtraidos: [
            { campo: "Contrato / PA / Valor", valor: "087/2026 · PA 096/2026 · R$ 6.231,00" },
            { campo: "Contratado", valor: "LEANDRO COMERCIO E SERVICOS ESPORTIVOS LTDA (36.140.831/0001-06)" },
            { campo: "Responsável (Capa Pág. 1)", valor: "Francisco Pedro Primo (CPF 066.770.963-00)" },
            { campo: "Responsável (Assinatura Pág. 10)", valor: "⚠ Danilo Estavao Amaral (copy-paste do Contrato 086!)" },
            { campo: "Itens Adjudicados", valor: "Itens #1, #6 e #8 · Garantia 90 dias · Entrega 5 dias úteis" }
          ]
        },
        {
          docId: "doc-c088",
          nome: "CONTRATO.088 -UNIFARDAS .pdf",
          portal: "PNCP (API)",
          fonte: "PNCP_API",
          tipo: "Contrato Assinado",
          paginas: 10,
          confianca: "95%",
          triagem: "8 págs nativas · 2 págs OCR (coluna 90°)",
          resumoIA: "Item 16 extraído com divergência de material em relação ao Termo de Referência (plástica vs. alumínio).",
          camposExtraidos: [
            { campo: "Contrato / Valor", valor: "088/2026 · R$ 19.482,52 · Vigência 05/10/2026 a 05/10/2027" },
            { campo: "Contratado", valor: "UNIFARDAS SPORT LTDA (08.412.479/0001-85)" },
            { campo: "Item 16 (Squeeze 500ml)", valor: "853 UND × R$ 22,84 · Modelo: PLASTICA, 500ML (⚠ TR pede alumínio)" },
            { campo: "Fiscal Sugerido (Capa)", valor: "Gleyce Carolyne Moraes Lima" }
          ]
        }
      ],

      arquivoFaltantePortal: {
        titulo: "Termo de Homologação não encontrado nos portais",
        motivo: "O Termo de Homologação traz os e-mails/telefones dos 3 vencedores (para o M3) e as marcas homologadas para cruzar com os contratos. Sugerimos anexá-lo manualmente abaixo."
      },

      instrumentos: [
        {
          id: "inst-086",
          numero: "Contrato 086/2026",
          tceCw: "CW-023263/26",
          fornecedor: "100 ETIQUETAS CALCADOS E SPORTS LTDA",
          cnpj: "57.629.855/0001-01",
          email: "100etiquetaslicitacao@gmail.com",
          valorGlobal: 160222.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaNumero: "",
          portariaArquivo: null,
          status: "EM_REVISAO",
          divergencias: [
            {
              id: "div-086-1",
              campo: "Marca do Item 4 (Bola de vôlei mirim)",
              bboxId: "blk-086-item4",
              descricao: "Homologação registrou marca 'petrin', mas o Contrato 086 (pág. 2) trouxe marca 'convoy'.",
              opcoes: [
                { fonte: "HOMOLOGACAO", label: "Termo de Homologação", valor: "petrin" },
                { fonte: "PDF_CONTRATO", label: "Contrato 086 (PDF)", valor: "convoy" },
                { fonte: "PNCP_API", label: "PNCP", valor: "Não informado" }
              ],
              escolhido: null
            },
            {
              id: "div-086-2",
              campo: "Prazo de Pagamento (Conflito interno Cláusula 5ª)",
              bboxId: "blk-086-cl5",
              descricao: "Cláusula 5.1 cita 10 dias após fatura; Cláusula 5.10 e TR definem 30 dias após liquidação.",
              opcoes: [
                { fonte: "CL_5_1", label: "Cláusula 5.1 (PDF)", valor: "10 dias após fatura" },
                { fonte: "CL_5_10", label: "Cláusula 5.10 + TR", valor: "30 dias após liquidação" },
                { fonte: "TCEPI_API", label: "TCE-PI", valor: "Não informado" }
              ],
              escolhido: "CL_5_10"
            },
            {
              id: "div-086-3",
              campo: "Data-base do Reajuste (IGP-M)",
              bboxId: "blk-086-cl6",
              descricao: "Contrato remete à data do orçamento estimado, mas omite o dia exato.",
              opcoes: [
                { fonte: "ORCAMENTO", label: "Orçamento (ETP)", valor: "20/08/2026" },
                { fonte: "EDITAL", label: "Edital Retificado", valor: "31/08/2026" },
                { fonte: "ASSINATURA", label: "Assinatura", valor: "05/10/2026" }
              ],
              escolhido: null
            }
          ],
          itens: [
            { num: 2, desc: "Bico para bomba de ar (borracha c/ ponta metal)", und: "UND", marca: "convoy", qtd: 10, unit: 14.00, saldoLegado: 0, nota: "Unidade inferida (header vazio no PDF)" },
            { num: 3, desc: "Bola de futebol de campo 68–70cm PU", und: "UND", marca: "brasports", qtd: 40, unit: 140.00, saldoLegado: 0, nota: "Modelo 'campo' (90°) lido via OCR" },
            { num: 4, desc: "Bola de vôlei mirim 60–63cm PU", und: "UND", marca: "convoy", qtd: 20, unit: 110.00, saldoLegado: 0, nota: "⚠ Divergência de marca (petrin × convoy)" },
            { num: 11, desc: "Kit uniforme futebol c/ 22 unidades dry fit", und: "KIT", marca: "trb", qtd: 30, unit: 1890.00, saldoLegado: 0, nota: "" },
            { num: 13, desc: "Chuteira trava fixa cabedal couro", und: "PAR", marca: "newstillus", qtd: 653, unit: 60.00, saldoLegado: 0, nota: "" },
            { num: 15, desc: "Kimono trançado judô algodão A1/A2/A3", und: "UND", marca: "torah", qtd: 100, unit: 244.00, saldoLegado: 0, nota: "Tabela pág. 2→3 unificada" },
            { num: 18, desc: "Troféu 80cm metalizado (+ demais itens resumidos)", und: "UND", marca: "jebs", qtd: 6, unit: 190.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-086-item4", titulo: "Contrato 086 · Pág. 2 · Item 4", texto: "Item 4 | Bola de vôlei mirim 60–63cm PU | und | marca: convoy | modelo (90°): volei | qtde: 20 | Unit: 110,00 | Total: R$ 2.200,00" },
            { id: "blk-086-cl5", titulo: "Contrato 086 · Págs. 3–4 · Cláusula 5ª", texto: "5.1. Pagamento em até 10 dias após a fatura... (...) 5.10. Pagamento em até 30 dias contados da finalização da liquidação." },
            { id: "blk-086-cl6", titulo: "Contrato 086 · Pág. 4 · Cláusula 6ª", texto: "6.1. Fixos e irreajustáveis por 1 ano contado da data do orçamento estimado. 6.2. Índice Geral de Preços de Mercado – IGP-M." }
          ]
        },
        {
          id: "inst-087",
          numero: "Contrato 087/2026",
          tceCw: "CW-023265/26",
          fornecedor: "LEANDRO COMERCIO E SERVICOS ESPORTIVOS LTDA",
          cnpj: "36.140.831/0001-06",
          email: "comprasgrupoviana@outlook.com",
          valorGlobal: 6231.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaNumero: "",
          portariaArquivo: null,
          status: "EM_REVISAO",
          divergencias: [
            {
              id: "div-087-1",
              campo: "Inversão Nº Contrato ↔ PA no TCE-PI",
              bboxId: "blk-087-capa",
              descricao: "No TCE-PI (CW-023265/26), cadastraram Contrato 096/2026 e PA 087/2026 (invertidos em relação ao PDF e PNCP).",
              opcoes: [
                { fonte: "PDF_CONTRATO", label: "Contrato PDF + PNCP", valor: "Contrato 087/2026 · PA 096/2026" },
                { fonte: "TCEPI_API", label: "TCE-PI (Invertido)", valor: "Contrato 096/2026 · PA 087/2026" }
              ],
              escolhido: "PDF_CONTRATO"
            },
            {
              id: "div-087-2",
              campo: "Responsável Legal (Capa × Folha de Assinaturas)",
              bboxId: "blk-087-ass",
              descricao: "Capa traz 'Francisco Pedro Primo', mas a pág. 10 trouxe 'Danilo Estavao Amaral' (copy-paste do Contrato 086) com o CPF de Francisco.",
              opcoes: [
                { fonte: "CAPA", label: "Capa Pág. 1 (Correto)", valor: "Francisco Pedro Primo (066.770.963-00)" },
                { fonte: "ASSINATURA", label: "Pág. 10 (Erro copy-paste)", valor: "Danilo Estavao Amaral (066.770.963-00)" }
              ],
              escolhido: null
            }
          ],
          itens: [
            { num: 1, desc: "Apito em plástico resistente com cordão", und: "UNIDADE", marca: "rocket", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "Garantia 90d · Entrega 5d úteis" },
            { num: 6, desc: "Kit cartões arbitragem", und: "UNIDADE", marca: "pangue", qtd: 10, unit: 13.00, saldoLegado: 0, nota: "" },
            { num: 8, desc: "Medalha personalizada Zamac 70mm", und: "UNIDADE", marca: "crespar", qtd: 853, unit: 7.00, saldoLegado: 0, nota: "" }
          ],
          evidencias: [
            { id: "blk-087-capa", titulo: "Contrato 087 · Pág. 1 · Capa", texto: "CONTRATO Nº 087/2026 | PA 096/2026 | LEANDRO COMERCIO (36.140.831/0001-06) | Responsável: Francisco Pedro Primo, CPF 066.770.963-00 | R$ 6.231,00" },
            { id: "blk-087-ass", titulo: "Contrato 087 · Pág. 10 · Assinaturas", texto: "LEANDRO COMERCIO | Responsável: Danilo Estavao Amaral | CPF: 066.770.963-00 (⚠ divergente da capa!)" }
          ]
        },
        {
          id: "inst-088",
          numero: "Contrato 088/2026",
          tceCw: "CW-023269/26",
          fornecedor: "UNIFARDAS SPORT LTDA",
          cnpj: "08.412.479/0001-85",
          email: "unifardassport@yahoo.com.br",
          valorGlobal: 19482.52,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaNumero: "",
          portariaArquivo: null,
          status: "EM_REVISAO",
          divergencias: [
            {
              id: "div-088-1",
              campo: "Material do Item 16 (Squeeze 500ml)",
              bboxId: "blk-088-item16",
              descricao: "TR Retificado (pág. 24) exige material ALUMÍNIO, mas o Contrato 088 contratou modelo PLASTICA, 500ML.",
              opcoes: [
                { fonte: "EDITAL_TR", label: "TR Retificado", valor: "Alumínio 500ml (abrir diligência)" },
                { fonte: "PDF_CONTRATO", label: "Contrato 088", valor: "PLASTICA, 500ML (registrar ressalva)" }
              ],
              escolhido: null
            }
          ],
          itens: [
            { num: 16, desc: "Squeeze/garrafa 500 ml", und: "UND", marca: "própria", qtd: 853, unit: 22.84, saldoLegado: 0, nota: "⚠ TR exigia alumínio; modelo 90°: PLASTICA, 500ML" }
          ],
          evidencias: [
            { id: "blk-088-item16", titulo: "Contrato 088 · Pág. 2 · Item 16", texto: "Item 16 | Squeeze/garrafa 500 ml | und | marca: própria | modelo (90°): PLASTICA, 500ML | qtde: 853 | Unit: 22,84 | Total: R$ 19.482,52" }
          ]
        }
      ]
    },
    {
      processoId: "proc-disp034",
      modalidade: "DISPENSA",
      modalidadeLabel: "Dispensa de Licitação",
      ano: "2026",
      numero: "034/2026",
      certame: "Dispensa de Licitação nº 034/2026",
      pa: "0101/2026",
      objeto: "Aquisição de brinquedos diversos para realização da Festa das Crianças do Município de Demerval Lobão - PI",
      pncpControle: "06554885000157-2-000034/2026",
      tceLw: "LW-010468/26",
      valorEstimado: "36.621,35",
      valorHomologado: "34.931,00",
      convenio: "Recursos Próprios (Sem convênio federal)",
      fontesRecurso: ["500 — Recursos Próprios"],
      paginasNativas: 42,
      paginasOcr: 5,
      custoIaBrl: "0,34",
      versao: 1,

      capasPortais: {
        pncp: {
          chave: "06554885000157-2-000034/2026",
          modalidade: "Dispensa de Licitação · Art. 75, II",
          valorHomologado: "R$ 34.931,00",
          situacao: "Contratado",
          publicacao: "16/10/2026",
          contratos: ["Contrato 095/2026 · Passos e Galvão Ltda (Filial 0002-88) · R$ 34.931,00"]
        },
        tcepi: {
          chave: "LW-010468/26 + CW-023723/26",
          modalidade: "Aviso de Dispensa · 11 itens · 1 vencedor",
          valorHomologado: "R$ 34.931,00",
          situacao: "Finalizado em 16/10/2026",
          publicacao: "16/10/2026",
          contratos: ["CW-023723/26 · Contrato 095/2026 · Zilda Variedades - EPP · R$ 34.931,00"]
        },
        alertaCapa: null
      },

      arquivosEncontrados: [
        {
          docId: "doc-edital-disp34",
          nome: "EDITAL DISPENSA 034 - BRINQUEDOS.pdf",
          portal: "PNCP (API)",
          fonte: "PNCP_API",
          tipo: "Aviso + Termo de Referência",
          paginas: 38,
          confianca: "97%",
          triagem: "36 págs nativas · 2 págs OCR",
          resumoIA: "TR extraído (págs. 12–20) trouxe Unidade 'UND' e prazos de recebimento; Minuta em branco (págs. 30–38) ignorada.",
          camposExtraidos: [
            { campo: "Valor Estimado (TR)", valor: "R$ 36.621,35 (mantido separado do contratado)" },
            { campo: "Unidade dos 11 Itens", valor: "UND (usada para completar tabela do contrato)" },
            { campo: "Forma de Execução", valor: "Integral · Início imediato" },
            { campo: "Recebimento Definitivo", valor: "10 dias úteis após Nota Fiscal (substituição em 5d úteis)" }
          ]
        },
        {
          docId: "doc-c095",
          nome: "CONTRATO.095-BRINQUEDOS.pdf",
          portal: "TCE-PI (Scraping)",
          fonte: "TCEPI_MURALCON_SCRAPER",
          tipo: "Contrato Administrativo",
          paginas: 9,
          confianca: "95%",
          triagem: "6 págs nativas · 3 págs OCR",
          resumoIA: "11 itens extraídos sem coluna Unidade (completados automaticamente via TR). Aviso: folha de assinatura pág. 9 sem rubrica visual.",
          camposExtraidos: [
            { campo: "Contrato / Origem", valor: "095/2026 · Dispensa 034/2026 (typo 'DISPESA' corrigido)" },
            { campo: "Contratado", valor: "PASSOS E GALVAO LTDA · CNPJ Filial 03.474.477/0002-88" },
            { campo: "Valor / Vigência", valor: "R$ 34.931,00 · 14/10/2026 a 14/10/2027" },
            { campo: "Fiscal Sugerido", valor: "Gleyce Carolyne Moraes Lima" },
            { campo: "Dotação (Cláusula 8ª)", valor: "02 08 01 · 04.122.0008.2008.0000 · 3.3.90.30" }
          ]
        }
      ],

      arquivoFaltantePortal: {
        titulo: "Certidões iniciais (CNDs) e comprovante DOP não localizados nos portais",
        motivo: "Opcional: você pode anexar as CNDs iniciais ou o recorte do Diário Oficial (DOP) para já popular o monitor de vencimentos do M2."
      },

      instrumentos: [
        {
          id: "inst-095",
          numero: "Contrato 095/2026",
          tceCw: "CW-023723/26",
          fornecedor: "PASSOS E GALVAO LTDA (ZILDA VARIEDADES - EPP)",
          cnpj: "03.474.477/0002-88",
          email: "contato@zildavariedades.com.br",
          valorGlobal: 34931.00,
          fiscalSugerido: "Gleyce Carolyne Moraes Lima",
          portariaNumero: "",
          portariaArquivo: null,
          status: "EM_REVISAO",
          divergencias: [
            {
              id: "div-095-1",
              campo: "Prazo de Pagamento (Cláusula 5.1 × 5.10)",
              bboxId: "blk-095-cl5",
              descricao: "Cláusula 5.1 cita 10 dias após fatura; Cláusula 5.10 e TR definem 30 dias após liquidação.",
              opcoes: [
                { fonte: "CL_5_1", label: "Cláusula 5.1", valor: "10 dias após fatura" },
                { fonte: "CL_5_10", label: "Cláusula 5.10 + TR", valor: "30 dias após liquidação" }
              ],
              escolhido: "CL_5_10"
            },
            {
              id: "div-095-2",
              campo: "Data-base do Reajuste (IGP-M)",
              bboxId: "blk-095-cl6",
              descricao: "Cláusula 6.1 cita 'data do orçamento estimado' sem informar a data.",
              opcoes: [
                { fonte: "ORCAMENTO", label: "Data do Orçamento", valor: "01/10/2026" },
                { fonte: "ASSINATURA", label: "Data da Assinatura", valor: "14/10/2026" }
              ],
              escolhido: null
            }
          ],
          itens: [
            { num: 1, desc: "Batedeira na solapa MPV 0076L", und: "UND", marca: "-", qtd: 100, unit: 12.50, saldoLegado: 0, nota: "Unidade herdada do TR" },
            { num: 2, desc: "Bola Master", und: "UND", marca: "Master", qtd: 500, unit: 6.65, saldoLegado: 0, nota: "Unidade herdada do TR" },
            { num: 3, desc: "Boneca Totsy 113 frases c/ cabelo 331", und: "UND", marca: "Totsy", qtd: 5, unit: 65.50, saldoLegado: 0, nota: "Unidade herdada do TR" },
            { num: 4, desc: "Brinquedo boneca de plástico ZD10215", und: "UND", marca: "-", qtd: 450, unit: 29.99, saldoLegado: 0, nota: "Unidade herdada do TR" },
            { num: 5, desc: "Brinquedo boneca fashion 809A ZD10032", und: "UND", marca: "-", qtd: 400, unit: 11.00, saldoLegado: 0, nota: "Unidade herdada do TR" }
          ],
          evidencias: [
            { id: "blk-095-cl5", titulo: "Contrato 095 · Pág. 3 · Cláusula 5ª", texto: "5.1. O pagamento será efetivado em até 10 dias após a fatura... 5.10. O pagamento será efetuado em até 30 dias da liquidação." },
            { id: "blk-095-cl6", titulo: "Contrato 095 · Pág. 3 · Cláusula 6ª", texto: "6.1. Fixos e irreajustáveis por 1 ano contado da data do orçamento estimado. 6.2. Índice IGP-M." }
          ]
        }
      ]
    }
  ],

  aiConfig: {
    versaoAtiva: "v4",
    llmExtracao: "anthropic/claude-sonnet-4",
    llmFallback: "google/gemini-2.5-pro",
    escadaOcr: [
      { id: "glm-ocr", nome: "GLM-OCR (Z.ai → futuro vLLM)", custo: "R$ 0,004/pág", ativo: true },
      { id: "deepseek-ocr", nome: "DeepSeek OCR (LiteLLM)", custo: "R$ 0,012/pág", ativo: true },
      { id: "mistral-ocr", nome: "Mistral OCR 3 (400 DPI)", custo: "R$ 0,035/pág", ativo: true }
    ]
  }
};
