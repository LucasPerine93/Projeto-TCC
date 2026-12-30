// Cores da identidade Confere usadas fora do CSS (3D, canvas, gráfico e PDF).
// Os valores são os mesmos das variáveis de :root em css/style.css.
export const CORES = {
  fundo: "#0e1011",
  superficie: "#16191b",
  elevada: "#2a2f32",
  aco: "#6b7377",
  texto: "#eceae4",
  conforme: "#3fa66b",
  alerta: "#f2a900",
  perigo: "#d9473f",
};

// Rosca do painel. Mesma família das marcas da lista: amarelos quando falta um EPI, vermelhos no caso grave.
export const CORES_ROSCA = {
  "Operario na area de risco": "#bb342d",
  "Sem capacete e colete": "#f0776c",
  "Sem capacete": "#f2a900",
  "Sem colete": "#fbe9bd",
};

// A rosca do PDF usa as mesmas cores. No papel branco, o contorno preto separa o amarelo claro do fundo.
export const CORES_INFRACAO = CORES_ROSCA;
