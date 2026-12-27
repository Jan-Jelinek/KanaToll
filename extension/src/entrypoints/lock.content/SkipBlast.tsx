import { For, onSettled } from 'solid-js';

/** When each part of the animation starts, in milliseconds. */
const AT = { ball: 300, text: 1250, squeeze: 2300, blast: 2480, hole: 2600, end: 3250 };
const DARK_AFTER = 500;
const WORD_GAP = 170;
const WORDS = ['JUST', 'THIS', 'ONCE'];

const between = (t: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (t - from) / (to - from)));
const easeIn = (p: number) => p ** 3;
const easeOut = (p: number) => 1 - (1 - p) ** 3;
const random = (from: number, to: number) => from + Math.random() * (to - from);

/** The screen goes dark, a ball of cursed energy forms, and it blasts the toll off the page. */
export function SkipBlast(props: { onDone: () => void }) {
  let darkness!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let text!: HTMLParagraphElement;

  onSettled(() => {
    const overlay = darkness.parentElement!;
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = isCalm ? undefined : createEnergy(canvas);
    const end = isCalm ? 1600 : AT.end;
    const flying: Animation[] = [];
    // The start screen stays visible for a moment, but shouldn't react to anything.
    const toll = overlay.querySelectorAll<HTMLElement>('.quiz, .link');
    toll.forEach((piece) => (piece.inert = true));
    const start = performance.now();
    let frame = 0;
    let isDone = false;

    function finish() {
      if (isDone) return;
      isDone = true;
      cancelAnimationFrame(frame);
      props.onDone();
    }

    function step() {
      const t = performance.now() - start;
      if (t >= end) return finish();
      frame = requestAnimationFrame(step);
      darkness.style.opacity = String(easeOut(between(t, 0, DARK_AFTER)));
      if (t > DARK_AFTER) overlay.classList.add('dark');
      if (!draw) return;

      const reach = Math.hypot(overlay.clientWidth, overlay.clientHeight) / 2;
      const hole = easeIn(between(t, AT.hole, AT.end)) * reach * 1.15;
      if (hole > 0) {
        darkness.style.maskImage = `radial-gradient(circle, transparent ${hole}px, #000 ${hole + 60}px)`;
      }
      draw(t, reach, hole);
      if (t > AT.blast && flying.length === 0) {
        overlay.classList.add('blown');
        flying.push(...blowAway(overlay, text, reach));
      }
    }
    frame = requestAnimationFrame(step);
    /** In a hurry? A click ends it, unless it's the second half of a double click on the button. */
    function hurry() {
      if (performance.now() - start > DARK_AFTER) finish();
    }
    overlay.addEventListener('pointerdown', hurry);

    return () => {
      cancelAnimationFrame(frame);
      overlay.removeEventListener('pointerdown', hurry);
      overlay.classList.remove('dark', 'blown');
      flying.forEach((animation) => animation.cancel());
      toll.forEach((piece) => (piece.inert = false));
    };
  });

  return (
    <>
      <div class="darkness" ref={darkness} />
      <canvas class="energy" ref={canvas} aria-hidden="true" />
      <p class="once" ref={text} role="status" aria-label="Just this once">
        <For each={WORDS}>
          {(word, i) => (
            <span style={{ 'animation-delay': `${AT.text + i() * WORD_GAP}ms` }}>{word}</span>
          )}
        </For>
      </p>
    </>
  );
}

/** Throws every piece of the toll outwards from the middle of the screen. */
function blowAway(overlay: HTMLElement, text: HTMLElement, reach: number): Animation[] {
  const middle = { x: overlay.clientWidth / 2, y: overlay.clientHeight / 2 };
  const pieces = overlay.querySelectorAll<HTMLElement>('.quiz > *, .overlay > .link');
  const thrown = [...pieces].map((piece) => {
    const box = piece.getBoundingClientRect();
    const angle =
      Math.atan2(box.y + box.height / 2 - middle.y, box.x + box.width / 2 - middle.x) +
      random(-0.7, 0.7);
    const x = Math.cos(angle) * reach * 1.3;
    const y = Math.sin(angle) * reach * 1.3;
    return piece.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 1, offset: 0.6 },
        {
          opacity: 0,
          transform: `translate(${x}px, ${y}px) rotate(${random(-500, 500)}deg) scale(1.6)`,
        },
      ],
      { duration: 620, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'forwards' },
    );
  });
  const gone = text.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.7)' }], {
    duration: 260,
    easing: 'ease-out',
    fill: 'forwards',
  });
  return [...thrown, gone];
}

