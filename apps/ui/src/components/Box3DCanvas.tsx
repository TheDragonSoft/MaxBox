import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { BoxGeometryProfile } from "../bindings";
import { useMegaBoxStore } from "../store/useMegaBoxStore";

const BOX_DIMENSIONS: Record<BoxGeometryProfile, [number, number, number]> = {
  dvd_case: [1.35, 1.9, 0.16],
  jewel_case: [1.42, 1.25, 0.12],
  cartridge_box: [1.78, 1.28, 0.28],
  switch_case: [1.05, 1.7, 0.12],
  tall_pc_box: [1.45, 1.95, 0.32],
};

function makeProceduralFaceTexture(
  title: string,
  subtitle: string,
  accent: string,
  vertical = false,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = vertical ? 128 : 512;
  canvas.height = vertical ? 512 : 640;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "#101829");
    grad.addColorStop(1, "#1e293b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accent;
    ctx.lineWidth = vertical ? 6 : 12;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = "#f8fafc";
    ctx.textAlign = "center";
    if (vertical) {
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.font = "bold 26px system-ui, sans-serif";
      ctx.fillText(title.slice(0, 26), 0, 8);
      ctx.restore();
    } else {
      ctx.font = "bold 36px system-ui, sans-serif";
      const words = title.split(" ");
      let line = "";
      let y = 240;
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (test.length > 18 && line) {
          ctx.fillText(line, canvas.width / 2, y);
          line = word;
          y += 46;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, canvas.width / 2, y);
      ctx.fillStyle = accent;
      ctx.font = "600 22px system-ui, sans-serif";
      ctx.fillText(subtitle.toUpperCase(), canvas.width / 2, canvas.height - 70);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Box3DCanvas({
  title,
  platformName,
  boxProfile,
  frontUrl,
  backUrl,
  spineUrl,
  paused,
  className = "w-full h-72",
}: {
  title: string;
  platformName: string;
  boxProfile: BoxGeometryProfile;
  frontUrl?: string | null;
  backUrl?: string | null;
  spineUrl?: string | null;
  paused: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rotationRef = useRef({ x: 0.08, y: -0.35, dragging: false, lastX: 0, lastY: 0 });
  const [webglFallback, setWebglFallback] = useState(false);
  const rightStick = useMegaBoxStore((s) => s.rightStickDelta);

  useEffect(() => {
    if (rightStick.seq > 0) {
      rotationRef.current.y += rightStick.dx * 0.08;
      rotationRef.current.x = Math.max(
        -0.8,
        Math.min(0.8, rotationRef.current.x + rightStick.dy * 0.05),
      );
    }
  }, [rightStick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    } catch {
      setWebglFallback(true);
      return;
    }

    setWebglFallback(false);
    const width = el.clientWidth || 320;
    const height = el.clientHeight || 280;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.1, 3.6);

    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.25);
    keyLight.position.set(3, 4, 5);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.7);
    rimLight.position.set(-4, -2, 3);
    scene.add(ambient, keyLight, rimLight);

    const accent =
      getComputedStyle(document.documentElement).getPropertyValue("--mb-accent").trim() || "#38bdf8";

    const loader = new THREE.TextureLoader();
    const ownedTextures: THREE.Texture[] = [];
    const loadOrFallback = (url: string | null | undefined, fallback: () => THREE.Texture) => {
      if (url) {
        const tex = loader.load(url);
        tex.colorSpace = THREE.SRGBColorSpace;
        ownedTextures.push(tex);
        return tex;
      }
      const fb = fallback();
      ownedTextures.push(fb);
      return fb;
    };

    const frontTex = loadOrFallback(frontUrl, () =>
      makeProceduralFaceTexture(title, platformName, accent, false),
    );
    const backTex = loadOrFallback(backUrl, () =>
      makeProceduralFaceTexture(platformName, title, accent, false),
    );
    const spineTex = loadOrFallback(spineUrl, () =>
      makeProceduralFaceTexture(title, platformName, accent, true),
    );

    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.2 });
    const materials = [
      edgeMat, // right
      new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.35 }), // left spine
      edgeMat, // top
      edgeMat, // bottom
      new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.3, metalness: 0.08 }), // front
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.35 }), // back
    ];

    const [bw, bh, bd] = BOX_DIMENSIONS[boxProfile] ?? BOX_DIMENSIONS.dvd_case;
    const geometry = new THREE.BoxGeometry(bw, bh, bd);
    const mesh = new THREE.Mesh(geometry, materials);
    scene.add(mesh);

    let rafId = 0;
    let t = 0;

    const renderFrame = () => {
      if (paused) {
        renderer.render(scene, camera);
        return;
      }
      t += 0.014;
      if (!rotationRef.current.dragging) {
        mesh.rotation.y = rotationRef.current.y + Math.sin(t) * 0.22;
        mesh.rotation.x = rotationRef.current.x + Math.cos(t * 0.7) * 0.04;
        mesh.position.y = Math.sin(t * 1.2) * 0.04;
      } else {
        mesh.rotation.y = rotationRef.current.y;
        mesh.rotation.x = rotationRef.current.x;
      }
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      ownedTextures.forEach((tex) => tex.dispose());
      renderer.dispose();
      el.innerHTML = "";
    };
  }, [title, platformName, boxProfile, frontUrl, backUrl, spineUrl, paused]);

  if (webglFallback) {
    return (
      <div
        data-testid="box-3d-fallback"
        className={`${className} mb-panel flex flex-col items-center justify-center p-4 text-center`}
      >
        <div className="text-xs uppercase tracking-widest text-[var(--mb-accent)] mb-2">
          3D Box ({boxProfile.replace(/_/g, " ")})
        </div>
        <div className="font-bold text-lg">{title}</div>
        <div className="text-xs text-[var(--mb-text-muted)] mt-1">{platformName}</div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="box-3d-canvas"
      title="Drag or use Right Stick to spin 3D Box Art"
      className={`${className} cursor-grab active:cursor-grabbing relative`}
      onPointerDown={(e) => {
        rotationRef.current.dragging = true;
        rotationRef.current.lastX = e.clientX;
        rotationRef.current.lastY = e.clientY;
      }}
      onPointerMove={(e) => {
        if (!rotationRef.current.dragging) return;
        const dx = e.clientX - rotationRef.current.lastX;
        const dy = e.clientY - rotationRef.current.lastY;
        rotationRef.current.lastX = e.clientX;
        rotationRef.current.lastY = e.clientY;
        rotationRef.current.y += dx * 0.012;
        rotationRef.current.x = Math.max(-0.85, Math.min(0.85, rotationRef.current.x + dy * 0.01));
      }}
      onPointerUp={() => {
        rotationRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        rotationRef.current.dragging = false;
      }}
    />
  );
}
