const test = require("node:test");
const assert = require("node:assert");
const G = require("./lib.js");

const gasto = (id, valor, categoria, data) => ({ id, tipo: "gasto", valor, categoria, data, descricao: "" });
const ganho = (id, valor, data) => ({ id, tipo: "ganho", valor, categoria: "salario", data, descricao: "" });
const dados = (lancamentos, saldoInicial = null, palavras = {}) => ({ lancamentos, saldoInicial, palavras });

test("parseValor aceita os formatos brasileiros", () => {
  assert.strictEqual(G.parseValor("12,50"), 1250);
  assert.strictEqual(G.parseValor("12,5"), 1250);
  assert.strictEqual(G.parseValor("12"), 1200);
  assert.strictEqual(G.parseValor("1.234,56"), 123456);
  assert.strictEqual(G.parseValor("1234,56"), 123456);
  assert.strictEqual(G.parseValor("1.234"), 123400);
  assert.strictEqual(G.parseValor("12.50"), 1250);
  assert.strictEqual(G.parseValor("R$ 0,05"), 5);
  assert.strictEqual(G.parseValor("19,99"), 1999);
});

test("parseValor recusa entradas ambíguas ou inválidas", () => {
  for (const ruim of ["", "0", "0,00", "-5", "abc", "12,345", "1,234.56", "1.23,4", "1e5", "999999999999"]) {
    assert.strictEqual(G.parseValor(ruim), null, ruim);
  }
});

test("parseSaldo aceita zero e negativo", () => {
  assert.strictEqual(G.parseSaldo("0"), 0);
  assert.strictEqual(G.parseSaldo("-0"), 0);
  assert.strictEqual(G.parseSaldo("-1.200,50"), -120050);
  assert.strictEqual(G.parseSaldo("R$ -10"), -1000);
  assert.strictEqual(G.parseSaldo("350,00"), 35000);
  for (const ruim of ["", "-", "--5", "5-", "abc"]) assert.strictEqual(G.parseSaldo(ruim), null, ruim);
});

test("datas não mudam de dia nem de mês", () => {
  assert.strictEqual(G.mesDe("2026-11-01"), "2026-11");
  assert.strictEqual(G.dataCurta("2026-11-01"), "01/11");
  assert.strictEqual(G.dataLocal(new Date(2026, 0, 1, 23, 59)), "2026-01-01");
  assert.ok(G.dataValida("2028-02-29"));
  assert.ok(!G.dataValida("2026-02-29"));
  assert.ok(!G.dataValida("2026-13-01"));
  assert.ok(!G.dataValida(""));
});

test("somaMes atravessa o ano", () => {
  assert.strictEqual(G.somaMes("2026-12", 1), "2027-01");
  assert.strictEqual(G.somaMes("2026-01", -1), "2025-12");
  assert.strictEqual(G.nomeMes("2026-03"), "março de 2026");
});

test("totais por categoria ignoram ganhos", () => {
  const lista = [
    gasto("a", 1000, "lazer", "2026-11-01"),
    gasto("b", 5000, "moradia", "2026-11-30"),
    gasto("c", 2500, "lazer", "2026-11-15"),
    gasto("d", 9999, "lazer", "2026-10-31"),
    ganho("e", 80000, "2026-11-05"),
  ];
  const mes = G.doMes(lista, "2026-11");
  assert.deepStrictEqual(mes.map((l) => l.id), ["b", "c", "e", "a"]);
  assert.strictEqual(G.soma(mes, "gasto"), 8500);
  assert.strictEqual(G.soma(mes, "ganho"), 80000);

  const totais = G.totaisPorCategoria(mes);
  assert.deepStrictEqual(totais.map((t) => [t.categoria.id, t.total, t.quantidade]), [
    ["moradia", 5000, 1],
    ["lazer", 3500, 2],
  ]);
  assert.strictEqual(totais.reduce((s, t) => s + t.fracao, 0), 1);
});

test("saldo informado hoje acompanha os próximos lançamentos", () => {
  const antes = [gasto("a", 3000, "lazer", "2026-11-10")];
  const inicial = G.saldoInicialPara(100000, antes, "2026-11-28");
  assert.strictEqual(G.saldoEm(dados(antes, inicial), "2026-11-28"), 100000);

  const depois = [
    ...antes,
    ganho("b", 20000, "2026-11-28"),
    gasto("c", 500, "lazer", "2026-11-28"),
    gasto("futuro", 99999, "moradia", "2026-12-05"),
  ];
  assert.strictEqual(G.saldoEm(dados(depois, inicial), "2026-11-28"), 119500);
  assert.strictEqual(G.saldoEm(dados(depois, inicial), "2026-12-05"), 19501);
  assert.strictEqual(G.saldoEm(dados(depois), "2026-11-28"), null);
});

