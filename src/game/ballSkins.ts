import * as THREE from 'three';
import { BALL_RADIUS, setTextureColorSpace } from './constants';

export interface BallColorSwatch {
  id: string;
  label: string;
  hex: string | null;
}

export const BALL_COLOR_SWATCHES: BallColorSwatch[] = [
  { id: 'auto', label: 'Авто', hex: null },
  { id: '#00d2ff', label: 'Электрик', hex: '#00d2ff' },
  { id: '#f5b942', label: 'Золотой', hex: '#f5b942' },
  { id: '#fb7185', label: 'Коралл', hex: '#fb7185' },
  { id: '#4ade80', label: 'Лайм', hex: '#4ade80' },
  { id: '#a855f7', label: 'Фиолетовый', hex: '#a855f7' },
  { id: '#f97316', label: 'Оранжевый', hex: '#f97316' },
  { id: '#ec4899', label: 'Розовый', hex: '#ec4899' },
  { id: '#2dd4bf', label: 'Мятный', hex: '#2dd4bf' },
  { id: '#f8fafc', label: 'Белый', hex: '#f8fafc' },
  { id: '#1e293b', label: 'Графит', hex: '#1e293b' },
];

export function getBallColorName(colorPref: string, fallbackHex?: string): string {
  if (!colorPref || colorPref === 'auto') return 'Авто';
  const norm = colorPref.toLowerCase();
  const preset = BALL_COLOR_SWATCHES.find((s) => s.id.toLowerCase() === norm);
  if (preset) return preset.label;

  const hex = (norm.startsWith('#') ? norm : fallbackHex || '#00d2ff').replace('#', '');
  if (hex.length !== 6) return 'Свой цвет';
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d < 0.08) {
    if (l > 0.88) return 'Белый';
    if (l > 0.65) return 'Светло-серый';
    if (l > 0.35) return 'Серый';
    if (l > 0.14) return 'Графит';
    return 'Чёрный';
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;

  let base = 'Красный';
  if (h < 15 || h >= 345) base = 'Красный';
  else if (h < 35) base = 'Оранжевый';
  else if (h < 50) base = 'Янтарный';
  else if (h < 68) base = 'Жёлтый';
  else if (h < 95) base = 'Лаймовый';
  else if (h < 145) base = 'Зелёный';
  else if (h < 175) base = 'Бирюзовый';
  else if (h < 205) base = 'Голубой';
  else if (h < 245) base = 'Синий';
  else if (h < 285) base = 'Фиолетовый';
  else if (h < 320) base = 'Пурпурный';
  else base = 'Розовый';

  if (s < 0.25 && l > 0.72) return `Пастельный ${base.toLowerCase()}`;
  if (l < 0.28) return `Тёмно-${base.toLowerCase()}`;
  if (l > 0.76) return `Светло-${base.toLowerCase()}`;
  return base;
}

export interface BallSkinDef {
  id: string;
  name: string;
  defaultColor: string | null;
  directional: boolean;
  build: (
    g: THREE.Group,
    col: string,
    addEmissive: (mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial) => void,
    opts: { maxAniso: number; castShadow: boolean }
  ) => void;
  thumb: (c: string) => string;
}

function makeBallCanvasTex(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    drawFn(ctx, c.width, c.height);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAniso;
  setTextureColorSpace(tex);
  return tex;
}

