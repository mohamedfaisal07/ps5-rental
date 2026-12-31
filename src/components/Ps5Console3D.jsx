import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates a point on the iconic curved PlayStation 5 side faceplate.
 * u in [0, 1] => bottom to top
 * v in [0, 1] => back (-Z) to front (+Z)
 */
function samplePlateSurface(u, v, side, hasDiscDrive, isOuter) {
  // Bottom slightly narrower than flared top collar
  const zBack = -1.04 - 0.22 * Math.pow(u, 1.35);
  const zFront = 1.06 + 0.26 * Math.pow(u, 1.35);
  const z = zBack + (zFront - zBack) * v;

  // Iconic swooped top edge: rises smoothly toward front & back collar tips
  const topDip = 0.23 * Math.pow(Math.sin(Math.PI * v), 1.35);
  const topTilt = 0.14 * (v - 0.5);
  const yTop = 3.92 - topDip + topTilt;
  const yBot = 0.12 - 0.03 * Math.sin(Math.PI * v);
  const y = yBot + (yTop - yBot) * u;

  // Wing flare away from glossy black center core toward top & corners
  const flareTop = 0.195 * Math.pow(u, 1.85);
  const flareEnds = 0.068 * Math.pow(Math.abs(v - 0.5) * 2.0, 2.0) * (0.35 + 0.65 * u);
  const softArch = 0.042 * Math.sin(Math.PI * v) * (1.0 - 0.45 * u);

  // Inner face hugs close to core at waist, peels open gently at top collar
  const baseInnerDist = 0.275 + flareTop + flareEnds + softArch;

  // Plate thickness slightly thicker near bottom, tapers cleanly at top tips
  let thickness = 0.072 * (1.0 - 0.16 * u);

  // Optical disc-drive bulge sculpted exclusively on the outer face of the +X plate
  let discBulge = 0;
  if (hasDiscDrive && isOuter) {
    const vFade = smoothstep(0.08, 0.26, v) * (1.0 - smoothstep(0.955, 0.998, v));
    const uRise = smoothstep(0.0, 0.07, u);
    const uDrop = 1.0 - smoothstep(0.42, 0.60, u);
    const edgeBevel = 0.85 + 0.15 * Math.sin(Math.PI * smoothstep(0.12, 0.95, v));
    discBulge = 0.255 * vFade * uRise * uDrop * edgeBevel;
  }

  // Softly round perimeter rim so outer/inner edges feel injection-molded
  const rimPinch =
    0.014 *
    (Math.pow(Math.max(0, 1 - Math.min(u, 1 - u) * 16), 2) +
      Math.pow(Math.max(0, 1 - Math.min(v, 1 - v) * 16), 2));

  const xDist = isOuter
    ? baseInnerDist + thickness + discBulge - rimPinch
    : baseInnerDist + rimPinch * 0.45;

  return new THREE.Vector3(side * xDist, y, z);
}

