import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface FinancialVaultCanvasProps {
  scrollProgress?: number;
  activeStage?: number;
}

interface StageConfig {
  camPos: [number, number, number];
  lookAt: [number, number, number];
  barMultipliers: number[];
  ringSpread: number;
  cardLift: number;
  cardTilt: number;
}

const STAGE_CONFIGS: StageConfig[] = [
  // 0: Capture (Balances & Wallets balanced)
  {
    camPos: [0.35, 2.35, 7.6],
    lookAt: [0, 0.35, 0],
    barMultipliers: [0.72, 0.88, 1.05, 1.24, 1.48, 1.72, 1.98],
    ringSpread: 0.0,
    cardLift: 0.92,
    cardTilt: -0.14,
  },
  // 1: Route (Cash flow routing & transfers)
  {
    camPos: [-1.55, 2.55, 7.25],
    lookAt: [0, 0.42, 0],
    barMultipliers: [1.35, 0.95, 1.52, 1.12, 1.75, 1.38, 1.92],
    ringSpread: 0.28,
    cardLift: 1.15,
    cardTilt: 0.16,
  },
  // 2: Protect (Budgets & Guardrails)
  {
    camPos: [1.65, 2.75, 7.15],
    lookAt: [0, 0.45, 0],
    barMultipliers: [1.05, 1.18, 1.28, 1.32, 1.38, 1.42, 1.48],
    ringSpread: -0.18,
    cardLift: 1.05,
    cardTilt: -0.22,
  },
  // 3: Compound (Exponential Savings Trajectory)
  {
    camPos: [0.1, 2.15, 7.35],
    lookAt: [0, 0.55, 0],
    barMultipliers: [0.55, 0.72, 0.96, 1.28, 1.66, 2.08, 2.52],
    ringSpread: 0.36,
    cardLift: 1.36,
    cardTilt: -0.06,
  },
];

// Module-level reusable math objects (zero per-frame GC allocations)
const _targetRot = new THREE.Vector2();
const _pointerNdc = new THREE.Vector2(-99, -99);
const _raycaster = new THREE.Raycaster();
const _tmpCamPos = new THREE.Vector3();
const _tmpLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 0.35, 0);
const _dummy = new THREE.Object3D();