export const BALL_SKINS: BallSkinDef[] = [
  {
    id: 'classic',
    name: 'Классик',
    defaultColor: null,
    directional: false,
    build(g, col, addEmissive, opts) {
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.18,
        metalness: 0.12,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), coreMat);
      core.castShadow = opts.castShadow;
      g.add(core);
      addEmissive(coreMat);

      const bandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.8 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 0.93, 0.055, 10, 28), bandMat);
      band.rotation.x = Math.PI / 2;
      g.add(band);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, BALL_RADIUS * 2.04, 14),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 })
      );
      g.add(pole);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#fff" stroke-width="2"/><ellipse cx="24" cy="24" rx="18" ry="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="18" cy="15" r="4" fill="#fff" opacity="0.4"/></svg>`;
    },
  },
  {
    id: 'basketball',
    name: 'Баскетбол',
    defaultColor: '#f97316',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w * 0.25, 0);
        ctx.lineTo(w * 0.25, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w * 0.75, 0);
        ctx.lineTo(w * 0.75, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.5, w * 0.18, h * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }, opts.maxAniso);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.05 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#18181b" stroke-width="2"/><path d="M6 24h36M24 6v36M11 11c7 8 7 18 0 26M37 11c-7 8-7 18 0 26" fill="none" stroke="#18181b" stroke-width="2.2"/></svg>`;
    },
  },
  {
    id: 'soccer',
    name: 'Футбол',
    defaultColor: '#f8fafc',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#0f172a';
        const pts = [
          [0.15, 0.28],
          [0.5, 0.22],
          [0.85, 0.28],
          [0.32, 0.68],
          [0.68, 0.68],
          [0.5, 0.92],
          [0.5, 0.04],
        ];
        pts.forEach(([px, py]) => {
          ctx.beginPath();
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
            const rx = px * w + Math.cos(a) * 28;
            const ry = py * h + Math.sin(a) * 28;
            if (k === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.closePath();
          ctx.fill();
        });
      }, opts.maxAniso);
      const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.28, clearcoat: 0.65 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#0f172a" stroke-width="2"/><polygon points="24,16 30,21 28,28 20,28 18,21" fill="#0f172a"/><path d="M24 16V8M30 21l8-3M28 28l5 8M20 28l-5 8M18 21l-8-3" stroke="#0f172a" stroke-width="1.8"/></svg>`;
    },
  },
  {
    id: 'tennis',
    name: 'Теннис',
    defaultColor: '#a3e635',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = h * 0.5 + Math.sin((x / w) * Math.PI * 2) * (h * 0.28);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }, opts.maxAniso);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0.0 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#fff" stroke-width="1.5"/><path d="M10 14c7 6 7 14 0 20M38 14c-7 6-7 14 0 20" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
    },
  },
  {
    id: 'billiard',
    name: 'Бильярд 8',
    defaultColor: '#1e293b',
    directional: true,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 62px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('8', w * 0.5, h * 0.52);
      }, opts.maxAniso);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.08,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.rotation.y = -Math.PI / 2;
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#94a3b8" stroke-width="1.5"/><circle cx="24" cy="24" r="8.5" fill="#fff"/><text x="24" y="28" text-anchor="middle" font-family="Outfit,sans-serif" font-weight="900" font-size="12" fill="#0f172a">8</text></svg>`;
    },
  },
  {
    id: 'neon',
    name: 'Неон',
    defaultColor: '#00d2ff',
    directional: false,
    build(g, col, addEmissive, opts) {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.25, metalness: 0.7 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.9, 24, 24), bodyMat);
      body.castShadow = opts.castShadow;
      g.add(body);

      const glowMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.85,
        roughness: 0.15,
        metalness: 0.2,
      });
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 0.96, 0.055, 10, 28), glowMat);
      ring1.rotation.x = Math.PI / 3;
      g.add(ring1);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 0.96, 0.045, 10, 28), glowMat);
      ring2.rotation.y = Math.PI / 3;
      ring2.rotation.x = -Math.PI / 4;
      g.add(ring2);
      addEmissive(glowMat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="16" fill="#0b1020" stroke="${c}" stroke-width="2.5"/><ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(-25 24 24)" fill="none" stroke="${c}" stroke-width="2.6"/><ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(25 24 24)" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.8"/></svg>`;
    },
  },
  {
    id: 'saturn',
    name: 'Сатурн',
    defaultColor: '#f5b942',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(0, h * 0.22, w, 24);
        ctx.fillRect(0, h * 0.56, w, 18);
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.fillRect(0, h * 0.4, w, 20);
      }, opts.maxAniso);
      const planetMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.08 });
      const planet = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.84, 24, 24), planetMat);
      planet.castShadow = opts.castShadow;
      g.add(planet);
      addEmissive(planetMat);

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.35,
        metalness: 0.25,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(BALL_RADIUS * 1.05, BALL_RADIUS * 1.48, 32), ringMat);
      ring.rotation.x = Math.PI / 2 - 0.38;
      ring.rotation.y = 0.25;
      g.add(ring);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="13" fill="${c}"/><ellipse cx="24" cy="24" rx="21" ry="6" transform="rotate(-22 24 24)" fill="none" stroke="#fef3c7" stroke-width="3.2"/></svg>`;
    },
  },
  {
    id: 'disco',
    name: 'Диско',
    defaultColor: '#e2e8f0',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        const step = 32;
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const shade = 0.65 + ((x * 7 + y * 13) % 7) * 0.06;
            ctx.fillStyle = `rgba(255,255,255,${shade.toFixed(2)})`;
            ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          }
        }
      }, opts.maxAniso);
      const mat = new THREE.MeshStandardMaterial({ color: col, map: tex, roughness: 0.14, metalness: 0.9 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 20, 16), mat);
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#fff" stroke-width="1.5"/><path d="M9 18h30M6 24h36M9 30h30M18 7v34M24 6v36M30 7v34" stroke="#0f172a" stroke-width="1.4" opacity="0.45"/></svg>`;
    },
  },
  {
    id: 'diamond',
    name: 'Алмаз',
    defaultColor: '#38bdf8',
    directional: false,
    build(g, col, addEmissive, opts) {
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.08,
        metalness: 0.25,
        clearcoat: 1.0,
        flatShading: true,
      });
      const crystal = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_RADIUS * 1.02, 0), crystalMat);
      crystal.castShadow = opts.castShadow;
      g.add(crystal);
      addEmissive(crystalMat);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(BALL_RADIUS * 0.55, 0.04, 8, 20),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.2, metalness: 0.9 })
      );
      ring.position.y = BALL_RADIUS * 0.72;
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><polygon points="24,6 39,17 34,39 14,39 9,17" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M9 17h30M24 6l-6 11 6 22 6-22-6-11" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.75"/></svg>`;
    },
  },
  {
    id: 'spike',
    name: 'Шипы',
    defaultColor: '#ef4444',
    directional: false,
    build(g, col, addEmissive, opts) {
      const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.84, 20, 20), bodyMat);
      body.castShadow = opts.castShadow;
      g.add(body);
      addEmissive(bodyMat);

      const spikeGeo = new THREE.ConeGeometry(0.11, 0.28, 10);
      const spikeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 });
      const ico = new THREE.IcosahedronGeometry(1, 0);
      const pos = ico.attributes.position;
      const seen = new Set<string>();
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const key = `${vx.toFixed(2)},${vy.toFixed(2)},${vz.toFixed(2)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const dir = new THREE.Vector3(vx, vy, vz).normalize();
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.copy(dir).multiplyScalar(BALL_RADIUS * 0.88);
        sp.quaternion.setFromUnitVectors(up, dir);
        g.add(sp);
      }
      ico.dispose();
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><path d="M24 3l4 8 9-4-2 9 9 4-8 5 4 9-9-2-4 9-4-9-9 2 4-9-8-5 9-4-2-9 9 4z" fill="#e2e8f0"/><circle cx="24" cy="24" r="13" fill="${c}" stroke="#0f172a" stroke-width="1.5"/></svg>`;
    },
  },
  {
    id: 'royal',
    name: 'Корона',
    defaultColor: '#8b5cf6',
    directional: false,
    build(g, col, addEmissive, opts) {
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.2,
        metalness: 0.18,
        clearcoat: 0.85,
      });
      const body = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.94, 24, 24), bodyMat);
      body.castShadow = opts.castShadow;
      g.add(body);
      addEmissive(bodyMat);

      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.9 });
      const crownBase = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20), goldMat);
      crownBase.rotation.x = Math.PI / 2;
      crownBase.position.y = BALL_RADIUS * 0.85;
      g.add(crownBase);

      const tipGeo = new THREE.ConeGeometry(0.065, 0.2, 8);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const tip = new THREE.Mesh(tipGeo, goldMat);
        tip.position.set(Math.cos(a) * 0.22, BALL_RADIUS * 0.98, Math.sin(a) * 0.22);
        g.add(tip);
      }
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="27" r="15" fill="${c}" stroke="#fff" stroke-width="1.5"/><path d="M13 15l3-8 8 5 8-5 3 8z" fill="#facc15" stroke="#fff" stroke-width="1.4"/></svg>`;
    },
  },
  {
    id: 'cyber',
    name: 'Кибер',
    defaultColor: '#3b82f6',
    directional: true,
    build(g, col, addEmissive, opts) {
      const shellMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.2,
        metalness: 0.45,
        clearcoat: 0.9,
      });
      const shell = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.96, 24, 24), shellMat);
      shell.castShadow = opts.castShadow;
      g.add(shell);
      addEmissive(shellMat);

      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x090d16,
        emissive: 0x00d2ff,
        emissiveIntensity: 0.42,
        roughness: 0.08,
        metalness: 0.9,
      });
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.24), visorMat);
      visor.position.set(0, 0.04, BALL_RADIUS * 0.78);
      g.add(visor);

      const earMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });
      const earGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16);
      earGeo.rotateZ(Math.PI / 2);
      const earL = new THREE.Mesh(earGeo, earMat);
      earL.position.x = -BALL_RADIUS * 0.94;
      const earR = new THREE.Mesh(earGeo, earMat);
      earR.position.x = BALL_RADIUS * 0.94;
      g.add(earL, earR);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="${c}" stroke="#fff" stroke-width="1.8"/><rect x="11" y="18" width="26" height="10" rx="5" fill="#090d16" stroke="#00d2ff" stroke-width="2"/></svg>`;
    },
  },
  {
    id: 'atom',
    name: 'Атом',
    defaultColor: '#10b981',
    directional: false,
    build(g, col, addEmissive, opts) {
      const coreMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.35,
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.56, 20, 20), coreMat);
      core.castShadow = opts.castShadow;
      g.add(core);
      addEmissive(coreMat);

      const orbitGeo = new THREE.TorusGeometry(BALL_RADIUS * 0.98, 0.032, 8, 28);
      const orbitMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.8 });
      const eleGeo = new THREE.SphereGeometry(0.085, 10, 10);
      const eleMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65 });

      const tilts: Array<[number, number]> = [
        [0.55, 0.3],
        [-0.55, 0.3],
        [1.25, -0.5],
      ];
      tilts.forEach(([rx, ry], idx) => {
        const oGroup = new THREE.Group();
        oGroup.rotation.set(rx, ry, 0);
        oGroup.add(new THREE.Mesh(orbitGeo, orbitMat));
        const e = new THREE.Mesh(eleGeo, eleMat);
        const ang = idx * 2.1;
        e.position.set(Math.cos(ang) * BALL_RADIUS * 0.98, Math.sin(ang) * BALL_RADIUS * 0.98, 0);
        oGroup.add(e);
        g.add(oGroup);
      });
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(30 24 24)" fill="none" stroke="#fff" stroke-width="2"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(-30 24 24)" fill="none" stroke="#fff" stroke-width="2"/><ellipse cx="24" cy="24" rx="19" ry="7.5" transform="rotate(90 24 24)" fill="none" stroke="#fff" stroke-width="2"/><circle cx="24" cy="24" r="7" fill="${c}"/></svg>`;
    },
  },
  {
    id: 'watermelon',
    name: 'Арбуз',
    defaultColor: '#22c55e',
    directional: false,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#064e3b';
        for (let s = 0; s < 8; s++) {
          const bx = (s / 8) * w;
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          for (let y = 0; y <= h; y += 20) {
            const dx = Math.sin(y * 0.14) * 10;
            ctx.lineTo(bx + 18 + dx, y);
          }
          for (let y = h; y >= 0; y -= 20) {
            const dx = Math.sin(y * 0.14) * 10;
            ctx.lineTo(bx - 4 + dx, y);
          }
          ctx.closePath();
          ctx.fill();
        }
      }, opts.maxAniso);
      const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, clearcoat: 0.7 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: 0x3f2e18, roughness: 0.8 })
      );
      stem.position.y = BALL_RADIUS + 0.04;
      g.add(stem);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="${c}" stroke="#064e3b" stroke-width="2"/><path d="M17 7c-3 10-3 24 0 34M24 6v36M31 7c3 10 3 24 0 34" fill="none" stroke="#064e3b" stroke-width="3"/></svg>`;
    },
  },
  {
    id: 'donut',
    name: 'Пончик',
    defaultColor: '#ec4899',
    directional: false,
    build(g, col, addEmissive, opts) {
      const doughMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.68 });
      const dough = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 0.68, BALL_RADIUS * 0.36, 16, 28), doughMat);
      dough.rotation.x = Math.PI / 4;
      dough.castShadow = opts.castShadow;
      g.add(dough);

      const icingMat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.16, clearcoat: 0.9 });
      const icing = new THREE.Mesh(new THREE.TorusGeometry(BALL_RADIUS * 0.68, BALL_RADIUS * 0.33, 14, 28), icingMat);
      icing.rotation.x = Math.PI / 4;
      icing.position.y = 0.045;
      icing.position.z = 0.045;
      g.add(icing);
      addEmissive(icingMat);

      const spColors = [0xfef08a, 0x38bdf8, 0xffffff, 0x4ade80];
      const spGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const sp = new THREE.Mesh(
          spGeo,
          new THREE.MeshStandardMaterial({ color: spColors[k % spColors.length], roughness: 0.3 })
        );
        const r = BALL_RADIUS * 0.68;
        sp.position.set(Math.cos(a) * r, 0.12 + Math.sin(a) * r * 0.6, Math.sin(a) * r * 0.6 + 0.14);
        sp.rotation.set(a, k, a * 0.7);
        g.add(sp);
      }
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#eab308"/><circle cx="24" cy="24" r="14" fill="none" stroke="${c}" stroke-width="8"/><circle cx="24" cy="24" r="6" fill="#0B0E14"/><circle cx="17" cy="14" r="1.8" fill="#fff"/><circle cx="31" cy="16" r="1.8" fill="#38bdf8"/><circle cx="30" cy="33" r="1.8" fill="#fef08a"/></svg>`;
    },
  },
  {
    id: 'capsule',
    name: 'Капсула',
    defaultColor: '#ef4444',
    directional: true,
    build(g, col, addEmissive, opts) {
      const topMat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.18, clearcoat: 0.9 });
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(BALL_RADIUS, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        topMat
      );
      top.castShadow = opts.castShadow;
      g.add(top);
      addEmissive(topMat);

      const botMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.18, clearcoat: 0.9 });
      const bot = new THREE.Mesh(
        new THREE.SphereGeometry(BALL_RADIUS, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        botMat
      );
      g.add(bot);

      const belt = new THREE.Mesh(
        new THREE.TorusGeometry(BALL_RADIUS * 0.99, 0.045, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
      );
      belt.rotation.x = Math.PI / 2;
      g.add(belt);

      const btnRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 })
      );
      btnRing.rotation.x = Math.PI / 2;
      btnRing.position.z = BALL_RADIUS * 0.96;
      g.add(btnRing);

      const btnCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 })
      );
      btnCore.rotation.x = Math.PI / 2;
      btnCore.position.z = BALL_RADIUS * 0.97;
      g.add(btnCore);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><path d="M6 24a18 18 0 0 1 36 0z" fill="${c}"/><path d="M6 24a18 18 0 0 0 36 0z" fill="#f8fafc"/><line x1="6" y1="24" x2="42" y2="24" stroke="#0f172a" stroke-width="4"/><circle cx="24" cy="24" r="5" fill="#fff" stroke="#0f172a" stroke-width="2.5"/></svg>`;
    },
  },
  {
    id: 'eye',
    name: 'Циклоп',
    defaultColor: '#06b6d4',
    directional: true,
    build(g, col, addEmissive, opts) {
      const tex = makeBallCanvasTex((ctx, w, h) => {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 58, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(w * 0.46, h * 0.42, 11, 0, Math.PI * 2);
        ctx.fill();
      }, opts.maxAniso);
      const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.1, clearcoat: 1.0 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 24, 24), mat);
      m.rotation.y = -Math.PI / 2;
      m.castShadow = opts.castShadow;
      g.add(m);
      addEmissive(mat);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/><circle cx="24" cy="24" r="10" fill="${c}"/><circle cx="24" cy="24" r="5" fill="#090d16"/><circle cx="21" cy="20" r="2.2" fill="#fff"/></svg>`;
    },
  },
  {
    id: 'bomb',
    name: 'Бомба',
    defaultColor: '#334155',
    directional: false,
    build(g, col, addEmissive, opts) {
      const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.38, metalness: 0.55 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.94, 24, 24), bodyMat);
      body.castShadow = opts.castShadow;
      g.add(body);
      addEmissive(bodyMat);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.17, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 })
      );
      cap.position.y = BALL_RADIUS * 0.9;
      g.add(cap);

      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 })
      );
      fuse.position.set(0.04, BALL_RADIUS * 1.08, 0);
      fuse.rotation.z = -0.35;
      g.add(fuse);

      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.085, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xff5500, emissiveIntensity: 1.2 })
      );
      spark.position.set(0.08, BALL_RADIUS * 1.22, 0);
      g.add(spark);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><circle cx="23" cy="27" r="15" fill="${c}" stroke="#94a3b8" stroke-width="1.5"/><rect x="19" y="9" width="8" height="5" rx="1.5" fill="#94a3b8"/><path d="M23 9c2-4 7-4 9-2" fill="none" stroke="#d97706" stroke-width="2.5"/><circle cx="34" cy="7" r="3.5" fill="#facc15"/></svg>`;
    },
  },
  {
    id: 'cube',
    name: 'Куб-Ядро',
    defaultColor: '#6366f1',
    directional: false,
    build(g, col, addEmissive, opts) {
      const cubeMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.18,
        metalness: 0.25,
        clearcoat: 0.9,
      });
      const s = BALL_RADIUS * 1.46;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), cubeMat);
      cube.rotation.set(0.4, 0.6, 0.2);
      cube.castShadow = opts.castShadow;
      g.add(cube);
      addEmissive(cubeMat);

      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(s * 1.06, s * 1.06, s * 1.06),
        new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.45 })
      );
      frame.rotation.copy(cube.rotation);
      g.add(frame);
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><rect x="11" y="11" width="26" height="26" rx="5" transform="rotate(14 24 24)" fill="${c}" stroke="#fff" stroke-width="2"/><rect x="16" y="16" width="16" height="16" rx="3" transform="rotate(14 24 24)" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.7"/></svg>`;
    },
  },
  {
    id: 'winged',
    name: 'Ангел',
    defaultColor: '#f8fafc',
    directional: true,
    build(g, col, addEmissive, opts) {
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.15,
        metalness: 0.12,
        clearcoat: 1.0,
      });
      const body = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.9, 24, 24), bodyMat);
      body.castShadow = opts.castShadow;
      g.add(body);
      addEmissive(bodyMat);

      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
        roughness: 0.22,
        metalness: 0.85,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 24), goldMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = BALL_RADIUS * 1.15;
      g.add(halo);

      const wingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.25 });
      [-1, 1].forEach((side) => {
        const wing = new THREE.Group();
        wing.position.set(side * BALL_RADIUS * 0.85, 0.04, -0.04);
        wing.rotation.z = side * -0.25;
        const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), wingMat);
        f1.position.set(side * 0.14, 0.08, 0);
        const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.05), wingMat);
        f2.position.set(side * 0.1, -0.04, 0);
        wing.add(f1, f2);
        g.add(wing);
      });
    },
    thumb(c) {
      return `<svg viewBox="0 0 48 48"><ellipse cx="24" cy="9" rx="10" ry="3" fill="none" stroke="#facc15" stroke-width="2.5"/><path d="M12 22L3 16l3 10 6 2zM36 22l9-6-3 10-6 2z" fill="#fff"/><circle cx="24" cy="26" r="13" fill="${c}" stroke="#cbd5e1" stroke-width="1.5"/></svg>`;
    },
  },
];

export function findBallSkin(skinId: string): BallSkinDef {
  return BALL_SKINS.find((s) => s.id === skinId) ?? BALL_SKINS[0];
}
