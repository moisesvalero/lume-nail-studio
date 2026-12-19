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
uniform sampler2D art, bed, surroundings;
uniform float mean, aspect, profileView;
uniform float oblique, matte, level, side, roll, sheer, warmth, contrast, tilt;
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
  base+=bounce*(edge*.7+contact*.64+lip)*(1.-.60*matte)+pigment*.13*exp(-sq((v-.23)/.17));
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
  // Image-based fill. Project the neighbourhood into reflection space,
  // using progressively lower frequencies as the topcoat gets rougher.
  vec2 envUV=.5+vec2(R.x,-R.y)*.45;
  vec3 env=texture2D(surroundings,envUV,1.3+matte*2.).rgb;
  vec3 ambientLight=texture2D(surroundings,vec2(.5),5.).rgb;
  vec3 spill=mix(env,vec3(dot(env,vec3(.25,.55,.20))),.64);
  float luminance=dot(ambientLight,vec3(.25,.55,.20));
  vec3 radiance=spill*spill/(.16+luminance*luminance);
  // Integrate an extended strip source over a rough dielectric lobe.
  // Samples separated along the source give a broad soft reflection on
  // the crown, with a much dimmer return at the opposite sidewall.
  float satin=0.;
  for(int j=-2;j<=2;j++){
    vec3 wi=normalize(vec3(side+.09,.26+.36*float(j)+.22*roll-tilt,.87));
    vec3 h=normalize(wi+vec3(0.,0.,1.));
    float NoL=max(0.,dot(n,wi));
    float NoH=clamp(dot(n,h),0.,1.);
    float alpha=.068;
    float distribution=alpha/(3.14159*sq(1.+(alpha-1.)*NoH*NoH));
    float visibility=NoL/(.22+.78*NoL);
    satin+=distribution*visibility*(1.-abs(float(j))*.16);
  }
  float frost=.003+satin*(.008+.010*contrast);
  float grazingCoat=pow(1.-clamp(n.z,0.,1.),2.);
  vec3 softSpec=vec3(frost)*(1.-.33*edge)+radiance*(.016+.042*grazingCoat);
  vec3 clearSpec=vec3(reflected)+radiance*(.012+.085*grazingCoat);
  // The bevel redirects the reflected source as it approaches the free
  // edge. Express distances in nail widths, independent of tip length.
  float tipDistance=v*aspect;
  float lightSide=side<0.?-1.:1.;
  float lineCentre=lightSide*(.48+.18*oblique*lightSide-.12*cos(v*5.));
  float window=exp(-sq((u-lineCentre)/(.072+.04*contrast))-
    sq((tipDistance-.54-.16*tilt)/.38));
  float freeEdge=exp(-sq((tipDistance-.049)/.029))*(1.-edge);
  clearSpec+=vec3(.30,.29,.28)*window*(.38+contrast);
  softSpec+=vec3(.018,.017,.016)*freeEdge;
  // A velvet topcoat still reflects a diffuse window at grazing angles.
  float softWindow=exp(-sq((u-lineCentre)/.24)-sq((v-.41)/.34));
  softSpec+=vec3(.067,.065,.060)*softWindow*(.56+.75*contrast);
  softSpec*=1.-.28*smoothstep(.57,.98,v);
  vec3 spec=mix(clearSpec,softSpec,matte)*vec3(1.,1.-.10*warmth,1.-.19*warmth);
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
  // Preserve the photographed falloff without transferring the original polish.
  float relief=clamp(residual*2.6,-.26,.32);
  color*=1.+matte*relief*tissue*(1.-contact);
  color=mix(color,vec3(dot(color,vec3(.27,.58,.15))),ambient);
  // A thin translucent meniscus sits inside the nail fold. Keep the
  // photograph visible at the seam and the catalogue opaque past it.
  vec2 direction=vec2(across,.43-distanceToBase);
  vec2 outward=direction/max(.001,length(direction));
  vec3 skin=texture2D(bed,clamp(bedUV+outward*.060,.01,.99)).rgb;
  float crease=clamp(dot(skin-under,vec3(.25,.5,.25))*3.,-.35,.65);
  // Avoid a pale outline where the original bed is much lighter than the gel.
  float coverage=smoothstep(.22,.62,dot(under-sqrt(max(pigment,vec3(0.))),vec3(.25,.5,.25)));
  // Detect a real groove on the photo along the outward direction.
  // Keep the dark crease visible where skin overlaps the proximal plate.
  vec3 inner=texture2D(bed,clamp(bedUV-outward*.036,.01,.99)).rgb;
  float valley=dot(min(skin,inner)-under,vec3(.25,.50,.25));
  float groove=smoothstep(.012,.085,valley);
  float inset=.016+.022*crease-.019*coverage+.019*groove;
  float film=smoothstep(inset,inset+.055-.011*coverage,gap);
  float seal=gap-inset;
  float meniscus=exp(-sq((seal-.085)/.035))*proximal;
  float facing=clamp(dot(outward,normalize(vec2(side,.48))),0.,1.);
  color+=vec3(.018,.014,.012)*meniscus*(1.-matte)*level*facing;
  vec3 foldTone=mix(skin,under,.48+.32*groove);
  color=mix(color,foldTone*foldTone,root*(.15-.045*coverage));
  // Let the side of the finger occlude the gel on oblique views.
  float wall=smoothstep(.62,1.,abs(u))*abs(oblique)*tissue;
  color*=1.-wall*(.22+.12*sign(u*oblique));
  color+=vec3(.014,.012,.011)*lip*level*matte;
  float grazingRim=exp(-sq((abs(u)-.91)/.065))*(1.-contact);
  color+=vec3(.011,.013,.016)*matte*grazingRim*level*(.65+.55*facing);
  // Fresnel return from the curved flank, broken by the side fold.
  float flank=exp(-sq((u+.58*oblique)/.24)-sq((v-.35)/.42));
  color+=vec3(.034,.030,.026)*flank*abs(oblique)*exposure*(1.-.76*matte);
  color*=1.-.23*wall*smoothstep(.35,.91,u*sign(oblique));
  // Reflected light from the finger warms the matte finish at the fold.
  float cushion=exp(-sq((seal-.058)/.039))*proximal;
  color+=matte*foldTone*foldTone*(.012+.022*facing)*cushion;
  // Narrow ambient occlusion under the raised sidewalls, clear at the free edge.
  color*=1.-(.13+.10*groove)*proximal*exp(-max(seal,0.)*19.);
  // Transfer only fine photographic detail where gel covers the real
  // nail. The extension has no corresponding tissue in the photograph.
  vec2 stepUV=vec2(.024,0.);
  vec3 low=.25*(texture2D(bed,bedUV+stepUV).rgb+texture2D(bed,bedUV-stepUV).rgb+
    texture2D(bed,bedUV+stepUV.yx).rgb+texture2D(bed,bedUV-stepUV.yx).rgb);
  float detail=clamp(dot(under-low,vec3(.25,.55,.2)),-.045,.045);
  color*=1.+grain*(.045+.08*matte)+detail*tissue*(1.6+1.4*matte);
  color*=1.-.32*exp(-max(0.,seal)*28.)*proximal;
  float opacity=(1.-(.17*rim+.06*contact)*(1.-.66*coverage)-sheer*(.09+.10*v))*mix(1.,film,proximal);
  // In profile the raised skin overlaps the near side of the gel.
  // Limit occlusion to the bed so the protruding tip stays opaque.
  float overlap=smoothstep(.44,.94,u*sign(oblique))*smoothstep(.48,.98,abs(oblique));
  float foldMask=overlap*proximal*smoothstep(.60,.97,v);
  opacity*=1.-foldMask*(.64+.24*groove);
  // Side views show the cross section, lit at the upper edge and
  // dark underneath. The proximal fold covers the end of the plate.
  float sideHeight=sign(oblique)*u;
  float crest=exp(-sq((sideHeight-.55)/.18));
  vec3 section=pigment*(.24+.52*smoothstep(-.86,.68,sideHeight))*exposure;
  section+=exposure*(.015+.20*crest*(1.-.77*matte))*(1.-contact);
  color=mix(color,section,.87*profileView);
  opacity*=1.-profileView*smoothstep(.73,1.,v)*.61;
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
  const bedSize = 96;
  const patch = surface(bedSize, bedSize).getContext('2d', { willReadFrequently: true })!;
  const bedPixels = new Uint8Array(bedSize * bedSize * 4);
  const bed = new T.DataTexture(bedPixels, bedSize, bedSize);
  bed.magFilter = T.LinearFilter;
  const environment = surface(64, 64);
  const scenePatch = environment.getContext('2d')!;
  const surroundings = new T.CanvasTexture(environment);
  surroundings.flipY = false;
  const uniforms = {
    surroundings: { value: surroundings },
    bed: { value: bed },
    mean: { value: 0 },
    profileView: { value: 0 },
    aspect: { value: 1 },
    art: { value: new T.Texture() },
    oblique: { value: 0 },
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
  const layers = new WeakMap<
    Outline,
    { key: string; layer: HTMLCanvasElement; photo: HTMLCanvasElement; field?: Float32Array }
  >();
  const render: Volume = (pattern, nail, g, light, field, outline) => {
    const key = [nail.design, nail.finish, nail.shape, nail.length, Number(!!field)].join('/');
    const cached = layers.get(outline);
    if (cached?.key === key && cached.photo === light.photo && cached.field === field)
      return cached.layer;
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
      // Neighbouring colours, in nail coordinates. Never sample a
      // previously composited nail or a transparency outside the photo.
      scenePatch.resetTransform();
      const grey = Math.round(light.mean * 255);
      scenePatch.fillStyle = 'rgb(' + grey + ',' + grey + ',' + grey + ')';
      scenePatch.fillRect(0, 0, 64, 64);
      scenePatch.translate(32, 32);
      scenePatch.scale(8 / g.width, 8 / g.width);
      scenePatch.rotate(-g.angle);
      scenePatch.drawImage(light.photo, -g.root.x, -g.root.y);
      surroundings.needsUpdate = true;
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
      uniforms.profileView.value = Number(!!outline.profile);
      uniforms.aspect.value = data.height;
      uniforms.art.value = texture;
      uniforms.oblique.value = g.roll ?? 0;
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
      // Compare one-pixel and wider gradients on the sampled plate.
      // An out-of-focus photo should not acquire a razor-sharp silhouette.
      let fine = 0,
        broad = 0;
      for (let y = 8; y < bedSize - 8; y += 3) {
        for (let x = 8; x < bedSize - 8; x += 3) {
          const i = (y * bedSize + x) * 4 + 1;
          for (const step of [4, bedSize * 4]) {
            fine += Math.abs(bedPixels[i + step] - bedPixels[i - step]);
            broad += Math.abs(bedPixels[i + 4 * step] - bedPixels[i - 4 * step]);
          }
        }
      }
      const defocus = Math.max(0, Math.min(1, (0.46 - fine / Math.max(1, broad)) * 5));
      const softness = 0.36 + (1 - light.contrast) * 0.32 + defocus * g.width * 0.007;
      ctx.filter = 'blur(' + Math.min(5, (softness * canvas.width) / g.width) + 'px)';
      ctx.drawImage(canvas, 0, 0);
      layers.set(outline, { key, layer, photo: light.photo, field });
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
      surroundings.dispose();
      for (const t of cache.values()) t.dispose();
      cache.clear();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
