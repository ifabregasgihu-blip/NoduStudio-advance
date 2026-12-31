const COLORES = ['#00f2fe', '#4facfe', '#ff4fd8', '#ffe66d', '#7dff9b', '#ff8a5b'];
const MAX_PARTICULAS = 220;

export function montarFuegosBits(host) {
  if (!host || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('sin-mov')) {
    return () => {};
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return () => {};
  canvas.className = 'fuegos-bits';
  canvas.setAttribute('aria-hidden', 'true');
  (host.closest('#view') || document.body).append(canvas);

  let frame = 0, lastBurst = 0, lastFrame = 0, disposed = false, running = false;
  const particles = [];
  const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const resize = () => {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  const burst = now => {
    const count = 34 + Math.floor(Math.random() * 19);
    const leftSide = Math.random() < .5;
    const edge = Math.max(12, (innerWidth - 1120) / 2 - 24);
    const minX = leftSide ? 0 : innerWidth - edge;
    const maxX = leftSide ? edge : innerWidth;
    const x = leftSide ? edge * (.12 + Math.random() * .72) : innerWidth - edge * (.12 + Math.random() * .72);
    const y = innerHeight * (.12 + Math.random() * .52);
    const color = COLORES[Math.floor(Math.random() * COLORES.length)];
    for (let i = 0; i < count && particles.length < MAX_PARTICULAS; i++) {
      const angle = Math.PI * 2 * i / count + Math.random() * .14;
      const speed = 1 + Math.random() * 2.5;
      particles.push({
        x, y,
        minX, maxX,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: Math.random() < .18 ? COLORES[Math.floor(Math.random() * COLORES.length)] : color,
        size: Math.random() < .72 ? 4 : 6,
        born: now,
        life: 1100 + Math.random() * 1000,
        bit: Math.random() < .28 ? (Math.random() < .5 ? '0' : '1') : ''
      });
    }
  };
  const draw = now => {
    if (disposed || !running) return;
    if (now - lastFrame < 30) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastFrame = now;
    if (now - lastBurst > 720) {
      burst(now);
      lastBurst = now;
    }
    context.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i], age = now - p.born, remaining = 1 - age / p.life;
      if (remaining <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx;
      if (p.x < p.minX || p.x > p.maxX) {
        p.x = Math.max(p.minX, Math.min(p.maxX, p.x));
        p.vx *= -.35;
      }
      p.y += p.vy;
      p.vy += .018;
      p.vx *= .996;
      context.globalAlpha = Math.min(1, remaining * 1.5);
      context.fillStyle = p.color;
      context.shadowColor = p.color;
      context.shadowBlur = 9;
      if (p.bit) {
        context.font = `700 ${p.size + 5}px ui-monospace,monospace`;
        context.fillText(p.bit, p.x, p.y);
      } else {
        context.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }
    context.globalAlpha = 1;
    context.shadowBlur = 0;
    frame = requestAnimationFrame(draw);
  };
  const updateAnimationState = () => {
    const shouldRun = !disposed && !document.hidden && !reduceMotion?.matches && !document.body.classList.contains('sin-mov');
    if (!shouldRun && running) {
      cancelAnimationFrame(frame);
      running = false;
      particles.length = 0;
      context.clearRect(0, 0, innerWidth, innerHeight);
    } else if (shouldRun && !running) {
      running = true;
      lastBurst = lastFrame = 0;
      frame = requestAnimationFrame(draw);
    }
  };
  const motionObserver = new MutationObserver(updateAnimationState);
  motionObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  reduceMotion?.addEventListener?.('change', updateAnimationState);
  document.addEventListener('visibilitychange', updateAnimationState);
  addEventListener('resize', resize, { passive: true });
  resize();
  updateAnimationState();

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    removeEventListener('resize', resize);
    reduceMotion?.removeEventListener?.('change', updateAnimationState);
    document.removeEventListener('visibilitychange', updateAnimationState);
    motionObserver.disconnect();
    canvas.remove();
  };
}
