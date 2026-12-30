// Endereços das imagens que a placa entrega.
export const enderecoFoto = (nome) => `/foto/${encodeURIComponent(nome)}`;
export const enderecoCalibracao = () => `/foto_calibrar?t=${Date.now()}`;
