// ============================================================================
// VÍDEOS DA PÁGINA — edite aqui e dê F5.
// ============================================================================
// Cada item:
//   video  : caminho do mp4
//   poster : imagem de capa
//   label  : legenda (só nas etapas do plano)
//   pos    : ponto focal do recorte, no formato 'X% Y%' (object-position).
//   zoom   : aproximação (1 = sem zoom).
//   ratio  : proporção da caixa, responsiva. Ex.: '16 / 9'.
//
// Para reposicionar com botões: abra a página com ?edit.
//   http://localhost:4500/?edit
//
// Disponíveis em assets/video/:
//   pele.mp4 · harmonizacao.mp4 · laser.mp4 · protocolo.mp4
//   recepcao.mp4 · produtos.mp4 · marcacoes.mp4
// ============================================================================
window.VIDEOS = {
  frentes: [
    { video: 'assets/video/pele.mp4',         videoMobile: 'assets/video/pele-mobile.mp4',         poster: 'assets/video/pele.webp',         pos: '56% 82%', zoom: 1, ratio: '367 / 346' },
    { video: 'assets/video/harmonizacao.mp4', videoMobile: 'assets/video/harmonizacao-mobile.mp4', poster: 'assets/video/harmonizacao.webp', pos: '74% 64%', zoom: 1, ratio: '367 / 346' },
    { video: 'assets/video/laser.mp4',        videoMobile: 'assets/video/laser-mobile.mp4',        poster: 'assets/video/laser.webp',        pos: '42% 84%', zoom: 1, ratio: '367 / 346' },
    { video: 'assets/video/protocolo.mp4',    videoMobile: 'assets/video/protocolo-mobile.mp4',    poster: 'assets/video/protocolo.webp',    pos: '50% 50%', zoom: 1, ratio: '367 / 346' }
  ],

  // Etapas do plano em "O cuidado". Troque os vídeos quando tiver os cortes.
  metodo: [
    { video: 'assets/video/recepcao.mp4',  videoMobile: 'assets/video/recepcao-mobile.mp4',  poster: 'assets/video/recepcao.webp',  label: 'Avaliação',           pos: '50% 40%', zoom: 1, ratio: '16 / 9' },
    { video: 'assets/video/plano.mp4',     videoMobile: 'assets/video/plano-mobile.mp4',     poster: 'assets/video/plano.webp',     label: 'Plano individual',    pos: '36% 29%', zoom: 1, ratio: '16 / 9' },
    { video: 'assets/video/marcacoes.mp4', videoMobile: 'assets/video/marcacoes-mobile.mp4', poster: 'assets/video/marcacoes.webp', label: 'Sessões acompanhadas', pos: '40% 42%', zoom: 1, ratio: '16 / 9' },
    { video: 'assets/video/pele.mp4',      videoMobile: 'assets/video/pele-mobile.mp4',      poster: 'assets/video/pele.webp',      label: 'Manutenção',          pos: '56% 68%', zoom: 1, ratio: '16 / 9' }
  ],

  // Fotos de antes/depois da página de Harmonização.
  // Ajuste pos/zoom de cada uma com ?edit.
  resultados: [
    { id: 'labio-antes-1',  src: 'assets/resultados/labio-antes-1.webp',  label: 'Labial 1 · antes',  pos: '84% 58%', zoom: 1.2 },
    { id: 'labio-depois-1', src: 'assets/resultados/labio-depois-1.webp', label: 'Labial 1 · depois', pos: '58% 50%', zoom: 1.1 },
    { id: 'labio-antes-2',  src: 'assets/resultados/labio-antes-2.webp',  label: 'Labial 2 · antes',  pos: '52% 76%', zoom: 1.2 },
    { id: 'labio-depois-2', src: 'assets/resultados/labio-depois-2.webp', label: 'Labial 2 · depois', pos: '12% 58%', zoom: 1.2 },
    { id: 'botox-antes',    src: 'assets/resultados/botox-antes.webp',    label: 'Toxina botulínica · antes',     pos: '50% 60%', zoom: 1.2 },
    { id: 'botox-depois',   src: 'assets/resultados/botox-depois.webp',   label: 'Toxina botulínica · depois',    pos: '52% 56%', zoom: 1.3 }
  ]
};
