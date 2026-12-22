// Relógio do jogo. O setInterval não garante o ritmo (no Windows, 50 ms viram 62), e o mar
// inteiro andava mais devagar. Aqui o atraso de um passo é descontado no próximo.
/** Chama `step` a cada `ms`, em média exata; um atraso grande é descartado em vez de acelerar o jogo. */
export function startClock(ms: number, step: () => void, maxCatchUp = 4) {
  let next = performance.now() + ms, timer: NodeJS.Timeout, stopped = false;
  const loop = () => {
    for (let n = 0; n < maxCatchUp && performance.now() >= next; n++) { next += ms; step(); }
    const now = performance.now();
    if (now >= next) next = now + ms;
    if (!stopped) timer = setTimeout(loop, Math.max(1, next - now));
  };
  timer = setTimeout(loop, ms);
  return () => { stopped = true; clearTimeout(timer); };
}
