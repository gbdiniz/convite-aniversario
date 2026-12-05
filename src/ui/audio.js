// Som de praia sintetizado com Web Audio (ondas + gaivotas): zero arquivo para baixar
// e nenhum direito autoral envolvido. Começa desligado; o botão liga e desliga com fade.

function ruidoMarrom(ctx, segundos) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * segundos, ctx.sampleRate);
  const dados = buffer.getChannelData(0);
  let ultimo = 0;
  for (let i = 0; i < dados.length; i++) {
    const branco = Math.random() * 2 - 1;
    ultimo = (ultimo + 0.02 * branco) / 1.02;
    dados[i] = ultimo * 3.5;
  }
  return buffer;
}

function ruidoBranco(ctx, segundos) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * segundos, ctx.sampleRate);
  const dados = buffer.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  return buffer;
}

export function criarSom() {
  let ctx = null;
  let mestre = null;
  let rebentacao = null;
  let chiado = null;
  let ligado = false;
  let timerOnda = null;
  let timerGaivota = null;

  function montar() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    mestre = ctx.createGain();
    mestre.gain.value = 0;
    mestre.connect(ctx.destination);

    // Camada grave: o "rolar" da onda
    const fonte1 = ctx.createBufferSource();
    fonte1.buffer = ruidoMarrom(ctx, 6);
    fonte1.loop = true;
    const passaBaixa = ctx.createBiquadFilter();
    passaBaixa.type = 'lowpass';
    passaBaixa.frequency.value = 650;
    rebentacao = ctx.createGain();
    rebentacao.gain.value = 0.25;
    fonte1.connect(passaBaixa).connect(rebentacao).connect(mestre);
    fonte1.start();

    // Camada aguda: a espuma chiando na areia
    const fonte2 = ctx.createBufferSource();
    fonte2.buffer = ruidoBranco(ctx, 4);
    fonte2.loop = true;
    const banda = ctx.createBiquadFilter();
    banda.type = 'bandpass';
    banda.frequency.value = 2600;
    banda.Q.value = 0.5;
    chiado = ctx.createGain();
    chiado.gain.value = 0.02;
    fonte2.connect(banda).connect(chiado).connect(mestre);
    fonte2.start();
    return true;
  }

  function onda() {
    const t = ctx.currentTime;
    const pico = 0.75 + Math.random() * 0.35;
    rebentacao.gain.cancelScheduledValues(t);
    rebentacao.gain.setValueAtTime(rebentacao.gain.value, t);
    rebentacao.gain.linearRampToValueAtTime(pico, t + 2.2);
    rebentacao.gain.setTargetAtTime(0.22, t + 2.4, 1.6);
    chiado.gain.cancelScheduledValues(t);
    chiado.gain.setValueAtTime(chiado.gain.value, t);
    chiado.gain.linearRampToValueAtTime(0.02, t + 2.2);
    chiado.gain.linearRampToValueAtTime(0.09 * pico, t + 2.9);
    chiado.gain.setTargetAtTime(0.015, t + 3.2, 1.4);
    timerOnda = setTimeout(onda, 6500 + Math.random() * 3500);
  }

  function gaivota() {
    const t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const saida = ctx.createGain();
    saida.gain.value = 0.05 + Math.random() * 0.04;
    if (pan) {
      pan.pan.value = Math.random() * 1.6 - 0.8;
      saida.connect(pan).connect(mestre);
    } else saida.connect(mestre);
    const chamados = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chamados; i++) {
      const t = t0 + i * (0.28 + Math.random() * 0.08);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = 1300 + Math.random() * 250;
      osc.frequency.setValueAtTime(base * 0.8, t);
      osc.frequency.linearRampToValueAtTime(base * 1.15, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(base * 0.62, t + 0.22);
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.frequency.value = 1900;
      filtro.Q.value = 3;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(1, t + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(filtro).connect(env).connect(saida);
      osc.start(t);
      osc.stop(t + 0.26);
    }
    timerGaivota = setTimeout(gaivota, 7000 + Math.random() * 9000);
  }

  return {
    get ligado() {
      return ligado;
    },
    // chamar dentro de um clique (política de autoplay)
    async alternar() {
      if (!ctx && !montar()) return false;
      if (ctx.state === 'suspended') await ctx.resume();
      ligado = !ligado;
      const t = ctx.currentTime;
      mestre.gain.cancelScheduledValues(t);
      mestre.gain.setValueAtTime(mestre.gain.value, t);
      mestre.gain.linearRampToValueAtTime(ligado ? 0.55 : 0, t + (ligado ? 1.5 : 0.6));
      clearTimeout(timerOnda);
      clearTimeout(timerGaivota);
      if (ligado) {
        onda();
        timerGaivota = setTimeout(gaivota, 1500);
      }
      return ligado;
    },
  };
}
