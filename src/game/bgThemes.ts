import * as THREE from 'three';
import { makePrng } from './constants';

export type EnvAnimator = (dt: number, elapsed: number) => void;
export type DisposableResource = { dispose: () => void };

export interface BgThemeDef {
  id: string;
  name: string;
  bgTop: string;
  bgBottom: string;
  fog: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  build3D: (
    g: THREE.Group,
    reg: <T extends DisposableResource>(res: T) => T,
    anims: EnvAnimator[],
    dummy: THREE.Object3D
  ) => void;
}

function fillSkyGrad(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stops: Array<[number, string]>
): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (let i = 0; i < stops.length; i++) {
    g.addColorStop(stops[i][0], stops[i][1]);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  count: number,
  maxYFactor: number,
  color = '#ffffff'
): void {
  const rand = makePrng(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h * maxYFactor;
    const r = (0.7 + rand() * 1.9) * (w / 512);
    ctx.globalAlpha = 0.25 + rand() * 0.72;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (i % 9 === 0) {
      ctx.globalAlpha *= 0.85;
      const sp = r * 3.4;
      ctx.fillRect(x - sp, y - 0.6, sp * 2, 1.2);
      ctx.fillRect(x - 0.6, y - sp, 1.2, sp * 2);
    }
  }
  ctx.restore();
}

