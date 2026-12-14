import * as THREE from 'three'

const vertex = /* glsl */ `
  varying vec2 pane;
  varying vec3 eye;
  void main() {
    pane = uv;
    vec4 world = modelMatrix * vec4(position,1.);
    // Express the eye vector in each pane's local tangent frame.
    eye = (cameraPosition - world.xyz) * mat3(modelMatrix);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragment = /* glsl */ `
  varying vec2 pane;
  varying vec3 eye;
  float strip(float x,float w,float blur) {
    return 1.-smoothstep(w,w+blur,abs(x));
  }
  void main() {
    vec3 view = normalize(eye);
    float facing = abs(view.z);
    float rim = pow(1.-facing,3.);
    vec2 edge = min(pane,1.-pane);
    float border = min(edge.x,edge.y);
    float bevel = strip(border-.009,.0015,.004);
    float fringe = exp(-border*39.);
    // Reflections of the long studio lights slide across the outer surface.
    float d = pane.x-.51*pane.y + .42*view.x - .22*view.y;
    float light = .19*strip(d+.27,.04,.018) + .15*strip(d+.367,.006,.006)
                + .09*strip(d-.69,.092,.055) + .19*strip(d-.83,.009,.013);
    float shine = light*smoothstep(.14,.72,pane.y) + .35*bevel;
    vec3 ice = mix(vec3(.28,.88,1.),vec3(1.,.79,.93),pane.y);
    vec3 color = ice;
    float alpha = .034 + .22*rim + .23*fringe;
    if (view.z > 0.) {
      color = mix(ice,vec3(1.),smoothstep(.03,.23,shine));
      alpha += shine;
    } else {
      // Keep the view through the cabinet clear against the moving water.
      color = mix(vec3(.028,.052,.14),vec3(.17,.16,.38),pane.y);
      color = mix(color,ice,.45*fringe);
      alpha = .4 + .1*fringe;
    }
    gl_FragColor = vec4(color,alpha*smoothstep(.015,.09,facing));
    #include <colorspace_fragment>
  }
`

// Normals point out. Render inner faces first, then the outer reflections.
export function CabinetGlass() {
  return <>{[0,1,2,3].map(i=>{
    const side = i%2 !== 0
    return <group key={i} rotation-y={i*Math.PI/2}>
      {[THREE.BackSide,THREE.FrontSide].map(face=>
        <mesh key={face} position={[0, .875, side ? .924 : .91]}
          renderOrder={face===THREE.BackSide ? 1 : 2}>
          <planeGeometry args={[side ? 1.72 : 1.75, 1.94]}/>
          <shaderMaterial vertexShader={vertex} fragmentShader={fragment}
            transparent depthWrite={false} toneMapped={false} side={face}/>
        </mesh>
      )}
    </group>
  })}</>
}
