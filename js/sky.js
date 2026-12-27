// FlyDav Lucknow - sky dome with a broken cloud deck, aerial-perspective haze and the lens pass
import * as THREE from 'three';

// far land turns blue first, then pales into the horizon colour. Must run before any material compiles.
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
  'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
  `vec3 hazeCol = mix( fogColor * vec3( 0.50, 0.68, 1.02 ), fogColor, smoothstep( 0.30, 0.95, fogFactor ) );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, hazeCol, fogFactor );`);

export function createSky(lowq) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    defines: { OCTAVES: lowq ? 4 : 5 },
    uniforms: {
      sunPosition: { value: new THREE.Vector3(-0.9, 0.34, 0.25).normalize() },
      uHorizon: { value: new THREE.Color(0.70, 0.71, 0.70) },
      uZenith: { value: new THREE.Color(0.030, 0.090, 0.27) }, uMid: { value: new THREE.Color(0.13, 0.28, 0.58) },
      uWarm: { value: new THREE.Color(1.0, 0.82, 0.58) },
      uLit: { value: new THREE.Color(1.0, 0.94, 0.86) }, uDim: { value: new THREE.Color(0.25, 0.32, 0.46) },
      uCover: { value: 0.55 }, uTime: { value: 0 }, uStars: { value: 0 }, uHaze: { value: 0 }, uFlash: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunPosition, uHorizon, uZenith, uMid, uWarm, uLit, uDim;
      uniform float uCover, uTime, uStars, uHaze, uFlash;
      varying vec3 vDir;
      float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float noise( vec2 p ) {
        vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y );
      }
      float fbm( vec2 p ) {
        float v = 0.0, a = 0.5;
        for ( int i = 0; i < OCTAVES; i ++ ) { v += a * noise( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p; a *= 0.52; }
        return v;
      }
      // altocumulus: small puffs, gathered into larger banks
      float deck( vec2 p ) {
        float bank = fbm( p / 9000.0 + 7.3 ), puff = fbm( p / 1350.0 );
        float d = puff * 0.54 + bank * 0.64 + ( noise( p / 330.0 ) - 0.5 ) * 0.13;
        float edge = 1.05 - uCover * 0.72;
        return smoothstep( edge, edge + 0.17, d );
      }
      void main() {
        vec3 d = normalize( vDir ), s = normalize( sunPosition );
        float up = max( d.y, 0.0 ), mu = max( dot( d, s ), 0.0 );
        vec3 col = mix( uHorizon, uMid, smoothstep( 0.0, 0.11, up ) );
        col = mix( col, uZenith, smoothstep( 0.14, 0.75, up ) );
        // bright warm band along the horizon on the sun's side
        float side = max( dot( normalize( d.xz + 0.0001 ), normalize( s.xz + 0.0001 ) ), 0.0 );
        col += uWarm * pow( side, 2.0 ) * ( 1.0 - smoothstep( 0.0, 0.12, up ) ) * 0.55 * vec3( 1.0, 0.82, 0.55 );
        col += uWarm * ( pow( mu, 5.0 ) * 0.20 + pow( mu, 40.0 ) * 0.45 ) * smoothstep( -0.02, 0.06, d.y );
        col += uWarm * smoothstep( 0.99955, 0.9998, mu ) * 14.0 * step( -0.02, s.y );

        if ( uStars > 0.001 && d.y > 0.02 ) {
          vec3 q = d * 210.0, i = floor( q );
          float h = fract( sin( dot( i, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
          float star = step( 0.992, h ) * smoothstep( 0.42, 0.08, length( fract( q ) - 0.5 ) );
          col += vec3( 0.75, 0.82, 1.0 ) * star * uStars * smoothstep( 0.02, 0.3, d.y ) * ( 0.25 + 1.3 * fract( h * 91.7 ) );
          // the moon
          float m = dot( d, normalize( vec3( 0.35, 0.55, -0.76 ) ) );
          col += vec3( 0.80, 0.83, 0.92 ) * uStars * ( smoothstep( 0.99985, 0.9999, m ) * 1.6 + pow( max( m, 0.0 ), 900.0 ) * 0.12 );
        }

        if ( d.y > 0.002 ) {
          vec2 sunXZ = normalize( s.xz + 0.0001 );
          // high thin streaks
          vec2 hp = cameraPosition.xz + d.xz * ( 9500.0 - cameraPosition.y ) / ( d.y + 0.015 );
          float ci = smoothstep( 0.52, 0.86, fbm( vec2( hp.x / 16000.0 + hp.y / 42000.0, hp.y / 3800.0 ) ) ) * min( uCover * 1.4, 0.55 );
          col = mix( col, uLit * vec3( 0.80, 0.84, 0.92 ), ci * smoothstep( 0.02, 0.2, d.y ) );
          float height = 4600.0 - cameraPosition.y;
          if ( height > 0.0 ) {
            float t = height / ( d.y + 0.012 );
            vec2 p = cameraPosition.xz + d.xz * t + vec2( uTime * 6.0, 0.0 );
            float dens = deck( p );
            if ( dens > 0.001 ) {
              float shade = clamp( 0.62 + ( dens - deck( p + sunXZ * 330.0 ) ) * 1.3 - dens * 0.22, 0.0, 1.0 );
              vec3 cc = mix( uDim, uLit * ( 0.86 + pow( mu, 8.0 ) * 0.9 ), shade );
              float far = smoothstep( 9000.0, 55000.0, t );
              cc = mix( cc, col, far * 0.75 );
              col = mix( col, cc, dens * smoothstep( 0.002, 0.035, d.y ) * min( 1.0, height / 600.0 ) );
            }
          }
        }
        // haze and rain swallow the lower sky
        col = mix( col, uHorizon, uHaze * ( 1.0 - smoothstep( 0.02, 0.55, d.y ) ) );
        col += vec3( 0.55, 0.62, 0.85 ) * uFlash * ( 0.35 + 0.65 * smoothstep( 0.0, 0.4, d.y ) );
        gl_FragColor = vec4( col, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}

// faint smudges and specks on the front element
function dirtTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 576);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) {
    const x = rnd() * 1024, y = rnd() * 576, big = i < 22;
    const r = big ? 18 + rnd() * 55 : 1 + rnd() * 5;
    const a = big ? 0.05 + rnd() * 0.10 : 0.12 + rnd() * 0.35;
    const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.75, `rgba(255,255,255,${a * 0.7})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

// runs after tone mapping, on the finished picture: chromatic aberration, lens dirt, vignette, grain
export function lensShader() {
  return {
    uniforms: { tDiffuse: { value: null }, tDirt: { value: dirtTexture() }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse, tDirt; uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 d = vUv - 0.5; float r2 = dot(d,d);
        vec2 off = d * r2 * 0.009;
        vec3 c = vec3(texture2D(tDiffuse, vUv - off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + off).b);
        float l = dot(c, vec3(0.2126,0.7152,0.0722));
        c = mix(vec3(l), c, 1.07);
        c = mix(c, c*c*(3.0-2.0*c), 0.16);
        c += texture2D(tDirt, vUv).r * smoothstep(0.78, 1.0, l) * 0.13;
        c *= 1.0 - r2 * 0.34;
        c += (fract(sin(dot(vUv*vec2(1271.0,311.0) + uTime, vec2(12.9898,78.233))) * 43758.5453) - 0.5) * 0.022;
        gl_FragColor = vec4(c, 1.0);
      }`,
  };
}
