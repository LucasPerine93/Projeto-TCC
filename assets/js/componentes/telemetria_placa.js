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
    const validarDados = Object.values(dadosTelemetria).includes(null);

    if (dadosTelemetria.pendrive_montado === true) {
        pendriveMontado.innerText = "Pendrive: Conectado";
    }
    else {
        pendriveMontado.innerText = "Pendrive: Desconectado";
    }

    if (validarDados) {
        usoCPU.innerText = "Uso da CPU: --";
        tempCPU.innerText = "Temperatura da CPU: --";
        usoRAM.innerText = "Uso de RAM: --";
        totalRAM.innerText = " / --";
        totalPendrive.innerText = "Capacidade: --";
        livrePendrive.innerText = "Livre: --";

        return;
    }

    usoCPU.innerText = `Uso da CPU: ${dadosTelemetria.uso_cpu}%`;
    tempCPU.innerText = `Temperatura da CPU: ${dadosTelemetria.temp_cpu}°C`;
    usoRAM.innerText = `Uso de RAM: ${dadosTelemetria.ram_usada}GB`;
    totalRAM.innerText = ` / ${dadosTelemetria.ram_total}GB`;
    totalPendrive.innerText = `Capacidade: ${dadosTelemetria.pendrive_total}GB`;
    livrePendrive.innerText = `Livre: ${dadosTelemetria.pendrive_livre}GB`;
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