function buildCurvedPlateGeometry(side, hasDiscDrive) {
  const nu = 30;
  const nv = 24;
  const cols = nv + 1;
  const positions = [];
  const indices = [];

  const outerOffset = 0;
  const innerOffset = (nu + 1) * (nv + 1);

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const p = samplePlateSurface(u, v, side, hasDiscDrive, true);
      positions.push(p.x, p.y, p.z);
    }
  }

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const p = samplePlateSurface(u, v, side, hasDiscDrive, false);
      positions.push(p.x, p.y, p.z);
    }
  }

  // Add oriented triangle ensuring normal faces outward direction
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const want = new THREE.Vector3();

  function addQuad(a, b, c, d, dir) {
    vA.fromArray(positions, a * 3);
    vB.fromArray(positions, b * 3);
    vC.fromArray(positions, c * 3);
    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    n.crossVectors(e1, e2);
    want.copy(dir);
    if (n.dot(want) >= 0) {
      indices.push(a, b, c, a, c, d);
    } else {
      indices.push(a, c, b, a, d, c);
    }
  }

  const outerDir = new THREE.Vector3(side, 0, 0);
  const innerDir = new THREE.Vector3(-side, 0, 0);

  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = outerOffset + i * cols + j;
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      addQuad(a, b, c, d, outerDir);

      const ia = innerOffset + i * cols + j;
      const ib = ia + 1;
      const ic = ia + cols + 1;
      const id = ia + cols;
      addQuad(ia, ib, ic, id, innerDir);
    }
  }

  // Stitch perimeter walls watertight
  const botDir = new THREE.Vector3(0, -1, 0);
  const topDir = new THREE.Vector3(0, 1, 0);
  const backDir = new THREE.Vector3(0, 0, -1);
  const frontDir = new THREE.Vector3(0, 0, 1);

  for (let j = 0; j < nv; j++) {
    // Bottom edge (u = 0)
    addQuad(
      outerOffset + j,
      outerOffset + j + 1,
      innerOffset + j + 1,
      innerOffset + j,
      botDir
    );
    // Top edge (u = nu)
    const row = nu * cols;
    addQuad(
      outerOffset + row + j,
      outerOffset + row + j + 1,
      innerOffset + row + j + 1,
      innerOffset + row + j,
      topDir
    );
  }

  for (let i = 0; i < nu; i++) {
    // Back edge (v = 0)
    addQuad(
      outerOffset + i * cols,
      outerOffset + (i + 1) * cols,
      innerOffset + (i + 1) * cols,
      innerOffset + i * cols,
      backDir
    );
    // Front edge (v = nv)
    addQuad(
      outerOffset + i * cols + nv,
      outerOffset + (i + 1) * cols + nv,
      innerOffset + (i + 1) * cols + nv,
      innerOffset + i * cols + nv,
      frontDir
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildCoreGeometry() {
  // Shape in (z, y) plane; extruded along X after rotating Y by -PI/2
  // rotateY(-PI/2): (x, y, z) -> (-z, y, x) so shape.x maps to world +Z!
  const shape = new THREE.Shape();
  shape.moveTo(-0.96, 0.14);
  shape.lineTo(0.98, 0.14);
  // Curved front spine gently flaring upward
  shape.quadraticCurveTo(1.16, 1.85, 1.21, 3.62);
  // Smooth arched crown tucked cleanly inside the white flared collars
  shape.quadraticCurveTo(0.65, 3.73, 0.0, 3.65);
  shape.quadraticCurveTo(-0.62, 3.59, -1.16, 3.55);
  // Curved rear spine
  shape.quadraticCurveTo(-1.11, 1.85, -0.96, 0.14);

  const depth = 0.44;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 7,
    curveSegments: 26,
  });

  // Center extrusion around local Z = 0, then map local Z -> world X and local X -> world Z
  geom.translate(0, 0, -depth / 2);
  geom.rotateY(-Math.PI / 2);
  geom.computeVertexNormals();
  return geom;
}

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1020);

  // Bright overhead softbox
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  topPanel.position.set(0, 7, 1);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Tall vertical crisp left key strip (sweeps across piano-black core!)
  const leftStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xf4f7ff, side: THREE.DoubleSide })
  );
  leftStrip.position.set(-7.5, 1.5, 4.5);
  leftStrip.lookAt(0, 0, 0);
  envScene.add(leftStrip);

  // PlayStation cobalt right rim strip
  const rightRim = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 12),
    new THREE.MeshBasicMaterial({ color: 0x3b82ff, side: THREE.DoubleSide })
  );
  rightRim.position.set(7.5, 1.2, 2.5);
  rightRim.lookAt(0, 0, 0);
  envScene.add(rightRim);

  // Warm soft rim behind left for luxury gold glint
  const backGold = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 9),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, side: THREE.DoubleSide })
  );
  backGold.position.set(-5, 2.5, -7);
  backGold.lookAt(0, 0, 0);
  envScene.add(backGold);

  // Subtle floor bounce
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0xdce4f5, side: THREE.DoubleSide })
  );
  floor.position.set(0, -6, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const envRT = pmrem.fromScene(envScene, 0.035);
  envScene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  pmrem.dispose();
  return envRT;
}

function createContactShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 16, 48, 0.42)');
  grad.addColorStop(0.55, 'rgba(6, 16, 48, 0.16)');
  grad.addColorStop(1, 'rgba(6, 16, 48, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export default function Ps5Console3D({ spinTrigger = 0, isLight = true, className = '' }) {
  const mountRef = useRef(null);
  const spinBurstRef = useRef(0);
  const lastTriggerRef = useRef(spinTrigger);
  const lightThemeRef = useRef(isLight);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    lightThemeRef.current = isLight;
  }, [isLight]);

  useEffect(() => {
    if (spinTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = spinTrigger;
      spinBurstRef.current += 10.5;
    }
  }, [spinTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-label', 'Interactive spinning 3D PlayStation 5 Disc Edition');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envRT = createStudioEnvironment(renderer);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    camera.position.set(0, 0.36, 7.0);
    camera.lookAt(0, -0.02, 0);

    // Three-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcad8f5, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(-4.5, 6.5, 5.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4f8cff, 1.25);
    rimLight.position.set(5.5, 3.0, -3.5);
    scene.add(rimLight);

    const warmBounce = new THREE.DirectionalLight(0xfff1c1, 0.55);
    warmBounce.position.set(-4.0, -1.5, -4.5);
    scene.add(warmBounce);

    // Console root centered at origin for balanced 360° spin
    const pivot = new THREE.Group();
    scene.add(pivot);

    const ps5 = new THREE.Group();
    ps5.position.y = -2.0;
    pivot.add(ps5);

    // Materials
    const whitePlateMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f6fa,
      roughness: 0.34,
      metalness: 0.03,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
      envMapIntensity: 0.9,
    });

    const coreBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      roughness: 0.12,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.65,
    });

    const standMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.65,
      metalness: 0.18,
    });

    const ventMat = new THREE.MeshStandardMaterial({
      color: 0x1a1d26,
      roughness: 0.78,
      metalness: 0.2,
    });

    const portMetalMat = new THREE.MeshStandardMaterial({
      color: 0xa1a8b5,
      roughness: 0.35,
      metalness: 0.85,
    });

    const cavityMat = new THREE.MeshBasicMaterial({ color: 0x040507 });

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x4da0ff,
      emissive: 0x0b5cff,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });

    // Core + Plates
    const coreGeom = buildCoreGeometry();
    const coreMesh = new THREE.Mesh(coreGeom, coreBlackMat);
    ps5.add(coreMesh);

    const rightPlateGeom = buildCurvedPlateGeometry(1, true); // Disc Drive side (+X)
    const rightPlate = new THREE.Mesh(rightPlateGeom, whitePlateMat);
    ps5.add(rightPlate);

    const leftPlateGeom = buildCurvedPlateGeometry(-1, false);
    const leftPlate = new THREE.Mesh(leftPlateGeom, whitePlateMat);
    ps5.add(leftPlate);

    // Signature Dual Glowing Cobalt LED Light Strips flanking the front upper core
    const disposables = [
      coreGeom,
      rightPlateGeom,
      leftPlateGeom,
      whitePlateMat,
      coreBlackMat,
      standMat,
      ventMat,
      portMetalMat,
      cavityMat,
      ledMat,
    ];

    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.268, 2.02, 1.07),
        new THREE.Vector3(side * 0.285, 2.75, 1.15),
        new THREE.Vector3(side * 0.305, 3.42, 1.18),
        new THREE.Vector3(side * 0.295, 3.63, 0.94),
        new THREE.Vector3(side * 0.285, 3.66, 0.42),
      ]);
      const ledGeom = new THREE.TubeGeometry(curve, 24, 0.017, 8, false);
      disposables.push(ledGeom);
      ps5.add(new THREE.Mesh(ledGeom, ledMat));

      // Recessed louver vent slats along top shoulder gap
      const finGeom = new THREE.BoxGeometry(0.085, 0.022, 0.09);
      disposables.push(finGeom);
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const fin = new THREE.Mesh(finGeom, ventMat);
        fin.position.set(side * 0.29, 3.63 - t * 0.14, 0.95 - t * 1.95);
        fin.rotation.x = 0.28;
        ps5.add(fin);
      }
    });

    // Ambient blue glow reflecting onto inner white collars
    const blueGlow = new THREE.PointLight(0x1e70ff, 2.2, 2.8, 1.8);
    blueGlow.position.set(0, 3.35, 1.25);
    ps5.add(blueGlow);

    // Front Disc Drive Slot (computed directly on the +X disc bulge front edge)
    const slotMid = samplePlateSurface(0.27, 0.992, 1, true, true);
    const slotGeom = new THREE.BoxGeometry(0.026, 1.32, 0.045);
    disposables.push(slotGeom);
    const discSlot = new THREE.Mesh(slotGeom, cavityMat);
    discSlot.position.set(slotMid.x - 0.018, slotMid.y, slotMid.z + 0.008);
    discSlot.rotation.x = -0.058;
    ps5.add(discSlot);

    // Front I/O Ports (USB-A, USB-C) + Power & Eject slim buttons
    const usbOuterGeom = new THREE.BoxGeometry(0.11, 0.19, 0.02);
    const usbInnerGeom = new THREE.BoxGeometry(0.075, 0.145, 0.025);
    const usbCGeom = new THREE.BoxGeometry(0.055, 0.11, 0.024);
    const btnGeom = new THREE.BoxGeometry(0.024, 0.16, 0.026);
    disposables.push(usbOuterGeom, usbInnerGeom, usbCGeom, btnGeom);

    const usbAFrame = new THREE.Mesh(usbOuterGeom, portMetalMat);
    usbAFrame.position.set(0, 1.48, 1.125);
    ps5.add(usbAFrame);
    const usbACavity = new THREE.Mesh(usbInnerGeom, cavityMat);
    usbACavity.position.set(0, 1.48, 1.128);
    ps5.add(usbACavity);

    const usbC = new THREE.Mesh(usbCGeom, cavityMat);
    usbC.position.set(0, 1.22, 1.11);
    ps5.add(usbC);

    const powerBtn = new THREE.Mesh(btnGeom, portMetalMat);
    powerBtn.position.set(0, 0.72, 1.08);
    ps5.add(powerBtn);

    const ejectBtn = new THREE.Mesh(btnGeom, portMetalMat);
    ejectBtn.position.set(0.06, 0.48, 1.065);
    ps5.add(ejectBtn);

    // Rear exhaust vents & I/O panel (authentic from 360° behind!)
    const rearFinGeom = new THREE.BoxGeometry(0.46, 0.026, 0.045);
    disposables.push(rearFinGeom);
    for (let i = 0; i < 16; i++) {
      const f = new THREE.Mesh(rearFinGeom, ventMat);
      f.position.set(0, 1.42 + i * 0.125, -1.07 - i * 0.0055);
      f.rotation.x = 0.04;
      ps5.add(f);
    }

    const rearPortGeom = new THREE.BoxGeometry(0.13, 0.09, 0.03);
    const hdmiAccentGeom = new THREE.BoxGeometry(0.11, 0.02, 0.034);
    const hdmiMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.4, metalness: 0.8 });
    disposables.push(rearPortGeom, hdmiAccentGeom, hdmiMat);
    [0.98, 0.78, 0.62, 0.44].forEach((py, idx) => {
      const p = new THREE.Mesh(rearPortGeom, idx === 3 ? standMat : cavityMat);
      p.position.set(0, py, -1.03 + (1 - py) * 0.04);
      ps5.add(p);
      if (idx === 1) {
        const trim = new THREE.Mesh(hdmiAccentGeom, hdmiMat);
        trim.position.set(0, py, -1.035 + (1 - py) * 0.04);
        ps5.add(trim);
      }
    });

    // Circular Matte Obsidian Base Stand
    const baseGeom = new THREE.CylinderGeometry(1.06, 1.15, 0.11, 64);
    const baseLipGeom = new THREE.CylinderGeometry(0.95, 1.03, 0.035, 64);
    disposables.push(baseGeom, baseLipGeom);
    const baseMesh = new THREE.Mesh(baseGeom, standMat);
    baseMesh.position.set(0, 0.055, 0.02);
    ps5.add(baseMesh);
    const baseLip = new THREE.Mesh(baseLipGeom, coreBlackMat);
    baseLip.position.set(0, 0.12, 0.02);
    ps5.add(baseLip);

    // Soft floating studio contact shadow
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const shadowGeom = new THREE.PlaneGeometry(3.8, 3.8);
    disposables.push(shadowTex, shadowMat, shadowGeom);
    const shadowPlane = new THREE.Mesh(shadowGeom, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.02;
    scene.add(shadowPlane);

    // Pointer drag interaction state
    const state = {
      rotY: 0.58, // Hero 3/4 iconic Sony showcase angle
      rotX: 0.08,
      targetRotX: 0.08,
      dragging: false,
      lastX: 0,
      lastY: 0,
      velY: 0,
      visible: true,
      running: true,
    };

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const BASE_SPIN = reducedMotion ? 0 : 0.62;

    function resize() {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      camera.aspect = rect.width / rect.height;
      // Pull back slightly on very narrow containers so full wings never clip
      camera.position.z = rect.width < 320 ? 8.1 : rect.width < 400 ? 7.45 : 6.95;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height, false);
    }

    const onPointerDown = (e) => {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.velY = 0;
      container.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (!state.dragging) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.rotY += dx * 0.011;
      state.velY = dx * 0.022;
      state.targetRotX = Math.max(-0.34, Math.min(0.42, state.targetRotX + dy * 0.006));
    };

    const onPointerUp = () => {
      state.dragging = false;
    };

    let rafId = null;
    let lastNow = performance.now();
    const startNow = lastNow;

    function render(now) {
      if (!state.running || !state.visible || document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, (now - lastNow) * 0.001);
      lastNow = now;
      const elapsed = (now - startNow) * 0.001;

      if (!state.dragging) {
        if (Math.abs(spinBurstRef.current) > 0.05) {
          state.rotY += spinBurstRef.current * dt;
          spinBurstRef.current *= Math.pow(0.24, dt);
        } else {
          spinBurstRef.current = 0;
        }
        state.rotY += (BASE_SPIN + state.velY) * dt;
        state.velY *= Math.pow(0.18, dt);
        state.targetRotX += (0.08 - state.targetRotX) * Math.min(1, dt * 2.2);
      }

      state.rotX += (state.targetRotX - state.rotX) * Math.min(1, dt * 10);

      pivot.rotation.y = state.rotY;
      pivot.rotation.x = state.rotX;
      pivot.position.y = reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.075;

      // Adapt contact shadow & LED punch subtly for light/dark shader backdrops
      shadowMat.opacity = lightThemeRef.current ? 0.62 : 0.85;
      ledMat.emissiveIntensity = 2.4 + Math.sin(elapsed * 2.2) * 0.35;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(render);
    }

    function ensureLoop() {
      if (!rafId && state.running && state.visible && !document.hidden) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(render);
      }
    }

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        state.visible = entries.some((entry) => entry.isIntersecting);
        if (state.visible) ensureLoop();
      },
      { threshold: 0.01 }
    );
    io.observe(container);

    const onVisibility = () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else {
        ensureLoop();
      }
    };

    const onContextLost = (e) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      setFallback(true);
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('visibilitychange', onVisibility);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    resize();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(render);

    return () => {
      state.running = false;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      disposables.forEach((d) => d?.dispose?.());
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <img
        src="/images/ps5-cutout.png"
        alt="PlayStation 5 Disc Edition Console"
        className={`h-[235px] w-auto max-w-full object-contain drop-shadow-[0_30px_36px_rgba(10,20,50,0.28)] sm:h-[305px] ${className}`}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className={`h-full w-full cursor-grab touch-none select-none active:cursor-grabbing ${className}`}
    />
  );
}
