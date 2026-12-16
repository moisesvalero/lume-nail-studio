import { catalog, tones } from './catalog';
import { fingers, shapes, lengths, finishes } from './options';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sculpt } from './nails';
import { paint } from './paint';
import type { Nail } from './options';

export async function studio(
  canvas: HTMLCanvasElement,
  marker: HTMLDivElement,
  pick: (index: number) => void,
) {
  const model = (await new GLTFLoader().loadAsync('/mano.glb')).scene;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-12, 12, 12, -12, 0.1, 150);
  const group = new T.Group();
  model.position.set(-14, 0, 0);
  group.add(model);
  scene.add(group);
  group.rotation.order = 'ZXY';
  group.rotation.set(1.65, 0.08, 0.92);
  const env = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  const lighting = env.fromScene(room, 0.05);
  scene.environment = lighting.texture;
  scene.environmentIntensity = 0.54;
  env.dispose();
  room.dispose();
  const key = new T.DirectionalLight(0xfff0e2, 2.1);
  key.position.set(-5, 7, 9);
  const fill = new T.DirectionalLight(0xffdfde, 0.82);
  fill.position.set(6, -2, 5);
  const rim = new T.DirectionalLight(0xffe6ce, 2);
  rim.position.set(3, 5, -4);
  scene.add(key, fill, rim);
  const meshes: T.Mesh[] = [];
  model.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o);
  });
  const [hand, ...nails] = meshes;
  const skin = hand.material as T.MeshStandardMaterial;
  skin.color.setRGB(1.37, 1.08, 1.04);
  skin.roughness = 0.54;
  skin.normalScale.setScalar(1.35);
  skin.side = T.FrontSide;
  const maps = new Map<number, T.CanvasTexture>();
  function texture(id: number) {
    if (!maps.has(id)) {
      const map = new T.CanvasTexture(paint(id));
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      maps.set(id, map);
    }
    return maps.get(id)!;
  }
  for (const nail of nails) {
    const polish = new T.MeshPhysicalMaterial({
      specularIntensity: 0.36,
      envMapIntensity: 0.65,
      vertexColors: true,
    });
    nail.material = polish;
  }
  camera.position.set(0, 0, 46);
  const orbit = new OrbitControls(camera, canvas);
  orbit.minZoom = 0.72;
  orbit.maxZoom = 4.5;
  orbit.zoomToCursor = true;
  orbit.rotateSpeed = 0.67;
  let selection = -1;
  const point = new T.Vector3();
  function render() {
    renderer.render(scene, camera);
    marker.hidden = selection < 0;
    if (selection < 0) return;
    const nail = nails[selection];
    if (!nail.geometry.boundingSphere) nail.geometry.computeBoundingSphere();
    point.copy(nail.geometry.boundingSphere!.center);
    nail.localToWorld(point).project(camera);
    marker.style.left = (point.x + 1) * 50 + '%';
    marker.style.top = (1 - point.y) * 50 + '%';
    const diameter =
      (nail.geometry.boundingSphere!.radius * camera.zoom * canvas.clientHeight * 2) /
        (camera.top - camera.bottom) +
      12;
    marker.style.width = diameter + 'px';
  }
  orbit.addEventListener('change', render);
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const scale = Math.max(21.3 / w, 24 / h) / 2;
    camera.left = -w * scale;
    camera.right = w * scale;
    camera.top = h * scale;
    camera.bottom = -h * scale;
    camera.updateProjectionMatrix();
    render();
  });
  observer.observe(canvas);
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  let start: PointerEvent | undefined;
  function down(e: PointerEvent) {
    start = e.isPrimary ? e : undefined;
  }
  function up(e: PointerEvent) {
    if (
      !start ||
      start.pointerId !== e.pointerId ||
      Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) > 6
    )
      return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    pick(hit ? nails.indexOf(hit.object as T.Mesh) : -1);
  }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  function zoom(factor: number) {
    if (factor > 1 && selection >= 0) {
      const nail = nails[selection];
      const focus = nail.localToWorld(nail.geometry.boundingSphere!.center.clone());
      camera.position.add(focus).sub(orbit.target);
      orbit.target.copy(focus);
      orbit.update();
    }
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, orbit.minZoom, orbit.maxZoom);
    if (factor < 1 && camera.zoom <= 1) {
      camera.position.sub(orbit.target);
      orbit.target.set(0, 0, 0);
      orbit.update();
    }
    camera.updateProjectionMatrix();
    render();
  }
  return {
    zoom,
    reset() {
      orbit.reset();
      camera.position.set(0, 0, 46);
      orbit.target.set(0, 0, 0);
      orbit.update();
      render();
    },
    rotate(x: number, y: number) {
      const p = camera.position.sub(orbit.target);
      p.applyAxisAngle(new T.Vector3(0, 1, 0), x);
      p.applyAxisAngle(new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), y);
      p.add(orbit.target);
      orbit.update();
    },
    update(values: Nail[], selected: number, tone: number) {
      const [, , r, g, b] = tones[tone];
      skin.color.setRGB(r, g, b);
      if (maps.size > 16)
        for (const [id, map] of maps)
          if (!values.some((v) => v.design === id)) {
            map.dispose();
            maps.delete(id);
          }
      selection = selected;
      nails.forEach((nail, i) => {
        const { design, shape, length, finish } = values[i],
          material = nail.material as T.MeshPhysicalMaterial;
        const form = shape * 3 + length;
        if (nail.userData.form !== form) {
          nail.geometry.dispose();
          nail.geometry = sculpt(i, shape, length);
          nail.userData.form = form;
        }
        material.map = texture(design);
        material.roughness = finish ? 0.84 : design === 4 ? 0.34 : 0.26;
        material.metalness =
          [4, 5, 6, 9].includes(design) || [7, 8, 9].includes(catalog[design].motif) ? 0.32 : 0.02;
        material.clearcoat = finish ? 0 : 0.33;
        material.clearcoatRoughness = 0.17;

        material.needsUpdate = true;
      });
      render();
    },
    save(values: Nail[]) {
      render();
      const out = document.createElement('canvas');
      out.width = canvas.width;
      const line = Math.round(canvas.width / 29);
      out.height = canvas.height + line * 7;
      const ctx = out.getContext('2d')!,
        g = ctx.createLinearGradient(0, 0, out.width, out.height);
      g.addColorStop(0, '#ffefe3');
      g.addColorStop(1, '#d7b3b0');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.shadowBlur = out.height * 0.04;
      ctx.shadowOffsetY = out.height * 0.035;
      ctx.shadowColor = '#57251e55';
      ctx.drawImage(canvas, 0, 0);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#552f39';
      ctx.fillStyle = '#fffbf8';
      ctx.fillRect(0, canvas.height, out.width, line * 7);
      ctx.fillStyle = '#552f39';
      ctx.font = out.width / 46 + 'px sans-serif';
      values.forEach((v, i) => {
        const d = catalog[v.design];
        ctx.fillText(
          fingers[i] +
            '   ·   ' +
            d.name +
            ' ' +
            (v.design < 12 ? '' : d.detail) +
            '   ·   ' +
            shapes[v.shape] +
            '   ·   ' +
            lengths[v.length] +
            '   ·   ' +
            finishes[v.finish],
          out.width * 0.035,
          canvas.height + line * (i + 1.1),
          out.width * 0.93,
        );
      });
      ctx.font = out.width / 58 + 'px sans-serif';
      ctx.fillText(
        'Lumé  ·  Female Hand — Lola Stray (Sketchfab), adaptada · CC BY 4.0',
        out.width * 0.03,
        canvas.height + line * 6.4,
      );
      const link = document.createElement('a');
      link.download = 'Lume.png';
      link.href = out.toDataURL();
      link.click();
    },
    destroy() {
      observer.disconnect();
      orbit.dispose();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointerup', up);
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
      for (const map of maps.values()) map.dispose();
      skin.map?.dispose();
      skin.normalMap?.dispose();
      skin.aoMap?.dispose();
      lighting.dispose();
      renderer.dispose();
    },
  };
}
