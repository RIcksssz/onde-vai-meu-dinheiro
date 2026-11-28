// Armazenamento no navegador e desenho da tela. Texto do usuário só entra via textContent.
(function () {
  "use strict";

  const G = globalThis.Gastos;
  // O nome da chave não muda entre versões, para os dados antigos continuarem aparecendo.
  const CHAVE = `${G.APP_ID}:v1`;
  const $ = (id) => document.getElementById(id);

  const campos = {
    valor: $("valor"),
    categoria: $("categoria"),
    data: $("data"),
    descricao: $("descricao"),
  };

  let dados = G.dadosVazios();
  let mes = G.mesDe(hoje());
  let filtro = null; // id da categoria filtrada
  let editando = null; // id do lançamento em edição
  let categoriaManual = false; // a pessoa escolheu a categoria: não mexer
  let sugestao = null; // pergunta em aberto
  let ajustandoSaldo = false;
  let bloqueado = false; // não grava se os dados salvos não puderam ser preservados

  function hoje() {
    return G.dataLocal(new Date());
  }

  function avisar(texto) {
    $("aviso").textContent = texto;
    $("aviso").hidden = false;
  }

  function carregar() {
    let bruto = null;
    try {
      bruto = localStorage.getItem(CHAVE);
      if (bruto === null) return G.dadosVazios();
      return G.lerBackup(bruto);
    } catch {
      // Guarda uma cópia do que estava salvo antes de qualquer nova gravação.
      try {
        if (bruto === null) throw new Error("sem acesso");
        localStorage.setItem(`${CHAVE}:ilegivel:${Date.now()}`, bruto);
        avisar("Os dados salvos neste navegador não puderam ser lidos. Uma cópia foi guardada. Se você tiver um backup, restaure agora.");
      } catch {
        bloqueado = true;
        avisar("O navegador não liberou o armazenamento. Nada do que você digitar será salvo.");
      }
      return G.dadosVazios();
    }
  }

  // Grava primeiro; a tela só muda se a gravação funcionar.
  function salvar(mudancas) {
    const novos = { ...dados, ...mudancas };
    if (!bloqueado) {
      try {
        localStorage.setItem(CHAVE, G.exportar(novos));
      } catch {
        avisar("Não foi possível salvar. O armazenamento do navegador pode estar cheio ou bloqueado.");
        return false;
      }
    }
    dados = novos;
    return true;
  }

  function criar(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  function novoId() {
    return globalThis.crypto && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function plural(n, um, varios) {
    return `${n} ${n === 1 ? um : varios}`;
  }

  // ---------- Tela ----------

  function desenharResumo(lancamentos, totais) {
    const resumo = $("resumo");
    const frase = criar("p", "frase");
    const forte = (t) => criar("strong", "", t);
    resumo.replaceChildren(frase);

    if (!lancamentos.length) {
      frase.append(`Nada anotado em ${G.nomeMes(mes)}.`);
      return;
    }

    const saiu = G.soma(lancamentos, "gasto");
    const entrou = G.soma(lancamentos, "ganho");

    if (!saiu) {
      frase.append("Em ", G.nomeMes(mes), " entraram ", forte(G.formatBRL(entrou)), " e nenhum gasto foi anotado.");
    } else {
      const maior = totais[0];
      frase.append("Em ", G.nomeMes(mes), " você gastou ", forte(G.formatBRL(saiu)), ". ");
      if (totais.length === 1) {
        frase.append("Tudo foi para ", forte(maior.categoria.nome), ".");
      } else {
        const empate = totais[1].total === maior.total;
        frase.append(
          empate ? "Uma das maiores partes foi para " : "A maior parte foi para ",
          forte(maior.categoria.nome),
          ` (${G.formatPercentual(maior.fracao)}).`,
        );
      }
    }

    const quadro = criar("dl", "totais");
    const sobra = entrou - saiu;
    for (const [rotulo, valor] of [
      ["Entrou", entrou],
      ["Saiu", saiu],
      [sobra < 0 ? "Faltou" : "Sobrou", Math.abs(sobra)],
    ]) {
      const item = criar("div");
      item.append(criar("dt", "", rotulo), criar("dd", "", G.formatBRL(valor)));
      quadro.append(item);
    }
    resumo.append(quadro);

    const anterior = G.soma(G.doMes(dados.lancamentos, G.somaMes(mes, -1)), "gasto");
    if (saiu && anterior) {
      const diferenca = saiu - anterior;
      const nome = G.nomeMes(G.somaMes(mes, -1));
      resumo.append(criar("p", "detalhe", diferenca === 0
        ? `Mesmo total de gastos de ${nome}.`
        : `Você gastou ${G.formatBRL(Math.abs(diferenca))} a ${diferenca > 0 ? "mais" : "menos"} que em ${nome}.`));
    }
  }

  function desenharSaldo() {
    const saldo = G.saldoEm(dados, hoje());
    const definido = saldo !== null;
    const aberto = !definido || ajustandoSaldo;

    $("saldo-valor").hidden = !definido;
    $("saldo-valor").textContent = definido ? G.formatBRL(saldo) : "";
    $("saldo-valor").classList.toggle("negativo", definido && saldo < 0);
    $("saldo-ajuda").textContent = definido
      ? "Conta os ganhos e gastos até hoje. Se anotar algo antigo que já estava descontado, ajuste o saldo."
      : "Informe uma vez. Depois o saldo muda sozinho a cada ganho ou gasto.";
    $("saldo-form").hidden = !aberto;
    $("saldo-cancelar").hidden = !definido;
    $("saldo-ajustar").hidden = aberto;
  }

  function desenharGrafico(totais) {
    const itens = totais.map((t) => {
      const botao = criar("button");
      botao.type = "button";
      botao.dataset.categoria = t.categoria.id;
      botao.setAttribute("aria-pressed", String(filtro === t.categoria.id));
      botao.title = `${plural(t.quantidade, "gasto", "gastos")} em ${t.categoria.nome}. Clique para filtrar.`;

      const legenda = criar("span", "legenda");
      legenda.append(
        criar("span", "nome", t.categoria.nome),
        criar("span", "percentual", G.formatPercentual(t.fracao)),
        criar("span", "valor", G.formatBRL(t.total)),
      );

      const trilho = criar("span", "trilho");
      const barra = criar("span", "preenchimento");
      barra.style.width = `${(t.total / totais[0].total) * 100}%`;
      barra.style.background = t.categoria.cor;
      trilho.append(barra);

      botao.append(legenda, trilho);
      const li = criar("li");
      li.append(botao);
      return li;
    });
    $("grafico").replaceChildren(...itens);
    $("grafico-vazio").textContent = totais.length
      ? ""
      : "As barras aparecem aqui quando você adicionar um gasto.";
  }

  function desenharLista(lancamentos) {
    const visiveis = filtro ? lancamentos.filter((l) => l.categoria === filtro) : lancamentos;
    const itens = visiveis.map((l) => {
      const cat = G.categoria(l.categoria);
      const ganho = l.tipo === "ganho";
      const valor = `${ganho ? "+ " : ""}${G.formatBRL(l.valor)}`;
      const li = criar("li", ganho ? "ganho" : "");

      const texto = criar("div", "texto");
      const tipo = criar("div", "tipo");
      const ponto = criar("span", "ponto");
      ponto.style.background = cat.cor;
      tipo.append(ponto, ganho ? `Ganho: ${cat.nome}` : cat.nome);
      texto.append(criar("div", "", l.descricao || "Sem descrição"), tipo);

      const botoes = criar("div", "botoes");
      for (const [acao, rotulo] of [["editar", "Editar"], ["excluir", "Excluir"]]) {
        const b = criar("button", "link", rotulo);
        b.type = "button";
        b.dataset.acao = acao;
        b.dataset.id = l.id;
        b.setAttribute("aria-label", `${rotulo} ${l.descricao || cat.nome}, ${valor}`);
        botoes.append(b);
      }

      li.append(criar("span", "dia", G.dataCurta(l.data)), texto, criar("span", "valor", valor), botoes);
      return li;
    });

    $("lista").replaceChildren(...itens);
    $("lista-titulo").textContent = filtro ? `Lançamentos em ${G.categoria(filtro).nome}` : "Lançamentos";
    $("limpar-filtro").hidden = !filtro;
    $("lista-vazia").textContent = visiveis.length ? "" : "Nada por aqui neste mês.";
  }

  function desenharPalavras() {
    const salvas = Object.entries(dados.palavras).sort(([a], [b]) => a.localeCompare(b));
    $("palavras-painel").hidden = !salvas.length;
    $("palavras-total").textContent = `Palavras salvas (${salvas.length})`;
    $("palavras").replaceChildren(...salvas.map(([termo, id]) => {
      const li = criar("li");
      const texto = criar("span");
      texto.append(criar("strong", "", termo), id ? `: ${G.categoria(id).nome}` : ": não perguntar");
      const botao = criar("button", "link", "Esquecer");
      botao.type = "button";
      botao.dataset.termo = termo;
      botao.setAttribute("aria-label", `Esquecer a palavra ${termo}`);
      li.append(texto, botao);
      return li;
    }));
  }

  function desenhar() {
    const lancamentos = G.doMes(dados.lancamentos, mes);
    if (filtro && !lancamentos.some((l) => l.categoria === filtro)) filtro = null;
    const totais = G.totaisPorCategoria(lancamentos);

    $("mes-nome").textContent = G.nomeMes(mes);
    $("mes-anterior").disabled = mes <= "1900-01";
    $("mes-seguinte").disabled = mes >= "9999-12";
    $("exportar").disabled =
      !dados.lancamentos.length && dados.saldoInicial === null && !Object.keys(dados.palavras).length;
    desenharResumo(lancamentos, totais);
    desenharSaldo();
    desenharGrafico(totais);
    desenharLista(lancamentos);
    desenharPalavras();
  }

  // ---------- Formulário de gasto ou ganho ----------

  function tipoAtual() {
    return $("form").elements.tipo.value;
  }

  function definirTipo(tipo) {
    $("form").elements.tipo.value = tipo;
    campos.categoria.replaceChildren(...G.CATEGORIAS[tipo].map((c) => new Option(c.nome, c.id)));
    campos.descricao.placeholder = tipo === "ganho" ? "Ex.: salário de novembro" : "Ex.: pedido no iFood";
    $("form-titulo").textContent = `${editando ? "Editar" : "Novo"} ${tipo}`;
    $("salvar").textContent = editando ? "Salvar alterações" : `Adicionar ${tipo}`;
  }

  // Lê a descrição: usa a resposta salva ou pergunta se pode usar a categoria.
  function avaliarDescricao() {
    sugestao = null;
    if (!categoriaManual && tipoAtual() === "gasto") {
      const achado = G.sugerir(campos.descricao.value, dados.palavras);
      campos.categoria.value = achado && achado.salva ? achado.categoria : G.CATEGORIAS.gasto[0].id;
      if (achado && !achado.salva) sugestao = achado;
    }
    $("sugestao").hidden = !sugestao;
    $("sugestao-texto").textContent = sugestao
      ? `Você escreveu "${sugestao.termo}". Adicionar em ${G.categoria(sugestao.categoria).nome}?`
      : "";
  }

  function responderSugestao(aceitou) {
    if (!sugestao) return;
    const resposta = aceitou ? sugestao.categoria : null;
    if (!salvar({ palavras: { ...dados.palavras, [sugestao.termo]: resposta } })) return;
    limparErro();
    avaliarDescricao();
    desenhar();
    campos.descricao.focus();
  }

  function limparErro() {
    $("form-status").textContent = "";
    $("form-erro").textContent = "";
    campos.valor.removeAttribute("aria-invalid");
    campos.data.removeAttribute("aria-invalid");
  }

  function erroNoCampo(campo, texto) {
    $("form-erro").textContent = texto;
    campo.setAttribute("aria-invalid", "true");
    campo.focus();
  }

  function modoNovo() {
    // Depois de uma edição, a data volta para hoje.
    if (editando) campos.data.value = hoje();
    editando = null;
    categoriaManual = false;
    campos.valor.value = "";
    campos.descricao.value = "";
    $("cancelar").hidden = true;
    definirTipo("gasto");
    avaliarDescricao();
    limparErro();
  }

  function editar(l) {
    editando = l.id;
    categoriaManual = true;
    definirTipo(l.tipo);
    campos.valor.value = (l.valor / 100).toFixed(2).replace(".", ",");
    campos.categoria.value = l.categoria;
    campos.data.value = l.data;
    campos.descricao.value = l.descricao;
    $("cancelar").hidden = false;
    avaliarDescricao();
    limparErro();
    campos.valor.focus();
  }

  $("form").addEventListener("submit", (evento) => {
    evento.preventDefault();
    limparErro();

    const valor = G.parseValor(campos.valor.value);
    if (valor === null) {
      return erroNoCampo(campos.valor, "Digite um valor maior que zero, como 12,50.");
    }
    if (!G.dataValida(campos.data.value)) {
      return erroNoCampo(campos.data, "Escolha uma data válida.");
    }
    // Com a pergunta aberta, nada é salvo: a categoria ainda não foi confirmada.
    if (sugestao) {
      $("form-erro").textContent = "Responda Sim ou Não na pergunta, ou escolha a categoria.";
      $("sugestao-sim").focus();
      return;
    }

    const lancamento = G.validarLancamento({
      id: editando || novoId(),
      tipo: tipoAtual(),
      valor,
      categoria: campos.categoria.value,
      data: campos.data.value,
      descricao: campos.descricao.value.trim(),
    });
    const lancamentos = editando
      ? dados.lancamentos.map((l) => (l.id === editando ? lancamento : l))
      : [...dados.lancamentos, lancamento];

    const acao = editando ? "salvo" : "adicionado";
    if (!salvar({ lancamentos })) return;
    mes = G.mesDe(lancamento.data);
    filtro = null;
    modoNovo();
    desenhar();
    const nome = lancamento.tipo === "ganho" ? "Ganho" : "Gasto";
    $("form-status").textContent =
      `${nome} de ${G.formatBRL(lancamento.valor)} ${acao} em ${G.categoria(lancamento.categoria).nome}.`;
    // No celular, focar o campo reabriria o teclado por cima da tela.
    if (matchMedia("(pointer: coarse)").matches) document.activeElement.blur();
    else campos.valor.focus();
  });

  $("form").addEventListener("change", (evento) => {
    if (evento.target.name === "tipo") {
      categoriaManual = Boolean(editando);
      definirTipo(evento.target.value);
      avaliarDescricao();
    }
  });
  campos.categoria.addEventListener("change", () => {
    categoriaManual = true;
    limparErro();
    avaliarDescricao();
  });
  campos.descricao.addEventListener("input", avaliarDescricao);
  $("sugestao-sim").addEventListener("click", () => responderSugestao(true));
  $("sugestao-nao").addEventListener("click", () => responderSugestao(false));
  $("cancelar").addEventListener("click", modoNovo);

  // ---------- Saldo ----------

  function fecharSaldo() {
    ajustandoSaldo = false;
    $("saldo").value = "";
    $("saldo-erro").textContent = "";
    $("saldo").removeAttribute("aria-invalid");
  }

  $("saldo-form").addEventListener("submit", (evento) => {
    evento.preventDefault();
    const informado = G.parseSaldo($("saldo").value);
    if (informado === null) {
      $("saldo-erro").textContent = "Digite um valor como 1.500,00. Pode ser zero ou negativo.";
      $("saldo").setAttribute("aria-invalid", "true");
      $("saldo").focus();
      return;
    }
    if (!salvar({ saldoInicial: G.saldoInicialPara(informado, dados.lancamentos, hoje()) })) return;
    fecharSaldo();
    desenhar();
  });

  $("saldo-ajustar").addEventListener("click", () => {
    ajustandoSaldo = true;
    $("saldo").value = (G.saldoEm(dados, hoje()) / 100).toFixed(2).replace(".", ",");
    desenharSaldo();
    $("saldo").select();
  });

  $("saldo-cancelar").addEventListener("click", () => {
    fecharSaldo();
    desenharSaldo();
  });

  // ---------- Gráfico, lista, mês e palavras ----------

  $("grafico").addEventListener("click", (evento) => {
    const botao = evento.target.closest("button");
    if (!botao) return;
    const id = botao.dataset.categoria;
    filtro = filtro === id ? null : id;
    desenhar();
    $("grafico").querySelector(`[data-categoria="${id}"]`).focus();
  });

  $("limpar-filtro").addEventListener("click", () => {
    filtro = null;
    desenhar();
  });

  $("lista").addEventListener("click", (evento) => {
    const botao = evento.target.closest("button");
    if (!botao) return;
    const l = dados.lancamentos.find((item) => item.id === botao.dataset.id);
    if (!l) return;

    if (botao.dataset.acao === "editar") return editar(l);

    const nome = l.descricao || G.categoria(l.categoria).nome;
    if (!confirm(`Excluir "${nome}" de ${G.formatBRL(l.valor)}? Não dá para desfazer.`)) return;
    if (!salvar({ lancamentos: dados.lancamentos.filter((item) => item.id !== l.id) })) return;
    if (editando === l.id) modoNovo();
    desenhar();
  });

  $("palavras").addEventListener("click", (evento) => {
    const botao = evento.target.closest("button");
    if (!botao) return;
    const palavras = { ...dados.palavras };
    delete palavras[botao.dataset.termo];
    if (!salvar({ palavras })) return;
    avaliarDescricao();
    desenhar();
  });

  function mudarMes(delta) {
    mes = G.somaMes(mes, delta);
    filtro = null;
    desenhar();
  }
  $("mes-anterior").addEventListener("click", () => mudarMes(-1));
  $("mes-seguinte").addEventListener("click", () => mudarMes(1));

  // ---------- Backup ----------

  function baixar(arquivo) {
    const url = URL.createObjectURL(arquivo);
    const link = criar("a");
    link.href = url;
    link.download = arquivo.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // No celular oferece o menu de compartilhar (salvar em arquivos, enviar). Senão, baixa.
  $("exportar").addEventListener("click", async () => {
    const quantos = plural(dados.lancamentos.length, "lançamento", "lançamentos");
    const arquivo = new File([G.exportar(dados)], `gastos-${hoje()}.json`, { type: "application/json" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo] });
        $("backup-status").textContent = `Backup compartilhado com ${quantos}.`;
        return;
      } catch (erro) {
        if (erro.name === "AbortError") return; // a pessoa fechou o menu
      }
    }
    baixar(arquivo);
    $("backup-status").textContent = `Backup baixado com ${quantos}.`;
  });

  $("importar").addEventListener("click", () => $("arquivo").click());

  $("arquivo").addEventListener("change", async (evento) => {
    const arquivo = evento.target.files[0];
    evento.target.value = ""; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    try {
      const r = G.importar(await arquivo.text(), dados);
      const trocas = [];
      if (r.atualizados) trocas.push(plural(r.atualizados, "lançamento", "lançamentos"));
      if (r.trocaSaldo) trocas.push("o saldo");
      if (trocas.length && !confirm(`O arquivo tem uma versão diferente de ${trocas.join(" e ")}. Substituir pela versão do arquivo?`)) return;
      if (!salvar(r.dados)) return;
      fecharSaldo();
      modoNovo();
      desenhar();
      $("backup-status").textContent =
        `Backup restaurado: ${plural(r.novos, "lançamento novo", "lançamentos novos")}, ${plural(r.atualizados, "atualizado", "atualizados")}.`;
    } catch (erro) {
      $("backup-status").textContent = `Nada foi alterado. ${erro.message}`;
    }
  });

  // Outra aba mudou os dados: recarrega para não gravar por cima.
  addEventListener("storage", (evento) => {
    if (evento.key !== CHAVE && evento.key !== null) return;
    dados = carregar();
    if (editando && !dados.lancamentos.some((l) => l.id === editando)) modoNovo();
    else avaliarDescricao();
    desenhar();
  });

  campos.data.value = hoje();
  dados = carregar();
  modoNovo();
  desenhar();

  // Instalação e uso sem internet: só funciona no site publicado, não no arquivo aberto do disco.
  if (location.protocol.startsWith("http")) {
    // Pede ao navegador para não apagar os dados quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    navigator.serviceWorker?.register("sw.js").catch((erro) => console.warn("Sem modo offline:", erro));
  }
})();
