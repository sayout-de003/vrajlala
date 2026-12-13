// Painterly post-processing: bloom -> Kuwahara oil-paint filter -> ink outlines, canvas weave, grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

const Kuwahara = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) } },
  defines: { R: 3 },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res;varying vec2 vUv;
  void main(){vec2 px=1./res;
    vec3 m0=vec3(0),m1=vec3(0),m2=vec3(0),m3=vec3(0),s0=vec3(0),s1=vec3(0),s2=vec3(0),s3=vec3(0);
    for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){
      vec3 c=min(texture2D(tDiffuse,vUv+vec2(float(i),float(j))*px).rgb,vec3(6.));
      if(i<=0&&j<=0){m0+=c;s0+=c*c;} if(i>=0&&j<=0){m1+=c;s1+=c*c;}
      if(i<=0&&j>=0){m2+=c;s2+=c*c;} if(i>=0&&j>=0){m3+=c;s3+=c*c;}
    }
    float n=float((R+1)*(R+1));float best=1e9;vec3 col=vec3(0);vec3 mm;vec3 v;float vv;
    mm=m0/n;v=abs(s0/n-mm*mm);vv=v.r+v.g+v.b;if(vv<best){best=vv;col=mm;}
    mm=m1/n;v=abs(s1/n-mm*mm);vv=v.r+v.g+v.b;if(vv<best){best=vv;col=mm;}
    mm=m2/n;v=abs(s2/n-mm*mm);vv=v.r+v.g+v.b;if(vv<best){best=vv;col=mm;}
    mm=m3/n;v=abs(s3/n-mm*mm);vv=v.r+v.g+v.b;if(vv<best){best=vv;col=mm;}
    gl_FragColor=vec4(col,1.);}`,
};

const Grade = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1, 1) }, ink: { value: 0.55 }, flash: { value: 0 }, vig: { value: 0.9 }, sat: { value: 1.12 }, warm: { value: 0 }, paper: { value: 1 }, bokeh: { value: 0 }, btime: { value: 0 }, bcol: { value: new THREE.Color(1, 0.78, 0.4) } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res;uniform float ink,flash,vig,sat,warm,paper,bokeh,btime;uniform vec3 bcol;varying vec2 vUv;
  // drifting depth-of-field motes: zooming hashed particle layers (after the "bokeh tunnel" pens)
  vec2 bh(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
  mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
  float bokehField(vec2 uv,float t){
    float acc=0.,osum=1.;
    for(int i=1;i<=6;i++){
      float Lr=float(i);
      float sc=mod((t+8./6.*Lr)/8.,-1.);
      vec2 u=uv*16.*sc*sc;u=rot(t*.07)*u;u+=vec2(25.+sin(t*.1))*Lr;
      vec2 id=floor(u),f=fract(u)-.5;vec2 r=bh(id);
      float p=0.;
      if(length(r)>1.22){vec2 o=(r-.5)*.4;float fd=length(f-o);p=smoothstep(.3,.0,fd)*.25+smoothstep(.22,.22*abs(sc)+.02,fd)*.7;}
      float op=(1.+sc)*smoothstep(0.,.4,-sc);
      acc+=p*op;osum+=op;
    }
    return acc/osum*3.;
  }
  float L(vec2 o){vec3 c=texture2D(tDiffuse,vUv+o).rgb;return log(1.+dot(c,vec3(.299,.587,.114))*4.);}
  void main(){vec2 px=1.4/res;vec3 c=texture2D(tDiffuse,vUv).rgb;
    float tl=L(px*vec2(-1,1)),t=L(px*vec2(0,1)),tr=L(px*vec2(1,1)),l=L(px*vec2(-1,0)),r=L(px*vec2(1,0)),bl=L(px*vec2(-1,-1)),b=L(px*vec2(0,-1)),br=L(px*vec2(1,-1));
    float gx=-tl-2.*l-bl+tr+2.*r+br,gy=-bl-2.*b-br+tl+2.*t+tr;float e=smoothstep(.35,1.1,length(vec2(gx,gy)));
    c=mix(c,c*vec3(.22,.14,.26),e*ink);
    float lum=dot(c,vec3(.299,.587,.114));c=mix(vec3(lum),c,sat);
    c*=mix(vec3(1.),vec3(1.08,.98,.86),warm);
    vec2 fc=gl_FragCoord.xy;float w=sin(fc.x*1.75)*sin(fc.y*1.75)*.5+.5;
    float pn=fract(sin(dot(floor(fc*.5),vec2(12.9898,78.233)))*43758.5453);
    c*=1.+paper*(-.05+.05*w+.05*(pn-.5));
    vec2 q=vUv-.5;c*=1.-vig*dot(q,q)*1.6;
    if(bokeh>0.){vec2 bu=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);c+=bcol*bokehField(bu,btime)*bokeh;}
    c+=vec3(.9,.95,1.)*flash;
    gl_FragColor=vec4(c,1.);}`,
};

export function createPost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
  composer.addPass(bloom);
  const kuw = new ShaderPass(Kuwahara); composer.addPass(kuw);
  const grade = new ShaderPass(Grade); composer.addPass(grade);
  composer.addPass(new OutputPass());
  let quality = 'high', style = 'realistic', basePR = 1, scale = 1, ft = 1 / 60, acc = 0;
  const applyPR = () => { const pr = basePR * scale; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); api.setSize(window.innerWidth, window.innerHeight); };
  const api = {
    composer, grade: grade.uniforms, bloom,
    setSize(w, h) {
      const pr = renderer.getPixelRatio();
      composer.setSize(w, h);
      kuw.uniforms.res.value.set(w * pr, h * pr); grade.uniforms.res.value.set(w * pr, h * pr);
    },
    setQuality(q) {
      quality = q;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      basePR = q === 'high' ? Math.min(dpr, 1.5) : q === 'medium' ? 1 : 0.75; scale = 1;
      kuw.enabled = q !== 'low' && style === 'painterly';
      kuw.material.defines.R = q === 'high' ? 3 : 2; kuw.material.needsUpdate = true;
      bloom.enabled = q !== 'low';
      rt.samples = q === 'high' ? 4 : q === 'medium' ? 2 : 0;
      applyPR();
    },
    get quality() { return quality; },
    get resScale() { return scale; },
    // dynamic resolution: keep ~60 fps by trading a little internal resolution, never effects
    adapt(dt) {
      ft += (Math.min(dt, 0.1) - ft) * 0.06; acc += dt;
      if (acc < 1.0) return; acc = 0;
      const fps = 1 / ft; let ns = scale;
      if (fps < 52) ns = Math.max(0.75, scale - (fps < 40 ? 0.12 : 0.06));
      else if (fps > 58.5) ns = Math.min(1, scale + 0.04);
      if (Math.abs(ns - scale) > 0.001) { scale = ns; applyPR(); }
    },
    setStyle(s) {
      style = s; const p = s === 'painterly';
      grade.uniforms.ink.value = p ? 0.55 : 0; grade.uniforms.paper.value = p ? 1 : 0;
      grade.uniforms.sat.value = p ? 1.12 : 1.04; grade.uniforms.vig.value = p ? 0.9 : 0.55;
      bloom.strength = p ? 0.55 : 0.3; bloom.threshold = p ? 0.82 : 0.95; bloom.radius = p ? 0.6 : 0.4;
      api.setQuality(quality);
    },
    get style() { return style; },
    render() { composer.render(); },
  };
  return api;
}