function createEnergy(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!;
  // Full sharpness isn't visible in a glow, and it's a lot more work on big screens.
  const scale = Math.min(devicePixelRatio, 1.5);
  const sparks = Array.from({ length: 90 }, () => ({
    angle: random(0, Math.PI * 2),
    period: random(450, 1000),
    offset: random(0, 1000),
    width: random(1, 3.5),
    speed: random(0.6, 1.3),
  }));
  let edge: number[] = [];
  let edgeAt = -Infinity;

  function disc(radius: number, stops: [number, string][], inner = 0) {
    const fill = context.createRadialGradient(0, 0, inner, 0, 0, radius);
    for (const [at, color] of stops) fill.addColorStop(at, color);
    context.fillStyle = fill;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    if (inner > 0) context.arc(0, 0, inner, 0, Math.PI * 2, true);
    context.fill();
  }

  function streak(angle: number, from: number, to: number, width: number, color: string) {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(Math.cos(angle) * from, Math.sin(angle) * from);
    context.lineTo(Math.cos(angle) * to, Math.sin(angle) * to);
    context.stroke();
  }

  function charge(t: number, reach: number, radius: number) {
    const power = between(t, AT.ball, AT.squeeze);
    disc(radius * 5, [
      [0, `rgba(226, 70, 240, ${0.35 + 0.3 * power})`],
      [0.4, `rgba(140, 40, 210, ${0.16 + 0.14 * power})`],
      [1, 'rgba(90, 20, 160, 0)'],
    ]);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + t / 2600 + Math.sin(i * 9) * 0.3;
      const length = radius * (2.4 + Math.sin(t / 190 + i * 5));
      streak(angle, radius, length, radius * 0.07, `rgba(255, 150, 250, ${0.22 * power})`);
    }
    // Sparks get pulled in from the dark.
    for (const spark of sparks) {
      const pull = ((t + spark.offset) % spark.period) / spark.period;
      const distance = radius + (1 - pull) ** 2 * reach * 0.6;
      const color = `rgba(255, 170, 250, ${pull * power})`;
      streak(spark.angle + pull * 0.9, distance, distance * 1.09, spark.width, color);
    }
    disc(radius, [
      [0, '#ffffff'],
      [0.28, '#ffe3fd'],
      [0.6, '#f266ee'],
      [0.9, '#b12ad8'],
      [1, '#7d1bbd'],
    ]);
    // A crackling edge that keeps changing shape.
    if (t - edgeAt > 55) {
      edge = Array.from({ length: 44 }, () => random(0.99, 1.09));
      edgeAt = t;
    }
    context.strokeStyle = '#ffd6fb';
    context.lineWidth = Math.max(1.5, radius * 0.025);
    context.beginPath();
    edge.forEach((wobble, i) => {
      const angle = (i / edge.length) * Math.PI * 2;
      context.lineTo(Math.cos(angle) * radius * wobble, Math.sin(angle) * radius * wobble);
    });
    context.closePath();
    context.stroke();
  }

  function blast(t: number, reach: number, radius: number, hole: number) {
    const outer = radius + easeOut(between(t, AT.blast, AT.blast + 320)) * reach * 1.2;
    context.globalAlpha = 1 - easeIn(between(t, AT.hole + 200, AT.end));
    if (outer > hole) {
      disc(
        outer,
        [
          [0, '#fff0fe'],
          [0.35, '#ff9df6'],
          [0.75, '#c63be6'],
          [1, 'rgba(120, 30, 190, 0)'],
        ],
        hole,
      );
    }
    const flight = easeOut(between(t, AT.blast, AT.end));
    for (const spark of sparks) {
      const distance = flight * reach * spark.speed;
      if (distance > hole) {
        streak(spark.angle, distance * 0.85, distance, spark.width * 1.6, '#ffe3fd');
      }
    }
    context.globalAlpha = 1;
  }

  return (t: number, reach: number, hole: number) => {
    const width = Math.round(canvas.clientWidth * scale);
    const height = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    if (t < AT.ball) return;

    const grown = easeOut(between(t, AT.ball, AT.text + 200));
    const squeezed = 1 - 0.5 * easeIn(between(t, AT.squeeze, AT.blast));
    const pulse = 1 + 0.025 * Math.sin(t / 45);
    const radius = Math.max(1, Math.min(reach * 0.17, 130) * grown * squeezed * pulse);
    const shake = 5 * easeIn(between(t, AT.ball, AT.blast));
    const x = canvas.clientWidth / 2 + random(-shake, shake);
    const y = canvas.clientHeight / 2 + random(-shake, shake);
    context.setTransform(scale, 0, 0, scale, x * scale, y * scale);
    if (t < AT.blast) charge(t, reach, radius);
    else blast(t, reach, radius, hole);
  };
}
