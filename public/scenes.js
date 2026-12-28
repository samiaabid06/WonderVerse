// Seven illustrated destination scenes, built from code (no model files).
// Each builder returns { tour, spots, start, eye, ground(x,z), ok(x,z), sun }.
const Scenes = (() => {
  const T = THREE, PI = Math.PI;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  let seed = 1;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
  const fbm = (x, z) => noise(x, z) * .5 + noise(x * 2.1, z * 2.1) * .27 + noise(x * 4.3, z * 4.3) * .15 + noise(x * 9, z * 9) * .08;

  // Shared, changing with the time of day
  const U = { time: { value: 0 }, top: { value: new T.Color() }, hor: { value: new T.Color() }, sun: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color() }, night: { value: 0 }, fogD: { value: .004 } };
  const glows = [], lin = c => new T.Color(c).convertSRGBToLinear();

  // Stone: world-space grain, optional masonry courses (c) and rock strata (s)
  function mat(color, o = {}) {
    const m = new T.MeshStandardMaterial({ color: lin(color), roughness: o.rough ?? .92, metalness: o.metal ?? 0, flatShading: !!o.flat, vertexColors: !!o.vc, side: o.side ?? T.FrontSide });
    const u = { uC: { value: o.c || 0 }, uN: { value: o.n ?? .28 }, uS: { value: o.s || 0 } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq;
        #endif
        vW=(modelMatrix*wq).xyz;`);
      sh.fragmentShader = `varying vec3 vW; uniform float uC,uN,uS;
        float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
          return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
        ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float gr=vn(vW*.3)*.5+vn(vW*1.6)*.3+vn(vW*7.)*.2;
        diffuseColor.rgb*=1.+(gr-.5)*uN*2.;
        if(uS>0.){float b=vn(vec3(vW.x*.07,vW.y*.75+vn(vW*.16)*3.2,vW.z*.07));
          diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.72,.55,.52),vec3(1.22,1.1,.98),b),uS);}
        if(uC>0.){vec3 g=normalize(cross(dFdx(vW),dFdy(vW)));
          if(abs(g.y)<.75){float r=vW.y/uC,row=floor(r),q=(abs(g.x)>abs(g.z)?vW.z:vW.x)/(uC*2.1)+.5*mod(row,2.);
          float k=1.-clamp(max(fwidth(r),fwidth(q))*2.6,0.,1.);
          float l=smoothstep(0.,.09,fract(r))*smoothstep(0.,.045,fract(q));
          diffuseColor.rgb*=mix(1.,(.62+.38*l)*(.9+.2*h3(vec3(floor(q),row,3.))),k);}}`);
    };
    return m;
  }
  const glow = (color, k = 1, day = 0) => { const m = new T.MeshStandardMaterial({ color: '#4a3526', emissive: lin(color), roughness: 1 }); glows.push([m, k, day]); return m; };
  const waterM = () => new T.ShaderMaterial({
    uniforms: { ...U, deep: { value: lin('#17616b') } },
    vertexShader: 'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 p;uniform float time,night,fogD;uniform vec3 top,hor,sun,sunC,deep;
      void main(){vec3 v=normalize(cameraPosition-p);float d=length(cameraPosition-p),a=1./(1.+d*.012);
      vec3 n=normalize(vec3((sin(p.x*.7+time*1.1)+sin(p.z*1.1+p.x*.4-time*.9)+sin(p.x*2.3+p.z*1.7+time*2.))*.035*a,1.,(sin(p.z*.8-time)+sin(p.x*.9-p.z*.5+time*1.2)+sin(p.z*2.9+time*1.7))*.035*a));
      float f=.06+.94*pow(1.-max(dot(n,v),0.),4.);vec3 r=reflect(-v,n);
      vec3 c=mix(deep*(.25+.75*(1.-night)),mix(hor,top,clamp(r.y*1.6,0.,1.)),f);
      c+=sunC*pow(max(dot(r,sun),0.),220.)*1.6;c=mix(c,hor,1.-exp(-pow(d*fogD,2.)));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }`, });

  const catm = (pts, n = 40) => new T.SplineCurve(pts.map(p => new T.Vector2(p[0], p[1]))).getPoints(n).map(v => new T.Vector2(Math.max(0, v.x), v.y));
  function kit(g) {
    const add = (geo, m, x = 0, y = 0, z = 0, ry = 0, cast = true) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
    return {
      add,
      box: (w, h, d, x, y, z, m, ry) => add(new T.BoxGeometry(w, h, d), m, x, y + h / 2, z, ry),
      cyl: (a, b, h, x, y, z, m, s = 20) => add(new T.CylinderGeometry(a, b, h, s), m, x, y + h / 2, z),
      lathe: (pts, x, y, z, m, s = 48, n = 40) => add(new T.LatheGeometry(n ? catm(pts, n) : pts.map(p => new T.Vector2(p[0], p[1])), s), m, x, y, z),
      inst(geo, m, list) { // [x,y,z,ry,sx,sy,sz,rz]
        const o = new T.InstancedMesh(geo, m, list.length), d = new T.Object3D();
        list.forEach((a, i) => { d.position.set(a[0], a[1], a[2]); d.rotation.set(0, a[3] || 0, a[7] || 0); d.scale.set(a[4] ?? 1, a[5] ?? 1, a[6] ?? 1); d.updateMatrix(); o.setMatrixAt(i, d.matrix); });
        o.castShadow = o.receiveShadow = true; o.frustumCulled = false; g.add(o); return o;
      },
      terrain(size, seg, h, col, m, cx = 0, cz = 0) {
        const geo = new T.PlaneGeometry(size, size, seg, seg).rotateX(-PI / 2), p = geo.attributes.position, c = new Float32Array(p.count * 3), k = new T.Color();
        for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, z = p.getZ(i) + cz; p.setXYZ(i, x, h(x, z), z); }
        geo.computeVertexNormals(); const n = geo.attributes.normal;
        for (let i = 0; i < p.count; i++) { col(k, p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); k.convertSRGBToLinear(); c.set([k.r, k.g, k.b], i * 3); }
        geo.setAttribute('color', new T.BufferAttribute(c, 3)); return add(geo, m || mat('#fff', { vc: 1, n: .22 }));
      },
      clouds(n, f) {
        const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d');
        for (let i = 0; i < 26; i++) { const x = 64 + (rnd() - .5) * 60, y = 68 + (rnd() - .5) * 26, r = 14 + rnd() * 24, gr = q.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 128, 128); }
        const m = new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, opacity: .8 });
        const l = []; for (let i = 0; i < n; i++) { const s = new T.Sprite(m), a = f(i); s.position.set(a[0], a[1], a[2]); s.scale.set(a[3], a[3] * .5, 1); s.userData.x = a[0]; g.add(s); l.push(s); }
        g.userData.tick = t => { m.color.copy(U.hor.value).lerp(new T.Color('#fff'), .35 * (1 - U.night.value)); l.forEach((s, i) => s.position.x = s.userData.x + Math.sin(t * .05 + i) * 7); };
      }
    };
  }
  // Wall panel with an arched opening; pointed or round
  function arch(w, h, aw, ah, d, pointed) {
    const s = new T.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    const a = aw / 2, p = new T.Path(); p.moveTo(-a, .01);
    if (pointed) { const y = ah - a * 1.15; p.lineTo(-a, y); p.quadraticCurveTo(-a, y + a * .75, 0, ah); p.quadraticCurveTo(a, y + a * .75, a, y); }
    else { p.lineTo(-a, ah - a); p.absarc(0, ah - a, a, PI, 0, true); }
    p.lineTo(a, .01); p.closePath(); s.holes.push(p);
    return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -d);
  }
  const prism = (pts, d) => { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); };
  const cypress = catm([[0, 0], [.45, .5], [.8, 1.6], [.75, 3.4], [.4, 5.4], [0, 6.6]], 14);

  const B = {
    taj(g) {
      const k = kit(g), marble = mat('#f2e8da', { n: .1, rough: .55 }), shade = mat('#d9ccbd', { n: .12 }), red = mat('#a9543c', { c: .9, n: .2 }), path = mat('#c79a7d', { c: 0, n: .25 }), gold = mat('#d9a441', { metal: .5, rough: .35 }), lawn = mat('#54753a', { n: .5 }), tree = mat('#2c4a30', { n: .5 });
      const m = new T.Group(), q = kit(m); g.add(m); m.position.y = 1.2;
      q.box(50, 3, 50, 0, 0, 0, marble); q.box(52, .5, 52, 0, 0, 0, shade); q.box(50.4, .3, 50.4, 0, 2.8, 0, shade);
      const oct = (r, c) => [[-r + c, -r], [r - c, -r], [r, -r + c], [r, r - c], [r - c, r], [-r + c, r], [-r, r - c], [-r, -r + c]];
      const core = prism(oct(12.8, 3.8), 11.6).rotateX(PI / 2); q.add(core, shade, 0, 8.6, 0);
      q.add(prism(oct(14.1, 4.1), .6).rotateX(PI / 2), marble, 0, 14.6, 0);
      const small = arch(5, 5.7, 3, 4.6, 1.3, 1), big = arch(10.4, 14.4, 6.8, 11.4, 1.9, 1), ch = arch(5.75, 5.7, 3, 4.6, 1.3, 1);
      const sl = [], bl = [], cl = [];
      for (let i = 0; i < 4; i++) {
        const a = i * PI / 2, s = Math.sin(a), c = Math.cos(a), at = (x, z, y, l, r = a) => l.push([x * c + z * s, y, -x * s + z * c, r]);
        at(0, 14.7, 3, bl); for (const x of [-7.6, 7.6]) for (const y of [3, 8.7]) at(x, 14, y, sl);
        for (const y of [3, 8.7]) { const b = a + PI / 4, R = 17; cl.push([Math.sin(b) * R, y, Math.cos(b) * R, b]); }
        q.box(.7, 16.6, .7, (5.4) * c + 14.4 * s, 3, -5.4 * s + 14.4 * c, marble, a); q.box(.7, 16.6, .7, -5.4 * c + 14.4 * s, 3, 5.4 * s + 14.4 * c, marble, a);
        q.box(3.2, 6, .3, 12.9 * s, 3, 12.9 * c, mat('#6b5648'), a);
      }
      q.inst(small, marble, sl); q.inst(big, marble, bl); q.inst(ch, marble, cl);
      const onion = [[7.1, 0], [7.8, 1.8], [8.05, 3.8], [7.7, 6.3], [6.5, 8.8], [4.5, 11], [2.3, 12.7], [.9, 13.8], [.3, 14.6], [0, 15]];
      q.cyl(7, 7.2, 4.4, 0, 14.6, 0, marble, 48); q.cyl(7.35, 7.35, .4, 0, 18.7, 0, shade, 48); q.lathe(onion, 0, 19, 0, marble);
      q.lathe([[.28, 0], [.22, .8], [.5, 1.3], [.16, 1.8], [.32, 2.3], [.08, 2.8], [0, 4.2]], 0, 33.6, 0, gold, 14);
      const kiosk = (x, y, z, r) => { for (let i = 0; i < 8; i++) q.cyl(.11 * r, .11 * r, 1.25 * r, x + Math.cos(i * PI / 4) * r * .86, y, z + Math.sin(i * PI / 4) * r * .86, marble, 6); q.cyl(1.16 * r, 1.08 * r, .16 * r, x, y + 1.25 * r, z, marble, 24); q.lathe(onion.map(p => [p[0] * .118 * r, p[1] * .105 * r]), x, y + 1.4 * r, z, marble, 24, 24); q.cyl(.02, .07 * r, .5 * r, x, y + 2.9 * r, z, gold, 6); };
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        kiosk(x * 8.7, 14.6, z * 8.7, 2.5);
        const X = x * 22.6, Z = z * 22.6; q.cyl(1.15, 1.65, 19, X, 3, Z, marble, 24); for (const h of [5.8, 11.6, 17.4]) { q.cyl(1.95, 1.45, .5, X, 3 + h, Z, shade, 24); q.cyl(1.95, 1.95, .5, X, 3.5 + h, Z, marble, 24); } kiosk(X, 22, Z, 1.25);
      }
      // the pool shows a mirrored copy of the building through a hole in the garden
      const mir = m.clone(); mir.scale.y = -1; mir.position.y = -1.4; mir.traverse(o => { o.castShadow = o.receiveShadow = false; }); g.add(mir);
      const slab = (w, d, x, z, y, mt) => k.box(w, .6, d, x, y - .6, z, mt);
      slab(130, 62, 0, 0, 1.2, red); slab(300, 40, 0, 155, 0, lawn); for (const s of [-1, 1]) { slab(147, 104, s * 77, 83, 0, lawn); slab(5, 104, s * 6, 83, .12, path); slab(80, 5, s * 43.5, 82, .12, path); slab(.6, 104, s * 3.3, 83, .3, marble); }
      slab(6.2, .8, 0, 31.4, .3, marble); slab(6.2, .8, 0, 134.6, .3, marble);
      const w = new T.Mesh(new T.PlaneGeometry(6, 103).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: lin('#17505a'), transparent: true, opacity: .4 })); w.position.set(0, -.1, 83); g.add(w);
      const cy = [], bush = []; for (let z = 38; z < 134; z += 5.5) for (const s of [-1, 1]) { if (Math.abs(z - 82) < 4) continue; cy.push([s * 10.4, 0, z, rnd() * 6, 1, .72 + rnd() * .12, 1]); }
      for (let i = 0; i < 260; i++) { const s = rnd() < .5 ? -1 : 1, x = s * (30 + rnd() * 105), z = 38 + rnd() * 125, r = 1.8 + rnd() * 2.6; bush.push([x, r * 1.1, z, rnd() * 6, r, r * (1 + rnd() * .4), r]); }
      k.inst(new T.LatheGeometry(cypress, 9), tree, cy); k.inst(new T.IcosahedronGeometry(1, 1), mat('#3f6536', { flat: 1, n: .5 }), bush);
      for (const s of [-1, 1]) { const X = s * 58; k.box(16, 9, 30, X, 1.2, 0, red); for (const z of [-9, 0, 9]) { k.add(arch(8, 10, 5, 8, 1.2, 1), red, X - s * 8.4, 1.2, z, -s * PI / 2); k.lathe(onion.map(p => [p[0] * .5, p[1] * .42]), X, 10.2, z, marble, 28); } }
      k.box(420, 1, 160, 0, -4.4, -112, mat('#b89b78')); const r = new T.Mesh(new T.PlaneGeometry(420, 60).rotateX(-PI / 2), waterM()); r.position.set(0, -3, -72); g.add(r);
      return { sun: .6, eye: 2, start: [6, 126, 0, 6], ground: (x, z) => Math.abs(x) < 25 && Math.abs(z) < 25 ? 4.2 : Math.abs(z) < 31 ? 1.2 : .1, ok: (x, z) => Math.abs(x) < 60 && z > -28 && z < 150 && !(Math.abs(x) < 3.8 && z > 31 && z < 135) && !(Math.abs(x) < 15 && Math.abs(z) < 15) && !(Math.abs(x) > 49 && Math.abs(z) < 16),
        tour: [[0, 2.4, 148, 0, 13, 0], [-1, 1.6, 112, 0, 13, 0], [13, 5, 72, 0, 14, 0], [34, 11, 50, 0, 14, 0], [52, 26, 12, 0, 17, 0], [6, 40, 62, 0, 14, 0]], spots: [['Gate end of the pool', 0, 2.3, 141, 0, 11, 0], ['Garden crossing', 7, 2.6, 84, 0, 14, 0], ['On the plinth', 19, 6.2, 21, 0, 14, 0]] };
    },

    wall(g) {
      const k = kit(g), stone = mat('#b3a78f', { c: .55, n: .3 }), dark = mat('#8f846f', { c: .55 }), fl = mat('#9d927c', { n: .4 });
      const rz = x => 15 * Math.sin(x * .042) + 5 * Math.sin(x * .1 + 1), ty = x => 26 + 9 * Math.sin(x * .05 + 1) + 4 * Math.sin(x * .115);
      const h = (x, z) => { const d = Math.abs(z - rz(x)), e = Math.max(0, d - 3); return ty(x) - 6.2 - e * .62 + Math.min(1, e / 9) * (fbm(x * .035 + 9, z * .035) * 30 - 12) + smooth(60, 190, d) * (fbm(x * .012 + 4, z * .012) * 120 - 6); };
      k.terrain(460, 230, h, (c, x, y, z, n) => { c.set('#4f6b35').lerp(new T.Color('#b5722f'), smooth(.42, .68, fbm(x * .06, z * .06))).lerp(new T.Color('#7a705c'), smooth(.72, .52, n)); }, mat('#fff', { vc: 1, flat: 1, n: .35 }));
      const prof = [[-2.9, -9], [-2.5, 0], [-2.5, 1.1], [-2, 1.1], [-2, 0], [2, 0], [2, 1.1], [2.5, 1.1], [2.5, 0], [2.9, -9]], P = [], pos = [];
      for (let x = -200; x <= 200; x += 1.6) { const t = Math.atan2(rz(x + .1) - rz(x - .1), .2); P.push([x, ty(x), rz(x), -Math.sin(t), Math.cos(t), t]); }
      const v = (p, q) => [p[0] + p[3] * q[0], p[1] + q[1], p[2] + p[4] * q[0]];
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < prof.length - 1; j++) { const a = v(P[i], prof[j]), b = v(P[i + 1], prof[j]), c = v(P[i + 1], prof[j + 1]), d = v(P[i], prof[j + 1]); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); k.add(geo, mat('#b3a78f', { c: .55, n: .3, side: T.DoubleSide }));
      const cr = [], tow = [-168, -122, -78, -34, 14, 60, 104, 150];
      P.forEach(p => { if (tow.some(t => Math.abs(p[0] - t) < 5)) return; for (const s of [-2.25, 2.25]) { const q = v(p, [s, 1.1]); cr.push([q[0], q[1] + .4, q[2], -p[5]]); } });
      k.inst(new T.BoxGeometry(.95, .85, .5), stone, cr);
      for (const x of tow) {
        const t = Math.atan2(rz(x + .5) - rz(x - .5), 1), o = new T.Group(), q = kit(o); o.position.set(x, ty(x), rz(x)); o.rotation.y = -t; g.add(o);
        q.box(9.4, 13, 9.4, 0, -14.6, 0, stone);
        const door = arch(9, 7.2, 2.6, 4.4, 1, 0), win = arch(3, 7.2, 1.2, 3.2, 1, 0);
        for (const s of [0, 1]) { q.add(door, stone, s ? 4.5 : -4.5, -1.8, 0, s ? PI / 2 : -PI / 2); for (const w of [-3, 0, 3]) q.add(win, stone, w, -1.8, s ? 4.5 : -4.5, s ? 0 : PI); }
        q.box(9, .3, 9, 0, -1.75, 0, fl); q.box(9.8, .6, 9.8, 0, 5.2, 0, dark); const e = []; for (let i = -4; i <= 4; i += 1.6) for (const s of [-4.6, 4.6]) e.push([i, 6.5, s, 0], [s, 6.5, i, PI / 2]); for (const s of [-4.6, 4.6]) { q.box(9.7, .7, .5, 0, 5.8, s, stone); q.box(.5, .7, 9.7, s, 5.8, 0, stone); } q.inst(new T.BoxGeometry(1, .9, .5), stone, e);
        const l = q.add(new T.SphereGeometry(.28, 8, 8), glow('#ffb765', 2.5), 0, 4.4, 0); l.castShadow = false;
      }
      const a = [], b = []; for (let i = 0; i < 1500; i++) { const x = (rnd() - .5) * 330, s = rnd() < .5 ? -1 : 1, z = rz(x) + s * (8 + rnd() * rnd() * 105), r = 1.1 + rnd() * 1.7; (rnd() < .55 ? a : b).push([x, h(x, z) + r * .9, z, rnd() * 6, r, r * 1.25, r]); }
      k.inst(new T.IcosahedronGeometry(1, 0), mat('#5d7a38', { flat: 1, n: .5 }), a); k.inst(new T.IcosahedronGeometry(1, 0), mat('#c4672c', { flat: 1, n: .5 }), b);
      const p = (x, up, s) => [x, ty(x) + up, rz(x) + s];
      return { sun: 1.1, eye: 1.7, start: [-26, rz(-26), 12, 0], ground: x => ty(x), ok: (x, z) => Math.abs(z - rz(x)) < 1.6 && Math.abs(x) < 150, slide: (x) => rz(x),
        tour: [[...p(-62, 22, 44), ...p(10, 2, 0)], [...p(-22, 9, 24), ...p(26, 2, 0)], [...p(26, 2.4, 0), ...p(60, 2, 0)], [...p(44, 2.2, 0), ...p(66, 2, 0)], [...p(66, 14, -14), ...p(120, 0, 0)], [...p(40, 34, -52), ...p(70, -2, 0)]],
        spots: [['On the walkway', ...p(-16, 1.8, 0), ...p(14, 3, 0)], ['Tower doorway', ...p(8, 1.8, 0), ...p(50, 2, 0)], ['Above the ridge', ...p(-50, 20, 30), ...p(14, 2, 0)]] };
    },

    petra(g) {
      const k = kit(g), rock = mat('#cf7f5e', { n: .3, s: 1, side: T.DoubleSide }), face = mat('#dc9270', { n: .16, s: .55 }), deep = mat('#5a2d22'), sand = mat('#d9ab86', { n: .3 });
      k.box(260, 1, 260, 0, -1, 40, sand);
      const cx = z => 9 * Math.sin((z - 22) * .075) * smooth(20, 45, z), hw = z => lerp(23, 4 + noise(z * .13, 3) * 1.8, smooth(16, 31, z)), ctr = z => cx(z) + 2.4 * Math.sin(.2 + z * .03) * smooth(30, 45, z);
      for (const s of [-1, 1]) {
        const nz = 110, ny = 34, pos = [], idx = [];
        for (let i = 0; i <= nz; i++) for (let j = 0; j <= ny; j++) { const z = -10 + i * 1.25, t = j / ny, y = Math.min(1, t * 1.35) * (46 + noise(z * .06, s) * 14), out = Math.max(0, t - .74) * 260; const n = (fbm(z * .11 + s * 9, y * .07) - .5) * 9 * smooth(0, 9, y) + (noise(z * .5, y * .25 + s * 5) - .5) * 1.6; const lean = 2.4 * Math.sin(y * .1 + z * .03); pos.push(cx(z) + s * Math.max(1.7, hw(z) + n * .55 + out) + lean * smooth(30, 45, z), y, z); }
        for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
        const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); k.add(q, rock);
      }
      const rockBox = (w, h, d, x, y, z) => { const q = new T.BoxGeometry(w, h, d, 14, 20, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); p.setZ(i, Z + (Z > 0 ? (fbm((X + x) * .12, (Y + y) * .1) - .4) * 7 : 0)); } q.computeVertexNormals(); k.add(q, rock, x, y + h / 2, z); };
      rockBox(22, 62, 20, -25, 0, -9); rockBox(22, 62, 20, 25, 0, -9); rockBox(36, 26, 18, 0, 37, -9); k.box(60, 62, 4, 0, 0, -17, rock);
      // Treasury
      k.box(28.2, 37, 4, 0, 0, -10, face); k.box(27, 1.2, 8, 0, 0, -5, face); k.box(12, .6, 2, 0, 0, 0, face);
      const col = (x, y, z, h, r) => { k.box(r * 2.5, .5, r * 2.5, x, y, z, face); k.cyl(r * .84, r, h - 1.6, x, y + .5, z, face, 18); k.cyl(r * 1.3, r * .84, .8, x, y + h - 1.1, z, face, 18); k.box(r * 2.6, .35, r * 2.6, x, y + h - .35, z, face); };
      for (const x of [-11.6, -7.6, -3.4, 3.4, 7.6, 11.6]) col(x, 1.2, -2.6, 11.4, .85);
      k.box(4.2, 8.2, .3, 0, 1.2, -7.95, deep); k.box(5.2, .6, .7, 0, 9.4, -7.9, face); for (const x of [-9.6, 9.6]) k.box(2.2, 5.4, .3, x, 1.2, -7.95, deep);
      k.box(26.4, 1.5, 7, 0, 12.6, -5, face); k.box(27.6, .5, 8, 0, 14.1, -5, face);
      k.add(prism([[-9.2, 0], [9.2, 0], [0, 3.6]], 5.6), face, 0, 14.6, -4.6); k.box(26.4, 2.8, 4.6, 0, 14.6, -6.6, face);
      for (const s of [-1, 1]) { for (const x of [7, 11.4]) col(s * x, 17.8, -5, 9, .7); k.box(6.4, 9, 2, s * 9.2, 17.8, -7.4, face); k.box(7, 1.4, 5, s * 9.2, 26.8, -6, face); k.add(prism(s < 0 ? [[-3.6, 0], [3.6, 0], [3.6, 3.4]] : [[-3.6, 0], [3.6, 0], [-3.6, 3.4]], 4.4), face, s * 9.2, 28.2, -6); }
      k.cyl(2.5, 2.5, 9, 0, 17.8, -5.4, face, 24); for (let i = 0; i < 7; i++) { const a = i / 6 * PI; k.cyl(.36, .42, 8.6, Math.cos(a) * 3.1, 17.8, -5.4 + Math.sin(a) * 3.1, face, 10); }
      k.cyl(3.9, 3.7, 1.3, 0, 26.6, -5.4, face, 28); k.lathe([[3.9, 0], [2.7, 1.1], [1.5, 2.4], [.8, 3.6], [.7, 4]], 0, 27.9, -5.4, face, 28); k.lathe([[.5, 0], [.4, .4], [1.1, 1.3], [1, 2], [.4, 2.6], [.55, 2.9], [0, 3.3]], 0, 31.8, -5.4, face, 20);
      const la = []; for (let i = 0; i < 90; i++) la.push([(rnd() - .5) * 30, .25, 3 + rnd() * 15]); for (let z = 24; z < 120; z += 3.4) for (const s of [-1, 1]) la.push([cx(z) + 2.4 * Math.sin(z * .03) * smooth(30, 45, z) + s * 1.5, .25, z]);
      k.inst(new T.CylinderGeometry(.14, .16, .46, 8), glow('#ffab52', 3.2), la);
      const L = new T.PointLight('#ff9d4a', 0, 60, 1.6); L.position.set(0, 5, 9); g.add(L); g.userData.lamps = [L, 1.7];
      const p = (z, y, z2, y2) => [ctr(z), y, z, ctr(z2), y2, z2];
      return { sun: 1.25, eye: 1.7, yaw: Math.atan2(ctr(50) - ctr(64), 14), start: [ctr(64), 64], ground: () => 0, ok: (x, z) => z > 1 && z < 112 && Math.abs(x - ctr(z)) < hw(z) - 1.6,
        tour: [p(84, 2.8, 66, 6), p(62, 2.8, 44, 7), [ctr(42), 3, 42, 0, 13, 0], [ctr(30) * .6, 3.2, 28, 0, 16, -5], [9, 8, 17, -1, 17, -6], [-9, 24, 22, 0, 19, -6]], spots: [['Inside the Siq', ...p(52, 1.9, 38, 5)]] };
    },

    colosseum(g) {
      const k = kit(g), tr = mat('#d6bd97', { c: .6, n: .32 }), in_ = mat('#b89874', { c: .5, n: .4 }), dk = mat('#8b7156', { n: .4 }), pave = mat('#a89b88', { c: 0, n: .35 }), grass = mat('#6d7d42', { n: .5 });
      const N = 72, A = 33, Z = 27.5, th = 4.3; k.cyl(150, 150, 1, 0, -1, 0, grass, 48); k.cyl(1, 1, .5, 0, -.42, 0, pave, 64).scale.set(52, 1, 46);
      const E = (i, f) => { const a = i / N * PI * 2, x = Math.cos(a) * A * f, z = Math.sin(a) * Z * f, tx = -Math.sin(a) * A * f, tz = Math.cos(a) * Z * f, l = Math.hypot(tx, tz) * PI * 2 / N; return { a, x, z, ry: Math.atan2(-tz, tx) + PI, l }; };
      const pan = arch(1, th, .62, 3.1, 1.6 / 1, 0), outer = [], attic = [], pil = [], inner = [], cor = [], win = [];
      const tall = i => { const d = i / N; return d > .47 && d < .97 ? (d < .5 || d > .945 ? 2 : d < .53 || d > .92 ? 3 : 4) : 0; };
      for (let i = 0; i < N; i++) {
        const o = E(i, 1), n = tall(i); for (let t = 0; t < Math.min(3, n); t++) { outer.push([o.x, t * th, o.z, o.ry, o.l * 1.02, 1, 1]); const p = E(i + .5, 1.008); pil.push([p.x, t * th + th / 2, p.z, p.ry]); cor.push([o.x * 1.006, t * th + th - .12, o.z * 1.006, o.ry, o.l * 1.05, 1, 1]); }
        if (n === 4) { attic.push([o.x * .985, 3 * th + 2.2, o.z * .985, o.ry, o.l * 1.03, 1, 1]); cor.push([o.x * 1.006, 3 * th + 4.4, o.z * 1.006, o.ry, o.l * 1.05, 1, 1]); if (i % 2) win.push([o.x * 1.012, 3 * th + 2.1, o.z * 1.012, o.ry]); const p = E(i + .5, 1.006); pil.push([p.x, 3 * th + 2.2, p.z, p.ry, .8]); }
        const q = E(i, .86); for (let t = 0; t < 2; t++) inner.push([q.x, t * th, q.z, q.ry, q.l * 1.02, 1, 1]); if (hash(i, 4) > .35 || n) inner.push([q.x, 2 * th, q.z, q.ry, q.l * 1.02, .55 + hash(i, 7) * .5, 1]);
      }
      k.inst(pan, tr, outer); k.inst(pan, in_, inner); k.inst(new T.BoxGeometry(1, 4.4, 1.3), tr, attic); k.inst(new T.CylinderGeometry(.28, .32, th, 8), tr, pil); k.inst(new T.BoxGeometry(1, .4, 2), tr, cor); k.inst(new T.BoxGeometry(.8, 1.1, .5), dk, win);
      const ell = (pts, m) => { const o = k.lathe(pts, 0, 0, 0, m, 96, 0); o.scale.set(A, 1, Z); return o; }; const D = mat('#c2a582', { n: .4, side: T.DoubleSide });
      const st = []; for (let i = 0; i <= 18; i++) { const r = lerp(.5, .83, i / 18), y = lerp(1.7, 9.6, i / 18); st.push([r, y], [r + .33 / 18, y]); } ell([[.48, 0], [.48, 2.6], [.5, 2.6], ...st], D); ell([[.83, 8.55], [.985, 8.55]], mat('#a58a6a', { side: T.DoubleSide })); ell([[.83, 4.3], [.985, 4.3]], mat('#a58a6a', { side: T.DoubleSide }));
      const gl = k.lathe([[.875, .2], [.875, 12.4]], 0, 0, 0, glow('#ff9a45', .9), 72, 0); gl.scale.set(A, 1, Z); gl.material.side = T.DoubleSide; gl.castShadow = false;
      k.cyl(1, 1, .3, 0, 0, 0, dk, 64).scale.set(A * .48, 1, Z * .48);
      for (let z = -11; z <= 11; z += 1.7) { const w = A * .465 * Math.sqrt(Math.max(0, 1 - (z / (Z * .48)) ** 2)) * 2; if (Math.abs(z) > 1) for (let x = -w / 2; x < w / 2 - 1; x += 3.4) if (hash(x, z) > .16) k.box(2.7, 2 + hash(z, x) * .5, .42, x + 1.7, .1, z, in_); }
      const fl = new T.Shape(); fl.absellipse(0, 0, A * .48, Z * .48, -PI / 2.9, PI / 2.9); k.add(new T.ExtrudeGeometry(fl, { depth: .3, bevelEnabled: false, curveSegments: 30 }).rotateX(PI / 2), mat('#c9a878', { n: .3 }), 0, 2.6, 0);
      const pine = [], tr2 = []; for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, r = 62 + rnd() * 55, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6 + rnd() * 4; pine.push([x, h, z, 0, 3.4, 1.5, 3.4]); tr2.push([x, h / 2, z, 0, 1, h, 1]); }
      k.inst(new T.IcosahedronGeometry(1, 1), mat('#3f5a2f', { flat: 1, n: .5 }), pine); k.inst(new T.CylinderGeometry(.18, .28, 1, 6), mat('#6d5138'), tr2);
      { const o = new T.Group(), q = kit(o); o.position.set(-47, 0, 26); o.rotation.y = .9; g.add(o); q.add(arch(4, 8, 2.6, 6, 4, 0), tr, 0, 0, 2); for (const s of [-3.6, 3.6]) q.add(arch(3.2, 8, 1.6, 4.2, 4, 0), tr, s, 0, 2); q.box(11, 2.6, 4.4, 0, 8, 0, tr); }
      for (let i = 0; i < 80; i++) { const a = rnd() * 6.28, r = 128 + rnd() * 20; k.box(8 + rnd() * 9, 5 + rnd() * 8, 9, Math.cos(a) * r, 0, Math.sin(a) * r, i % 3 ? in_ : mat('#c98f66'), a); }
      return { sun: 2.3, eye: 1.7, start: [-4, -58, 0, 6], ground: (x, z) => (x / A) ** 2 + (z / Z) ** 2 < .23 ? .4 : 0, ok: (x, z) => { const e = Math.sqrt((x / A) ** 2 + (z / Z) ** 2); return e > 1.1 && Math.hypot(x, z) < 100; },
        tour: [[-22, 3, -72, 0, 8, 0], [-46, 9, -44, 0, 8, 0], [-44, 25, -8, 0, 5, 0], [-17, 13, 8, 4, 1, 0], [-9, 5.6, 3, 14, 8, -8], [34, 34, 40, 0, 4, 0]], spots: [['Arena floor', 9, 4.4, 0, -20, 9, -8], ['Upper seating', -22, 11.2, 9, 8, 2, -4], ['Street level', -14, 1.8, -54, 0, 9, -10]] };
    },

    chichen(g) {
      const k = kit(g), lime = mat('#c9bfa4', { c: .5, n: .34 }), dk = mat('#5b5240'), pal = mat('#dcd3ba', { c: .5, n: .25 }), grass = mat('#7b8f45', { n: .5 });
      k.cyl(180, 180, 1, 0, -1, 0, grass, 48); const top = 24, W = 55, n = 9, th = top / n;
      const w = i => lerp(W, 20, i / n); for (let i = 0; i < n; i++) { k.box(w(i), th, w(i), 0, i * th, 0, lime); k.box(w(i) + .35, .45, w(i) + .35, 0, i * th + th - .45, 0, pal); const pn = []; for (let s = 0; s < 4; s++) { const a = s * PI / 2; for (let x = 7; x < w(i) / 2 - 1.6; x += 3.4) for (const e of [-1, 1]) { const X = e * x, Z = w(i) / 2 + .1; pn.push([X * Math.cos(a) + Z * Math.sin(a), i * th + 1.15, -X * Math.sin(a) + Z * Math.cos(a), a]); } } k.inst(new T.BoxGeometry(2.5, 1.3, .3), pal, pn); }
      const ns = 46, sg = []; const L = W / 2 + 4.5; for (let s = 0; s < 4; s++) { const a = s * PI / 2, S = Math.sin(a), C = Math.cos(a); for (let i = 0; i < ns; i++) { const z0 = 9.6, z1 = lerp(L, 10, i / ns), d = z1 - z0; sg.push([(z0 + d / 2) * S, (i + .5) * top / ns, (z0 + d / 2) * C, a, 1, 1, d]); }
        for (const e of [-1, 1]) { const o = k.add(prism([[9.4, 0], [L + .7, 0], [L + .7, .9], [10, top + .5], [9.4, top + .5]], 1.2), pal, 0, 0, 0, a - PI / 2); o.position.set(e * 5.2 * C, 0, -e * 5.2 * S); if (!s) { k.box(1.7, 1.7, 3.2, e * 5.2, 0, L + 2, pal); k.box(1.8, .5, 2, e * 5.2, .5, L + 3, dk); k.box(1.9, .6, 1.4, e * 5.2, 1.5, L + 1.6, lime); } } }
      k.inst(new T.BoxGeometry(9.4, top / ns, 1), lime, sg);
      k.box(15, 1, 15, 0, top, 0, pal); for (let s = 0; s < 4; s++) { const a = s * PI / 2; k.add(arch(13, 5.6, .1, .4, 1, 0), lime, 6.5 * Math.sin(a), top + 1, 6.5 * Math.cos(a), a); k.box(s ? 2.2 : 5.2, 3.8, .3, 6.45 * Math.sin(a), top + 1, 6.45 * Math.cos(a), dk, a); } for (const x of [-.95, .95]) k.cyl(.45, .5, 3.8, x, top + 1, 6.6, pal, 12); k.box(13.6, .6, 13.6, 0, top + 4.8, 0, pal); k.box(12.6, 1.6, 12.6, 0, top + 5.4, 0, lime); k.box(13.4, .5, 13.4, 0, top + 7, 0, pal);
      const co = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 11; j++) { const h = 3.6 + hash(i, j) * 1.6; co.push([58 + i * 3.6, h / 2, -30 + j * 4.4, 0, 1, h, 1]); } k.inst(new T.CylinderGeometry(.62, .66, 1, 12), pal, co); for (let i = 0; i < 4; i++) k.box(26 - i * 4, 2.6, 30 - i * 4, 82, i * 2.6, 30, lime);
      const t1 = [], t2 = [], tr = []; for (let i = 0; i < 1100; i++) { const a = rnd() * 6.283, r = 105 + rnd() * 68, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 3.4 + rnd() * 3.4, y = 5 + rnd() * 5; (i % 2 ? t1 : t2).push([x, y, z, rnd() * 6, s, s * .85, s]); if (r < 112) tr.push([x, y / 2, z, 0, 1, y, 1]); }
      for (const [x, z] of [[-48, 40], [-58, -20], [44, 52], [-40, -56], [36, -60]]) { t1.push([x, 7.5, z, 1, 5.5, 3.6, 5.5], [x + 3, 6.4, z + 2, 2, 3.6, 2.6, 3.6]); tr.push([x, 3, z, 0, 2, 6.5, 2]); }
      const ico = new T.IcosahedronGeometry(1, 1); k.inst(ico, mat('#3f6a2e', { flat: 1, n: .55 }), t1); k.inst(ico, mat('#557f33', { flat: 1, n: .55 }), t2); k.inst(new T.CylinderGeometry(.25, .34, 1, 6), mat('#6b563d'), tr);
      return { sun: 1.0, eye: 1.7, start: [-14, 62, 0, 8], ground: (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return Math.abs(x) < 4.4 && z > 0 && z < L && z > 10 ? clamp((L - z) / (L - 10)) * top : m < 10 ? top + (m < 7.6 ? 1 : 0) : 0; }, ok: (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return Math.hypot(x, z) < 95 && (m > W / 2 + 1.4 && !(Math.min(Math.abs(x), Math.abs(z)) < 6.6 && m < L + 1 && !(z > 0 && Math.abs(x) < 4.4)) || (z > 9 && z < L + 2 && Math.abs(x) < 4.2) || (m < 9.9 && m > 7.4)); },
        tour: [[-46, 3, 74, 0, 11, 0], [-17, 2.4, 52, 0, 12, 0], [0, 4, 40, 0, 20, 0], [0, 29, 24, 0, 27, 0], [40, 42, 26, 0, 14, 0], [66, 12, -2, 0, 12, 0]], spots: [['Foot of the stairs', 1, 1.8, 41, 0, 17, 0], ['Temple platform', 0, 26.8, 8.9, 0, 10, 70], ['Plaza', -36, 1.8, 48, 0, 13, 0]] };
    },

    machu(g) {
      const k = kit(g), gr = mat('#b1aa99', { c: .5, n: .35 }), thatch = mat('#a58449', { n: .5 });
      const bend = z => 8 * Math.sin(z * .03), bump = (x, z, cx, cz, r, h, p = 1.6) => h * Math.exp(-Math.pow(((x - cx) ** 2 + (z - cz) ** 2) / (r * r), p / 2));
      const h = (x, z) => {
        const u = x - bend(z), a = Math.abs(u), n = fbm(x * .05 + 3, z * .05);
        let y = 40 + smooth(4, 20, u) * -3 + smooth(-6, -18, u) * 4; if (a > 21 && a < 48) y -= Math.floor((a - 21) / 3) * 2.4 + 2.4 * smooth(.75, 1, ((a - 21) / 3) % 1); if (a >= 48) y = 40 - 21.6 - (a - 48) * 1.35 + (n - .5) * 22;
        const along = smooth(-34, -50, z) + smooth(62, 88, z); if (along) y = lerp(y, Math.min(y, 34) - 10 * smooth(-40, -110, z) + (n - .5) * 14 + smooth(62, 120, z) * 46 * Math.exp(-((a / 40) ** 2)), along);
        y = Math.max(y, -60 + n * 24); y += bump(x, z, 6, -88, 25, 74, 1.7) * (.86 + n * .28) + bump(x, z, -24, -64, 11, 24); return y;
      };
      k.terrain(320, 256, h, (c, x, y, z, n) => { c.set('#5f8a3a').lerp(new T.Color('#7fa348'), noise(x * .2, z * .2)).lerp(new T.Color('#8d8a78'), smooth(.8, .55, n)); if (Math.abs(x - bend(z)) > 48 || z < -46) c.set('#48703a').lerp(new T.Color('#7f7a69'), smooth(.62, .38, n)); }, mat('#fff', { vc: 1, flat: 1, n: .4 }), 0, 0);
      const far = []; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283 + rnd() * .15, r = 235 + rnd() * 150, s = 62 + rnd() * 52; far.push([Math.cos(a) * r, -52 + s * .45, Math.sin(a) * r, rnd() * 6, s * 1.25, s * (.95 + rnd() * .5), s]); }
      { const q = new T.LatheGeometry(catm([[1.25, -.7], [.95, -.3], [.66, .15], [.4, .5], [.18, .68], [0, .74]], 14), 26), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), f = .72 + noise(x * 4 + 9, z * 4 + y * 3) * .6; p.setX(i, x * f); p.setZ(i, z * f); } q.computeVertexNormals(); k.inst(q, mat('#4a6b52', { flat: 1, n: .35, side: T.DoubleSide }), far).castShadow = false; }
      const long = [], gab = [], roof = [], w = 4.6, d = 3.4; const house = (x, z, ry, s, r) => { const y = h(x, z) - .5, c = Math.cos(ry), q = Math.sin(ry), at = (X, Z) => [x + (X * c + Z * q) * s, z + (-X * q + Z * c) * s]; for (const e of [-1, 1]) { let p = at(0, e * d / 2); long.push([p[0], y + 1.35 * s, p[1], ry, w * s, 2.7 * s, .5 * s]); p = at(e * w / 2, 0); gab.push([p[0], y, p[1], ry + PI / 2, s, s, s]); } if (r) roof.push([x, y + 2.5 * s, z, ry + PI / 2, s, s, s]); };
      for (let z = -32; z < 58; z += 5.4) for (const u of [-17, -11.4, 11, 16.4]) { if (hash(u, z) < .2) continue; const X = u + bend(z); house(X, z, bend(z) * .01 + (hash(z, u) < .3 ? PI / 2 : 0), .82 + hash(u, z * 2) * .3, hash(z + 1, u) > .86); }
      k.inst(new T.BoxGeometry(1, 1, 1), gr, long); k.inst(prism([[-1.95, 0], [1.95, 0], [1.95, 2.6], [0, 4.7], [-1.95, 2.6]], .5), gr, gab); k.inst(prism([[-2.3, 0], [2.3, 0], [0, 2.6]], 5.4), thatch, roof);
      { const x = -13 + bend(22), y = h(x, 22); k.cyl(4.2, 4.4, 3.2, x + 1, y - .4, 22, gr, 24); k.box(1.5, 1.8, 1.2, -16 + bend(-20), h(-16 + bend(-20), -20) + 1.4, -20, gr); }
      const lp = []; for (let i = 0; i < 6; i++) { const z = 4 + rnd() * 34, x = bend(z) + (rnd() - .5) * 11; const o = new T.Group(), q = kit(o), f = mat(i % 2 ? '#efe3cc' : '#a9764c'); q.box(1.3, .7, .55, 0, .8, 0, f); for (const a of [-.45, .45]) for (const b of [-.18, .18]) q.box(.15, .8, .15, a, 0, b, f); q.box(.26, 1.1, .28, .6, 1.2, 0, f); q.box(.5, .28, .28, .75, 2.2, 0, f); o.position.set(x, h(x, z), z); o.rotation.y = rnd() * 6; g.add(o); lp.push(o); }
      const tr = []; for (let i = 0; i < 1500; i++) { const x = (rnd() - .5) * 250, z = (rnd() - .5) * 250, u = Math.abs(x - bend(z)); if (u < 50 && z > -46 && z < 66) continue; const s = 1 + rnd() * 1.6; tr.push([x, h(x, z) + s * .5, z, 0, s, s * 1.1, s]); } k.inst(new T.IcosahedronGeometry(1, 0), mat('#38602f', { flat: 1, n: .5 }), tr);
      k.clouds(46, i => { const a = rnd() * 6.283, r = 78 + rnd() * 120; return [Math.cos(a) * r, 2 + rnd() * 26, Math.sin(a) * r, 52 + rnd() * 52]; });
      return { sun: 2.2, eye: 1.7, start: [bend(46), 46, 0, 6], ground: h, ok: (x, z) => Math.abs(x - bend(z)) < 8.4 && z > -32 && z < 60,
        tour: [[-44, 80, 96, 4, 40, -20], [-24, 58, 66, 6, 42, -40], [bend(40), 44, 40, 4, 48, -60], [bend(8), 42.4, 8, 6, 60, -80], [38, 52, 4, -8, 40, 10], [58, 86, 62, 0, 42, -24]], spots: [['Main plaza', bend(18), 42, 18, 6, 56, -80], ['Upper terraces', -34, 56, 62, 5, 44, -30], ['Eastern quarter', 21, 42, 30, -14, 44, 0]] };
    },

    rio(g) {
      const k = kit(g), conc = mat('#cfc8bb', { n: .18, c: .8 }), rock = mat('#7d776a', { n: .5, flat: 1 });
      const pk = (x, z, cx, cz, r, h, p = 2) => h * Math.exp(-((Math.hypot(x - cx, z - cz) / r) ** p));
      const h = (x, z) => { const n = fbm(x * .03 + 2, z * .03 + 7), coast = z + 74 + 22 * Math.sin(x * .025) + 9 * Math.sin(x * .07); let y = lerp(-9, 2.2, smooth(-9, 9, coast)); const l = smooth(0, 60, coast); y += pk(x, z, 0, 0, 33, 78, 1.5) * (.9 + n * .2) + l * (pk(x, z, 70, 58, 46, 52, 1.8) + pk(x, z, -78, 40, 50, 60, 1.8) + pk(x, z, 0, 80, 60, 44) + pk(x, z, -120, -10, 30, 36)) * (.7 + n * .6); const d = Math.hypot(x, z); if (d < 11) y = lerp(80, y, smooth(7.6, 11, d)); return y; };
      k.terrain(420, 230, h, (c, x, y, z, n) => { c.set('#3f6d39').lerp(new T.Color('#5c8740'), noise(x * .15, z * .15)).lerp(new T.Color('#85806f'), smooth(.62, .4, n)); if (y < 3.4) c.set(y < 1.2 ? '#e6d3a4' : '#8f9a78'); }, mat('#fff', { vc: 1, flat: 1, n: .4 }));
      const w = new T.Mesh(new T.PlaneGeometry(1500, 1500).rotateX(-PI / 2), waterM()); w.position.y = 0; g.add(w);
      const hump = (x, z, a, b, c) => { const q = new T.IcosahedronGeometry(1, 4), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const f = .9 + noise(p.getX(i) * 3 + 5, p.getY(i) * 2 + p.getZ(i) * 3) * .22; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } q.computeVertexNormals(); k.add(q, rock, x, 0, z).scale.set(a, b, c); };
      hump(74, -148, 17, 44, 14); hump(50, -132, 15, 22, 12); hump(104, -138, 16, 11, 12); hump(-70, -230, 44, 34, 26); hump(10, -290, 60, 26, 30); hump(130, -260, 50, 42, 34); hump(-160, -200, 40, 24, 30);
      const c1 = [], c2 = []; for (let i = 0; i < 3600; i++) { const x = (rnd() - .5) * 330, z = -96 + rnd() * 90, y = h(x, z); if (y < 1.7 || y > 11) continue; const s = 1.2 + rnd() * 1.6, t = 2 + rnd() * rnd() * 11; (rnd() < .6 ? c1 : c2).push([x, y + t / 2 - .5, z, noise(x * .03, z * .03) * 3, s, t, s]); }
      const bx = new T.BoxGeometry(1, 1, 1), wm = (c) => { const m = mat(c, { n: .1 }), f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.uniforms.night = U.night; s.fragmentShader = 'uniform float night;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `vec3 wc=floor(vec3(vW.x*2.4,vW.y*1.7,vW.z*2.4));vec3 wf=fract(vec3(vW.x*2.4,vW.y*1.7,vW.z*2.4));float on=step(.45,h3(wc+.5))*step(.3,wf.y)*(1.-clamp(fwidth(vW.y)*2.2,0.,1.));totalEmissiveRadiance+=vec3(1.,.66,.32)*on*night*1.1;diffuseColor.rgb*=.78+.22*step(.35,wf.y);`); }; m.customProgramCacheKey = () => 'city'; return m; };
      k.inst(bx, wm('#ece3d3'), c1); k.inst(bx, wm('#d2a684'), c2);
      const tr = []; for (let i = 0; i < 3400; i++) { const a = rnd() * 6.283, r = 13 + rnd() * 130, x = Math.cos(a) * r, z = Math.sin(a) * r, y = h(x, z); if (y < 9 || y > 73) continue; const s = 1.1 + rnd() * 1.6; tr.push([x, y + s * .4, z, 0, s, s, s]); } k.inst(new T.IcosahedronGeometry(1, 0), mat('#34612f', { flat: 1, n: .55 }), tr);
      // Summit platform. The statue itself is left out: a beam marks its place.
      k.cyl(8.6, 9.6, 5, 0, 76, 0, conc, 40); { const o = k.lathe([[8.2, 0], [8.2, 1], [8.5, 1], [8.5, 0]], 0, 81, 0, conc, 40, 0); o.material = mat('#cfc8bb', { side: T.DoubleSide }); } k.box(4, 1, 4, 0, 81, 0, conc); k.box(2.8, 4.4, 2.8, 0, 82, 0, mat('#4c4743', { n: .3 })); k.box(3.2, .4, 3.2, 0, 86.4, 0, conc);
      for (let i = 0; i < 22; i++) k.box(5, .5, 1.4, 0, 80.5 - i * .5, 9.5 + i * 1.1, conc);
      const bm = new T.Mesh(new T.CylinderGeometry(1.1, .8, 60, 32, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { night: U.night }, vertexShader: 'varying float y;varying vec3 n,v;void main(){y=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float y;varying vec3 n,v;uniform float night;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.5);gl_FragColor=vec4(vec3(1.,.86,.66)*pow(1.-y,3.)*f*(.22+night*.3),1.);}' })); bm.position.y = 116.8; g.add(bm);
      k.clouds(16, i => { const a = -.4 - i * .17, r = 110 + rnd() * 120; return [Math.cos(a) * r, 34 + rnd() * 20, Math.sin(a) * r, 50 + rnd() * 40]; });
      return { sun: 2.5, eye: 1.7, start: [5.5, 4, -25, 0], ground: () => 81, ok: (x, z) => { const d = Math.hypot(x, z); return d < 7.7 && (Math.abs(x) > 2.4 || Math.abs(z) > 2.4); },
        tour: [[46, 96, 54, 0, 82, -6], [30, 92, 24, 0, 84, -8], [15, 90, 13, -4, 78, -50], [-16, 95, 11, 16, 62, -90], [-40, 104, 6, 20, 66, -60], [34, 118, 64, 6, 64, -50]], spots: [['Bay side rail', 3, 83, -6.4, 40, 40, -140], ['Summit steps', 0, 83, 7.4, 0, 88, 0], ['City side', -6.6, 83, -2.6, -70, 30, -90]] };
    }
  };

  // ---- shared sky, sun and lamps -------------------------------------------------
  const scene = new T.Scene(), groups = {}, info = {};
  const hemi = new T.HemisphereLight('#fff', '#8a7050', .6), sun = new T.DirectionalLight('#fff', 2); scene.add(hemi, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 420 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12;
  const sky = new T.Mesh(new T.SphereGeometry(900, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,sunC;uniform float night,time;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
      void main(){vec3 n=normalize(d);float y=abs(n.y);vec3 c=mix(hor,top,pow(clamp(y*1.25,0.,1.),.62));float s=max(dot(vec3(n.x,y,n.z),sun),0.);
      c+=sunC*(pow(s,900.)*4.+pow(s,14.)*.22)*(1.-night);
      vec3 g=n*150.,i=floor(g);float r=h(i);float st=step(.991,r)*smoothstep(.42,.05,length(fract(g)-.5));c+=st*night*(.55+.45*sin(time*2.+r*900.))*smoothstep(0.,.25,y);
      vec3 m=normalize(vec3(-sun.x,.5,-sun.z));c+=vec3(.9,.92,.85)*smoothstep(.99935,.9995,dot(n,m))*night*night;gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      }` })); sky.frustumCulled = false; scene.add(sky); scene.fog = new T.FogExp2('#fff', .004);
  // hour, zenith, horizon, sun colour, sun strength, ambient strength, night
  const KEY = [[0, '#050d1c', '#16283a', '#8fa8c8', .5, .3, 1], [4.8, '#0a1830', '#3b3a4c', '#8fa8c8', .5, .32, .9], [6, '#3d6385', '#f2a27a', '#ffb27a', 1.7, .5, .22], [7.5, '#4f8fbb', '#f6d3a8', '#ffd3a0', 2.6, .62, 0], [12, '#2f7fbe', '#cfe2e6', '#fff3df', 3, .75, 0], [16.5, '#4085b5', '#f3dcb4', '#ffdca8', 2.7, .65, 0], [18, '#3f5580', '#f58d5c', '#ff9857', 1.9, .5, .15], [19.2, '#1c2748', '#8a4d58', '#b58a92', .6, .36, .75], [21, '#070f20', '#1b2c40', '#8fa8c8', .5, .3, 1], [24, '#050d1c', '#16283a', '#8fa8c8', .5, .3, 1]].map(k => [k[0], ...[1, 2, 3].map(i => new T.Color(k[i]).convertSRGBToLinear()), k[4], k[5], k[6]]);
  let cur = null, hour = -1;
  function setHour(h) {
    if (!cur || h === hour) return; hour = h; let i = 0; while (KEY[i + 1][0] < h) i++; const a = KEY[i], b = KEY[i + 1], t = (h - a[0]) / (b[0] - a[0]);
    U.top.value.lerpColors(a[1], b[1], t); U.hor.value.lerpColors(a[2], b[2], t); U.sunC.value.lerpColors(a[3], b[3], t); const n = U.night.value = lerp(a[6], b[6], t);
    let e = (h - 6) / 12 * PI; const day = h > 5.4 && h < 18.6; if (!day) e = 1.0; const az = info[cur].sun + (day ? (h - 12) / 12 * 2.1 : 2.6), el = Math.max(.09, Math.sin(e)) * 1.05;
    U.sun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize(); sun.color.copy(U.sunC.value); sun.intensity = lerp(a[4], b[4], t);
    hemi.color.copy(U.top.value).lerp(new T.Color('#fff'), .45 * (1 - n) + .12); hemi.groundColor.copy(U.hor.value).lerp(new T.Color('#7a6248'), .5); hemi.intensity = lerp(a[5], b[5], t) * (1 + n * .9);
    scene.fog.color.copy(U.hor.value); glows.forEach(([m, k, d]) => m.emissiveIntensity = k * Math.max(n, d)); const l = groups[cur].userData.lamps; if (l) l[0].intensity = l[1] * n;
    aim(); dirty = true;
  }
  let dirty = true; const FOG = { taj: .0036, wall: .0042, petra: .0035, colosseum: .0036, chichen: .0034, machu: .0033, rio: .0026 }, C = { wall: [14, 26, 6], rio: [0, 60, -20], petra: [0, 10, 26], taj: [0, 6, 24], machu: [0, 40, 0] };
  function aim() { const c = C[cur] || [0, 4, 0]; sun.target.position.set(...c); sun.position.copy(U.sun.value).multiplyScalar(200).add(sun.target.position); }
  function build(id) { if (groups[id]) return; seed = 42; const g = groups[id] = new T.Group(); info[id] = B[id](g); g.visible = false; scene.add(g);
    const v = i => info[id].tour.map(p => new T.Vector3(p[i], p[i + 1], p[i + 2])); info[id].pos = new T.CatmullRomCurve3(v(0), false, 'centripetal'); info[id].look = new T.CatmullRomCurve3(v(3), false, 'centripetal'); }
  function use(id) { build(id); if (cur === id) return; if (cur) groups[cur].visible = false; cur = id; groups[id].visible = true; scene.fog.density = U.fogD.value = FOG[id]; const h = hour; hour = -1; setHour(h < 0 ? 9 : h); dirty = true; }
  return { scene, use, build, setHour, info, get current() { return cur; }, render(r, cam, t) { U.time.value = t; sky.position.copy(cam.position); const k = cur && groups[cur].userData.tick; if (k) k(t); r.shadowMap.autoUpdate = false; if (dirty) { r.shadowMap.needsUpdate = true; dirty = false; } r.render(scene, cam); }, clamp, lerp, smooth };
})();
