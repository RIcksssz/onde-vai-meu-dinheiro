// Funções puras: dinheiro, datas, totais, palavras e backup. Sem acesso à tela.
(function () {
  "use strict";

  const APP_ID = "ondevaimeudinheiro";
  const VERSAO = 2;
  const VALOR_MAXIMO = 99999999999; // em centavos
  const TIPOS = ["gasto", "ganho"];

  const CATEGORIAS = {
    gasto: [
      { id: "alimentacao", nome: "Alimentação", cor: "#257de0" },
      { id: "moradia", nome: "Moradia", cor: "#f47230" },
      { id: "transporte", nome: "Transporte", cor: "#00b894" },
      { id: "lazer", nome: "Lazer", cor: "#f2a600" },
      { id: "saude", nome: "Saúde", cor: "#ee7fac" },
      { id: "compras", nome: "Compras", cor: "#008a17" },
      { id: "outros", nome: "Outros", cor: "#7a8494" },
    ],
    ganho: [
      { id: "salario", nome: "Salário", cor: "#006c10" },
      { id: "extra", nome: "Trabalho extra", cor: "#006c10" },
      { id: "rendimentos", nome: "Rendimentos", cor: "#006c10" },
      { id: "outros_ganhos", nome: "Outros ganhos", cor: "#006c10" },
    ],
  };

  // Palavras que sugerem uma categoria de gasto. Escritas sem acento e em minúsculas.
  const PALAVRAS_PADRAO = {
    alimentacao: [
      "ifood", "i food", "rappi", "uber eats", "ubereats", "ze delivery", "aiqfome",
      "restaurante", "lanchonete", "lanche", "marmita", "comida", "almoco", "jantar", "cafe da manha",
      "mercado", "supermercado", "atacadao", "assai", "carrefour", "padaria", "acougue", "hortifruti",
      "pizza", "pizzaria", "hamburguer", "burger", "burger king", "mcdonalds", "mc donalds", "subway",
      "sushi", "pastel", "coxinha", "esfiha", "churrasco", "salgado",
      "pao", "arroz", "feijao", "macarrao", "carne", "frango", "peixe", "leite", "queijo", "ovo",
      "fruta", "verdura", "legumes", "salada",
      "cafe", "cafeteria", "acai", "sorvete", "chocolate", "bolo", "doce", "suco", "refrigerante", "cerveja",
    ],
    moradia: ["aluguel", "condominio", "iptu", "luz", "conta de luz", "energia", "conta de agua", "internet", "gas"],
    transporte: ["uber", "99", "99pop", "99 pop", "taxi", "onibus", "metro", "gasolina", "etanol", "combustivel", "estacionamento", "pedagio"],
    lazer: ["cinema", "netflix", "spotify", "show", "ingresso", "bar"],
    saude: ["farmacia", "drogaria", "remedio", "medico", "dentista", "consulta", "exame", "academia"],
    compras: ["amazon", "shopee", "mercado livre", "shein", "roupa", "tenis", "sapato"],
  };

  const SEMENTE = new Map();
  for (const [id, termos] of Object.entries(PALAVRAS_PADRAO)) {
    for (const termo of termos) SEMENTE.set(termo, id);
  }

  const MESES = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
  ];

  const formatador = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

  function categoria(id) {
    return [...CATEGORIAS.gasto, ...CATEGORIAS.ganho].find((c) => c.id === id) || null;
  }

  // "12,50", "1.234,56", "1.234" ou "12.50" viram centavos (zero ou mais). Inválido: null.
  function lerCentavos(t) {
    let reais;
    let centavos = "";
    let m;

    if ((m = t.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/))) {
      reais = m[1].replace(/\./g, "");
      centavos = m[2] || "";
    } else if ((m = t.match(/^(\d+)\.(\d{1,2})$/))) {
      reais = m[1];
      centavos = m[2];
    } else {
      return null;
    }

    const total = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
    return total <= VALOR_MAXIMO ? total : null;
  }

  function semMoeda(texto) {
    return String(texto).replace(/R\$/i, "").replace(/\s/g, "");
  }

  // Valor de um gasto ou ganho: precisa ser maior que zero.
  function parseValor(texto) {
    return lerCentavos(semMoeda(texto)) || null;
  }

  // Saldo: pode ser zero ou negativo.
  function parseSaldo(texto) {
    const t = semMoeda(texto);
    const negativo = t.startsWith("-");
    const total = lerCentavos(negativo ? t.slice(1) : t);
    if (total === null) return null;
    return negativo && total ? -total : total;
  }

  function formatBRL(centavos) {
    return formatador.format(centavos / 100);
  }

  function doisDigitos(n) {
    return String(n).padStart(2, "0");
  }

  // Data local no formato AAAA-MM-DD.
  function dataLocal(d) {
    return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
  }

  function dataValida(texto) {
    const m = typeof texto === "string" && texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return false;
    const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (ano < 1900) return false;
    const d = new Date(Date.UTC(ano, mes - 1, dia));
    return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  }

  // "2026-11-01" vira "01/11". Não usa Date, para o fuso não mudar o dia.
  function dataCurta(data) {
    return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
  }

  function mesDe(data) {
    return data.slice(0, 7);
  }

  function somaMes(mes, delta) {
    const [ano, m] = mes.split("-").map(Number);
    const indice = ano * 12 + (m - 1) + delta;
    return `${Math.floor(indice / 12)}-${doisDigitos((indice % 12) + 1)}`;
  }

  function nomeMes(mes) {
    const [ano, m] = mes.split("-").map(Number);
    return `${MESES[m - 1]} de ${ano}`;
  }

  // Mais recentes primeiro.
  function doMes(lancamentos, mes) {
    return lancamentos
      .filter((l) => mesDe(l.data) === mes)
      .sort((a, b) => b.data.localeCompare(a.data));
  }

  function soma(lancamentos, tipo) {
    return lancamentos.reduce((total, l) => (l.tipo === tipo ? total + l.valor : total), 0);
  }

  // Ganhos menos gastos até a data (inclusive).
  function movimento(lancamentos, ate) {
    const passados = lancamentos.filter((l) => l.data <= ate);
    return soma(passados, "ganho") - soma(passados, "gasto");
  }

  // Saldo na data, ou null se a pessoa ainda não informou.
  function saldoEm(dados, data) {
    return dados.saldoInicial === null ? null : dados.saldoInicial + movimento(dados.lancamentos, data);
  }

  // Saldo inicial que faz o saldo na data ser o valor informado.
  function saldoInicialPara(informado, lancamentos, data) {
    return informado - movimento(lancamentos, data);
  }

  // Só categorias com gasto, da maior para a menor.
  function totaisPorCategoria(lancamentos) {
    const total = soma(lancamentos, "gasto");
    return CATEGORIAS.gasto
      .map((c) => {
        const itens = lancamentos.filter((l) => l.categoria === c.id);
        const parcial = soma(itens, "gasto");
        return {
          categoria: c,
          total: parcial,
          quantidade: itens.length,
          fracao: total ? parcial / total : 0,
        };
      })
      .filter((t) => t.quantidade > 0)
      .sort((a, b) => b.total - a.total);
  }

  function formatPercentual(fracao) {
    if (fracao > 0 && fracao < 0.01) return "menos de 1%";
    if (fracao < 1 && fracao > 0.99) return "mais de 99%";
    return `${Math.round(fracao * 100)}%`;
  }

  // "Pão do McDonald's!" vira "pao do mcdonalds".
  function normalizar(texto) {
    return String(texto)
      .normalize("NFD")
      .replace(/[̀-ͯ'’]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // Procura uma palavra conhecida na descrição. `salvas` guarda as respostas da
  // pessoa: id da categoria (respondeu sim) ou null (respondeu não).
  // Devolve { termo, categoria, salva } ou null.
  function sugerir(descricao, salvas) {
    const texto = ` ${normalizar(descricao)} `;
    const respondeu = (termo) => Object.hasOwn(salvas, termo);
    const achados = [];

    for (const termo of new Set([...SEMENTE.keys(), ...Object.keys(salvas)])) {
      let posicao = texto.indexOf(` ${termo} `);
      if (posicao < 0) posicao = texto.indexOf(` ${termo}s `); // plural simples
      if (posicao >= 0) achados.push({ termo, posicao });
    }

    const candidatos = achados
      // "uber" não vale quando o texto tem "uber eats".
      .filter((a) => !achados.some((b) => b !== a && ` ${b.termo} `.includes(` ${a.termo} `)))
      .filter((a) => !(respondeu(a.termo) && salvas[a.termo] === null))
      .map((a) => ({
        termo: a.termo,
        posicao: a.posicao,
        salva: respondeu(a.termo),
        categoria: respondeu(a.termo) ? salvas[a.termo] : SEMENTE.get(a.termo),
      }))
      // Resposta salva primeiro, depois o termo mais longo, depois o que aparece antes.
      .sort((a, b) => b.salva - a.salva || b.termo.length - a.termo.length || a.posicao - b.posicao);

    if (!candidatos.length) return null;
    const { termo, categoria: id, salva } = candidatos[0];
    return { termo, categoria: id, salva };
  }

  // Devolve uma cópia limpa do lançamento, ou null se algum campo for inválido.
  function validarLancamento(l) {
    if (!l || typeof l !== "object") return null;
    if (typeof l.id !== "string" || !l.id) return null;
    if (!TIPOS.includes(l.tipo)) return null;
    if (!Number.isInteger(l.valor) || l.valor <= 0 || l.valor > VALOR_MAXIMO) return null;
    if (!CATEGORIAS[l.tipo].some((c) => c.id === l.categoria)) return null;
    if (!dataValida(l.data)) return null;
    if (typeof l.descricao !== "string") return null;
    return {
      id: l.id,
      tipo: l.tipo,
      valor: l.valor,
      categoria: l.categoria,
      data: l.data,
      descricao: l.descricao.slice(0, 120),
    };
  }

  function dadosVazios() {
    return { lancamentos: [], saldoInicial: null, palavras: {} };
  }

  function exportar(dados) {
    return JSON.stringify({ app: APP_ID, versao: VERSAO, ...dados }, null, 2);
  }

  function palavraValida([termo, id]) {
    return (
      termo !== "" &&
      termo === normalizar(termo) &&
      (id === null || CATEGORIAS.gasto.some((c) => c.id === id))
    );
  }

  // Aceita o formato atual e o da versão 1, que só tinha gastos.
  function lerBackup(texto) {
    let bruto;
    try {
      bruto = JSON.parse(texto);
    } catch {
      throw new Error("O arquivo não é um JSON válido.");
    }

    const antigo = bruto && bruto.versao === 1;
    const lista = bruto && (antigo ? bruto.gastos : bruto.lancamentos);
    if (!bruto || bruto.app !== APP_ID || ![1, VERSAO].includes(bruto.versao) || !Array.isArray(lista)) {
      throw new Error("O arquivo não é um backup deste aplicativo.");
    }

    const lancamentos = lista.map((item, i) => {
      const limpo = validarLancamento(antigo && item ? { ...item, tipo: "gasto" } : item);
      if (!limpo) throw new Error(`O lançamento ${i + 1} do arquivo está incompleto ou inválido.`);
      return limpo;
    });
    if (antigo) return { ...dadosVazios(), lancamentos };

    const { saldoInicial, palavras } = bruto;
    if (saldoInicial !== null && !Number.isSafeInteger(saldoInicial)) {
      throw new Error("O saldo do arquivo é inválido.");
    }
    if (!palavras || typeof palavras !== "object" || Array.isArray(palavras) || !Object.entries(palavras).every(palavraValida)) {
      throw new Error("As palavras salvas do arquivo são inválidas.");
    }
    return { lancamentos, saldoInicial, palavras: { ...palavras } };
  }

  // Junta por id. O que vem do arquivo substitui o que tiver o mesmo id.
  function importar(texto, atuais) {
    const arquivo = lerBackup(texto);
    const porId = new Map(atuais.lancamentos.map((l) => [l.id, l]));
    let novos = 0;
    let atualizados = 0;
    for (const l of arquivo.lancamentos) {
      const antigo = porId.get(l.id);
      if (!antigo) novos++;
      else if (JSON.stringify(validarLancamento(antigo)) !== JSON.stringify(l)) atualizados++;
      porId.set(l.id, l);
    }
    const temSaldo = arquivo.saldoInicial !== null;
    return {
      dados: {
        lancamentos: [...porId.values()],
        saldoInicial: temSaldo ? arquivo.saldoInicial : atuais.saldoInicial,
        palavras: { ...atuais.palavras, ...arquivo.palavras },
      },
      novos,
      atualizados,
      trocaSaldo: temSaldo && atuais.saldoInicial !== null && arquivo.saldoInicial !== atuais.saldoInicial,
    };
  }

  const api = {
    APP_ID,
    CATEGORIAS,
    categoria,
    parseValor,
    parseSaldo,
    formatBRL,
    dataLocal,
    dataValida,
    dataCurta,
    mesDe,
    somaMes,
    nomeMes,
    doMes,
    soma,
    saldoEm,
    saldoInicialPara,
    totaisPorCategoria,
    formatPercentual,
    normalizar,
    sugerir,
    validarLancamento,
    dadosVazios,
    exportar,
    lerBackup,
    importar,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.Gastos = api;
})();
