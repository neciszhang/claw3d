import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ShaderMaterial, Texture } from 'three'
import { refs } from '../store/refs'
import { useGameStore } from '../store/gameStore'
import { prefersReducedMotion } from '../utils/capabilities'

const vertex = /* glsl */ `
  varying vec3 surface;
  void main() {
    surface = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(surface, 1.);
  }
`

const fragment = /* glsl */ `
  varying vec3 surface;
  uniform sampler2D city;
  uniform float clockTime, pulseAge;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }

  // Intersect the reflected eye ray with the same cylindrical panorama as the sky.
  vec3 reflection(vec2 p, float chop) {
    vec3 ray = surface - cameraPosition;
    vec2 dir = ray.xz / max(.001,length(ray.xz));
    float b = dot(dir,p);
    float travel = sqrt(max(0.,b*b+225.-dot(p,p))) - b;
    vec2 hit = p + dir*travel;
    float u = atan(hit.x,hit.y)*.63661977 + .5;
    float v = (.28 - travel*ray.y/max(.001,length(ray.xz)))/15.;
    vec2 uv = vec2(u,v) + vec2(.035,.13)*chop;
    return texture2D(city,uv).rgb;
  }

  void main() {
    float t = clockTime;
    vec2 p = surface.xz;
    float r = length(p);
    float farFade = 1.-smoothstep(6.,15.,r);
    float drift = noise(p*.76 + vec2(.14,-.19)*t);
    float ripple = noise(p*vec2(3.,17.)+vec2(.5,-1.4)*t+drift*3.)-.5;
    #ifdef FINE_TIDE
      ripple += .4*(noise(p*vec2(9.,44.)+t*1.8)-.5);
    #endif
    float chop = ripple*farFade;
    vec3 col = vec3(.005,.004,.027) + reflection(p,chop)*(.27+.26*chop);
    vec3 cyan = vec3(.03,.76,1.);
    vec3 pink = vec3(1.,.065,.44);
    vec3 violet = vec3(.22,.068,.85);
    // Braided foam ribbons follow the edge of the island.
    float wave = r + drift*1.35 + .22*sin(p.x*2.+p.y+t*.58) + chop*.19;
    float phase = wave*3.8 - t*1.08;
    float crest = .5+.5*cos(phase);
    float filament = .5+.5*cos(phase*2. + drift*7. + t*.7);
    vec3 ink = mix(violet,mix(pink,cyan,smoothstep(-1.,1.,sin(p.x*.82+t*.31))),drift);
    float foam = .16*pow(crest,3.) + .43*pow(crest,28.)*filament
               + .22*pow(filament,24.)*crest;
    col += ink * foam * farFade * (.55+chop);
    col += mix(pink,cyan,smoothstep(-2.,2.,p.x)) * .48 * exp(-abs(r-2.09)*4.);
    #ifdef FINE_TIDE
      vec2 cell = p*8.;
      float seed = hash(floor(cell));
      float point = 1.-smoothstep(0.,.13,length(fract(cell)-.5));
      col += cyan * step(.86,seed)*point*pow(.5+.5*sin(t*2.+seed*90.),4.)*farFade;
    #endif
    // Two expanding fronts, timed to the prize landing.
    if (pulseAge < 4.) {
      float d = r - 2. - pulseAge*3.8 + .2*chop;
      float wake = exp(-abs(d)*6.) + .45*exp(-abs(d+.66)*12.);
      col += mix(vec3(1.,.59,.15),pink,.5+.5*sin(r*1.7))
             * wake * (1.-smoothstep(1.2,3.9,pulseAge))*1.8;
    }
    gl_FragColor = vec4(col,1.);
    #include <colorspace_fragment>
  }
`

export function TideFloor({ skyline }: { skyline: Texture }) {
  const quality = useGameStore(s => s.settings.quality)
  const defines = useMemo(() => quality === 'high' ? { FINE_TIDE: 1 } : {}, [quality])
  const material = useRef<ShaderMaterial>(null)
  const initial = useMemo(() => ({
    city: { value: skyline }, clockTime: { value: 0 }, pulseAge: { value: 5 },
  }), [skyline])
  useFrame((_, dt) => {
    if (!material.current) return
    const uniforms = material.current.uniforms
    const reduced = prefersReducedMotion()
    if (!reduced && useGameStore.getState().status !== 'PAUSED') {
      uniforms.clockTime.value += Math.min(dt,.08)
    }
    uniforms.pulseAge.value = !reduced && refs.successPulseAt > 0
      ? (performance.now()-refs.successPulseAt)/1000 : 5
  })
  return <mesh rotation-x={-Math.PI/2} position-y={-1.72}>
    <circleGeometry args={[15,96]} />
    <shaderMaterial ref={material} key={quality} defines={defines} uniforms={initial}
      vertexShader={vertex} fragmentShader={fragment} toneMapped={false} />
  </mesh>
}
