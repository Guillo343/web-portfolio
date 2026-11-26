import { useEffect, useRef } from 'react';
import styles from './HeroCanvas.module.scss';

// ---- Parámetros ajustables ---------------------------------------------------
const SPACING = 40; // px entre puntos de la grilla
const INFLUENCE_RADIUS = 140; // radio de efecto del cursor
const PUSH = 1.6; // fuerza de repulsión (desplazamiento máx ≈ PUSH / SPRING ≈ 20px)
const SPRING = 0.08; // qué tan rápido vuelve cada punto a su origen
const FRICTION = 0.82; // amortiguación (más bajo = frena más rápido)

interface Point {
  ox: number; // origen (posición de reposo)
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Palette {
  line: string;
  dot: string;
  accent: string;
}

export function HeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const glow = glowRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !glow || !ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let glowSize = 0;
    let points: Point[] = [];
    const pointer = { x: 0, y: 0, active: false };
    let running = false;
    let rafId = 0;
    let lastTime = 0;
    let palette: Palette = { line: '#888', dot: '#888', accent: '#888' };

    // ---- Colores: siempre desde los tokens CSS, nunca hardcodeados ----------
    const readPalette = () => {
      const s = getComputedStyle(document.documentElement);
      palette = {
        line: s.getPropertyValue('--color-border').trim(),
        dot: s.getPropertyValue('--color-text-muted').trim(),
        accent: s.getPropertyValue('--color-accent').trim(),
      };
    };

    // ---- Grilla --------------------------------------------------------------
    const buildGrid = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      glowSize = glow.offsetWidth;

      // Tope de 2x: en pantallas 3x el costo de pintado crece sin ganancia visible.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.floor(width / SPACING) + 1;
      rows = Math.floor(height / SPACING) + 1;
      const offsetX = (width - (cols - 1) * SPACING) / 2; // grilla centrada
      const offsetY = (height - (rows - 1) * SPACING) / 2;

      points = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * SPACING;
          const y = offsetY + r * SPACING;
          points.push({ ox: x, oy: y, x, y, vx: 0, vy: 0 });
        }
      }
    };

    // ---- Física: resorte hacia el origen + repulsión del cursor -------------
    // `dt` normaliza por tiempo real (1 = un frame a 60fps) para que la
    // animación se sienta igual en monitores de 60, 120 o 144Hz.
    const update = (dt: number): boolean => {
      let moving = false;
      const damping = Math.pow(FRICTION, dt);

      for (const p of points) {
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < INFLUENCE_RADIUS && dist > 0.001) {
            const falloff = 1 - dist / INFLUENCE_RADIUS;
            const force = falloff * falloff * PUSH * dt;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        p.vx += (p.ox - p.x) * SPRING * dt;
        p.vy += (p.oy - p.y) * SPRING * dt;
        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (
          Math.abs(p.vx) > 0.01 ||
          Math.abs(p.vy) > 0.01 ||
          Math.abs(p.ox - p.x) > 0.05 ||
          Math.abs(p.oy - p.y) > 0.05
        ) {
          moving = true;
        }
      }
      return moving;
    };

    // ---- Dibujo ---------------------------------------------------------------
    // Cada punto se conecta solo con su vecino derecho y el de abajo: ~2N
    // segmentos en total, en vez de comparar todos contra todos (N²).
    const forEachSegment = (fn: (a: Point, b: Point) => void) => {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          if (c < cols - 1) fn(points[i], points[i + 1]);
          if (r < rows - 1) fn(points[i], points[i + cols]);
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Pasada 1: TODAS las líneas base en un solo path = un solo stroke().
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      forEachSegment((a, b) => {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      });
      ctx.stroke();

      // Pasada 2: solo los segmentos cerca del cursor, resaltados con el acento.
      if (pointer.active) {
        ctx.strokeStyle = palette.accent;
        forEachSegment((a, b) => {
          const mx = (a.x + b.x) / 2 - pointer.x;
          const my = (a.y + b.y) / 2 - pointer.y;
          const dist = Math.hypot(mx, my);
          if (dist >= INFLUENCE_RADIUS) return;
          ctx.globalAlpha = (1 - dist / INFLUENCE_RADIUS) * 0.9;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        });
      }

      // Puntos base: un solo path, un solo fill().
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = palette.dot;
      ctx.beginPath();
      for (const p of points) ctx.rect(p.x - 1, p.y - 1, 2, 2);
      ctx.fill();

      // Puntos cercanos al cursor, más grandes y con el acento.
      if (pointer.active) {
        ctx.fillStyle = palette.accent;
        for (const p of points) {
          const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
          if (dist >= INFLUENCE_RADIUS) continue;
          ctx.globalAlpha = 1 - dist / INFLUENCE_RADIUS;
          ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
      }

      ctx.globalAlpha = 1;
    };

    // ---- Loop bajo demanda ----------------------------------------------------
    // El rAF solo corre mientras hay movimiento (cursor encima o puntos
    // volviendo a su sitio). En reposo no consume CPU/GPU ni batería.
    const tick = (time: number) => {
      const dt = lastTime ? Math.min((time - lastTime) / 16.667, 3) : 1;
      lastTime = time;

      const moving = update(dt);
      draw();

      if (moving || pointer.active) {
        rafId = requestAnimationFrame(tick);
      } else {
        running = false;
        lastTime = 0;
      }
    };

    const start = () => {
      if (running) return;
      running = true;
      rafId = requestAnimationFrame(tick);
    };

    // ---- Eventos --------------------------------------------------------------
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return; // en táctil la grilla queda estática

      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      const wasActive = pointer.active;

      pointer.x = x;
      pointer.y = y;
      pointer.active = inside;

      // transform + opacity = solo compositor, sin layout ni repaint del DOM.
      glow.style.transform = `translate3d(${x - glowSize / 2}px, ${y - glowSize / 2}px, 0)`;
      glow.style.opacity = inside ? '1' : '0';

      if (inside || wasActive) start();
    };

    const onPointerLeaveWindow = () => {
      pointer.active = false;
      glow.style.opacity = '0';
      start(); // para que los puntos vuelvan a su lugar
    };

    // Cambio de tema: los hijos corren sus effects ANTES que el padre
    // (ThemeProvider), así que leer los tokens desde un effect dependiente de
    // `theme` leería el valor viejo. Observar el atributo evita ese orden.
    const themeObserver = new MutationObserver(() => {
      readPalette();
      draw();
    });

    const resizeObserver = new ResizeObserver(() => {
      buildGrid();
      draw();
    });

    readPalette();
    buildGrid();
    draw();

    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    resizeObserver.observe(canvas);

    if (!reduceMotion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.documentElement.addEventListener('mouseleave', onPointerLeaveWindow);
    }

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('mouseleave', onPointerLeaveWindow);
    };
  }, []);

  return (
    <div className={styles.wrapper} aria-hidden="true">
      <div ref={glowRef} className={styles.glow} />
      <canvas ref={canvasRef} className={styles.canvas} />
    </div>
  );
}