test("sugere a categoria pelas palavras", () => {
  const cat = (texto, salvas = {}) => G.sugerir(texto, salvas)?.categoria ?? null;
  assert.strictEqual(cat("Pedido iFood"), "alimentacao");
  assert.strictEqual(cat("Pão na chapa"), "alimentacao");
  assert.strictEqual(cat("2 PIZZAS"), "alimentacao");
  assert.strictEqual(cat("McDonald's"), "alimentacao");
  assert.strictEqual(cat("Uber Eats"), "alimentacao");
  assert.strictEqual(cat("uber para o trabalho"), "transporte");
  assert.strictEqual(cat("corrida 99"), "transporte");
  assert.strictEqual(cat("Mercado Livre"), "compras");
  assert.strictEqual(cat("mercado do mês"), "alimentacao");
  assert.strictEqual(cat("barbeiro"), null); // "bar" só como palavra inteira
  assert.strictEqual(cat("R$ 1999"), null);
  assert.strictEqual(cat(""), null);
});

test("respostas salvas valem mais que a lista padrão", () => {
  assert.deepStrictEqual(G.sugerir("ifood", {}), { termo: "ifood", categoria: "alimentacao", salva: false });
  assert.deepStrictEqual(G.sugerir("ifood", { ifood: "alimentacao" }), { termo: "ifood", categoria: "alimentacao", salva: true });
  assert.strictEqual(G.sugerir("ifood", { ifood: "lazer" }).categoria, "lazer");
  assert.strictEqual(G.sugerir("ifood", { ifood: null }), null);
  // Recusar a frase não faz a palavra de dentro voltar.
  assert.strictEqual(G.sugerir("mercado livre", { "mercado livre": null }), null);
  // Recusar uma palavra não bloqueia as outras.
  assert.strictEqual(G.sugerir("cinema e jantar", { jantar: null }).termo, "cinema");
  // Salvar "uber" não captura "uber eats".
  assert.strictEqual(G.sugerir("uber eats", { uber: "transporte" }).categoria, "alimentacao");
});

test("exportar e importar devolve os mesmos dados", () => {
  const d = dados([gasto("a", 1250, "saude", "2026-11-02"), ganho("b", 500, "2026-11-03")], -200, { ifood: "alimentacao", uber: null });
  const r = G.importar(G.exportar(d), G.dadosVazios());
  assert.deepStrictEqual(r.dados, d);
  assert.strictEqual(r.novos, 2);
  assert.strictEqual(r.trocaSaldo, false);
});

test("dados da versão 1 continuam sendo lidos", () => {
  const v1 = JSON.stringify({
    app: G.APP_ID,
    versao: 1,
    gastos: [{ id: "a", valor: 1250, categoria: "saude", data: "2026-11-02", descricao: "x" }],
  });
  assert.deepStrictEqual(G.lerBackup(v1), {
    lancamentos: [{ id: "a", tipo: "gasto", valor: 1250, categoria: "saude", data: "2026-11-02", descricao: "x" }],
    saldoInicial: null,
    palavras: {},
  });
  const atuais = dados([], 700, { ifood: "alimentacao" });
  const r = G.importar(v1, atuais);
  assert.strictEqual(r.dados.saldoInicial, 700);
  assert.deepStrictEqual(r.dados.palavras, atuais.palavras);
});

test("importar junta por id sem apagar o que já existe", () => {
  const atuais = dados([gasto("a", 100, "lazer", "2026-11-01"), gasto("b", 200, "lazer", "2026-11-01")], 10);
  const arquivo = dados([gasto("b", 300, "lazer", "2026-11-01"), gasto("c", 400, "lazer", "2026-11-01")], 20);
  const r = G.importar(G.exportar(arquivo), atuais);
  assert.deepStrictEqual(r.dados.lancamentos.map((l) => [l.id, l.valor]), [["a", 100], ["b", 300], ["c", 400]]);
  assert.strictEqual(r.novos, 1);
  assert.strictEqual(r.atualizados, 1);
  assert.strictEqual(r.trocaSaldo, true);
});

test("importar recusa o arquivo inteiro se algo for inválido", () => {
  const vazio = G.dadosVazios();
  assert.throws(() => G.importar("nada", vazio), /JSON/);
  assert.throws(() => G.importar('{"lancamentos":[]}', vazio), /backup/);
  const ok = gasto("a", 100, "lazer", "2026-11-01");
  const ruins = [
    [dados([ok, { ...ok, id: "b", valor: 1.5 }]), /lançamento 2/],
    [dados([{ ...ok, categoria: "salario" }]), /lançamento 1/],
    [dados([], "10"), /saldo/],
    [dados([], null, { ifood: "salario" }), /palavras/],
    [dados([], null, { "iFood!": "lazer" }), /palavras/],
  ];
  for (const [d, erro] of ruins) assert.throws(() => G.importar(G.exportar(d), vazio), erro);
});
