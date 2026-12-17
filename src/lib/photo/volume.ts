import type { Outline } from './contour';
import * as T from 'three';
import { shell } from './shell';
import { surface, type Volume } from './render';
import { sample } from './light';

const vertexShader = `
attribute vec2 profile;
attribute float clearance;
varying vec2 coord, local;
varying float across;
varying vec3 N;
varying float gap;
void main(){
  coord=uv;
  across=position.x;
  gap=clearance;
  local=profile;
  N=normalMatrix*normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

// Linear-light pigment under a dielectric coat. The softboxes are reflected
// in the curved mesh, so their shape follows the normals, not the artwork.
const fragmentShader = `
uniform sampler2D art, bed;
uniform float mean, aspect;
uniform float matte, level, side, roll, sheer, warmth, contrast, tilt;
varying vec2 coord, local;
varying float across;
varying vec3 N;
varying float gap;
float sq(float x){return x*x;}
float panel(vec2 p,vec2 size,float blur){
  vec2 d=abs(p)-size;
  return 1.-smoothstep(-blur,blur,length(max(d,0.))+min(max(d.x,d.y),0.));
}
void main(){
  vec3 n=normalize(N);
  float u=local.x,v=local.y;
  vec3 pigment=texture2D(art,coord).rgb;
  float grain=fract(sin(dot(floor(local*vec2(80.,290.)),vec2(13.13,71.93)))*4375.5)-.5;
  float rim=pow(abs(u),9.);
  float distanceToBase=(1.-v)*aspect;
  float proximal=1.-smoothstep(.30,.73,distanceToBase);
  float root=(1.-smoothstep(.0,.12,gap))*proximal;
  float lip=pow(1.-v,32.);
  vec3 L=normalize(vec3(side,.46,1.));
  float diffuse=.115+.98*max(0.,dot(n,L))+.16*(1.-v);
  float edge=smoothstep(.70,1.,abs(u));
  float contact=smoothstep(.72,1.,v);
  // Softer scattering in milky gels keeps the cuticle from turning grey.
  float scatter=max(sheer,smoothstep(.36,.86,dot(pigment,vec3(.23,.66,.11))));
  float shade=diffuse*(1.-.31*edge-.19*contact-.21*lip);
  vec3 base=pigment*mix(shade,.95,.32*scatter);
  // Light through the free edge and warm bounce from the finger under the bed.
  vec3 bounce=vec3(1.,.51,.36)*(.008+.036*warmth);
  base+=bounce*(edge*.7+contact*.64+lip)+pigment*.13*exp(-sq((v-.23)/.17));
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  vec2 p=R.xy+vec2(.058*sin(6.*v+roll),.30*(.47-v));
  p.x+=p.y*roll+.027*sin(13.*v+3.*roll);
  p.y+=tilt*.62;
  float blur=mix(.05+.065*(1.-contrast),.31,matte);
  float size=.057+contrast*.086;
  float strip=panel(p-vec2(side,.055+roll*.21),vec2(.055+.036*contrast,size),blur);
  float sky=panel(p-vec2(side+.075,.16),vec2(.21,.32),.25);
  float fill=panel(p-vec2(.86,.05),vec2(.046,.27),.11);
  float fresnel=.04+.96*pow(1.-clamp(n.z,0.,1.),5.);
  float lamp=strip*(2.+10.*(1.-smoothstep(.20,.68,v)));
  float bar=panel(p-vec2(side+.16,.12+roll*.21),vec2(.018,.056+contrast*.06),.032);
  float sparkle=exp(-sq((p.x-side-.16)/.046)-sq((p.y-.14-roll*.21)/.041));
  lamp+=bar*4.+sparkle*19.;
  // The grazing reflection of a broad secondary source bends around the side wall.
  float grazing=exp(-sq((R.x-.965)/.061)-sq((v-.52)/.31));
  lamp+=grazing*1.1;
  float reflected=(lamp+sky*.82+fill*.8)*fresnel*mix(1.,.1,matte)*smoothstep(-.10,.33,R.z);
  // GGX highlight from a smaller light, broken up by the curvature at the apex.
  vec3 H=normalize(vec3(0.,0.,1.)+normalize(vec3(side+.17,.20+roll*.14-tilt*.5,.83)));
  float a2=mix(.0015,.22,matte);
  float D=a2/(3.14159*sq(1.+(a2-1.)*sq(clamp(dot(n,H),0.,1.))));
  reflected+=.009*D*(1.-matte);
  // Reflected fill remains visible on a tilted nail even when the key
  // is outside the visible range of normals.
  float secondary=exp(-sq((p.x-.63-.12*roll)/.18)-sq((p.y+.07-roll*.13)/.105));
  reflected+=.024*secondary*(1.-matte)*smoothstep(.2,.8,R.z);
  reflected*=.42+.85*contrast;
  // Satin finishes reflect a large, soft source even on very dark pigments.
  float satin=exp(-sq((p.x-side)/.48)-sq((p.y-.1)/.4));
  reflected=mix(reflected,.005+.075*satin+.018*fill,matte);
  vec3 spec=vec3(1.,1.-.10*warmth,1.-.19*warmth)*reflected;
  // Transfer tone variations from the real nail without copying its polish.
  // Sample the plate in photographic coordinates, not warped catalogue UVs.
  vec2 bedUV=vec2(.5+across/1.28,(1.10-distanceToBase)/1.28);
  vec3 under=texture2D(bed,clamp(bedUV,.01,.99)).rgb;
  float residual=clamp(dot(under,vec3(.25,.50,.25))-mean,-.24,.24);
  float tissue=smoothstep(.0,.26,bedUV.y);
  float wrap=smoothstep(.39,1.,abs(u))*tissue;
  float transmission=clamp((.032*wrap+.028*contact+.065*sheer)*tissue,.0,.35);
  base*=1.+residual*tissue*.66;
  base=mix(base,mix(base*under,under*under*.76,.45+.55*sheer),transmission);
  float exposure=level*level;
  float ambient=.12*(1.-smoothstep(.65,1.,level));
  vec3 color=(base+spec*(1.-.9*contact)+grain*.015)*exposure;
  color=mix(color,vec3(dot(color,vec3(.27,.58,.15))),ambient);
  // A thin translucent meniscus sits inside the nail fold. Keep the
  // photograph visible at the seam and the catalogue opaque past it.
  vec2 direction=vec2(across,.43-distanceToBase);
  vec2 outward=direction/max(.001,length(direction));
  vec3 skin=texture2D(bed,clamp(bedUV+outward*.060,.01,.99)).rgb;
  float crease=clamp(dot(skin-under,vec3(.25,.5,.25))*3.,-.35,.65);
  // Avoid a pale outline where the original bed is much lighter than the gel.
  float coverage=smoothstep(.22,.62,dot(under-sqrt(max(pigment,vec3(0.))),vec3(.25,.5,.25)));
  float inset=.008+.019*crease-.014*coverage;
  float film=smoothstep(inset,inset+.040-.013*coverage,gap);
  float meniscus=exp(-sq((gap-inset-.068)/.024))*proximal;
  color+=vec3(.034,.023,.019)*meniscus*(1.-matte)*level;
  color=mix(color,skin*skin,.09*root);
  // Narrow ambient occlusion under the raised sidewalls, clear at the free edge.
  color*=1.-.15*proximal*exp(-gap*17.);
  color*=1.+grain*(.045+.08*matte);
  float opacity=(1.-(.17*rim+.06*contact)*(1.-.66*coverage)-sheer*(.09+.10*v))*mix(1.,film,proximal);
  gl_FragColor=vec4(max(color,vec3(0.)),opacity);
  #include <colorspace_fragment>
}`;

export function createVolume(lost: () => void) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: false });
  const canvas = renderer.domElement;
  renderer.setSize(224, 512, false);
  canvas.addEventListener('webglcontextlost', lost);
  let failed = false;
  renderer.debug.onShaderError = () => {
    failed = true;
    lost();
  };
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-0.5, 0.5, 0, -2, 0.1, 10);
  camera.position.z = 3;
  const bedSize = 64;
  const patch = surface(bedSize, bedSize).getContext('2d', { willReadFrequently: true })!;
  const bedPixels = new Uint8Array(bedSize * bedSize * 4);
  const bed = new T.DataTexture(bedPixels, bedSize, bedSize);
  bed.magFilter = T.LinearFilter;
  const uniforms = {
    bed: { value: bed },
    mean: { value: 0 },
    aspect: { value: 1 },
    art: { value: new T.Texture() },
    matte: { value: 0 },
    level: { value: 1 },
    side: { value: 0 },
    roll: { value: 0 },
    sheer: { value: 0 },
    warmth: { value: 0 },
    contrast: { value: 0 },
    tilt: { value: 0 },
  };
  const material = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
  const cache = new Map<ImageData, T.DataTexture>();
  // Editing one contour must not rebuild the four unchanged meshes.
  const layers = new WeakMap<Outline, { key: string; layer: HTMLCanvasElement }>();
  const render: Volume = (pattern, nail, g, light, field, outline) => {
    const key = [nail.design, nail.finish, nail.shape, nail.length, Number(!!field)].join('/');
    const cached = layers.get(outline);
    if (cached?.key === key) return cached.layer;
    const data = shell(g);
    if (!data || failed || renderer.getContext().isContextLost()) return;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(data.position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(data.uv, 2));
    geometry.setAttribute('profile', new T.Float32BufferAttribute(data.profile, 2));
    geometry.setAttribute('clearance', new T.Float32BufferAttribute(data.clearance, 1));
    geometry.setIndex(data.index);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry, material);
    scene.add(mesh);
    try {
      let texture = cache.get(pattern);
      if (!texture) {
        texture = new T.DataTexture(new Uint8Array(pattern.data.buffer), pattern.width, pattern.height);
        texture.colorSpace = T.SRGBColorSpace;
        texture.magFilter = T.LinearFilter;
        texture.minFilter = T.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        if (cache.size >= 8) {
          const oldest = cache.keys().next().value!;
          cache.get(oldest)!.dispose();
          cache.delete(oldest);
        }
        cache.set(pattern, texture);
      }
      patch.resetTransform();
      patch.clearRect(0, 0, bedSize, bedSize);
      patch.translate(bedSize / 2, (bedSize * 1.1) / 1.28);
      const scale = bedSize / (g.width * 1.28);
      patch.scale(scale, scale);
      patch.rotate(-g.angle);
      patch.drawImage(light.photo, -g.root.x, -g.root.y);
      bedPixels.set(patch.getImageData(0, 0, bedSize, bedSize).data);
      bed.needsUpdate = true;
      uniforms.mean.value = light.mean;
      uniforms.aspect.value = data.height;
      uniforms.art.value = texture;
      uniforms.matte.value = nail.finish;
      uniforms.sheer.value = Number([1, 3, 8].includes(nail.design));
      uniforms.level.value = Math.min(1.05, Math.max(0.58, light.level * 1.86 - 0.947));
      uniforms.warmth.value = light.warm;
      uniforms.contrast.value = light.contrast;
      uniforms.tilt.value =
        light.vertical * (1.35 - 0.55 * Math.abs(g.roll ?? 0)) + 0.23 * light.hotspotY;
      const shift = field ? sample(field, 0.45, 0.4, 0) - sample(field, -0.45, 0.4, 0) : 0;
      uniforms.side.value = Math.max(
        -0.74,
        Math.min(
          0.65,
          -0.44 * Math.cos(g.angle) -
            0.39 * Math.sin(g.angle) +
            light.side * 0.96 +
            light.hotspotX * 0.49 +
            shift * 0.85 +
            0.21 * (g.roll ?? 0),
        ),
      );
      uniforms.roll.value =
        0.59 * Math.sin(g.angle) + 0.08 + light.side * 0.44 + shift * 0.18 + light.hotspotX * 0.24;
      camera.bottom = -data.height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (failed || renderer.getContext().isContextLost()) return;
      const layer = surface(canvas.width, canvas.height);
      const ctx = layer.getContext('2d')!;
      // Match the optical softness of a small nail in a phone photograph.
      ctx.filter = 'blur(' + Math.min(3, (0.59 * canvas.width) / g.width) + 'px)';
      ctx.drawImage(canvas, 0, 0);
      layers.set(outline, { key, layer });
      return layer;
    } catch {
      failed = true;
      lost();
      return;
    } finally {
      scene.remove(mesh);
      geometry.dispose();
    }
  };
  return {
    render,
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      material.dispose();
      bed.dispose();
      for (const t of cache.values()) t.dispose();
      cache.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
