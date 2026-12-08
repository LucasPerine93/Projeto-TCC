const containerTelemetria = document.getElementById("container-telemetria");
const usoCPU = document.getElementById("uso-cpu");
const tempCPU = document.getElementById("temp-cpu");
const totalRAM = document.getElementById("total-ram");
const usoRAM = document.getElementById("uso-ram");
const pendriveMontado = document.getElementById("pendrive-montado");
const totalPendrive = document.getElementById("total-pendrive");
const livrePendrive = document.getElementById("livre-pendrive");

let buscandoDados = false;

async function buscarDados() {
    if (buscandoDados) return;

    buscandoDados = true;
    let dados = null;

    try {
        const resposta = await fetch("/telemetria_placa");

        if (!resposta.ok) {
            throw new Error(`[ERRO]: Erro na requisição: ${resposta.status}`);
        }

        dados = await resposta.json();
        imprimirDados(dados);

    } catch (erro) {
        console.error('[ERRO]:', erro);

    } finally {
        buscandoDados = false;
    }
}

function imprimirDados(dadosTelemetria) {
    usoCPU.innerText = dadosTelemetria.uso_cpu !== null 
        ? `Uso da CPU: ${dadosTelemetria.uso_cpu}%` 
        : "Uso da CPU: --";

    tempCPU.innerText = dadosTelemetria.temp_cpu !== null 
        ? `Temperatura da CPU: ${dadosTelemetria.temp_cpu}°C` 
        : "Temperatura da CPU: --";

    if (dadosTelemetria.ram_usada !== null && dadosTelemetria.ram_total !== null) {
        usoRAM.innerText = `Uso de RAM: ${dadosTelemetria.ram_usada}GB`;
        totalRAM.innerText = ` / ${dadosTelemetria.ram_total}GB`;
    } else {
        usoRAM.innerText = "Uso de RAM: --";
        totalRAM.innerText = " / --";
    }

    if (dadosTelemetria.pendrive_montado === true) {
        pendriveMontado.innerText = "Pendrive: Conectado";
        totalPendrive.innerText = `Capacidade: ${dadosTelemetria.pendrive_total}GB`;
        livrePendrive.innerText = `Livre: ${dadosTelemetria.pendrive_livre}GB`;
    } else {
        pendriveMontado.innerText = "Pendrive: Desconectado";
        totalPendrive.innerText = "Capacidade: --";
        livrePendrive.innerText = "Livre: --";
    }
}

let timer = null;

containerTelemetria.addEventListener("mouseenter", () => {
    document.getElementById("painel-telemetria").style.display = "block";
    buscarDados();

    if (!timer) {
        timer = setInterval(buscarDados, 1000);
    }
});

containerTelemetria.addEventListener("mouseleave", () => {
    document.getElementById("painel-telemetria").style.display = "none";
    clearInterval(timer);
    timer = null;
});