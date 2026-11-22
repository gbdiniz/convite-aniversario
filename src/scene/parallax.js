// Parallax da câmera: mouse no desktop e inclinação do celular (giroscópio).
const limitar = (v) => Math.max(-1, Math.min(1, v));

export function criarParallax() {
  const alvo = { x: 0, y: 0 };
  const atual = { x: 0, y: 0 };
  let ativo = false;
  let base = null;

  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      alvo.x = (e.clientX / innerWidth) * 2 - 1;
      alvo.y = (e.clientY / innerHeight) * 2 - 1;
    },
    { passive: true },
  );

  function orientacao(e) {
    if (e.beta == null || e.gamma == null) return;
    // Em paisagem os eixos do aparelho trocam de papel
    const angulo = screen.orientation?.angle ?? 0;
    let lateral = e.gamma;
    let frontal = e.beta;
    if (angulo === 90) [lateral, frontal] = [e.beta, -e.gamma];
    if (angulo === 270 || angulo === -90) [lateral, frontal] = [-e.beta, e.gamma];
    if (!base) base = { lateral, frontal };
    // a base acompanha devagar a posição em que a pessoa segura o celular
    base.lateral += (lateral - base.lateral) * 0.01;
    base.frontal += (frontal - base.frontal) * 0.01;
    alvo.x = limitar((lateral - base.lateral) / 18);
    alvo.y = limitar((frontal - base.frontal) / 18);
  }

  return {
    // Precisa ser chamado dentro de um toque (exigência do iOS)
    async pedirPermissao() {
      const D = window.DeviceOrientationEvent;
      if (!D) return;
      if (typeof D.requestPermission === 'function') {
        try {
          if ((await D.requestPermission()) !== 'granted') return;
        } catch {
          return;
        }
      }
      addEventListener('deviceorientation', orientacao);
    },
    ligar(valor) {
      ativo = valor;
    },
    // suavização exponencial independente de fps
    passo(dt) {
      const k = 1 - Math.exp(-dt * 3);
      atual.x += ((ativo ? alvo.x : 0) - atual.x) * k;
      atual.y += ((ativo ? alvo.y : 0) - atual.y) * k;
      return atual;
    },
  };
}
