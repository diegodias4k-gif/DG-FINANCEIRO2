let movimentacoes = JSON.parse(localStorage.getItem("movimentacoes")) || [];
let dividas = JSON.parse(localStorage.getItem("dividas")) || [];

let graficoResumo = null;
let graficoBancos = null;

const totalEntradas = document.getElementById("totalEntradas");
const totalSaidas = document.getElementById("totalSaidas");
const totalDividas = document.getElementById("totalDividas");
const saldoFinal = document.getElementById("saldoFinal");
const listaDividas = document.getElementById("listaDividas");

function salvar() {
  localStorage.setItem("movimentacoes", JSON.stringify(movimentacoes));
  localStorage.setItem("dividas", JSON.stringify(dividas));
}

function dinheiro(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function normalizarTexto(texto) {
  return String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function deveIgnorar(descricao) {
  const texto = normalizarTexto(descricao);

  return (
    texto.includes("saldo do dia") ||
    texto.includes("saldo anterior") ||
    texto.includes("saldo disponivel") ||
    texto.includes("saldo bloqueado") ||
    texto.includes("saldo final") ||
    texto.includes("saldo inicial")
  );
}

function importarArquivo() {
  const arquivo = document.getElementById("arquivoExtrato").files[0];
  const banco = document.getElementById("nomeBanco").value || "Banco";

  if (!arquivo) {
    alert("Escolha um arquivo CSV ou OFX.");
    return;
  }

  const leitor = new FileReader();

  leitor.onload = function (e) {
    const conteudo = e.target.result;
    const nome = arquivo.name.toLowerCase();

    if (nome.endsWith(".csv")) {
      importarCSV(conteudo, banco);
    } else if (nome.endsWith(".ofx") || nome.endsWith(".txt")) {
      importarOFX(conteudo, banco);
    } else {
      alert("Formato inválido. Use CSV ou OFX.");
      return;
    }

    salvar();
    renderizar();
    alert("Extrato importado com sucesso!");
  };

  leitor.readAsText(arquivo, "UTF-8");
}

function importarCSV(texto, banco) {
  const linhas = texto.split(/\r?\n/).filter(linha => linha.trim() !== "");

  linhas.forEach((linha, index) => {
    if (index === 0 && normalizarTexto(linha).includes("data")) return;

    const separador = linha.includes(";") ? ";" : ",";
    const partes = linha.split(separador);

    if (partes.length < 3) return;

    const data = limparTexto(partes[0]);
    const descricao = limparTexto(partes[1]);
    const valor = converterValor(limparTexto(partes[2]));

    if (isNaN(valor)) return;
    if (deveIgnorar(descricao)) return;

    movimentacoes.push({
      id: Date.now() + Math.random(),
      banco,
      data,
      descricao,
      valor
    });
  });
}

function importarOFX(texto, banco) {
  const transacoes = texto.split("<STMTTRN>").slice(1);

  transacoes.forEach(bloco => {
    const dataBruta = pegarTag(bloco, "DTPOSTED");
    const valorBruto = pegarTag(bloco, "TRNAMT");

    const descricao =
      pegarTag(bloco, "MEMO") ||
      pegarTag(bloco, "NAME") ||
      "Movimentação";

    if (deveIgnorar(descricao)) return;

    const valor = Number(String(valorBruto).replace(",", "."));

    if (isNaN(valor)) return;

    movimentacoes.push({
      id: Date.now() + Math.random(),
      banco,
      data: formatarDataOFX(dataBruta),
      descricao,
      valor
    });
  });
}

function pegarTag(texto, tag) {
  const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, "i");
  const resultado = texto.match(regex);
  return resultado ? resultado[1].trim() : "";
}

function formatarDataOFX(data) {
  if (!data || data.length < 8) return "";

  const ano = data.substring(0, 4);
  const mes = data.substring(4, 6);
  const dia = data.substring(6, 8);

  return `${dia}/${mes}/${ano}`;
}

function limparTexto(texto) {
  return String(texto || "")
    .replaceAll('"', "")
    .replaceAll("'", "")
    .trim();
}

function converterValor(valor) {
  let texto = String(valor)
    .replace("R$", "")
    .replace(/\s/g, "")
    .trim();

  if (texto.includes(",") && texto.includes(".")) {
    texto = texto.replace(/\./g, "").replace(",", ".");
  } else if (texto.includes(",")) {
    texto = texto.replace(",", ".");
  }

  return Number(texto);
}

document.getElementById("formDivida").addEventListener("submit", function (e) {
  e.preventDefault();

  const descricao = document.getElementById("descricaoDivida").value;
  const valor = Number(document.getElementById("valorDivida").value);
  const tipo = document.getElementById("tipoDivida").value;
  const arquivo = document.getElementById("arquivoDivida").files[0];

  if (!descricao || valor <= 0) {
    alert("Preencha a descrição e o valor.");
    return;
  }

  if (arquivo) {
    const leitor = new FileReader();

    leitor.onload = function (event) {
      dividas.push({
        id: Date.now(),
        descricao,
        valor,
        tipo,
        status: "aberta",
        arquivoNome: arquivo.name,
        arquivoTipo: arquivo.type,
        arquivoData: event.target.result
      });

      salvar();
      e.target.reset();
      renderizar();
    };

    leitor.readAsDataURL(arquivo);
  } else {
    dividas.push({
      id: Date.now(),
      descricao,
      valor,
      tipo,
      status: "aberta",
      arquivoNome: "",
      arquivoTipo: "",
      arquivoData: ""
    });

    salvar();
    e.target.reset();
    renderizar();
  }
});

function renderizar() {
  listaDividas.innerHTML = "";

  const entradas = movimentacoes
    .filter(item => item.valor > 0)
    .reduce((soma, item) => soma + item.valor, 0);

  const saidas = movimentacoes
    .filter(item => item.valor < 0)
    .reduce((soma, item) => soma + Math.abs(item.valor), 0);

  const totalDevido = dividas
    .filter(item => item.status !== "paga")
    .reduce((soma, item) => soma + item.valor, 0);

  const saldo = entradas - saidas - totalDevido;

  totalEntradas.textContent = dinheiro(entradas);
  totalSaidas.textContent = dinheiro(saidas);
  totalDividas.textContent = dinheiro(totalDevido);
  saldoFinal.textContent = dinheiro(saldo);

  if (dividas.length === 0) {
    listaDividas.innerHTML = "<p>Nenhuma dívida, cartão ou arquivo cadastrado.</p>";
  } else {
    dividas.forEach(item => {
      const paga = item.status === "paga";
      const ehImagem = item.arquivoTipo && item.arquivoTipo.startsWith("image/");

      listaDividas.innerHTML += `
        <div class="item">
          <div>
            <strong>${item.descricao}</strong>
            <span>
              ${item.tipo} • 
              <b class="${paga ? "status-paga" : "status-aberta"}">
                ${paga ? "Quitada" : "Em aberto"}
              </b>
            </span>

            ${
              item.arquivoData && ehImagem
                ? `<br><img src="${item.arquivoData}" class="mini-img">`
                : ""
            }

            ${
              item.arquivoData
                ? `<br><a class="btn-arquivo" href="${item.arquivoData}" target="_blank" download="${item.arquivoNome}">Abrir arquivo</a>`
                : ""
            }
          </div>

          <div>
            <span class="${paga ? "entrada" : "saida"}">${dinheiro(item.valor)}</span>

            <div class="acoes">
              ${
                !paga
                  ? `<button class="btn-quitar" onclick="quitarDivida(${item.id})">Quitar</button>`
                  : ""
              }

              <button class="btn-excluir" onclick="excluirDivida(${item.id})">Excluir</button>
            </div>
          </div>
        </div>
      `;
    });
  }

  atualizarGraficos(entradas, saidas);
}

function atualizarGraficos(entradas, saidas) {
  const ctxResumo = document.getElementById("graficoResumo");

  if (graficoResumo) {
    graficoResumo.destroy();
  }

  graficoResumo = new Chart(ctxResumo, {
    type: "doughnut",
    data: {
      labels: ["Entradas", "Saídas"],
      datasets: [{
        data: [entradas, saidas],
        backgroundColor: ["#22c55e", "#ef4444"]
      }]
    }
  });

  const bancos = {};

  movimentacoes.forEach(item => {
    if (!bancos[item.banco]) bancos[item.banco] = 0;
    bancos[item.banco] += item.valor;
  });

  const ctxBancos = document.getElementById("graficoBancos");

  if (graficoBancos) {
    graficoBancos.destroy();
  }

  graficoBancos = new Chart(ctxBancos, {
    type: "bar",
    data: {
      labels: Object.keys(bancos),
      datasets: [{
        label: "Saldo por banco",
        data: Object.values(bancos),
        backgroundColor: "#38bdf8"
      }]
    }
  });
}

function quitarDivida(id) {
  dividas = dividas.map(item => {
    if (item.id === id) {
      return {
        ...item,
        status: "paga"
      };
    }

    return item;
  });

  salvar();
  renderizar();
}

function excluirDivida(id) {
  dividas = dividas.filter(item => item.id !== id);
  salvar();
  renderizar();
}

function limparTudo() {
  const confirmar = confirm("Deseja apagar todos os dados?");

  if (!confirmar) return;

  movimentacoes = [];
  dividas = [];
  salvar();
  renderizar();
}

renderizar();