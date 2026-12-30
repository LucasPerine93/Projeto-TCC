// Situação da placa. Só busca os dados enquanto o painel está aberto.
const botao = document.getElementById("botao-telemetria");
const painel = document.getElementById("painel-telemetria");
const $ = (id) => document.getElementById(id);
const numero = (v) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

let timer = null;
let buscando = false;

async function buscar() {
  if (buscando) return;
  buscando = true;
  try {
    const resposta = await fetch("/telemetria_placa");
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    mostrar(await resposta.json());
  } catch (erro) {
    console.error("Falha ao ler a telemetria:", erro);
    mostrar({});
  } finally {
    buscando = false;
  }
}

function linha(id, medidor, texto, porcento) {
  $(id).textContent = texto ?? "sem leitura";
  if (medidor) {
    $(medidor).value = porcento ?? 0;
    $(medidor).hidden = porcento == null;
  }
}

function mostrar(d) {
  linha("uso-cpu", "medidor-cpu", d.uso_cpu != null ? `${numero(d.uso_cpu)}%` : null, d.uso_cpu);
  linha("temp-cpu", null, d.temp_cpu != null ? `${numero(d.temp_cpu)} °C` : null);
  const ram = d.ram_usada != null && d.ram_total ? (d.ram_usada / d.ram_total) * 100 : null;
  linha("uso-ram", "medidor-ram", ram != null ? `${numero(d.ram_usada)} de ${numero(d.ram_total)} GB` : null, ram);
  const cheio = d.pendrive_montado && d.pendrive_total ? (1 - d.pendrive_livre / d.pendrive_total) * 100 : null;
  linha("pendrive-montado", "medidor-pendrive", d.pendrive_montado ? `${numero(d.pendrive_livre)} GB livres de ${numero(d.pendrive_total)}` : d.pendrive_montado === false ? "Desconectado: nada está sendo gravado" : null, cheio);
  $("pendrive-montado").classList.toggle("ruim", d.pendrive_montado === false);
}

function abrir(sim) {
  painel.hidden = !sim;
  botao.setAttribute("aria-expanded", String(sim));
  clearInterval(timer);
  if (sim) {
    buscar();
    timer = setInterval(buscar, 2000);
  }
}

botao.addEventListener("click", () => abrir(painel.hidden));
document.addEventListener("click", (e) => {
  if (!painel.hidden && !painel.contains(e.target) && !botao.contains(e.target)) abrir(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !painel.hidden) {
    abrir(false);
    botao.focus();
  }
});