export const BG_THEMES: BgThemeDef[] = [
  {
    id: 'cosmos',
    name: 'Космос',
    bgTop: '#0B0E14',
    bgBottom: '#18243B',
    fog: 0x0f1624,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#0B0E14'],
        [0.52, '#0F182B'],
        [1, '#1C2D4F'],
      ]);
      ctx.save();
      ctx.translate(w * 0.5, h * 0.45);
      ctx.rotate(-0.48);
      const mw = ctx.createRadialGradient(0, 0, w * 0.04, 0, 0, w * 0.95);
      mw.addColorStop(0, 'rgba(0, 210, 255, 0.24)');
      mw.addColorStop(0.5, 'rgba(245, 185, 66, 0.1)');
      mw.addColorStop(1, 'rgba(11, 14, 20, 0)');
      ctx.scale(1.6, 0.48);
      ctx.fillStyle = mw;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawStars(ctx, w, h, 101, 120, 0.96, '#e0f2fe');
    },
    build3D(g, reg, anims, dummy) {
      const orbitRingGeo = reg(new THREE.TorusGeometry(9.2, 0.055, 8, 64));
      const orbitRingMat = reg(
        new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.45 })
      );
      const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
      orbitRing.rotation.set(Math.PI * 0.44, 0.25, 0.18);
      g.add(orbitRing);

      const planetGroup = new THREE.Group();
      planetGroup.position.set(-8.8, 3.2, -16);
      const pGeo = reg(new THREE.SphereGeometry(2.5, 24, 24));
      const pMat = reg(
        new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.45, metalness: 0.12 })
      );
      planetGroup.add(new THREE.Mesh(pGeo, pMat));
      const rGeo = reg(new THREE.TorusGeometry(4.1, 0.28, 8, 40));
      const rMat = reg(
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35, metalness: 0.25 })
      );
      const pRing = new THREE.Mesh(rGeo, rMat);
      pRing.rotation.set(1.22, 0.28, 0.2);
      planetGroup.add(pRing);
      g.add(planetGroup);

      const moonGeo = reg(new THREE.SphereGeometry(1.4, 20, 20));
      const moonMat = reg(
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          roughness: 0.38,
          emissive: 0x0c4a6e,
          emissiveIntensity: 0.35,
        })
      );
      const moon = new THREE.Mesh(moonGeo, moonMat);
      moon.position.set(9.5, -2.8, -14);
      g.add(moon);

      const astGeo = reg(new THREE.DodecahedronGeometry(0.32, 0));
      const astMat = reg(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, metalness: 0.22 })
      );
      const astInst = new THREE.InstancedMesh(astGeo, astMat, 28);
      astInst.frustumCulled = false;
      const rand = makePrng(101);
      const data = Array.from({ length: 28 }, (_, i) => ({
        ang: (i / 28) * Math.PI * 2 + rand() * 0.3,
        rad: 7.4 + rand() * 4.5,
        y: (rand() - 0.5) * 14,
        sc: 0.55 + rand() * 1.1,
        spd: 0.12 + rand() * 0.14,
      }));
      g.add(astInst);
      anims.push((dt, t) => {
        orbitRing.rotation.z += dt * 0.14;
        planetGroup.rotation.y += dt * 0.08;
        for (let i = 0; i < 28; i++) {
          const d = data[i];
          const a = d.ang + t * d.spd;
          dummy.position.set(Math.cos(a) * d.rad, d.y + Math.sin(t * 0.8 + i) * 0.35, Math.sin(a) * d.rad);
          dummy.rotation.set(t * 0.5 + i, t * 0.7, i);
          dummy.scale.setScalar(d.sc);
          dummy.updateMatrix();
          astInst.setMatrixAt(i, dummy.matrix);
        }
        astInst.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'sky_clouds',
    name: 'Облака',
    bgTop: '#0f396b',
    bgBottom: '#7dd3fc',
    fog: 0x4ba3d9,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#0f396b'],
        [0.45, '#0284c7'],
        [1, '#bae6fd'],
      ]);
      const sg = ctx.createRadialGradient(w * 0.76, h * 0.2, 4, w * 0.76, h * 0.2, w * 0.45);
      sg.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
      sg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    },
    build3D(g, reg, anims) {
      const puffGeo = reg(new THREE.SphereGeometry(1, 14, 14));
      const cloudMat = reg(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85, metalness: 0 }));
      const rand = makePrng(211);
      const clouds = Array.from({ length: 9 }, (_, c) => {
        const cg = new THREE.Group();
        const puffs: Array<[number, number, number, number]> = [
          [0, 0, 0, 1.3],
          [-1.0, -0.2, 0.1, 0.95],
          [1.05, -0.15, -0.1, 0.98],
          [0.2, 0.55, 0.1, 0.85],
        ];
        puffs.forEach(([px, py, pz, ps]) => {
          const m = new THREE.Mesh(puffGeo, cloudMat);
          m.position.set(px, py, pz);
          m.scale.set(ps * 1.15, ps * 0.82, ps);
          cg.add(m);
        });
        cg.scale.setScalar(0.75 + rand() * 0.65);
        g.add(cg);
        return {
          cg,
          ang: (c / 9) * Math.PI * 2,
          rad: 8.8 + rand() * 5.2,
          baseY: -5 + rand() * 11,
          spd: 0.04 + rand() * 0.04,
        };
      });

      const balloon = new THREE.Group();
      const envMesh = new THREE.Mesh(
        reg(new THREE.SphereGeometry(1.15, 18, 16)),
        reg(new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.4 }))
      );
      const basket = new THREE.Mesh(
        reg(new THREE.BoxGeometry(0.45, 0.38, 0.45)),
        reg(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }))
      );
      basket.position.y = -1.65;
      balloon.add(envMesh, basket);
      balloon.position.set(-8.6, 2.0, -11);
      g.add(balloon);

      anims.push((_dt, t) => {
        clouds.forEach((cl, idx) => {
          const a = cl.ang + t * cl.spd;
          cl.cg.position.set(Math.cos(a) * cl.rad, cl.baseY + Math.sin(t * 0.6 + idx) * 0.35, Math.sin(a) * cl.rad);
          cl.cg.lookAt(0, cl.cg.position.y, 0);
        });
        balloon.position.y = 2.0 + Math.sin(t * 0.9) * 0.55;
      });
    },
  },
  {
    id: 'sunset_peaks',
    name: 'Закат в горах',
    bgTop: '#24143d',
    bgBottom: '#fb923c',
    fog: 0x8f4c58,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#1e1238'],
        [0.35, '#6d285c'],
        [0.68, '#ea580c'],
        [1, '#fed7aa'],
      ]);
      drawStars(ctx, w, h, 202, 42, 0.34, '#fde68a');
    },
    build3D(g, reg, anims, dummy) {
      const sun = new THREE.Mesh(
        reg(new THREE.SphereGeometry(3.4, 24, 24)),
        reg(new THREE.MeshBasicMaterial({ color: 0xfef08a }))
      );
      sun.position.set(0, 1.8, -26);
      g.add(sun);

      const peakGeo = reg(new THREE.ConeGeometry(3.4, 9.5, 6));
      const peakMat = reg(new THREE.MeshStandardMaterial({ color: 0x4c1d45, roughness: 0.88, flatShading: true }));
      const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 14);
      peaks.frustumCulled = false;
      const rand = makePrng(202);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const rad = 13.5 + rand() * 5.0;
        const sc = 0.75 + rand() * 0.9;
        dummy.position.set(Math.cos(a) * rad, -9.5, Math.sin(a) * rad);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.scale.set(sc, sc * (0.9 + rand() * 0.6), sc);
        dummy.updateMatrix();
        peaks.setMatrixAt(i, dummy.matrix);
      }
      peaks.instanceMatrix.needsUpdate = true;
      g.add(peaks);

      const ring = new THREE.Mesh(
        reg(new THREE.TorusGeometry(9.6, 0.08, 8, 48)),
        reg(new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.32 }))
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -4.2;
      g.add(ring);

      anims.push((_dt, t) => {
        ring.position.y = -4.2 + Math.sin(t * 0.8) * 0.35;
      });
    },
  },
  {
    id: 'desert_dunes',
    name: 'Пустыня',
    bgTop: '#2e1a30',
    bgBottom: '#f59e0b',
    fog: 0xa65a33,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#29172e'],
        [0.42, '#9a3412'],
        [0.75, '#f59e0b'],
        [1, '#fde68a'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const sun = new THREE.Mesh(
        reg(new THREE.SphereGeometry(2.6, 20, 20)),
        reg(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }))
      );
      sun.position.set(-7, 4.2, -22);
      g.add(sun);

      const mesaGeo = reg(new THREE.CylinderGeometry(2.2, 3.8, 5.5, 7));
      const mesaMat = reg(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9, flatShading: true }));
      const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, 10);
      mesas.frustumCulled = false;
      const rand = makePrng(909);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const rad = 12.5 + rand() * 4.5;
        dummy.position.set(Math.cos(a) * rad, -9.8, Math.sin(a) * rad);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.scale.set(1 + rand() * 0.5, 0.7 + rand() * 0.8, 1 + rand() * 0.5);
        dummy.updateMatrix();
        mesas.setMatrixAt(i, dummy.matrix);
      }
      mesas.instanceMatrix.needsUpdate = true;
      g.add(mesas);

      const cMat = reg(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.75 }));
      const trunkGeo = reg(new THREE.CylinderGeometry(0.24, 0.28, 2.8, 10));
      const armGeo = reg(new THREE.CylinderGeometry(0.16, 0.18, 1.1, 8));
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.4;
        const rad = 9.8 + (k % 2) * 1.8;
        const cg = new THREE.Group();
        cg.position.set(Math.cos(a) * rad, -7.2, Math.sin(a) * rad);
        cg.lookAt(0, -7.2, 0);
        cg.add(new THREE.Mesh(trunkGeo, cMat));
        const armL = new THREE.Mesh(armGeo, cMat);
        armL.position.set(-0.42, 0.35, 0);
        armL.rotation.z = 0.6;
        const armR = new THREE.Mesh(armGeo, cMat);
        armR.position.set(0.42, 0.1, 0);
        armR.rotation.z = -0.6;
        cg.add(armL, armR);
        g.add(cg);
      }
      anims.push((dt) => {
        sun.rotation.y += dt * 0.05;
      });
    },
  },
  {
    id: 'winter_forest',
    name: 'Зимний лес',
    bgTop: '#0f1f3d',
    bgBottom: '#648dc4',
    fog: 0x3b5c91,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#0e1d3b'],
        [0.55, '#2b4d82'],
        [1, '#8fb8e6'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const moon = new THREE.Mesh(
        reg(new THREE.SphereGeometry(2.2, 20, 20)),
        reg(new THREE.MeshBasicMaterial({ color: 0xf8fafc }))
      );
      moon.position.set(6, 4.5, -24);
      g.add(moon);

      const treeMat = reg(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.78 }));
      const snowMat = reg(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.55 }));
      const coneGeo = reg(new THREE.ConeGeometry(1.15, 2.6, 8));
      const capGeo = reg(new THREE.ConeGeometry(0.72, 1.3, 8));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rad = 10.5 + (i % 3) * 2.1;
        const tg = new THREE.Group();
        tg.position.set(Math.cos(a) * rad, -8.8, Math.sin(a) * rad);
        const t1 = new THREE.Mesh(coneGeo, treeMat);
        t1.position.y = 1.3;
        const t2 = new THREE.Mesh(capGeo, snowMat);
        t2.position.y = 2.6;
        tg.add(t1, t2);
        tg.scale.setScalar(0.9 + (i % 3) * 0.25);
        g.add(tg);
      }

      const flGeo = reg(new THREE.OctahedronGeometry(0.11, 0));
      const flMat = reg(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const flakes = new THREE.InstancedMesh(flGeo, flMat, 40);
      flakes.frustumCulled = false;
      const rand = makePrng(1010);
      const fData = Array.from({ length: 40 }, () => ({
        a: rand() * Math.PI * 2,
        r: 6.8 + rand() * 6,
        y0: rand() * 18,
        spd: 1.4 + rand() * 1.4,
      }));
      g.add(flakes);
      anims.push((_dt, t) => {
        for (let i = 0; i < 40; i++) {
          const f = fData[i];
          const y = 9 - ((f.y0 + t * f.spd) % 18);
          const a = f.a + Math.sin(t + i) * 0.08;
          dummy.position.set(Math.cos(a) * f.r, y, Math.sin(a) * f.r);
          dummy.rotation.set(t, t * 0.8, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          flakes.setMatrixAt(i, dummy.matrix);
        }
        flakes.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'ukiyoe_waves',
    name: 'Волны',
    bgTop: '#132743',
    bgBottom: '#5a94b8',
    fog: 0x2f6085,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#12243f'],
        [0.48, '#29577a'],
        [1, '#85b8d4'],
      ]);
    },
    build3D(g, reg, anims) {
      const sun = new THREE.Mesh(
        reg(new THREE.SphereGeometry(2.8, 22, 22)),
        reg(new THREE.MeshBasicMaterial({ color: 0xfca5a5 }))
      );
      sun.position.set(7.5, 2.5, -23);
      g.add(sun);

      const waveRings: THREE.Mesh[] = [];
      const foamMat = reg(new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3 }));
      const seaMat = reg(new THREE.MeshStandardMaterial({ color: 0x1d4e78, roughness: 0.25, metalness: 0.18 }));
      for (let wIdx = 0; wIdx < 4; wIdx++) {
        const r = 7.4 + wIdx * 2.2;
        const ring = new THREE.Mesh(
          reg(new THREE.TorusGeometry(r, 0.36 + wIdx * 0.1, 10, 48)),
          wIdx % 2 === 0 ? seaMat : foamMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -7.8 - wIdx * 0.45;
        g.add(ring);
        waveRings.push(ring);
      }

      const torii = new THREE.Group();
      const tMat = reg(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }));
      const pGeo = reg(new THREE.CylinderGeometry(0.22, 0.25, 5.0, 12));
      const pL = new THREE.Mesh(pGeo, tMat);
      pL.position.set(-1.6, 0, 0);
      const pR = new THREE.Mesh(pGeo, tMat);
      pR.position.set(1.6, 0, 0);
      const topBeam = new THREE.Mesh(reg(new THREE.BoxGeometry(5.0, 0.38, 0.5)), tMat);
      topBeam.position.y = 2.3;
      const subBeam = new THREE.Mesh(reg(new THREE.BoxGeometry(3.8, 0.25, 0.35)), tMat);
      subBeam.position.y = 1.4;
      torii.add(pL, pR, topBeam, subBeam);
      torii.position.set(-6.5, -5.8, -14);
      torii.rotation.y = 0.45;
      g.add(torii);

      anims.push((_dt, t) => {
        waveRings.forEach((wr, idx) => {
          wr.position.y = -7.8 - idx * 0.45 + Math.sin(t * 1.6 + idx * 1.1) * 0.25;
        });
      });
    },
  },
  {
    id: 'aurora',
    name: 'Сияние',
    bgTop: '#071326',
    bgBottom: '#12454c',
    fog: 0x103642,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#040b18'],
        [0.55, '#0b2239'],
        [1, '#113c45'],
      ]);
      drawStars(ctx, w, h, 303, 95, 0.78, '#d1fae5');
    },
    build3D(g, reg, anims, dummy) {
      const ribColors = [0x34d399, 0x00d2ff, 0xa78bfa];
      const ribs = ribColors.map((col, idx) => {
        const mat = reg(
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
        );
        const mesh = new THREE.Mesh(reg(new THREE.TorusGeometry(9.6 + idx * 1.4, 0.32, 8, 56)), mat);
        mesh.rotation.set(Math.PI * 0.38 + idx * 0.14, idx * 0.5, 0.2);
        mesh.position.y = 2.5 - idx * 1.1;
        g.add(mesh);
        return mesh;
      });

      const iceGeo = reg(new THREE.ConeGeometry(2.1, 6.2, 5));
      const iceMat = reg(
        new THREE.MeshPhysicalMaterial({ color: 0x99f6e4, roughness: 0.18, metalness: 0.1, clearcoat: 0.85, flatShading: true })
      );
      const ice = new THREE.InstancedMesh(iceGeo, iceMat, 12);
      ice.frustumCulled = false;
      const rand = makePrng(303);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rad = 11.5 + rand() * 3.5;
        dummy.position.set(Math.cos(a) * rad, -9.2, Math.sin(a) * rad);
        dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
        dummy.scale.setScalar(0.8 + rand() * 0.7);
        dummy.updateMatrix();
        ice.setMatrixAt(i, dummy.matrix);
      }
      ice.instanceMatrix.needsUpdate = true;
      g.add(ice);

      anims.push((dt, t) => {
        ribs.forEach((r, idx) => {
          r.rotation.z += dt * (0.18 + idx * 0.06);
          r.position.y = 2.5 - idx * 1.1 + Math.sin(t + idx) * 0.4;
        });
      });
    },
  },
  {
    id: 'ocean_deep',
    name: 'Океан',
    bgTop: '#08294a',
    bgBottom: '#0ea5e9',
    fog: 0x0b5882,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#072442'],
        [0.45, '#0369a1'],
        [1, '#0c4a6e'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const beamMat = reg(new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.1, depthWrite: false }));
      const beamGeo = reg(new THREE.CylinderGeometry(0.4, 2.2, 22, 12, 1, true));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        const bm = new THREE.Mesh(beamGeo, beamMat);
        bm.position.set(Math.cos(a) * 10, 2, Math.sin(a) * 10);
        bm.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
        g.add(bm);
      }

      const fishGeo = reg(new THREE.OctahedronGeometry(0.28, 0));
      fishGeo.scale(0.65, 0.85, 1.85);
      const fishMat = reg(
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.28, emissive: 0x0369a1, emissiveIntensity: 0.35 })
      );
      const fishes = new THREE.InstancedMesh(fishGeo, fishMat, 16);
      fishes.frustumCulled = false;
      const rand = makePrng(505);
      const fData = Array.from({ length: 16 }, (_, i) => ({
        a: (i / 16) * Math.PI * 2,
        r: 7.4 + rand() * 3.5,
        y: -5 + rand() * 10,
        spd: 0.42 + rand() * 0.25,
      }));
      g.add(fishes);

      const bubGeo = reg(new THREE.SphereGeometry(0.14, 10, 10));
      const bubMat = reg(new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.08, transparent: true, opacity: 0.65 }));
      const bubbles = new THREE.InstancedMesh(bubGeo, bubMat, 28);
      bubbles.frustumCulled = false;
      const bData = Array.from({ length: 28 }, () => ({
        a: rand() * Math.PI * 2,
        r: 7.0 + rand() * 4.5,
        y0: rand() * 18,
        spd: 1.8 + rand() * 1.4,
        sc: 0.5 + rand() * 0.9,
      }));
      g.add(bubbles);

      anims.push((_dt, t) => {
        for (let i = 0; i < 16; i++) {
          const f = fData[i];
          const a = f.a + t * f.spd;
          dummy.position.set(Math.cos(a) * f.r, f.y + Math.sin(t * 2 + i) * 0.3, Math.sin(a) * f.r);
          dummy.rotation.set(0, -a, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          fishes.setMatrixAt(i, dummy.matrix);
        }
        fishes.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < 28; i++) {
          const b = bData[i];
          const y = -9 + ((b.y0 + t * b.spd) % 18);
          dummy.position.set(Math.cos(b.a) * b.r, y, Math.sin(b.a) * b.r);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(b.sc);
          dummy.updateMatrix();
          bubbles.setMatrixAt(i, dummy.matrix);
        }
        bubbles.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'sakura',
    name: 'Сакура',
    bgTop: '#2a183b',
    bgBottom: '#f9a8d4',
    fog: 0x9b648e,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#271738'],
        [0.46, '#83396e'],
        [0.82, '#f472b6'],
        [1, '#fbcfe8'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const fuji = new THREE.Mesh(
        reg(new THREE.ConeGeometry(8.5, 9.5, 24)),
        reg(new THREE.MeshStandardMaterial({ color: 0x4a1d45, roughness: 0.85 }))
      );
      fuji.position.set(0, -7.5, -24);
      g.add(fuji);
      const fujiSnow = new THREE.Mesh(
        reg(new THREE.ConeGeometry(2.7, 3.0, 24)),
        reg(new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.6 }))
      );
      fujiSnow.position.set(0, -4.25, -24);
      g.add(fujiSnow);

      const trunkGeo = reg(new THREE.CylinderGeometry(0.2, 0.35, 5.2, 8));
      const trunkMat = reg(new THREE.MeshStandardMaterial({ color: 0x3b152d, roughness: 0.85 }));
      const crownGeo = reg(new THREE.DodecahedronGeometry(1.85, 1));
      const crownMat = reg(new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.72 }));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const rad = 10.5 + (i % 2) * 2.5;
        const tree = new THREE.Group();
        tree.position.set(Math.cos(a) * rad, -7.8, Math.sin(a) * rad);
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.y = 2.4;
        const cr = new THREE.Mesh(crownGeo, crownMat);
        cr.position.y = 5.2;
        cr.scale.set(1.2, 0.75, 1.2);
        tree.add(tr, cr);
        g.add(tree);
      }

      const petGeo = reg(new THREE.BoxGeometry(0.18, 0.04, 0.28));
      const petMat = reg(new THREE.MeshBasicMaterial({ color: 0xfbcfe8 }));
      const petals = new THREE.InstancedMesh(petGeo, petMat, 36);
      petals.frustumCulled = false;
      const rand = makePrng(606);
      const pData = Array.from({ length: 36 }, () => ({
        a: rand() * Math.PI * 2,
        r: 6.8 + rand() * 5.2,
        y0: rand() * 18,
        spd: 1.1 + rand() * 1.1,
      }));
      g.add(petals);
      anims.push((_dt, t) => {
        for (let i = 0; i < 36; i++) {
          const p = pData[i];
          const y = 9 - ((p.y0 + t * p.spd) % 18);
          const a = p.a + t * 0.25;
          dummy.position.set(Math.cos(a) * p.r, y, Math.sin(a) * p.r);
          dummy.rotation.set(t + i, t * 1.4, i);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          petals.setMatrixAt(i, dummy.matrix);
        }
        petals.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'jungle',
    name: 'Джунгли',
    bgTop: '#09261f',
    bgBottom: '#2b7a5e',
    fog: 0x1a5440,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#071f19'],
        [0.55, '#134e3e'],
        [1, '#2a7b5d'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const trunkMat = reg(new THREE.MeshStandardMaterial({ color: 0x452a16, roughness: 0.9 }));
      const leafMat = reg(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.58 }));
      const trunkGeo = reg(new THREE.CylinderGeometry(0.18, 0.34, 14, 8));
      const frondGeo = reg(new THREE.ConeGeometry(0.55, 2.8, 5));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = 9.8 + (i % 2) * 2.2;
        const pg = new THREE.Group();
        pg.position.set(Math.cos(a) * rad, -4.5, Math.sin(a) * rad);
        pg.add(new THREE.Mesh(trunkGeo, trunkMat));
        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * Math.PI * 2;
          const fr = new THREE.Mesh(frondGeo, leafMat);
          fr.position.set(Math.cos(fa) * 1.1, 6.9, Math.sin(fa) * 1.1);
          fr.rotation.set(0, -fa, -1.25);
          pg.add(fr);
        }
        g.add(pg);
      }

      const ffGeo = reg(new THREE.SphereGeometry(0.1, 8, 8));
      const ffMat = reg(new THREE.MeshBasicMaterial({ color: 0xd9f99d }));
      const fireflies = new THREE.InstancedMesh(ffGeo, ffMat, 24);
      fireflies.frustumCulled = false;
      const rand = makePrng(808);
      const fData = Array.from({ length: 24 }, () => ({
        a: rand() * Math.PI * 2,
        r: 7.0 + rand() * 4.5,
        y: -6 + rand() * 12,
        spd: 0.25 + rand() * 0.3,
      }));
      g.add(fireflies);
      anims.push((_dt, t) => {
        for (let i = 0; i < 24; i++) {
          const f = fData[i];
          const a = f.a + t * f.spd;
          const pulse = 0.6 + 0.6 * Math.sin(t * 4 + i);
          dummy.position.set(Math.cos(a) * f.r, f.y + Math.sin(t * 1.5 + i) * 0.6, Math.sin(a) * f.r);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(pulse);
          dummy.updateMatrix();
          fireflies.setMatrixAt(i, dummy.matrix);
        }
        fireflies.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'mystic_forest',
    name: 'Ночной лес',
    bgTop: '#0b132b',
    bgBottom: '#22385e',
    fog: 0x192b4a,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#070d20'],
        [0.5, '#162544'],
        [1, '#2b4770'],
      ]);
      drawStars(ctx, w, h, 1111, 50, 0.48, '#e0e7ff');
    },
    build3D(g, reg, anims, dummy) {
      const moon = new THREE.Mesh(
        reg(new THREE.SphereGeometry(2.1, 20, 20)),
        reg(new THREE.MeshBasicMaterial({ color: 0xe0f2fe }))
      );
      moon.position.set(-7.5, 4.0, -22);
      g.add(moon);

      const barkMat = reg(new THREE.MeshStandardMaterial({ color: 0x091124, roughness: 0.92 }));
      const trunkGeo = reg(new THREE.CylinderGeometry(0.45, 0.72, 26, 8));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const rad = 10.2 + (i % 3) * 2.2;
        const tr = new THREE.Mesh(trunkGeo, barkMat);
        tr.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        g.add(tr);
      }

      const wGeo = reg(new THREE.SphereGeometry(0.14, 10, 10));
      const wMat = reg(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
      const wisps = new THREE.InstancedMesh(wGeo, wMat, 20);
      wisps.frustumCulled = false;
      const rand = makePrng(1112);
      const wData = Array.from({ length: 20 }, () => ({
        a: rand() * Math.PI * 2,
        r: 7.2 + rand() * 4,
        y: -6 + rand() * 12,
        spd: 0.2 + rand() * 0.25,
      }));
      g.add(wisps);
      anims.push((_dt, t) => {
        for (let i = 0; i < 20; i++) {
          const w = wData[i];
          const a = w.a + t * w.spd;
          dummy.position.set(Math.cos(a) * w.r, w.y + Math.sin(t * 2 + i) * 0.5, Math.sin(a) * w.r);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.8 + 0.4 * Math.sin(t * 3 + i));
          dummy.updateMatrix();
          wisps.setMatrixAt(i, dummy.matrix);
        }
        wisps.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'night_city',
    name: 'Мегаполис',
    bgTop: '#0a1229',
    bgBottom: '#2b3e6e',
    fog: 0x1d2b52,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#060c1f'],
        [0.6, '#172554'],
        [1, '#334155'],
      ]);
      drawStars(ctx, w, h, 707, 65, 0.56, '#e2e8f0');
    },
    build3D(g, reg, anims, dummy) {
      const bGeo = reg(new THREE.BoxGeometry(2.2, 16, 2.2));
      const bMat = reg(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.35 }));
      const bInst = new THREE.InstancedMesh(bGeo, bMat, 18);
      bInst.frustumCulled = false;

      const winGeo = reg(new THREE.BoxGeometry(2.28, 0.28, 2.28));
      const winMat = reg(new THREE.MeshBasicMaterial({ color: 0xf5b942 }));
      const wInst = new THREE.InstancedMesh(winGeo, winMat, 36);
      wInst.frustumCulled = false;

      const rand = makePrng(708);
      let wIdx = 0;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const rad = 11.5 + (i % 3) * 2.4;
        const hScale = 0.7 + rand() * 0.9;
        const bx = Math.cos(a) * rad;
        const bz = Math.sin(a) * rad;
        dummy.position.set(bx, -5.5 + hScale * 2.5, bz);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);

        for (let fl = 0; fl < 2; fl++) {
          dummy.position.set(bx, -2.5 + fl * 2.4 + hScale * 2.0, bz);
          dummy.rotation.set(0, -a, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wInst.setMatrixAt(wIdx++, dummy.matrix);
        }
      }
      bInst.instanceMatrix.needsUpdate = true;
      wInst.instanceMatrix.needsUpdate = true;
      g.add(bInst, wInst);

      const carGeo = reg(new THREE.BoxGeometry(0.18, 0.12, 0.75));
      const carMat = reg(new THREE.MeshBasicMaterial({ color: 0x00d2ff }));
      const cars = new THREE.InstancedMesh(carGeo, carMat, 10);
      cars.frustumCulled = false;
      g.add(cars);
      anims.push((_dt, t) => {
        for (let i = 0; i < 10; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          const a = (i / 10) * Math.PI * 2 + t * 0.55 * dir;
          const r = 8.4 + (i % 3) * 0.9;
          dummy.position.set(Math.cos(a) * r, -4 + i * 0.9, Math.sin(a) * r);
          dummy.rotation.set(0, -a, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          cars.setMatrixAt(i, dummy.matrix);
        }
        cars.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'bauhaus',
    name: 'Баухаус',
    bgTop: '#172036',
    bgBottom: '#2d3f63',
    fog: 0x22304d,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#131b2e'],
        [1, '#263659'],
      ]);
    },
    build3D(g, reg, anims) {
      const arch1 = new THREE.Mesh(
        reg(new THREE.TorusGeometry(8.2, 0.25, 10, 40, Math.PI)),
        reg(new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.3 }))
      );
      arch1.rotation.set(0.3, 0.4, 0.5);
      g.add(arch1);

      const arch2 = new THREE.Mesh(
        reg(new THREE.TorusGeometry(9.6, 0.22, 10, 40, Math.PI * 1.2)),
        reg(new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.3 }))
      );
      arch2.rotation.set(-0.4, 1.2, -0.3);
      g.add(arch2);

      const ring3 = new THREE.Mesh(
        reg(new THREE.TorusGeometry(10.8, 0.14, 10, 48)),
        reg(new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.28 }))
      );
      ring3.rotation.set(1.2, 0.3, 0);
      g.add(ring3);

      const block = new THREE.Mesh(
        reg(new THREE.BoxGeometry(1.4, 3.2, 1.4)),
        reg(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }))
      );
      block.position.set(8.8, -1.5, -6.5);
      block.rotation.set(0.3, 0.5, 0.2);
      g.add(block);

      anims.push((dt) => {
        arch1.rotation.y += dt * 0.18;
        arch2.rotation.y -= dt * 0.14;
        ring3.rotation.z += dt * 0.12;
        block.rotation.y += dt * 0.35;
      });
    },
  },
  {
    id: 'carnival',
    name: 'Карнавал',
    bgTop: '#191036',
    bgBottom: '#4c1d95',
    fog: 0x35186b,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#140d2b'],
        [0.55, '#3b1578'],
        [1, '#6d28d9'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const colors = [0xfde047, 0xfb7185, 0x38bdf8, 0x4ade80, 0xf472b6];
      const bGeo = reg(new THREE.SphereGeometry(0.75, 16, 16));
      bGeo.scale(1, 1.22, 1);
      const balloons = Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const r = 8.4 + (i % 3) * 1.4;
        const m = new THREE.Mesh(
          bGeo,
          reg(new THREE.MeshPhysicalMaterial({ color: colors[i % colors.length], roughness: 0.18, clearcoat: 0.9 }))
        );
        m.position.set(Math.cos(a) * r, -3 + (i % 4) * 2.2, Math.sin(a) * r);
        g.add(m);
        return { m, baseY: m.position.y, phase: i };
      });

      const confGeo = reg(new THREE.BoxGeometry(0.2, 0.2, 0.04));
      const confMat = reg(new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      const conf = new THREE.InstancedMesh(confGeo, confMat, 32);
      conf.frustumCulled = false;
      const rand = makePrng(1212);
      const cData = Array.from({ length: 32 }, () => ({
        a: rand() * Math.PI * 2,
        r: 7.0 + rand() * 5,
        y0: rand() * 18,
        spd: 1.4 + rand() * 1.2,
      }));
      g.add(conf);
      anims.push((_dt, t) => {
        balloons.forEach((b) => {
          b.m.position.y = b.baseY + Math.sin(t * 1.3 + b.phase) * 0.55;
        });
        for (let i = 0; i < 32; i++) {
          const c = cData[i];
          const y = 9 - ((c.y0 + t * c.spd) % 18);
          dummy.position.set(Math.cos(c.a + t * 0.2) * c.r, y, Math.sin(c.a + t * 0.2) * c.r);
          dummy.rotation.set(t * 2 + i, t * 1.5, i);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          conf.setMatrixAt(i, dummy.matrix);
        }
        conf.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'volcano',
    name: 'Вулкан',
    bgTop: '#1c0c14',
    bgBottom: '#991b1b',
    fog: 0x5c1919,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#170910'],
        [0.45, '#581219'],
        [0.85, '#b91c1c'],
        [1, '#450a0a'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const rockGeo = reg(new THREE.ConeGeometry(2.6, 8.5, 5));
      const rockMat = reg(new THREE.MeshStandardMaterial({ color: 0x1c0a0d, roughness: 0.9, flatShading: true }));
      const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 12);
      rocks.frustumCulled = false;
      const rand = makePrng(909);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rad = 11.5 + rand() * 3.5;
        dummy.position.set(Math.cos(a) * rad, -8.5, Math.sin(a) * rad);
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.scale.setScalar(0.85 + rand() * 0.65);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      }
      rocks.instanceMatrix.needsUpdate = true;
      g.add(rocks);

      const lavaMat = reg(
        new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xff4500, emissiveIntensity: 1.35, roughness: 0.4 })
      );
      const lavaRing = new THREE.Mesh(reg(new THREE.TorusGeometry(8.4, 0.35, 10, 48)), lavaMat);
      lavaRing.rotation.x = Math.PI / 2;
      lavaRing.position.y = -7.8;
      g.add(lavaRing);

      const embGeo = reg(new THREE.OctahedronGeometry(0.11, 0));
      const embMat = reg(new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      const embers = new THREE.InstancedMesh(embGeo, embMat, 30);
      embers.frustumCulled = false;
      const eData = Array.from({ length: 30 }, () => ({
        a: rand() * Math.PI * 2,
        r: 7.0 + rand() * 4.5,
        y0: rand() * 18,
        spd: 2.2 + rand() * 1.8,
      }));
      g.add(embers);
      anims.push((_dt, t) => {
        lavaMat.emissiveIntensity = 1.15 + Math.sin(t * 2.5) * 0.35;
        for (let i = 0; i < 30; i++) {
          const e = eData[i];
          const y = -9 + ((e.y0 + t * e.spd) % 18);
          dummy.position.set(Math.cos(e.a + t * 0.25) * e.r, y, Math.sin(e.a + t * 0.25) * e.r);
          dummy.rotation.set(t * 2, i, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          embers.setMatrixAt(i, dummy.matrix);
        }
        embers.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'art_deco',
    name: 'Ар-Деко',
    bgTop: '#0a1f1d',
    bgBottom: '#163b36',
    fog: 0x112e2a,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#071715'],
        [0.55, '#102e2a'],
        [1, '#1c4a43'],
      ]);
    },
    build3D(g, reg, anims) {
      const goldMat = reg(new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.2, metalness: 0.9 }));
      const darkMat = reg(new THREE.MeshStandardMaterial({ color: 0x0f2e29, roughness: 0.35, metalness: 0.35 }));
      const colGeo = reg(new THREE.CylinderGeometry(0.28, 0.34, 22, 8));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const col = new THREE.Mesh(colGeo, i % 2 === 0 ? goldMat : darkMat);
        col.position.set(Math.cos(a) * 9.8, 0, Math.sin(a) * 9.8);
        g.add(col);
      }

      const halo1 = new THREE.Mesh(reg(new THREE.TorusGeometry(9.8, 0.12, 8, 48)), goldMat);
      halo1.rotation.x = Math.PI / 2;
      halo1.position.y = 3.2;
      const halo2 = new THREE.Mesh(reg(new THREE.TorusGeometry(9.8, 0.12, 8, 48)), goldMat);
      halo2.rotation.x = Math.PI / 2;
      halo2.position.y = -4.2;
      g.add(halo1, halo2);

      anims.push((dt) => {
        halo1.rotation.z += dt * 0.15;
        halo2.rotation.z -= dt * 0.15;
      });
    },
  },
  {
    id: 'synthwave',
    name: 'Ретро-волна',
    bgTop: '#160b2e',
    bgBottom: '#7e22ce',
    fog: 0x4b186e,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#120726'],
        [0.48, '#581c87'],
        [0.68, '#db2777'],
        [1, '#1e0b36'],
      ]);
      drawStars(ctx, w, h, 404, 55, 0.45, '#f5d0fe');
    },
    build3D(g, reg, anims) {
      const sun = new THREE.Mesh(
        reg(new THREE.SphereGeometry(3.8, 24, 24)),
        reg(new THREE.MeshBasicMaterial({ color: 0xfb7185 }))
      );
      sun.position.set(0, 1.5, -26);
      g.add(sun);

      const r1 = new THREE.Mesh(
        reg(new THREE.TorusGeometry(8.2, 0.08, 8, 48)),
        reg(new THREE.MeshBasicMaterial({ color: 0x22d3ee }))
      );
      r1.rotation.set(Math.PI * 0.44, 0.2, 0);
      const r2 = new THREE.Mesh(
        reg(new THREE.TorusGeometry(9.6, 0.08, 8, 48)),
        reg(new THREE.MeshBasicMaterial({ color: 0xf472b6 }))
      );
      r2.rotation.set(Math.PI * 0.56, -0.25, 0);
      g.add(r1, r2);

      const grid = reg(new THREE.GridHelper(36, 18, 0x22d3ee, 0xa855f7));
      grid.position.y = -8.6;
      g.add(grid);

      anims.push((dt) => {
        r1.rotation.z += dt * 0.25;
        r2.rotation.z -= dt * 0.2;
      });
    },
  },
  {
    id: 'cyber_grid',
    name: 'Кибер-сеть',
    bgTop: '#0B0E14',
    bgBottom: '#0f3b5c',
    fog: 0x0c2b45,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#0B0E14'],
        [0.55, '#0a2540'],
        [1, '#10496e'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const hexMat = reg(new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.55 }));
      const hex1 = new THREE.Mesh(reg(new THREE.TorusGeometry(8.2, 0.07, 6, 6)), hexMat);
      hex1.rotation.x = Math.PI / 2;
      hex1.position.y = 2.0;
      const hex2 = new THREE.Mesh(reg(new THREE.TorusGeometry(9.4, 0.07, 6, 6)), hexMat);
      hex2.rotation.x = Math.PI / 2;
      hex2.position.y = -3.8;
      g.add(hex1, hex2);

      const beamGeo = reg(new THREE.CylinderGeometry(0.08, 0.08, 22, 6));
      const beamMat = reg(new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.35 }));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const bm = new THREE.Mesh(beamGeo, beamMat);
        bm.position.set(Math.cos(a) * 9.8, 0, Math.sin(a) * 9.8);
        g.add(bm);
      }

      const cGeo = reg(new THREE.BoxGeometry(0.32, 0.32, 0.32));
      const cMat = reg(
        new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x00d2ff, emissiveIntensity: 0.9 })
      );
      const cubes = new THREE.InstancedMesh(cGeo, cMat, 18);
      cubes.frustumCulled = false;
      g.add(cubes);
      anims.push((dt, t) => {
        hex1.rotation.z += dt * 0.35;
        hex2.rotation.z -= dt * 0.28;
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + t * 0.35;
          dummy.position.set(Math.cos(a) * 8.6, Math.sin(t * 1.4 + i) * 4.5, Math.sin(a) * 8.6);
          dummy.rotation.set(t + i, t * 0.8, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          cubes.setMatrixAt(i, dummy.matrix);
        }
        cubes.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'crystal_cave',
    name: 'Кристаллы',
    bgTop: '#120a24',
    bgBottom: '#3b1c63',
    fog: 0x291447,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#0d071c'],
        [0.55, '#261147'],
        [1, '#4c1d95'],
      ]);
    },
    build3D(g, reg, anims, dummy) {
      const crGeo = reg(new THREE.ConeGeometry(0.85, 4.4, 6));
      const crMatA = reg(
        new THREE.MeshPhysicalMaterial({
          color: 0xd946ef,
          emissive: 0x86198f,
          emissiveIntensity: 0.45,
          roughness: 0.12,
          clearcoat: 1.0,
          flatShading: true,
        })
      );
      const crMatB = reg(
        new THREE.MeshPhysicalMaterial({
          color: 0x00d2ff,
          emissive: 0x0369a1,
          emissiveIntensity: 0.45,
          roughness: 0.12,
          clearcoat: 1.0,
          flatShading: true,
        })
      );
      const rand = makePrng(1313);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rad = 10.2 + (i % 3) * 1.8;
        const m = new THREE.Mesh(crGeo, i % 2 === 0 ? crMatA : crMatB);
        m.position.set(Math.cos(a) * rad, -6.5 + (i % 4) * 3.8, Math.sin(a) * rad);
        m.lookAt(0, m.position.y + 1.5, 0);
        m.rotateX(Math.PI / 2);
        m.scale.setScalar(0.75 + rand() * 0.7);
        g.add(m);
      }

      const dustGeo = reg(new THREE.OctahedronGeometry(0.12, 0));
      const dustMat = reg(new THREE.MeshBasicMaterial({ color: 0xf0abfc }));
      const dust = new THREE.InstancedMesh(dustGeo, dustMat, 24);
      dust.frustumCulled = false;
      g.add(dust);
      anims.push((_dt, t) => {
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2 + t * 0.25;
          dummy.position.set(Math.cos(a) * 8.0, Math.sin(t + i) * 5.0, Math.sin(a) * 8.0);
          dummy.rotation.set(t, i, 0);
          dummy.scale.setScalar(0.8 + 0.4 * Math.sin(t * 2 + i));
          dummy.updateMatrix();
          dust.setMatrixAt(i, dummy.matrix);
        }
        dust.instanceMatrix.needsUpdate = true;
      });
    },
  },
  {
    id: 'nebula_dawn',
    name: 'Туманность',
    bgTop: '#151233',
    bgBottom: '#6d3b7d',
    fog: 0x422559,
    draw(ctx, w, h) {
      fillSkyGrad(ctx, w, h, [
        [0, '#100e2b'],
        [0.5, '#3b1d5e'],
        [1, '#833978'],
      ]);
      drawStars(ctx, w, h, 1414, 80, 0.92, '#fce7f3');
    },
    build3D(g, reg, anims, dummy) {
      const ringA = new THREE.Mesh(
        reg(new THREE.TorusGeometry(8.8, 0.14, 10, 56)),
        reg(new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.45 }))
      );
      ringA.rotation.set(1.1, 0.4, 0);
      const ringB = new THREE.Mesh(
        reg(new THREE.TorusGeometry(10.2, 0.11, 10, 56)),
        reg(new THREE.MeshBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.45 }))
      );
      ringB.rotation.set(0.65, -0.5, 0.3);
      g.add(ringA, ringB);

      const m1 = new THREE.Mesh(
        reg(new THREE.SphereGeometry(1.1, 18, 18)),
        reg(new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0x9d174d, emissiveIntensity: 0.5, roughness: 0.3 }))
      );
      const m2 = new THREE.Mesh(
        reg(new THREE.SphereGeometry(0.8, 18, 18)),
        reg(new THREE.MeshStandardMaterial({ color: 0x00d2ff, emissive: 0x0369a1, emissiveIntensity: 0.5, roughness: 0.3 }))
      );
      g.add(m1, m2);

      const stGeo = reg(new THREE.OctahedronGeometry(0.11, 0));
      const stMat = reg(new THREE.MeshBasicMaterial({ color: 0xfce7f3 }));
      const stars = new THREE.InstancedMesh(stGeo, stMat, 30);
      stars.frustumCulled = false;
      g.add(stars);

      anims.push((dt, t) => {
        ringA.rotation.z += dt * 0.2;
        ringB.rotation.z -= dt * 0.16;
        m1.position.set(Math.cos(t * 0.35) * 9.0, Math.sin(t * 0.5) * 2.5, Math.sin(t * 0.35) * 9.0);
        m2.position.set(
          Math.cos(t * 0.35 + Math.PI) * 10.2,
          Math.cos(t * 0.5) * 2.5,
          Math.sin(t * 0.35 + Math.PI) * 10.2
        );
        for (let i = 0; i < 30; i++) {
          const a = (i / 30) * Math.PI * 2 + t * 0.15;
          dummy.position.set(Math.cos(a) * (7.5 + (i % 4) * 1.4), ((i % 7) - 3) * 1.8, Math.sin(a) * (7.5 + (i % 4) * 1.4));
          dummy.rotation.set(t + i, t, 0);
          dummy.scale.setScalar(0.7 + 0.5 * Math.sin(t * 2.5 + i));
          dummy.updateMatrix();
          stars.setMatrixAt(i, dummy.matrix);
        }
        stars.instanceMatrix.needsUpdate = true;
      });
    },
  },
];

