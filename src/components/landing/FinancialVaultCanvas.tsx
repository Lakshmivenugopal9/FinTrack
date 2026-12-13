import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

interface FinancialVaultCanvasProps {
  scrollProgress?: number;
  activeStage?: number;
}

interface CameraPreset {
  camPos: [number, number, number];
  lookAt: [number, number, number];
  cardRot: [number, number, number];
  ringSpread: number;
}

const PRESETS: CameraPreset[] = [
  // 0: Studio Hero Balance
  {
    camPos: [0.35, 1.1, 6.25],
    lookAt: [0, 0.12, 0],
    cardRot: [-0.08, -0.26, 0.04],
    ringSpread: 0.0,
  },
  // 1: FinTrack Obsidian Card Detail
  {
    camPos: [-0.85, 0.72, 5.15],
    lookAt: [0, 0.15, 0.15],
    cardRot: [-0.04, 0.22, -0.03],
    ringSpread: 0.24,
  },
  // 2: Orbital Geometry & Compounding Horizon
  {
    camPos: [1.35, 1.85, 5.95],
    lookAt: [0, 0.12, 0],
    cardRot: [-0.14, -0.45, 0.06],
    ringSpread: -0.22,
  },
];

// Reusable module-level math objects (zero per-frame allocations)
const _targetPointer = new THREE.Vector2(0, 0);
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 0.12, 0);

function createCardFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep obsidian brushed metallic base
    const grad = ctx.createLinearGradient(0, 0, 1024, 640);
    grad.addColorStop(0, '#090F1E');
    grad.addColorStop(0.55, '#111B33');
    grad.addColorStop(1, '#070B14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 640);

    // Subtle emerald + indigo atmospheric sheen in top-right
    const glow = ctx.createRadialGradient(860, 110, 10, 860, 110, 420);
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.20)');
    glow.addColorStop(0.5, 'rgba(79, 70, 229, 0.10)');
    glow.addColorStop(1, 'rgba(9, 15, 30, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1024, 640);

    // Fine architectural hairline grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1.2;
    for (let y = 80; y < 640; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    for (let x = 96; x < 1024; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 640);
      ctx.stroke();
    }

    // Crisp FinTrack emblem & wordmark top-left
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Fin', 72, 108);
    const finW = ctx.measureText('Fin').width;
    ctx.fillStyle = '#10B981';
    ctx.fillText('Track', 72 + finW, 108);

    // Minimal geometric mark top-right
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(904, 96, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#10B981';
    ctx.beginPath();
    ctx.arc(922, 96, 26, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.stroke();

    // Bottom subtle ledger label
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillText('PERSONAL LEDGER · MULTI-CURRENCY', 72, 548);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export const FinancialVaultCanvas: React.FC<FinancialVaultCanvasProps> = ({
  scrollProgress = 0,
  activeStage = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef(scrollProgress);
  const stageRef = useRef(activeStage);
  scrollRef.current = scrollProgress;
  stageRef.current = Math.max(0, Math.min(PRESETS.length - 1, activeStage));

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
    scene.background = new THREE.Color(0xfafafa);
    scene.fog = new THREE.Fog(0xfafafa, 9.5, 20);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50);
    camera.position.set(0.35, 1.1, 6.25);
    camera.lookAt(_currentLook);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    keyLight.position.set(4.5, 6.5, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -3.8;
      keyLight.shadow.camera.right = 3.8;
      keyLight.shadow.camera.top = 3.8;
      keyLight.shadow.camera.bottom = -3.8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimEmerald = new THREE.DirectionalLight(0xa7f3d0, 1.15);
    rimEmerald.position.set(-4.8, 2.6, -3.8);
    scene.add(rimEmerald);

    let softboxLight: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      softboxLight = new THREE.RectAreaLight(0xffffff, 2.2, 5.5, 2.4);
      softboxLight.position.set(-2.5, 3.6, 3.8);
      softboxLight.lookAt(0, 0.2, 0);
      scene.add(softboxLight);
    }

    const sculpture = new THREE.Group();
    scene.add(sculpture);

    // Materials with sharp PBR contrast
    const brushedTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      metalness: 0.94,
      roughness: 0.16,
      anisotropy: 0.82,
    });

    const obsidianChassisMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1120,
      metalness: 0.72,
      roughness: 0.26,
      clearcoat: 0.5,
      clearcoatRoughness: 0.14,
    });

    const emeraldGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      metalness: 0.08,
      roughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.65 : 0.96,
      ior: 1.54,
      thickness: 0.75,
      clearcoat: 1.0,
    });

    const brushedGoldChipMat = new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      metalness: 0.94,
      roughness: 0.2,
      anisotropy: 0.7,
    });

    const cardFaceTex = createCardFaceTexture(renderer.capabilities.getMaxAnisotropy());
    const cardFaceMat = new THREE.MeshPhysicalMaterial({
      map: cardFaceTex,
      metalness: 0.35,
      roughness: 0.28,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    });

    // 1. Hero Centerpiece: Sleek FinTrack Smart Vault Card (composite multi-part)
    const cardGroup = new THREE.Group();
    cardGroup.position.set(0, 0.24, 0.12);
    sculpture.add(cardGroup);

    const cardW = 1.38;
    const cardH = 0.86;
    const cardR = 0.11;
    const cardShape = new THREE.Shape();
    cardShape.moveTo(-cardW + cardR, -cardH);
    cardShape.lineTo(cardW - cardR, -cardH);
    cardShape.quadraticCurveTo(cardW, -cardH, cardW, -cardH + cardR);
    cardShape.lineTo(cardW, cardH - cardR);
    cardShape.quadraticCurveTo(cardW, cardH, cardW - cardR, cardH);
    cardShape.lineTo(-cardW + cardR, cardH);
    cardShape.quadraticCurveTo(-cardW, cardH, -cardW, cardH - cardR);
    cardShape.lineTo(-cardW, -cardH + cardR);
    cardShape.quadraticCurveTo(-cardW, -cardH, -cardW + cardR, -cardH);

    const cardBodyGeo = new THREE.ExtrudeGeometry(cardShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSegments: 4,
      bevelSize: 0.018,
      bevelThickness: 0.018,
    });
    cardBodyGeo.center();
    const cardBodyMesh = new THREE.Mesh(cardBodyGeo, obsidianChassisMat);
    cardBodyMesh.castShadow = true;
    cardBodyMesh.receiveShadow = true;
    cardGroup.add(cardBodyMesh);

    // Front textured face plane (offset cleanly above bevel to avoid z-fighting)
    const facePlaneGeo = new THREE.PlaneGeometry(cardW * 1.94, cardH * 1.92);
    const facePlane = new THREE.Mesh(facePlaneGeo, cardFaceMat);
    facePlane.position.z = 0.05;
    cardGroup.add(facePlane);

    // Brushed gold EMV chip
    const chipGeo = new THREE.BoxGeometry(0.32, 0.23, 0.025);
    const chipMesh = new THREE.Mesh(chipGeo, brushedGoldChipMat);
    chipMesh.position.set(-0.88, 0.06, 0.054);
    cardGroup.add(chipMesh);

    // Emerald glass accent inlay bar
    const crystalBarGeo = new THREE.BoxGeometry(0.56, 0.055, 0.032);
    const crystalBar = new THREE.Mesh(crystalBarGeo, emeraldGlassMat);
    crystalBar.position.set(0.78, -0.48, 0.054);
    cardGroup.add(crystalBar);

    // 2. Two Clean Non-Intersecting Architectural Orbital Rings
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0, 0.24, -0.18);
    sculpture.add(orbitGroup);

    const outerTitaniumRingGeo = new THREE.TorusGeometry(2.12, 0.022, 24, 128);
    const outerTitaniumRing = new THREE.Mesh(outerTitaniumRingGeo, brushedTitaniumMat);
    outerTitaniumRing.rotation.set(Math.PI * 0.36, -0.18, 0);
    outerTitaniumRing.castShadow = true;
    orbitGroup.add(outerTitaniumRing);

    const innerEmeraldRingGeo = new THREE.TorusGeometry(1.72, 0.026, 24, 112);
    const innerEmeraldRing = new THREE.Mesh(innerEmeraldRingGeo, emeraldGlassMat);
    innerEmeraldRing.rotation.set(-Math.PI * 0.24, 0.32, 0);
    orbitGroup.add(innerEmeraldRing);

    // 3. Serene Architectural Dais & Soft Contact Shadow
    const daisGeo = new THREE.CylinderGeometry(1.65, 1.75, 0.05, 72);
    const daisMesh = new THREE.Mesh(daisGeo, obsidianChassisMat);
    daisMesh.position.y = -1.28;
    daisMesh.receiveShadow = true;
    sculpture.add(daisMesh);

    const daisTrimGeo = new THREE.TorusGeometry(1.66, 0.012, 12, 96);
    const daisTrim = new THREE.Mesh(daisTrimGeo, brushedTitaniumMat);
    daisTrim.rotation.x = Math.PI / 2;
    daisTrim.position.y = -1.25;
    sculpture.add(daisTrim);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
      grad.addColorStop(0.6, 'rgba(16, 185, 129, 0.06)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowPlaneGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.32;
    scene.add(shadowPlane);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      _targetPointer.set(THREE.MathUtils.clamp(nx, -1, 1), THREE.MathUtils.clamp(ny, -1, 1));
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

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
      const preset = PRESETS[stageRef.current] || PRESETS[0];

      if (!prefersReducedMotion) {
        _camTarget.set(
          preset.camPos[0] + _targetPointer.x * 0.45,
          preset.camPos[1] - _targetPointer.y * 0.25,
          preset.camPos[2],
        );
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 3.6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 3.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 3.6, delta);

        _lookTarget.set(preset.lookAt[0], preset.lookAt[1], preset.lookAt[2]);
        _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _lookTarget.x, 4.0, delta);
        _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _lookTarget.y, 4.0, delta);
        _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _lookTarget.z, 4.0, delta);
        camera.lookAt(_currentLook);

        // Serene sculptural card motion
        cardGroup.position.y = 0.24 + Math.sin(elapsed * 1.1) * 0.055;
        cardGroup.rotation.x = THREE.MathUtils.damp(
          cardGroup.rotation.x,
          preset.cardRot[0] + _targetPointer.y * 0.12,
          3.8,
          delta,
        );
        cardGroup.rotation.y = THREE.MathUtils.damp(
          cardGroup.rotation.y,
          preset.cardRot[1] + _targetPointer.x * 0.2 + Math.sin(elapsed * 0.45) * 0.08 + scrollOffset * 0.7,
          3.8,
          delta,
        );
        cardGroup.rotation.z = THREE.MathUtils.damp(
          cardGroup.rotation.z,
          preset.cardRot[2],
          3.8,
          delta,
        );

        // Slow, balanced architectural ring rotation
        outerTitaniumRing.rotation.z = elapsed * 0.11;
        outerTitaniumRing.rotation.x = THREE.MathUtils.damp(
          outerTitaniumRing.rotation.x,
          Math.PI * 0.36 + preset.ringSpread * 0.5,
          3.2,
          delta,
        );
        innerEmeraldRing.rotation.z = -elapsed * 0.16;
        innerEmeraldRing.rotation.y = THREE.MathUtils.damp(
          innerEmeraldRing.rotation.y,
          0.32 - preset.ringSpread * 0.55,
          3.2,
          delta,
        );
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
      window.removeEventListener('resize', onResize);

      cardBodyGeo.dispose();
      facePlaneGeo.dispose();
      chipGeo.dispose();
      crystalBarGeo.dispose();
      outerTitaniumRingGeo.dispose();
      innerEmeraldRingGeo.dispose();
      daisGeo.dispose();
      daisTrimGeo.dispose();
      shadowPlaneGeo.dispose();

      cardFaceTex.dispose();
      shadowTex.dispose();
      shadowPlaneMat.dispose();
      brushedTitaniumMat.dispose();
      obsidianChassisMat.dispose();
      emeraldGlassMat.dispose();
      brushedGoldChipMat.dispose();
      cardFaceMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackMode) {
    return (
      <div className="relative h-[400px] sm:h-[460px] lg:h-[520px] w-full flex items-center justify-center bg-[#FAFAFA] p-8">
        <svg viewBox="0 0 380 260" className="w-full max-w-md drop-shadow-xl" aria-hidden="true">
          <circle cx="190" cy="130" r="108" fill="none" stroke="#CBD5E1" strokeWidth="2.5" />
          <circle
            cx="190"
            cy="130"
            r="84"
            fill="none"
            stroke="#10B981"
            strokeWidth="2.5"
            strokeDasharray="360 120"
          />
          <rect x="85" y="70" width="210" height="122" rx="14" fill="#0B1120" />
          <rect x="108" y="114" width="32" height="22" rx="4" fill="#D97706" />
          <text
            x="108"
            y="98"
            fill="#FFFFFF"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="16"
            fontWeight="700"
          >
            FinTrack
          </text>
          <rect x="228" y="160" width="46" height="6" rx="3" fill="#10B981" />
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-[400px] sm:h-[460px] lg:h-[520px] w-full bg-[#FAFAFA] select-none"
      aria-label="FinTrack interactive 3D obsidian smart card sculpture"
    />
  );
};
