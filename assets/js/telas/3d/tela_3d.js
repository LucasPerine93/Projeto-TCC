import * as THREE from "../../../libs/Three.js/three.module.js";
import { OrbitControls } from "../../../libs/Three.js/OrbitControls.js";
import { navegarPara } from "../../app.js";
import { iniciarCalibracao } from "./calibrar_3d.js";
import { ui } from "../../core/conexao_ui.js";
import { CORES } from "../../utils/cores.js";

const botaoCalibrar = document.getElementById("calibrar-3d");
const container = document.getElementById("container-3d");

let cena = null;
let chao = null;
let controles = null;
let grade = null;
const operariosNaCena = {};

let renderizado = false;

export function iniciar3D() {
    ui.send_message("retornar_calibracao", {});
    if (renderizado) {
        return;
    }
    renderizado = true;

    // Tamanho padrão caso não tenha uma calibração salva
    let larguralReal = 4;
    let comprimentoReal = 3;

    const larguraTela = container.clientWidth;
    const alturaTela = container.clientHeight;

    cena = new THREE.Scene();
    cena.background = new THREE.Color(CORES.fundo);

    const camera = new THREE.PerspectiveCamera(60, larguraTela / alturaTela, 0.1, 1000);
    camera.position.set(2, 5, 7);

    const renderer = new THREE.WebGLRenderer({ antialias: true});
    renderer.setSize(larguraTela, alturaTela);
    container.appendChild(renderer.domElement);

    controles = new OrbitControls(camera, renderer.domElement);
    controles.enableDamping = true;
    controles.target.set(2, 0, 1.5);

    const luzAmbiente = new THREE.AmbientLight(0xffffff, 0.6);
    cena.add(luzAmbiente);

    const luzSol = new THREE.DirectionalLight(0xffffff, 0.8);
    luzSol.position.set(5, 10, 7);
    cena.add(luzSol);

    const geoChao = new THREE.PlaneGeometry(larguralReal, comprimentoReal);
    const mathChao = new THREE.MeshStandardMaterial({ color: CORES.elevada });
    chao = new THREE.Mesh(geoChao, mathChao);
    chao.rotation.x = -Math.PI / 2;
    chao.position.set(2, 0 , 1.5);
    cena.add(chao);

    // Tamanho padrão caso não tenha uma calibração salva
    grade = new THREE.GridHelper(10, 10, CORES.aco, CORES.aco);
    cena.add(grade);

    function animar() {
        requestAnimationFrame(animar);
        controles.update();

        Object.entries(operariosNaCena).forEach(([id, item]) => {
            if (Date.now() - item.vistoEm > 1500) {
                cena.remove(item.mesh);
                delete operariosNaCena[id];
            }
            else {
                item.mesh.position.x += (item.alvoX - item.mesh.position.x) * 0.15
                item.mesh.position.z += (item.alvoZ - item.mesh.position.z) * 0.15
            }
        });
        renderer.render(cena, camera);
    }
    animar();
}

botaoCalibrar.addEventListener("click", async () => {
    navegarPara("calibrar3d");
    iniciarCalibracao();
});

ui.on_message("calibracao_3d", (dados) => {
    if (!chao) return;

    const largura = dados.largura;
    const comprimento = dados.comprimento;

    chao.geometry.dispose();
    chao.geometry = new THREE.PlaneGeometry(largura, comprimento);
    chao.position.set(largura / 2, 0, comprimento / 2);
    controles.target.set(largura / 2, 0, comprimento / 2);

    if (grade) {
        cena.remove(grade);
        grade.geometry.dispose();
        grade.material.dispose();
    }

    const tamanho = Math.max(largura, comprimento)
    grade = new THREE.GridHelper(tamanho, Math.round(tamanho), CORES.aco, CORES.aco);
    grade.position.set(largura / 2, 0.01, comprimento / 2);
    cena.add(grade);
});

ui.on_message("operarios_3d", (lista) => {
    if (!cena) return;

    lista.forEach((op) => {
        if (!operariosNaCena[op.id]) {
           const geoOp = new THREE.CapsuleGeometry(0.25, 1.2, 8, 16);
            let matOp = new THREE.MeshStandardMaterial({ color: CORES.conforme });

            if (op.risco || (!op.tem_capacete && !op.tem_colete)) {
                matOp.color.set(CORES.perigo);
            } 
            else if (op.tem_capacete && op.tem_colete) {
                matOp.color.set(CORES.conforme);
            }
            else {
                matOp.color.set(CORES.alerta);
            }

            const operario = new THREE.Mesh(geoOp, matOp);
            operario.position.set(op.x, 0.85, op.z); 
            cena.add(operario);

            operariosNaCena[op.id] = {
                mesh: operario,
                alvoX: op.x,
                alvoZ: op.z,
                vistoEm: Date.now()
            };
        }
        else {

            if (op.risco || (!op.tem_capacete && !op.tem_colete)) {
                operariosNaCena[op.id].mesh.material.color.set(CORES.perigo);
            } 
            else if (op.tem_capacete && op.tem_colete) {
                operariosNaCena[op.id].mesh.material.color.set(CORES.conforme);
            }
            else {
                operariosNaCena[op.id].mesh.material.color.set(CORES.alerta);
            }

            operariosNaCena[op.id].alvoX = op.x;
            operariosNaCena[op.id].alvoZ = op.z;
            operariosNaCena[op.id].vistoEm = Date.now();
        }
    });
});