export function findBgTheme(bgId: string): BgThemeDef {
  return BG_THEMES.find((bg) => bg.id === bgId) ?? BG_THEMES[0];
}

export function drawBgCardDecor(ctx: CanvasRenderingContext2D, w: number, h: number, id: string): void {
  ctx.save();
  switch (id) {
    case 'cosmos':
    case 'nebula_dawn': {
      ctx.fillStyle = id === 'cosmos' ? '#f5b942' : '#f472b6';
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.44, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.44, 32, 9, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'sky_clouds': {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.28, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(36, 98, 16, 0, Math.PI * 2);
      ctx.arc(58, 92, 20, 0, Math.PI * 2);
      ctx.arc(82, 99, 15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sunset_peaks':
    case 'winter_forest': {
      ctx.fillStyle = id === 'sunset_peaks' ? '#fb7185' : '#e0f2fe';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.32, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = id === 'sunset_peaks' ? '#3b0764' : '#1e3a5f';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(32, 74);
      ctx.lineTo(66, h);
      ctx.moveTo(42, h);
      ctx.lineTo(86, 62);
      ctx.lineTo(w, h);
      ctx.fill();
      break;
    }
    case 'desert_dunes': {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(22, 118);
      ctx.lineTo(62, 62);
      ctx.lineTo(102, 118);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,53,15,0.55)';
      ctx.beginPath();
      ctx.moveTo(62, 62);
      ctx.lineTo(102, 118);
      ctx.lineTo(62, 118);
      ctx.fill();
      break;
    }
    case 'ukiyoe_waves': {
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.34, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4;
      for (let y = 86; y <= 126; y += 18) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.quadraticCurveTo(40, y - 14, 70, y);
        ctx.quadraticCurveTo(96, y + 12, w - 8, y - 4);
        ctx.stroke();
      }
      break;
    }
    case 'aurora': {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.85)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(10, 88);
      ctx.bezierCurveTo(40, 42, 78, 108, w - 10, 52);
      ctx.stroke();
      break;
    }
    case 'ocean_deep': {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.lineWidth = 2;
      [
        [32, 92, 7],
        [56, 62, 10],
        [82, 82, 6],
        [66, 112, 8],
      ].forEach(([bx, by, r]) => {
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      break;
    }
    case 'sakura': {
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(w * 0.55, h * 0.36, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f9a8d4';
      [
        [28, 70],
        [42, 88],
        [86, 68],
        [72, 110],
        [34, 122],
      ].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'jungle':
    case 'mystic_forest': {
      ctx.fillStyle = id === 'jungle' ? '#064e3b' : '#091124';
      [22, 54, 92].forEach((tx, idx) => {
        ctx.fillRect(tx, 52 + idx * 8, 12, h - 52);
      });
      ctx.fillStyle = id === 'jungle' ? '#a3e635' : '#67e8f9';
      [
        [40, 62],
        [78, 86],
        [32, 108],
        [88, 48],
      ].forEach(([gx, gy]) => {
        ctx.beginPath();
        ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'night_city': {
      const bldgs: Array<[number, number, number]> = [
        [10, 66, 24],
        [38, 46, 28],
        [70, 58, 22],
        [95, 76, 20],
      ];
      bldgs.forEach(([bx, by, bw]) => {
        ctx.fillStyle = '#090d1a';
        ctx.fillRect(bx, by, bw, h - by);
        ctx.fillStyle = '#f5b942';
        for (let wy = by + 8; wy < h - 10; wy += 14) {
          ctx.fillRect(bx + 5, wy, 5, 6);
          ctx.fillRect(bx + bw - 10, wy, 5, 6);
        }
      });
      break;
    }
    case 'bauhaus': {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(42, 68, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5b942';
      ctx.fillRect(60, 44, 34, 34);
      ctx.fillStyle = '#00d2ff';
      ctx.beginPath();
      ctx.moveTo(28, 124);
      ctx.lineTo(86, 124);
      ctx.lineTo(58, 84);
      ctx.fill();
      break;
    }
    case 'carnival': {
      const items: Array<[string, number, number]> = [
        ['#fb7185', 32, 58],
        ['#fde047', 62, 46],
        ['#00d2ff', 88, 66],
      ];
      items.forEach(([c, x, y]) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(x, y, 13, 17, 0, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'volcano': {
      ctx.fillStyle = '#1c1010';
      ctx.beginPath();
      ctx.moveTo(8, h);
      ctx.lineTo(44, 72);
      ctx.lineTo(76, 72);
      ctx.lineTo(w - 8, h);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(60, 72, 11, Math.PI, 0);
      ctx.fill();
      break;
    }
    case 'art_deco': {
      ctx.strokeStyle = '#f5b942';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 34, 72, 92);
      ctx.beginPath();
      ctx.moveTo(60, 34);
      ctx.lineTo(96, 80);
      ctx.lineTo(60, 126);
      ctx.lineTo(24, 80);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'synthwave': {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(w * 0.5, 66, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#00d2ff';
      ctx.lineWidth = 2;
      for (let y = 96; y < h; y += 12) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      break;
    }
    case 'cyber_grid': {
      ctx.strokeStyle = '#00d2ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 42, 18, 84);
      ctx.strokeStyle = '#ec4899';
      ctx.strokeRect(78, 34, 20, 92);
      break;
    }
    case 'crystal_cave': {
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(26, 124);
      ctx.lineTo(42, 54);
      ctx.lineTo(58, 124);
      ctx.fill();
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.moveTo(58, 124);
      ctx.lineTo(78, 42);
      ctx.lineTo(98, 124);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}
