import { stops, type Screen } from '@/content';

type Hooks = {
  onStop: (i: number, reading: boolean) => void;
  onMove: (part: number) => void;
};
type Four = [number, number, number, number];
type Paint = string | CanvasGradient;
// a vehicle is drawn with its nose at 0 and its wheels at 0, running back to -len
type Ride = { len: number; tall: number; stop: number; wire: boolean; lamp?: [number, number]; draw: () => void };

const GAP = 1500; // distance between stops
const LAST = (stops.length - 1) * GAP;
const SEA = [3.45 * GAP, 4.55 * GAP]; // where the bridge starts and ends
const TAU = Math.PI * 2;

// sky colours along the way: top, middle, horizon
const SKY: [number, string, string, string][] = [
  [0, '#10262f', '#8c4a37', '#f6ae63'],
  [2, '#0d212b', '#47514f', '#e48a55'],
  [3, '#091a23', '#1f4350', '#b9745a'],
  [4, '#040c12', '#0a202c', '#1f5063'],
  [5, '#08171f', '#1b3c48', '#5b8288'],
  [6, '#12303b', '#4b7178', '#f3bd93'],
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const noise = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
const blend = (a: string, b: string, t: number) => {
  const p = rgb(a),
    q = rgb(b);
  return '#' + p.map((v, i) => toHex(mix(v, q[i], t))).join('');
};

// a double pendulum, the classic chaos experiment
const ARM = 1;
function swing([a, b, u, v]: Four): Four {
  const g = 7,
    d = a - b,
    m = ARM * (3 - Math.cos(2 * d));
  return [
    u,
    v,
    (-3 * g * Math.sin(a) - g * Math.sin(a - 2 * b) - 2 * Math.sin(d) * ARM * (v * v + u * u * Math.cos(d))) / m,
    (2 * Math.sin(d) * (2 * u * u * ARM + 2 * g * Math.cos(a) + v * v * ARM * Math.cos(d))) / m,
  ];
}

export function startLine(trip: HTMLElement, cv: HTMLCanvasElement, hooks: Hooks): () => void {
  const c = cv.getContext('2d')!;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const stop = new AbortController();
  let W = 0,
    H = 0,
    S = 1,
    V = 0, // width of the view in drawing units
    phone = false,
    x = 0,
    goal = 0,
    T = 0,
    speed = 0,
    raf = 0,
    last = 0,
    here = -1,
    reading = false,
    arrive = 1,
    near = true,
    strip = '';
  const RAIL = 596;

  const fill = (k: Paint) => (c.fillStyle = k);
  const box = (px: number, y: number, w: number, h: number, k: Paint) => {
    fill(k);
    c.fillRect(px, y, w, h);
  };
  const round = (px: number, y: number, w: number, h: number, r: number, k: Paint) => {
    fill(k);
    c.beginPath();
    if (c.roundRect) c.roundRect(px, y, w, h, r);
    else c.rect(px, y, w, h);
    c.fill();
  };
  const dot = (px: number, y: number, r: number, k: Paint) => {
    fill(k);
    c.beginPath();
    c.arc(px, y, r, 0, TAU);
    c.fill();
  };
  const shape = (k: Paint, ...p: number[]) => {
    fill(k);
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[0], p[1]);
    c.fill();
  };
  const line = (k: Paint, w: number, ...p: number[]) => {
    c.strokeStyle = k;
    c.lineWidth = w;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[0], p[1]);
    c.stroke();
  };
  const type = (s: string, px: number, y: number, size: number, k: string, weight = 550, align: CanvasTextAlign = 'left') => {
    fill(k);
    c.font = `${weight} ${size}px Hanken, sans-serif`;
    c.textAlign = align;
    c.fillText(s, px, y);
  };
  const faded = (a: number, f: () => void) => {
    if (a <= 0.01) return;
    const was = c.globalAlpha;
    c.globalAlpha = was * a;
    f();
    c.globalAlpha = was;
  };
  const down = (y0: number, y1: number, ...k: string[]) => {
    const g = c.createLinearGradient(0, y0, 0, y1);
    k.forEach((v, i) => g.addColorStop(i / (k.length - 1), v));
    return g;
  };

  const across = (x0: number, x1: number, ...k: string[]) => {
    const g = c.createLinearGradient(x0, 0, x1, 0);
    k.forEach((v, i) => g.addColorStop(i / (k.length - 1), v));
    return g;
  };

  // soft light around the sun, the moon, the screens and the headlamp
  const glow = (px: number, y: number, size: number, k: string, strength: number) => {
    const g = c.createRadialGradient(px, y, 0, px, y, size);
    g.addColorStop(0, k);
    g.addColorStop(0.35, k + '66');
    g.addColorStop(1, k + '00');
    faded(strength, () => box(px - size, y - size, size * 2, size * 2, g));
  };

  const sky = (v: number) => {
    const s = clamp(v / GAP, 0, 6);
    let i = 0;
    while (i < SKY.length - 2 && s > SKY[i + 1][0]) i++;
    const a = SKY[i],
      b = SKY[i + 1],
      t = (s - a[0]) / (b[0] - a[0]);
    return [blend(a[1], b[1], t), blend(a[2], b[2], t), blend(a[3], b[3], t)];
  };

  // where something at `place` sits on screen, for a layer that moves at `rate`
  const mid = () => V * (phone ? 0.5 : 0.62);
  const seen = (place: number, rate: number) => mid() + (place - x) * rate;

  const tree = (px: number, base: number, size: number, k: string, palm: boolean) => {
    if (palm) {
      line(k, 4, px, base + 20, px + 3, base - size, px + 8, base - size * 1.9);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI + (i / 6) * Math.PI,
          tx = px + 8 + Math.cos(a) * size * 0.85,
          ty = base - size * 1.9 + Math.sin(a) * size * 0.4;
        shape(k, px + 8, base - size * 1.9 - 3, (px + 8 + tx) / 2, ty - 5, tx, ty + size * 0.3, (px + 8 + tx) / 2, ty + 3);
      }
      return;
    }
    box(px - 2, base - size * 0.7, 5, size + 20, k);
    for (const [d, y, z] of [[-0.6, 0.8, 0.5], [0.6, 0.85, 0.5], [0, 1.15, 0.62]]) dot(px + d * size, base - y * size, z * size, k);
  };

  // rows of buildings, hazier the further away they are
  const city = (rate: number, base: number, low: number, high: number, tint: string, lights: number, seed: number, irish: boolean, trees = tint) => {
    const step = 58;
    const from = Math.floor((x * rate - mid() - 80) / step),
      to = Math.ceil((x * rate - mid() + V + 80) / step);
    for (let i = from; i <= to; i++) {
      const n = noise(i + seed),
        w = step * (0.72 + noise(i * 3 + seed) * 0.5);
      const tall = irish ? mix(low, high, n) * 0.55 + low * 0.35 : mix(low, high, n * n);
      const px = mid() + i * step - x * rate;
      box(px, base - tall, w, tall + 60, tint);
      if (irish) {
        // Georgian terraces: pitched roofs, chimney stacks with pots, a lit fanlight over some doors
        shape(tint, px, base - tall, px + w / 2, base - tall - 17, px + w, base - tall);
        box(px + w * 0.72, base - tall - 26, 12, 26, tint);
        for (const d of [1, 7]) box(px + w * 0.72 + d, base - tall - 32, 3, 7, tint);
      } else if (n > 0.72) line(tint, 2, px + w / 2, base - tall, px + w / 2, base - tall - 34);
      else if (n > 0.4) {
        // a stair head and a water tank on the flat roofs
        box(px + 5, base - tall - 9, w * 0.32, 10, tint);
        box(px + w * 0.6, base - tall - 5, 3, 6, tint);
        box(px + w * 0.6 + 9, base - tall - 5, 3, 6, tint);
        round(px + w * 0.6 - 2, base - tall - 15, 16, 11, 3, tint);
      } else if (n > 0.2) box(px + w * 0.2, base - tall - 14, w * 0.6, 15, tint);
      if (lights)
        for (let q = 0; q < Math.floor(w / 13); q++)
          for (let r = 0; r < tall / 17 - 1; r++)
            if (noise(i * 31 + q * 7 + r * 3 + seed) > 0.66) faded(lights, () => box(px + 6 + q * 13, base - tall + 10 + r * 17, 5, 7, '#ffd9a0'));
      if (rate > 0.4 && noise(i * 5 + seed) > 0.45) tree(px + w * 0.9, base - 2, 22 + noise(i * 9) * 20, trees, !irish && noise(i * 5 + seed) > 0.86);
    }
  };

  // landmarks
  const at = (place: number, rate: number, reach: number, f: () => void) => {
    const px = seen(place, rate);
    if (px < -reach || px > V + reach) return;
    c.save();
    c.translate(px, 0);
    f();
    c.restore();
  };
  // each landmark has a face, a lit side, a shaded side and warm windows
  type Tones = { k: string; lit: string; dim: string };
  const LAMP = '#ffd9a0';
  const windows = (px: number, y: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number, on: number, seed: number) => {
    fill(LAMP);
    c.beginPath();
    for (let q = 0; q < cols; q++) for (let r = 0; r < rows; r++) if (noise(seed + q * 7.3 + r * 3.1) < on) c.rect(px + q * dx, y + r * dy, w, h);
    c.fill();
  };
  const arches = (px: number, y: number, n: number, dx: number, w: number, h: number, k: Paint) => {
    fill(k);
    c.beginPath();
    for (let i = 0; i < n; i++) {
      c.moveTo(px + i * dx, y + h);
      c.lineTo(px + i * dx, y + w / 2);
      c.arc(px + i * dx + w / 2, y + w / 2, w / 2, Math.PI, 0);
      c.lineTo(px + i * dx + w, y + h);
    }
    c.fill();
  };
  const dome = (px: number, y: number, rx: number, ry: number, { k, lit }: Tones) => {
    const half = (a: number, w: number, kk: string) => {
      fill(kk);
      c.beginPath();
      c.ellipse(a, y, w, ry, 0, Math.PI, 0);
      c.fill();
    };
    half(px, rx, k);
    half(px + rx * 0.42, rx * 0.5, lit);
    line(k, 3, px, y - ry, px, y - ry - rx * 0.6);
    dot(px, y - ry - 2, rx * 0.09 + 1, k);
  };

  // Vidhana Soudha, the parliament in Bengaluru
  const soudha = (t: Tones) => {
    box(-250, -88, 500, 120, t.k);
    box(-258, -97, 516, 9, t.lit);
    arches(-240, -74, 22, 22, 13, 58, t.dim);
    windows(-238, -58, 22, 1, 22, 1, 9, 36, 0.55, 3);
    for (const d of [-226, 226, -128, 128]) {
      box(d - 20, -118, 40, 24, t.k);
      dome(d, -118, 17, 20, t);
    }
    box(-88, -128, 176, 130, t.k);
    box(-94, -136, 188, 8, t.lit);
    for (let i = 0; i < 8; i++) box(-80 + i * 22, -124, 7, 104, t.lit);
    windows(-70, -112, 7, 2, 22, 48, 10, 30, 0.8, 9);
    box(-52, -152, 104, 18, t.k);
    dome(0, -152, 46, 48, t);
    for (let i = 0; i < 4; i++) box(-104 - i * 7, -20 + i * 6, 208 + i * 14, 6, i % 2 ? t.k : t.lit);
  };
  // Bangalore Palace: towers and battlements
  const palace = (t: Tones) => {
    const teeth = (px: number, y: number, w: number, k: string) => {
      box(px, y, w, 7, k);
      for (let q = 0; q < w - 3; q += 11) box(px + q, y - 7, 6, 8, k);
    };
    box(-210, -92, 420, 120, t.k);
    teeth(-210, -96, 420, t.k);
    arches(-196, -76, 19, 21, 10, 26, t.dim);
    windows(-194, -68, 19, 1, 21, 1, 6, 18, 0.55, 5);
    const towers: [number, number, number][] = [[-216, 40, 150], [-118, 34, 128], [-34, 52, 186], [70, 34, 134], [150, 58, 162]];
    towers.forEach(([px, w, h], i) => {
      box(px, -h, w, h + 20, t.k);
      box(px + w * 0.66, -h, w * 0.34, h + 20, t.lit);
      teeth(px - 4, -h - 4, w + 8, t.k);
      arches(px + w / 2 - 5, -h + 18, 1, 1, 10, 24, LAMP);
      if (h > 140) arches(px + w / 2 - 5, -h + 58, 1, 1, 10, 24, i % 2 ? t.dim : LAMP);
    });
    line(t.k, 2.5, -8, -186, -8, -214);
    shape('#ff7448', -8, -214, 10 + Math.sin(T * 2) * 2, -208, -8, -202);
  };
  // the glass offices of a Bengaluru tech park
  const offices = (t: Tones) => {
    const glass = (px: number, w: number, h: number, bend: number, seed: number) => {
      c.beginPath();
      c.moveTo(px, 20);
      c.lineTo(px, -h + bend);
      c.quadraticCurveTo(px + w * 0.4, -h - bend * 0.3, px + w, -h);
      c.lineTo(px + w, 20);
      fill(across(px, px + w, t.dim, t.k, t.lit));
      c.fill();
      const rows = Math.floor((h - bend - 8) / 15);
      for (let r = 0; r < rows; r++) box(px, -h + bend + 10 + r * 15, w, 2.5, t.dim);
      windows(px + 5, -h + bend + 13.5, Math.floor((w - 6) / 15), rows, 15, 15, 13, 10.5, 0.42, seed);
    };
    glass(-190, 92, 142, 10, 4);
    glass(96, 104, 160, 0, 8);
    glass(-82, 124, 206, 34, 2);
    glass(48, 62, 118, 0, 6);
    line(t.k, 3, 20, -206, 20, -244);
    faded(0.5 + Math.sin(T * 2.2) * 0.4, () => dot(20, -246, 3, '#ff7448'));
    box(-206, -24, 420, 50, t.k);
    windows(-200, -18, 34, 1, 12, 1, 9, 12, 0.7, 7);
  };
  // the stone main building at the Indian Institute of Science
  const institute = (t: Tones) => {
    box(-222, -78, 444, 100, t.k);
    box(-228, -86, 456, 8, t.lit);
    arches(-210, -66, 19, 23, 14, 56, t.dim);
    windows(-206, -52, 19, 1, 23, 1, 6, 30, 0.5, 6);
    for (const d of [-222, 178]) {
      box(d, -104, 44, 60, t.k);
      box(d - 4, -110, 52, 6, t.lit);
    }
    box(-62, -112, 124, 130, t.k);
    box(-68, -119, 136, 7, t.lit);
    arches(-46, -100, 3, 34, 24, 70, t.dim);
    arches(-40, -90, 3, 34, 12, 54, LAMP);
    box(-27, -196, 54, 90, t.k);
    box(9, -196, 18, 78, t.lit);
    box(-32, -200, 64, 6, t.k);
    arches(-15, -186, 2, 18, 11, 36, LAMP);
    box(-20, -218, 40, 20, t.k);
    dome(0, -218, 19, 20, t);
  };
  // the water tower and library at UCD
  const campus = (t: Tones) => {
    box(-60, -92, 290, 110, t.k);
    box(-68, -101, 306, 10, t.lit);
    for (let q = 0; q < 24; q++) box(-56 + q * 12, -88, 3, 92, t.dim);
    windows(-52, -84, 24, 4, 12, 21, 8, 12, 0.5, 12);
    box(20, -122, 110, 24, t.k);
    shape(t.k, -158, 20, -147, -118, -166, -138, -110, -138, -129, -118, -118, 20);
    shape(t.lit, -134, 20, -134, -124, -110, -138, -129, -118, -118, 20);
    const top = -178,
      p: number[] = [];
    for (let i = 0; i < 10; i++) p.push(-138 + Math.cos((i / 10) * TAU + 0.314) * 47, top + Math.sin((i / 10) * TAU + 0.314) * 46);
    shape(t.k, ...p);
    const q: number[] = [];
    for (let i = 0; i < 5; i++) q.push(-138 + Math.cos((i / 5) * TAU - Math.PI / 2) * 28, top + Math.sin((i / 5) * TAU - Math.PI / 2) * 28);
    shape(t.lit, ...q);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      line(t.dim, 1.6, -138 + Math.cos(a) * 28, top + Math.sin(a) * 28, -138 + Math.cos(a) * 46, top + Math.sin(a) * 46);
    }
  };
  // the Convention Centre, with its tilted glass barrel, beside the harp bridge
  const docks = (t: Tones, bright: string) => {
    box(-300, -126, 176, 146, t.k);
    box(-306, -134, 188, 8, t.lit);
    windows(-292, -118, 13, 7, 13, 17, 8, 9, 0.35, 21);
    c.save();
    c.translate(-212, -78);
    c.rotate(0.2);
    box(-34, -88, 68, 190, across(-34, 34, t.dim, t.lit, t.k));
    fill(t.lit);
    c.beginPath();
    c.ellipse(0, -88, 34, 11, 0, 0, TAU);
    c.fill();
    windows(-31, -70, 5, 9, 13, 17, 10, 13, 0.72, 30);
    c.restore();
    c.save();
    c.translate(92, 0);
    beckett(bright, 0);
    c.restore();
  };
  const beckett = (k: string, base: number) => {
    // Samuel Beckett Bridge, Dublin, shaped like a harp
    c.strokeStyle = k;
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(-150, base);
    c.quadraticCurveTo(-120, base - 118, 60, base - 172);
    c.stroke();
    for (let i = 0; i < 22; i++) {
      const u = 0.16 + (i / 21) * 0.84,
        bx = (1 - u) ** 2 * -150 + 2 * u * (1 - u) * -120 + u * u * 60,
        by = base - (2 * u * (1 - u) * 118 + u * u * 172);
      line(k, 1.3, bx, by, -110 + i * 17, base - 6);
    }
    line(k, 2.4, 60, base - 172, -205, base);
    line(k, 2.4, 60, base - 172, -190, base);
    box(-220, base - 7, 500, 10, k);
  };
  const chimneys = (k: string, base: number) => {
    for (const d of [0, 40]) {
      shape(k, d - 8, base, d - 5, base - 236, d + 5, base - 236, d + 8, base);
      faded(0.5 + Math.sin(T * 2) * 0.4, () => dot(d, base - 240, 2.6, '#ff7448'));
    }
    box(-40, base - 46, 130, 60, k);
  };

  // what each stop has to show
  let pen: Four = [2.35, 2.7, 0, 0];
  const trail: [number, number][] = [];
  const tick = (h: number) => {
    const plus = (q: Four, w: number) => pen.map((e, i) => e + q[i] * w) as Four;
    const a = swing(pen),
      b = swing(plus(a, h / 2)),
      d = swing(plus(b, h / 2)),
      e = swing(plus(d, h));
    pen = pen.map((v, i) => v + (h / 6) * (a[i] + 2 * b[i] + 2 * d[i] + e[i])) as Four;
    trail.push([Math.sin(pen[0]) + Math.sin(pen[1]), Math.cos(pen[0]) + Math.cos(pen[1])]);
    if (trail.length > 420) trail.shift();
  };
  const SCREENS: Record<Screen, () => void> = {
    reading() {
      const rows = [
        ['The', 'little', 'fox', 'ran'],
        ['over', 'the', 'hill', 'to'],
        ['find', 'her', 'way', 'home.'],
      ];
      const n = (T * 2.1) % 16;
      rows.forEach((words, r) => {
        let px = 34;
        words.forEach((word, i) => {
          const k = r * 4 + i,
            missed = k === 6;
          c.font = '560 33px Hanken, sans-serif';
          const w = c.measureText(word).width;
          if (n > k && missed) round(px - 7, 40 + r * 50, w + 14, 41, 7, '#ff7448');
          type(word, px, 71 + r * 50, 33, n > k ? (missed ? '#10262f' : '#ffffff') : '#5f7a82', 560);
          px += w + 14;
        });
      });
      for (let i = 0; i < 66; i++) {
        const live = i / 66 < n / 12.5,
          h = 5 + Math.abs(Math.sin(i * 0.72) * Math.sin(i * 0.19 + 1)) * 40;
        round(34 + i * 6, 226 - h / 2, 3, h, 1.5, live ? '#8fd6c8' : '#36525b');
      }
    },
    chat() {
      const u = T % 9,
        ask = 'How many days off do I have left?',
        say = 'You have 12 days. Want to book some?';
      const typed = ask.slice(0, Math.floor(clamp(u / 2) * ask.length));
      c.font = '540 21px Hanken, sans-serif';
      const w = Math.max(60, c.measureText(typed).width + 40);
      round(430 - w, 46, w, 54, 14, '#ff7448');
      type(typed, 450 - w, 80, 21, '#10262f', 600);
      if (u > 2.5 && u < 3.4) for (let i = 0; i < 3; i++) dot(52 + i * 16, 152 + Math.sin(T * 9 + i) * 3, 5, '#8fd6c8');
      faded(ease(3.4, 3.8, u), () => {
        round(34, 124, c.measureText(say).width + 40, 54, 14, '#24434d');
        type(say, 54, 158, 21, '#fff', 540);
      });
      faded(ease(4.4, 4.9, u), () => {
        type('Answer checked', 34, 224, 18, '#8fd6c8', 600);
        line('#8fd6c8', 3.5, 172, 218, 178, 224, 189, 210);
      });
    },
    chaos() {
      const k = 62,
        ox = 230,
        oy = 128;
      c.lineCap = 'round';
      for (let i = 1; i < trail.length; i++)
        faded((i / trail.length) ** 1.6, () =>
          line(
            blend('#8fd6c8', '#ff7448', i / trail.length),
            2.4,
            ox + trail[i - 1][0] * k,
            oy + trail[i - 1][1] * k,
            ox + trail[i][0] * k,
            oy + trail[i][1] * k,
          ),
        );
      const a = [ox + Math.sin(pen[0]) * k, oy + Math.cos(pen[0]) * k],
        b = [a[0] + Math.sin(pen[1]) * k, a[1] + Math.cos(pen[1]) * k];
      line('#ffffff', 3, ox, oy, a[0], a[1], b[0], b[1]);
      dot(ox, oy, 4, '#fff');
      dot(a[0], a[1], 7, '#fff');
      dot(b[0], b[1], 10, '#ff7448');
      c.lineCap = 'butt';
    },
    masters() {
      // the modules, ticked off one by one
      const names = ['Databases and SQL', 'Distributed systems', 'Cloud computing', 'Deep learning', 'Generative AI'],
        n = calm ? 9 : (T * 1.2) % 10;
      type('MSc Computer Science', 34, 46, 25, '#fff', 650);
      names.forEach((name, i) => {
        const y = 92 + i * 36,
          t = clamp((n - i - 0.4) * 3);
        box(34, y - 25, 392, 1.5, '#29454e');
        type(name, 34, y, 20, t ? '#fff' : '#8fa4ab', 550);
        if (!t) return;
        c.lineCap = 'round';
        line('#8fd6c8', 4, 404, y - 8, 404 + 6 * Math.min(1, t * 2), y - 8 + 6 * Math.min(1, t * 2));
        if (t > 0.5) line('#8fd6c8', 4, 410, y - 2, 410 + 12 * (t * 2 - 1), y - 2 - 13 * (t * 2 - 1));
        c.lineCap = 'butt';
      });
    },
    tests() {
      const names = ['Sign in', 'Open a lesson', 'Answer a question', 'Show a hint', 'Save progress'];
      const n = (T * 1.1) % 8;
      names.forEach((name, i) => {
        const y = 58 + i * 40,
          done = n > i + 0.8,
          bad = i === 3;
        if (i) box(34, y - 27, 392, 1.5, '#29454e');
        type(name, 34, y, 21, done || n > i ? '#fff' : '#5f7a82', 550);
        if (done) type(bad ? 'Found a bug' : 'Pass', 426, y, 19, bad ? '#ff8f69' : '#8fd6c8', 650, 'right');
        else if (n > i) {
          c.strokeStyle = '#fff';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(417, y - 7, 8, T * 7, T * 7 + 4);
          c.stroke();
        }
      });
    },
  };

  // the boards hang high, so the landmark under each one stays in view
  const BOARD = 460;
  const boardSize = () => (phone ? Math.min(0.7, (V - 38) / BOARD) : Math.min(0.94, (V * 0.36) / BOARD));
  const boardAt = () => (phone ? V / 2 : V * 0.955 - (BOARD * boardSize()) / 2);
  const DROP = 50; // on phones the road sits lower, to make room
  const screens = () => {
    const w = BOARD,
      h = 270,
      z = boardSize();
    stops.forEach((s, i) => {
      if (!s.screen) return;
      const px = boardAt() + (i * GAP - x);
      if (px < -w || px > V + w) return;
      const top = phone ? 254 - DROP : 84;
      glow(px, top + (h * z) / 2, 430 * z, '#8fd6c8', 0.2);
      c.save();
      c.translate(px - (w * z) / 2, top);
      c.scale(z, z);
      for (const d of [-7, w - 3]) box(d, h, 10, (RAIL + 4 - top) / z - h, '#0a1a21');
      round(-7, -7, w + 14, h + 14, 14, '#0a1a21');
      round(-7, -7, w + 14, 2, 1, '#5f7a82');
      round(0, 0, w, h, 8, down(0, h, '#17333d', '#10262f'));
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      shape('#ffffff08', 250, 0, 370, 0, 210, h, 90, h);
      SCREENS[s.screen]();
      if (s.screen !== 'chaos' && s.screen !== 'masters') type('Example', w - 16, h - 9, 13, '#7f989f', 500, 'right');
      c.restore();
    });
  };

  // the train, nose at 0, running left out of view
  let lift = 1;
  const train = (len: number) => {
    const top = -104;
    const body = () => {
      c.beginPath();
      c.moveTo(-len, top);
      c.lineTo(-178, top);
      c.bezierCurveTo(-104, top, -34, -62, -4, -30);
      c.quadraticCurveTo(4, -14, -16, -12);
      c.lineTo(-len, -12);
      c.closePath();
    };
    body();
    fill(down(top, -12, '#ffffff', '#e6ebea', '#aebcbf'));
    c.fill();
    c.save();
    body();
    c.clip();
    box(-len, -40, len + 20, 5, '#ff7448');
    box(-len, -35, len + 20, 30, '#17333d');
    round(-len - 40, -88, len - 96, 34, 8, '#10262f');
    for (let q = 0; q < len / 52; q++) {
      const px = -196 - q * 52;
      if (q % 7 === 6) {
        // doors sit between the carriages' windows
        round(px + 1, -92, 39, 80, 5, '#93a5a9');
        round(px + 3, -90, 35, 77, 4, '#e3e9e8');
        round(px + 8, -83, 25, 33, 4, down(-83, -50, '#ffe9bd', '#ffc877'));
        box(px + 20, -90, 1.5, 77, '#93a5a9');
        continue;
      }
      round(px, -83, 41, 24, 4, down(-83, -59, '#fff0cc', '#ffc877'));
      for (const d of [5, 25]) round(px + d, -70, 10, 14, 3, '#b9783c80');
    }
    shape('#10262f', -122, -96, -96, -88, -50, -58, -112, -56);
    shape('#ffffff38', -114, -90, -100, -86, -70, -66, -104, -64);
    for (let px = -338; px > -len; px -= 364) {
      box(px, top, 7, 100, '#40555c');
      box(px + 7, top, 1.5, 100, '#ffffff90');
    }
    box(-len, top + 2, len - 176, 2, '#ffffff');
    shape('#ffffff30', -170, -98, -128, -92, -120, -54, -160, -52);
    c.restore();
    box(-len, -12, len - 60, 6, '#0a1a21');
    for (let px = -96; px > -len; px -= 182) for (const d of [0, 34]) {
        dot(px - d, -5, 7.5, '#0a1a21');
        dot(px - d + Math.cos(x / 9) * 4, -5 + Math.sin(x / 9) * 4, 1.5, '#8fa1a6');
      }
    // the arm that reaches the wire
    line('#0a1a21', 3, -470, top, -442, top - 21 / lift, -466, top - 42 / lift);
    line('#0a1a21', 3, -482, top - 42 / lift, -450, top - 42 / lift);
    dot(-26, -34, 4.5, '#fffbe6');
    glow(-24, -34, 46, '#fff3cf', 0.8);
  };


  const wheel = (px: number, size: number) => {
    dot(px, -size, size, '#0a1a21');
    dot(px, -size, size * 0.52, '#aebcbf');
    for (let i = 0; i < 3; i++) dot(px + Math.cos(x / size + i * 2.1) * size * 0.28, -size + Math.sin(x / size + i * 2.1) * size * 0.28, size * 0.1, '#40555c');
  };
  const pane = (px: number, y: number, w: number, h: number) => {
    round(px, y, w, h, 4, down(y, y + h, '#fff0cc', '#ffc877'));
    for (let q = 6; q + 12 < w; q += 20) round(px + q, y + h * 0.56, 11, h * 0.44, 3, '#b9783c80');
  };
  const lamp = (px: number, y: number) => {
    dot(px, y, 4.5, '#fffbe6');
    glow(px, y, 46, '#fff3cf', 0.8);
  };
  const doors = (px: number, y: number, w: number, h: number, k: string) => {
    round(px, y, w, h, 4, k);
    round(px + 4, y + 6, w / 2 - 6, h - 16, 3, down(y, y + h, '#fff0cc', '#ffc877'));
    round(px + w / 2 + 2, y + 6, w / 2 - 6, h - 16, 3, down(y, y + h, '#fff0cc', '#ffc877'));
  };
  const arm = (px: number, y: number) => {
    const wireAt = -146 / lift;
    line('#0a1a21', 3, px, y, px + 24, (y + wireAt) / 2, px + 4, wireAt);
    line('#0a1a21', 3, px - 12, wireAt, px + 20, wireAt);
  };

  const cityBus = () => {
    round(-420, -120, 420, 106, 13, down(-120, -14, '#58b2de', '#2a86b8', '#1a628c'));
    box(-420, -44, 418, 5, '#ffffff');
    round(-410, -127, 150, 9, 4, '#d5dfe1');
    round(-412, -106, 350, 50, 7, '#10262f');
    for (let i = 0; i < 6; i++) if (i !== 3) pane(-405 + i * 57, -101, 50, 40);
    doors(-236, -104, 56, 86, '#17506f');
    shape('#10262f', -54, -106, -9, -106, -3, -48, -54, -48);
    shape('#ffffff30', -46, -102, -30, -102, -36, -52, -48, -52);
    round(-50, -117, 44, 8, 2, '#10262f');
    round(-47, -115, 32, 4, 1, '#ffb04d');
    box(-420, -18, 418, 6, '#10262f');
    wheel(-86, 17);
    wheel(-338, 17);
    lamp(-6, -32);
  };
  const metro = () => {
    const len = 930;
    c.beginPath();
    c.moveTo(-len, -108);
    c.lineTo(-58, -108);
    c.quadraticCurveTo(-24, -106, -8, -44);
    c.quadraticCurveTo(0, -14, -14, -12);
    c.lineTo(-len, -12);
    c.closePath();
    fill(down(-108, -12, '#f7f9f8', '#cfd8da', '#93a5a9'));
    c.fill();
    box(-len, -40, len - 9, 13, '#7d4aa8');
    round(-len + 6, -92, len - 78, 40, 6, '#10262f');
    for (let car = 0; car < 3; car++) {
      const o = -84 - car * 290;
      for (const d of [0, 100, 200]) pane(o - d - 46, -87, 42, 30);
      for (const d of [50, 150]) doors(o - d - 46, -92, 44, 76, '#b4c2c5');
      box(o - 258, -108, 9, 96, '#26404a');
    }
    shape('#10262f', -62, -97, -40, -95, -17, -50, -62, -50);
    shape('#ffffff30', -56, -92, -48, -92, -36, -54, -54, -54);
    box(-len, -12, len - 24, 5, '#0a1a21');
    for (let q = -70; q > -len; q -= 145) for (const d of [0, 30]) wheel(q - d, 7);
    arm(-330, -108);
    lamp(-9, -34);
  };
  const taxi = () => {
    c.beginPath();
    c.moveTo(-232, -20);
    c.lineTo(-234, -44);
    c.quadraticCurveTo(-230, -56, -204, -57);
    c.quadraticCurveTo(-172, -86, -146, -87);
    c.lineTo(-104, -86);
    c.quadraticCurveTo(-82, -84, -56, -57);
    c.quadraticCurveTo(-8, -53, -3, -36);
    c.lineTo(-2, -18);
    c.closePath();
    fill(down(-87, -16, '#ffffff', '#e3e9e8', '#a9b8bb'));
    c.fill();
    shape('#10262f', -190, -57, -166, -76, -146, -80, -126, -80, -126, -56);
    shape('#10262f', -120, -80, -104, -79, -88, -73, -66, -55, -120, -56);
    shape('#ffc87799', -182, -58, -162, -72, -146, -76, -130, -76, -130, -58);
    shape('#ffffff2e', -112, -78, -100, -78, -88, -58, -106, -58);
    line('#93a5a9', 1.6, -123, -80, -123, -24);
    line('#93a5a9', 1.6, -64, -54, -70, -24);
    box(-116, -46, 15, 3, '#6f8288');
    box(-186, -46, 15, 3, '#6f8288');
    box(-232, -31, 228, 5, '#ffc928');
    round(-138, -97, 42, 12, 3, '#ffc928');
    type('TAXI', -117, -87.6, 10, '#10262f', 800, 'center');
    round(-234, -46, 7, 12, 2, '#e8432e');
    for (const px of [-52, -186]) {
      fill('#10262f');
      c.beginPath();
      c.arc(px, -17, 22, Math.PI, 0);
      c.fill();
      wheel(px, 17);
    }
    lamp(-9, -38);
  };
  const plane = () => {
    // tail, far wing, body, engine, near wing
    shape('#d95a30', -500, -92, -556, -186, -508, -186, -424, -96);
    shape('#ff7448', -494, -92, -544, -180, -516, -180, -438, -96);
    shape('#8ea1a6', -470, -76, -560, -96, -532, -98, -420, -84);
    c.beginPath();
    c.moveTo(-548, -88);
    c.quadraticCurveTo(-480, -104, -400, -104);
    c.lineTo(-96, -104);
    c.bezierCurveTo(-42, -104, -8, -82, 0, -66);
    c.quadraticCurveTo(-6, -46, -92, -42);
    c.lineTo(-360, -42);
    c.quadraticCurveTo(-470, -48, -548, -88);
    fill(down(-104, -42, '#ffffff', '#e3eae9', '#8fa1a6'));
    c.fill();
    box(-452, -66, 420, 4, '#ff7448');
    for (let i = 0; i < 24; i++) round(-414 + i * 13.5, -85, 7, 10, 3, '#ffd28a');
    round(-92, -92, 11, 32, 3, '#c3cfd1');
    shape('#10262f', -58, -92, -38, -88, -20, -75, -50, -76);
    round(-250, -44, 74, 27, 13, '#cfd8da');
    round(-190, -44, 14, 27, 6, '#17333d');
    shape('#b9c7ca', -300, -54, -178, -54, -330, 4, -366, 4);
    shape('#7f9298', -178, -54, -330, 4, -340, 4, -200, -54);
    faded(Math.sin(T * 5) > 0.72 ? 1 : 0.15, () => glow(-346, 3, 36, '#ff5a3c', 1));
    faded(Math.sin(T * 5 + 2) > 0.8 ? 1 : 0.1, () => glow(-528, -184, 34, '#ffffff', 1));
  };
  const doubleDecker = () => {
    round(-372, -182, 372, 168, 15, down(-182, -14, '#ffd95c', '#ffc928', '#e0a516'));
    c.save();
    c.beginPath();
    if (c.roundRect) c.roundRect(-372, -182, 372, 168, 15);
    else c.rect(-372, -182, 372, 168);
    c.clip();
    c.beginPath();
    c.moveTo(-372, -182);
    c.lineTo(-268, -182);
    c.quadraticCurveTo(-306, -90, -214, -14);
    c.lineTo(-372, -14);
    fill('#17435a');
    c.fill();
    c.restore();
    round(-362, -168, 312, 42, 6, '#10262f');
    for (let i = 0; i < 6; i++) pane(-357 + i * 51, -163, 45, 32);
    round(-310, -94, 198, 44, 6, '#10262f');
    for (let i = 0; i < 4; i++) pane(-305 + i * 48, -89, 42, 34);
    doors(-104, -96, 48, 78, '#b98a12');
    shape('#10262f', -46, -169, -8, -169, -3, -127, -46, -127);
    shape('#10262f', -46, -96, -4, -96, -2, -44, -46, -44);
    shape('#ffffff2e', -40, -166, -28, -166, -32, -130, -40, -130);
    shape('#ffffff2e', -40, -92, -28, -92, -32, -48, -40, -48);
    round(-52, -121, 48, 19, 3, '#10262f');
    type('UCD', -28, -106.5, 14, '#ffb04d', 800, 'center');
    wheel(-74, 18);
    wheel(-296, 18);
    lamp(-6, -33);
  };
  const tram = () => {
    const len = 860;
    c.beginPath();
    c.moveTo(-len, -100);
    c.lineTo(-92, -100);
    c.bezierCurveTo(-46, -99, -16, -66, -4, -34);
    c.quadraticCurveTo(2, -10, -18, -7);
    c.lineTo(-len, -7);
    c.closePath();
    fill(down(-100, -7, '#e9eeee', '#c3cfd1', '#8c9ea3'));
    c.fill();
    c.save();
    c.clip();
    box(-len, -34, len, 7, '#ffc928');
    round(-len - 20, -90, len - 68, 46, 7, '#10262f');
    for (let car = 0; car < 4; car++) {
      const o = -112 - car * 214;
      for (const d of [0, 118]) pane(o - d - 50, -85, 54, 36);
      doors(o - 106, -89, 50, 76, '#a3b3b7');
      for (let q = 0; q < 4; q++) box(o - 186 + q * 4, -100, 2, 93, '#26404a');
    }
    shape('#10262f', -88, -91, -62, -89, -22, -48, -88, -46);
    shape('#ffffff30', -80, -86, -70, -86, -48, -50, -70, -50);
    c.restore();
    for (let q = -96; q > -len; q -= 214) for (const d of [0, 34]) dot(q - d, -5, 7, '#0a1a21');
    arm(-420, -100);
    lamp(-9, -29);
  };

  // one for each stop
  const RIDES: Ride[] = [
    { len: 420, tall: 127, stop: 0.56, wire: false, lamp: [-6, -32], draw: cityBus },
    { len: 930, tall: 108, stop: 0.6, wire: true, lamp: [-9, -34], draw: metro },
    { len: 236, tall: 97, stop: 0.47, wire: false, lamp: [-9, -38], draw: taxi },
    { len: 1200, tall: 104, stop: 0.6, wire: true, lamp: [-22, -32], draw: () => train(1200) },
    { len: 556, tall: 186, stop: 0.62, wire: false, draw: plane },
    { len: 372, tall: 182, stop: 0.49, wire: false, lamp: [-6, -33], draw: doubleDecker },
    { len: 860, tall: 100, stop: 0.6, wire: true, lamp: [-9, -29], draw: tram },
  ];

  const draw = () => {
    c.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    const [k1, k2, k3] = sky(x);
    const g = c.createLinearGradient(0, 0, 0, RAIL * S);
    g.addColorStop(0, k1);
    g.addColorStop(0.42, blend(k1, k2, 0.4));
    g.addColorStop(0.72, k2);
    g.addColorStop(1, k3);
    box(0, 0, W, H, g);
    c.scale(S, S);
    const s = x / GAP,
      night = ease(2, 3.6, s) * (1 - ease(4.6, 5.8, s));
    faded(night, () => {
      for (let i = 0; i < 120; i++) {
        const px = noise(i) * V,
          y = noise(i + 50) * 420;
        // keep the stars out of the words
        if (y < 330 && (phone || (px < V * 0.66 && y > 110) || y < 60)) continue;
        dot(px, y, 0.7 + noise(i + 9) * 1.1, '#e8f1f0');
      }
    });
    const horizon = 548;
    // sun going down, moon over the sea, light coming back
    const sunX = V * (phone ? 0.78 : 0.86) - x * 0.02,
      sunY = mix(phone ? 455 : 400, 590, ease(0, 2.4, s));
    glow(sunX, sunY, 420, '#ffc27d', 0.75 * (1 - ease(1, 2.6, s)));
    faded(1 - ease(1.2, 2.6, s), () => dot(sunX, sunY, 62, '#ffe2b0'));
    glow(V * 0.3, 560, 520, '#ffd7b0', 0.6 * ease(5.2, 6, s));
    const mx = V * (phone ? 0.74 : 0.76) - (x - 4 * GAP) * 0.05;
    glow(mx, phone ? 392 : 250, 260, '#cfe0df', night * 0.32);
    faded(night, () => {
      dot(mx, phone ? 392 : 250, phone ? 40 : 58, '#f3efe0');
      dot(mx - 14, (phone ? 392 : 250) - 8, 9, '#dfd8c4');
      dot(mx + 16, (phone ? 392 : 250) + 14, 13, '#dfd8c4');
    });
    // long flat clouds
    for (let i = 0; i < 9; i++) {
      const w = 130 + noise(i + 3) * 230,
        span = V + 700,
        px = ((((noise(i) * span - x * 0.05 + T * 2.2) % span) + span) % span) - 350;
      const y = 330 + noise(i + 12) * 150;
      faded(0.2 + noise(i) * 0.16, () => {
        fill(blend(k3, '#ffffff', 0.12));
        c.beginPath();
        c.ellipse(px, y, w, 4 + noise(i + 6) * 6, 0, 0, TAU);
        c.ellipse(px + w * 0.35, y - 7, w * 0.5, 5, 0, 0, TAU);
        c.fill();
      });
    }
    c.save();
    if (phone) c.translate(0, DROP);
    const shore = '#0b1d25';
    const haze = () => box(0, horizon - 150, V, 160, down(horizon - 150, horizon + 10, k3 + '00', k3 + 'b0'));
    // one skyline sinks into the haze before the other comes up
    const skyline = (irish: boolean) => {
      city(0.1, horizon, 60, 190, blend(k3, shore, 0.32), 0, 11, irish);
      haze();
      if (irish) at(5.6 * GAP, 0.17, 320, () => chimneys(blend(k3, shore, 0.5), horizon));
      city(0.24, horizon, 34, 165, blend(k3, shore, 0.6), 0.5, 40, irish);
      haze();
      // one landmark for each stop, standing clear of the screen
      const k = blend(k3, shore, 0.62),
        tones = { k, lit: blend(k, k3, 0.34), dim: blend(k, shore, 0.5) };
      const marks: [number, () => void][] = irish
        ? [[5, () => campus(tones)], [6, () => docks(tones, blend(k3, '#ffffff', 0.28))]]
        : [[0, () => soudha(tones)], [1, () => palace(tones)], [2, () => offices(tones)], [3, () => institute(tones)]];
      for (const [i, f] of marks) {
        const px = boardAt() + (i * GAP - x) * 0.66;
        if (px < -340 || px > V + 340) continue;
        c.save();
        c.translate(px, horizon + 6);
        const z = (phone ? 0.84 : 0.92) * (i === 3 ? 0.88 : 1);
        c.scale(z, z);
        f();
        c.restore();
      }
      city(0.66, horizon + 20, 16, 62, blend(k3, shore, 0.84), 0.75, 70, irish, blend(k3, '#0c2420', 0.9));
    };
    faded(1 - ease(3.25, 3.85, s), () => skyline(false));
    faded(ease(4.15, 4.8, s), () => skyline(true));

    // water, then the land in front of it
    const water = blend(k2, '#04131b', 0.5);
    box(0, horizon, V, 300, down(horizon, 800, blend(k3, water, 0.45), water));
    faded(night, () => {
      for (let i = 0; i < 26; i++) {
        const w = 14 + noise(i) * 60 + Math.sin(T * 1.2 + i) * 9;
        box(mx - w / 2 + (noise(i + 4) - 0.5) * 22, horizon + 4 + i * 8, w, 2, '#f3efe0a0');
      }
    });
    const ground = (a: number, b: number) => {
      const l = Math.max(-10, mid() + a - x),
        r = Math.min(V + 10, mid() + b - x);
      if (r <= l) return;
      // the shore slopes down into the water
      const left = l > -10 ? 190 : 0,
        right = r < V + 10 ? 190 : 0;
      shape(down(horizon + 14, 800, '#132a32', '#0a1a21'), l, horizon + 14, r, horizon + 14, r + right, 850, l - left, 850);
    };
    ground(-9000, SEA[0]);
    ground(SEA[1], 30000);
    // the road, only where there is land
    const land: [number, number][] = [
      [-10, Math.min(V + 10, mid() + SEA[0] - x)],
      [Math.max(-10, mid() + SEA[1] - x), V + 10],
    ];
    const street = (f: (l: number, r: number) => void) => land.forEach(([l, r]) => r > l && f(l, r));
    street((l, r) => {
      box(l, RAIL + 2, r - l, 13, '#0a1a21');
      box(l, RAIL, r - l, 3, '#8fa1a6');
    });
    // masts and wire, for the rides that need them
    const wired = (i: number) => (RIDES[i].wire ? 1 : 0);
    const leg = Math.min(5, Math.floor(s));
    faded(mix(wired(leg), wired(leg + 1), ease(0.35, 0.65, s - leg)), () =>
      street((l, r) => {
        c.save();
        c.beginPath();
        c.rect(l, 0, r - l, 800);
        c.clip();
        const mast = 420;
        for (let q = Math.floor((x - mid()) / mast) - 1; q < (x + V) / mast + 1; q++) {
          const px = mid() + q * mast - x + 60;
          box(px, RAIL - 172, 5, 172, '#0a1a21');
          line('#0a1a21', 3, px, RAIL - 160, px + 34, RAIL - 150);
        }
        line('#0a1a21', 2, 0, RAIL - 146, V, RAIL - 146);
        c.restore();
      }),
    );
    screens();
    const ride = (i: number, nose: number, up = 0) => {
      const v = RIDES[i],
        zoom = phone ? Math.min(0.8, 88 / v.tall) : i === 2 ? 1.12 : 1;
      if (nose < -5 || nose - v.len * zoom > V + 5) return;
      lift = zoom;
      const y = RAIL - up + (up ? Math.sin(T * 0.9) * 5 : Math.sin(x * 0.05) * clamp(Math.abs(speed) / 900) * 0.9);
      if (v.lamp) {
        const lx = nose + v.lamp[0] * zoom,
          ly = y + v.lamp[1] * zoom;
        const beam = c.createLinearGradient(lx, 0, lx + 420, 0);
        beam.addColorStop(0, '#fff3cf80');
        beam.addColorStop(1, '#fff3cf00');
        shape(beam, lx, ly - 3, lx + 420, ly - 44, lx + 420, RAIL, lx, ly + 5);
      }
      c.save();
      c.translate(nose, y);
      if (up) c.rotate(-0.045);
      c.scale(zoom, zoom);
      v.draw();
      c.restore();
      if (up) return;
      c.save();
      c.beginPath();
      c.rect(0, RAIL + 16, V, 120);
      c.clip();
      c.translate(nose, RAIL + 18);
      c.scale(zoom, -zoom * 0.7);
      c.globalAlpha = 0.13;
      v.draw();
      c.restore();
    };
    const parked = (i: number) => V * (phone ? 0.86 : RIDES[i].stop);
    const nose = (i: number) => mix(-60, parked(i), i ? 1 : 1 - (1 - arrive) ** 3);
    const f = s - leg,
      high = phone ? 78 : 96;
    if (leg === 3) {
      // the train stops at the water and the plane carries on over the top
      ride(3, nose(3) - Math.max(0, f - 0.2) * GAP);
      const u = clamp((f - 0.3) / 0.55);
      if (u > 0) ride(4, mix(-20, parked(4), 1 - (1 - u) ** 2), high + (1 - u) * 90);
    } else if (leg === 4) {
      // the plane climbs away, and a bus is waiting on the quay
      ride(5, nose(5) + Math.max(0, 0.9 - f) * GAP);
      const u = clamp((f - 0.16) / 0.5);
      ride(4, mix(parked(4), V + 640, u * u), high + u * u * 210);
    } else {
      // one pulls away to the right, the next comes in behind it
      const out = clamp((f - 0.24) / 0.36),
        come = clamp((f - 0.47) / 0.38),
        zoomed = RIDES[leg].len;
      if (out < 1) ride(leg, mix(nose(leg), V + zoomed + 60, out * out));
      if (come > 0) ride(leg + 1, mix(-60, parked(leg + 1), 1 - (1 - come) ** 2));
    }
    c.restore();
    // Dublin, so it rains
    faded(ease(4.45, 4.9, s) * (1 - ease(5.25, 5.7, s)) * 0.42, () => {
      c.strokeStyle = '#dcebea';
      c.lineWidth = 1.2;
      c.beginPath();
      for (let i = 0; i < 90; i++) {
        const y = ((noise(i + 30) * 860 + T * (620 + noise(i) * 240)) % 860) - 40,
          px = ((((noise(i) * (V + 80) - T * 60 - x * 0.6) % (V + 80)) + V + 80) % (V + 80)) - 40;
        c.moveTo(px, y);
        c.lineTo(px - 3 - clamp(speed / 160, -9, 9), y + 21);
      }
      c.stroke();
    });
    // bushes close to us, which is what makes the train feel fast
    for (let i = Math.floor((x * 1.7 - 200) / 130); i < (x * 1.7 + V + 200) / 130; i++) {
      const world = (i * 130) / 1.7;
      if (noise(i + 2) > 0.62 || (world > SEA[0] - 500 && world < SEA[1] + 100)) continue;
      const px = i * 130 - x * 1.7,
        w = 40 + noise(i) * 60;
      fill('#07141a');
      c.beginPath();
      c.ellipse(px, 712, w, 34 + noise(i + 8) * 22, 0, 0, TAU);
      c.ellipse(px + w * 0.8, 716, w * 0.7, 26, 0, 0, TAU);
      c.fill();
    }
    // speed, only while you scroll
    faded(clamp((Math.abs(speed) - 250) / 1800) * 0.4, () => {
      for (let i = 0; i < 16; i++) {
        const w = 90 + noise(i) * 190,
          span = V + 400;
        const px = ((((noise(i + 5) * span - x * (1.5 + noise(i))) % span) + span) % span) - 300;
        box(px, 470 + noise(i + 20) * 190, w, 1.6, '#ffffff');
      }
    });
    box(0, 640, V, 170, down(640, 760, '#0a1a2100', '#0a1a21e6'));
  };

  // a little slower near each stop, so there is time to read
  const along = (part: number) => {
    const u = part * (stops.length - 1),
      i = Math.min(stops.length - 2, Math.floor(u)),
      f = u - i;
    return (i + mix(f, ease(0, 1, f), 0.85)) * GAP;
  };
  const place = () => {
    goal = along(clamp((scrollY - trip.offsetTop) / (trip.offsetHeight - innerHeight)));
  };
  const show = () => {
    const i = Math.round(x / GAP),
      read = Math.abs(x / GAP - i) < (phone ? 0.42 : 0.13);
    if (i !== here || read !== reading) {
      here = i;
      reading = read;
      hooks.onStop(i, read);
    }
    hooks.onMove(clamp(x / LAST));
    const top = scrollY < trip.offsetHeight - H / 2 ? sky(x)[0] : '#f2f4f1';
    if (top !== strip) {
      strip = top;
      document.documentElement.style.background = top;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', top);
    }
  };
  const size = () => {
    W = cv.clientWidth;
    H = cv.clientHeight;
    S = H / 800;
    V = W / S;
    phone = W <= 760;
    const d = Math.min(devicePixelRatio || 1, phone ? 2 : 1.5);
    cv.width = W * d;
    cv.height = H * d;
  };
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!near || document.hidden || !dt) return;
    if (calm && goal === x) return;
    const was = x;
    x = calm || Math.abs(goal - x) > GAP * 2.5 ? goal : mix(x, goal, 1 - Math.exp(-dt * 6));
    if (Math.abs(goal - x) < 0.05) x = goal;
    speed = mix(speed, Math.abs(x - was) > GAP ? 0 : (x - was) / dt, 0.2);
    if (!calm) {
      T += dt;
      arrive = Math.min(1, arrive + dt / 2.4);
      if (Math.abs(x / GAP - 3) < 0.8) for (let i = 0; i < 2; i++) tick(dt / 2);
    }
    draw();
    show();
  };

  for (let i = 0; i < 420; i++) tick(1 / 90);
  if (calm) T = 6.4;
  size();
  place();
  x = goal;
  // the train pulls in when you land on the first stop
  if (!calm && x < 40) arrive = 0;
  draw();
  show();
  document.fonts.ready.then(draw);
  const watch = new IntersectionObserver((e) => (near = e[0].isIntersecting));
  watch.observe(cv);
  addEventListener('scroll', place, { passive: true, signal: stop.signal });
  addEventListener(
    'resize',
    () => {
      if (cv.clientWidth !== W || cv.clientHeight !== H) {
        size();
        draw();
      }
      place();
    },
    { signal: stop.signal },
  );
  raf = requestAnimationFrame(loop);
  return () => {
    stop.abort();
    cancelAnimationFrame(raf);
    watch.disconnect();
  };
}