export const FinancialVaultCanvas: React.FC<FinancialVaultCanvasProps> = ({
  scrollProgress = 0,
  activeStage = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef(scrollProgress);
  const stageRef = useRef(activeStage);
  scrollRef.current = scrollProgress;
  stageRef.current = Math.max(0, Math.min(STAGE_CONFIGS.length - 1, activeStage));

  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const container = mountRef.current;
    if (!container) return;

    const probeCanvas = document.createElement('canvas');
    const glProbe = probeCanvas.getContext('webgl2');
    if (!glProbe) {
      setFallbackMode(true);
      return;
    }

    const debugExt = glProbe.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      glProbe.getParameter(debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : glProbe.RENDERER),
    );
    glProbe.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

    const width = container.clientWidth || 580;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    scene.fog = new THREE.Fog(0xf8fafc, 10.5, 22);

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 50);
    camera.position.set(0.35, 2.35, 7.6);
    camera.lookAt(_currentLookAt);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Crisp architectural 3-point studio lighting
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0xcbd5e1, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.95);
    keyLight.position.set(4.8, 7.5, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const emeraldRim = new THREE.DirectionalLight(0xa7f3d0, 1.15);
    emeraldRim.position.set(-5.2, 3.2, -3.5);
    scene.add(emeraldRim);

    const indigoFill = new THREE.DirectionalLight(0xc7d2fe, 0.85);
    indigoFill.position.set(3.5, 1.5, -4.5);
    scene.add(indigoFill);

    // Master sculpture group
    const sculpture = new THREE.Group();
    scene.add(sculpture);

    // Distinct PBR Materials
    const brushedObsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.78,
      roughness: 0.24,
      clearcoat: 0.45,
      clearcoatRoughness: 0.14,
    });

    const brushedTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.9,
      roughness: 0.18,
      anisotropy: 0.8,
    });

    const indigoCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0x4f46e5,
      metalness: 0.55,
      roughness: 0.18,
      clearcoat: 0.8,
    });

    const emeraldCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      metalness: 0.14,
      roughness: 0.06,
      transmission: isSoftwareGl ? 0 : 0.76,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.96,
      ior: 1.52,
      thickness: 0.95,
      clearcoat: 1.0,
    });

    const brassChipMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      metalness: 0.92,
      roughness: 0.22,
    });

    // 1. Grounded Architectural Rounded Plinth
    const plinthShape = new THREE.Shape();
    const pw = 2.45;
    const pd = 1.55;
    const pr = 0.22;
    plinthShape.moveTo(-pw + pr, -pd);
    plinthShape.lineTo(pw - pr, -pd);
    plinthShape.quadraticCurveTo(pw, -pd, pw, -pd + pr);
    plinthShape.lineTo(pw, pd - pr);
    plinthShape.quadraticCurveTo(pw, pd, pw - pr, pd);
    plinthShape.lineTo(-pw + pr, pd);
    plinthShape.quadraticCurveTo(-pw, pd, -pw, pd - pr);
    plinthShape.lineTo(-pw, -pd + pr);
    plinthShape.quadraticCurveTo(-pw, -pd, -pw + pr, -pd);

    const plinthGeo = new THREE.ExtrudeGeometry(plinthShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.04,
      bevelThickness: 0.04,
    });
    plinthGeo.rotateX(Math.PI / 2);
    const plinthMesh = new THREE.Mesh(plinthGeo, brushedObsidianMat);
    plinthMesh.position.y = -0.68;
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    sculpture.add(plinthMesh);

    // Subtle Titanium Trim Ring on Plinth
    const plinthTrimGeo = new THREE.TorusGeometry(2.05, 0.018, 14, 96);
    const plinthTrim = new THREE.Mesh(plinthTrimGeo, brushedTitaniumMat);
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.position.y = -0.58;
    sculpture.add(plinthTrim);

    // 2. Concentric Kinetic Allocation Rings
    const outerRingGeo = new THREE.TorusGeometry(1.75, 0.052, 24, 96);
    const outerRing = new THREE.Mesh(outerRingGeo, brushedTitaniumMat);
    outerRing.position.set(0, 0.88, 0);
    outerRing.castShadow = true;
    sculpture.add(outerRing);

    const midRingGeo = new THREE.TorusGeometry(1.34, 0.048, 24, 84);
    const midRing = new THREE.Mesh(midRingGeo, emeraldCrystalMat);
    midRing.position.set(0, 0.88, 0);
    sculpture.add(midRing);

    const innerRingGeo = new THREE.TorusGeometry(0.95, 0.032, 20, 72);
    const innerRing = new THREE.Mesh(innerRingGeo, indigoCoreMat);
    innerRing.position.set(0, 0.88, 0);
    sculpture.add(innerRing);

    // 3. FinTrack Smart Vault Card + Floating Emerald Core Prism
    const cardGroup = new THREE.Group();
    cardGroup.position.set(0, 0.92, 0.45);
    sculpture.add(cardGroup);

    const cardShape = new THREE.Shape();
    const cw = 0.86;
    const ch = 0.54;
    const cr = 0.09;
    cardShape.moveTo(-cw + cr, -ch);
    cardShape.lineTo(cw - cr, -ch);
    cardShape.quadraticCurveTo(cw, -ch, cw, -ch + cr);
    cardShape.lineTo(cw, ch - cr);
    cardShape.quadraticCurveTo(cw, ch, cw - cr, ch);
    cardShape.lineTo(-cw + cr, ch);
    cardShape.quadraticCurveTo(-cw, ch, -cw, ch - cr);
    cardShape.lineTo(-cw, -ch + cr);
    cardShape.quadraticCurveTo(-cw, -ch, -cw + cr, -ch);

    const cardGeo = new THREE.ExtrudeGeometry(cardShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    });
    cardGeo.center();
    const cardMesh = new THREE.Mesh(cardGeo, brushedObsidianMat);
    cardMesh.castShadow = true;
    cardGroup.add(cardMesh);

    const chipGeo = new THREE.BoxGeometry(0.22, 0.16, 0.06);
    const chipMesh = new THREE.Mesh(chipGeo, brassChipMat);
    chipMesh.position.set(-0.44, 0.08, 0.015);
    cardGroup.add(chipMesh);

    const cardStripeGeo = new THREE.BoxGeometry(0.62, 0.055, 0.055);
    const cardStripeMesh = new THREE.Mesh(cardStripeGeo, emeraldCrystalMat);
    cardStripeMesh.position.set(0.24, -0.24, 0.015);
    cardGroup.add(cardStripeMesh);

    const prismGeo = new THREE.OctahedronGeometry(0.28, 0);
    const prismMesh = new THREE.Mesh(prismGeo, emeraldCrystalMat);
    prismMesh.position.set(0, 1.55, -0.15);
    prismMesh.castShadow = true;
    sculpture.add(prismMesh);

    // 4. Seven Dynamic Morphing Cash-Flow Pillars (with raycast hover)
    const pillarCount = 7;
    const pillarMeshes: THREE.Mesh[] = [];
    const pillarMats: THREE.MeshPhysicalMaterial[] = [];
    const pillarShape = new THREE.Shape();
    const bw = 0.135;
    const bd = 0.135;
    pillarShape.moveTo(-bw, -bd);
    pillarShape.lineTo(bw, -bd);
    pillarShape.lineTo(bw, bd);
    pillarShape.lineTo(-bw, bd);
    pillarShape.closePath();

    const pillarGeo = new THREE.ExtrudeGeometry(pillarShape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.02,
      bevelThickness: 0.02,
    });
    pillarGeo.rotateX(-Math.PI / 2);

    for (let idx = 0; idx < pillarCount; idx++) {
      const baseMat =
        idx === 6
          ? emeraldCrystalMat
          : idx === 4 || idx === 5
            ? indigoCoreMat
            : idx % 2 === 0
              ? brushedObsidianMat
              : brushedTitaniumMat;
      const clonedMat = baseMat.clone();
      pillarMats.push(clonedMat);

      const mesh = new THREE.Mesh(pillarGeo, clonedMat);
      const xPos = (idx - 3) * 0.56;
      mesh.position.set(xPos, -0.64, -0.42);
      mesh.scale.set(1, STAGE_CONFIGS[0].barMultipliers[idx], 1);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.pillarIndex = idx;
      pillarMeshes.push(mesh);
      sculpture.add(mesh);
    }

    // 5. Instanced Orbiting Geometric Tokens (low poly count, zero GC)
    const tokenCount = 14;
    const tokenGeo = new THREE.OctahedronGeometry(0.065, 0);
    const tokenMat = new THREE.MeshPhysicalMaterial({
      color: 0x4f46e5,
      metalness: 0.72,
      roughness: 0.2,
    });
    const tokenInstances = new THREE.InstancedMesh(tokenGeo, tokenMat, tokenCount);
    const tokenAngles = Array.from({ length: tokenCount }, (_, i) => (i / tokenCount) * Math.PI * 2);
    const tokenRadii = Array.from({ length: tokenCount }, (_, i) => 2.15 + (i % 3) * 0.34);
    const tokenHeights = Array.from({ length: tokenCount }, (_, i) => 0.2 + ((i * 0.37) % 1.4));

    for (let i = 0; i < tokenCount; i++) {
      _dummy.position.set(
        Math.cos(tokenAngles[i]) * tokenRadii[i],
        tokenHeights[i],
        Math.sin(tokenAngles[i]) * tokenRadii[i],
      );
      _dummy.updateMatrix();
      tokenInstances.setMatrixAt(i, _dummy.matrix);
    }
    tokenInstances.instanceMatrix.needsUpdate = true;
    tokenInstances.computeBoundingSphere();
    sculpture.add(tokenInstances);

    // 6. Soft Ground Contact Shadow
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.22)');
      grad.addColorStop(0.55, 'rgba(79, 70, 229, 0.06)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 4.8);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.88;
    scene.add(shadowPlane);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let hoveredPillar = -1;
    let lastRaycastTime = 0;
    const interactiveList = [...pillarMeshes, cardMesh];

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      _targetRot.set(nx * 0.26, ny * 0.14);
      _pointerNdc.set(nx, -ny);

      const now = performance.now();
      if (!prefersReducedMotion && now - lastRaycastTime > 48) {
        lastRaycastTime = now;
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObjects(interactiveList, false);
        if (hits.length > 0 && typeof hits[0].object.userData.pillarIndex === 'number') {
          hoveredPillar = hits[0].object.userData.pillarIndex;
          container.style.cursor = 'pointer';
        } else if (hits.length > 0 && hits[0].object === cardMesh) {
          hoveredPillar = -2;
          container.style.cursor = 'pointer';
        } else {
          hoveredPillar = -1;
          container.style.cursor = 'default';
        }
      }
    };

    const onPointerLeave = () => {
      hoveredPillar = -1;
      container.style.cursor = 'default';
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 580;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 70);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const scrollOffset = scrollRef.current;
      const stageCfg = STAGE_CONFIGS[stageRef.current] || STAGE_CONFIGS[0];

      if (!prefersReducedMotion) {
        // Smooth camera interpolation toward stage target
        _tmpCamPos.set(
          stageCfg.camPos[0] + _targetRot.x * 0.65,
          stageCfg.camPos[1] - _targetRot.y * 0.4,
          stageCfg.camPos[2],
        );
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _tmpCamPos.x, 3.6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _tmpCamPos.y, 3.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _tmpCamPos.z, 3.6, delta);

        _tmpLookAt.set(stageCfg.lookAt[0], stageCfg.lookAt[1], stageCfg.lookAt[2]);
        _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _tmpLookAt.x, 4.0, delta);
        _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _tmpLookAt.y, 4.0, delta);
        _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _tmpLookAt.z, 4.0, delta);
        camera.lookAt(_currentLookAt);

        // Master sculpture responsive drift
        sculpture.rotation.y = THREE.MathUtils.damp(
          sculpture.rotation.y,
          _targetRot.x * 0.9 + Math.sin(elapsed * 0.38) * 0.14 + scrollOffset * 1.15,
          3.4,
          delta,
        );
        sculpture.rotation.x = THREE.MathUtils.damp(
          sculpture.rotation.x,
          _targetRot.y * 0.65 + scrollOffset * 0.14,
          3.4,
          delta,
        );

        // Orbiting rings with stage spread
        outerRing.rotation.z = elapsed * 0.16;
        outerRing.rotation.x = THREE.MathUtils.damp(
          outerRing.rotation.x,
          0.22 + stageCfg.ringSpread * 0.45,
          3.5,
          delta,
        );
        midRing.rotation.x = Math.PI * 0.18 + elapsed * 0.22;
        midRing.rotation.y = THREE.MathUtils.damp(
          midRing.rotation.y,
          stageCfg.ringSpread * 0.8 + elapsed * 0.12,
          3.5,
          delta,
        );
        innerRing.rotation.y = -elapsed * 0.3;
        innerRing.rotation.z = Math.sin(elapsed * 0.5) * 0.18;

        // Floating FinTrack smart card
        const cardHoverBoost = hoveredPillar === -2 ? 1.08 : 1.0;
        cardGroup.position.y = THREE.MathUtils.damp(
          cardGroup.position.y,
          stageCfg.cardLift + Math.sin(elapsed * 1.1) * 0.06,
          4.0,
          delta,
        );
        cardGroup.rotation.y = THREE.MathUtils.damp(
          cardGroup.rotation.y,
          stageCfg.cardTilt + _targetRot.x * 0.4,
          4.0,
          delta,
        );
        cardGroup.rotation.x = THREE.MathUtils.damp(
          cardGroup.rotation.x,
          -0.08 + Math.cos(elapsed * 0.9) * 0.04,
          4.0,
          delta,
        );
        cardGroup.scale.setScalar(THREE.MathUtils.damp(cardGroup.scale.x, cardHoverBoost, 6.0, delta));

        // Floating emerald core prism
        prismMesh.rotation.y = elapsed * 0.75;
        prismMesh.rotation.x = Math.sin(elapsed * 0.6) * 0.25;
        prismMesh.position.y = 1.62 + Math.sin(elapsed * 1.4) * 0.07;

        // Smoothly morph 7 cash-flow pillars toward active stage profile
        for (let i = 0; i < pillarCount; i++) {
          const targetH = stageCfg.barMultipliers[i] * (hoveredPillar === i ? 1.14 : 1.0);
          const curY = pillarMeshes[i].scale.y;
          pillarMeshes[i].scale.y = THREE.MathUtils.damp(curY, targetH, 5.2, delta);
          const emissiveTarget = hoveredPillar === i ? 0.35 : 0.0;
          pillarMats[i].emissive.setHex(0x10b981);
          pillarMats[i].emissiveIntensity = THREE.MathUtils.damp(
            pillarMats[i].emissiveIntensity,
            emissiveTarget,
            6.0,
            delta,
          );
        }

        // Orbit instanced octahedrons smoothly
        for (let i = 0; i < tokenCount; i++) {
          const a = tokenAngles[i] + elapsed * (0.14 + (i % 3) * 0.04);
          const r = tokenRadii[i] + Math.sin(elapsed * 0.8 + i) * 0.08;
          const y = tokenHeights[i] + Math.sin(elapsed * 1.2 + i * 0.7) * 0.12;
          _dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          _dummy.rotation.set(elapsed * 0.8 + i, elapsed * 0.6 + i, 0);
          _dummy.updateMatrix();
          tokenInstances.setMatrixAt(i, _dummy.matrix);
        }
        tokenInstances.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);

      plinthGeo.dispose();
      plinthTrimGeo.dispose();
      outerRingGeo.dispose();
      midRingGeo.dispose();
      innerRingGeo.dispose();
      cardGeo.dispose();
      chipGeo.dispose();
      cardStripeGeo.dispose();
      prismGeo.dispose();
      pillarGeo.dispose();
      tokenGeo.dispose();
      shadowPlaneGeo.dispose();
      shadowTex.dispose();
      shadowPlaneMat.dispose();
      brushedObsidianMat.dispose();
      brushedTitaniumMat.dispose();
      indigoCoreMat.dispose();
      emeraldCrystalMat.dispose();
      brassChipMat.dispose();
      tokenMat.dispose();
      pillarMats.forEach((m) => m.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackMode) {
    return (
      <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full flex items-center justify-center bg-[#F8FAFC] border border-slate-200 rounded-2xl p-8">
        <svg viewBox="0 0 380 300" className="w-full max-w-md" aria-hidden="true">
          <circle cx="190" cy="145" r="102" fill="none" stroke="#CBD5E1" strokeWidth="6" />
          <circle
            cx="190"
            cy="145"
            r="74"
            fill="none"
            stroke="#10B981"
            strokeWidth="5"
            strokeDasharray="340 120"
          />
          <rect x="82" y="165" width="22" height="58" rx="4" fill="#0F172A" />
          <rect x="114" y="148" width="22" height="75" rx="4" fill="#334155" />
          <rect x="146" y="128" width="22" height="95" rx="4" fill="#0F172A" />
          <rect x="178" y="106" width="22" height="117" rx="4" fill="#4F46E5" />
          <rect x="210" y="84" width="22" height="139" rx="4" fill="#4F46E5" />
          <rect x="242" y="64" width="22" height="159" rx="4" fill="#10B981" />
          <rect x="274" y="44" width="22" height="179" rx="4" fill="#10B981" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-[380px] sm:h-[460px] lg:h-[520px] w-full rounded-2xl overflow-hidden bg-[#F8FAFC] select-none"
      aria-label="FinTrack interactive 3D financial architecture sculpture"
    />
  );
};
