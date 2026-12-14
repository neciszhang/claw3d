import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { refs } from '../store/refs'
import { prefersReducedMotion } from '../utils/capabilities'
import { CabinetGlass } from './CabinetGlass'

const cream = '#fff0c7', apricot = '#ff9747', plum = '#451f40', rose = '#ff5871', mint = '#38c6b8'

// Bake the molded shell and all its small details into a single vertex-colored mesh.
function sculpt(head: boolean) {
  const parts: THREE.BufferGeometry[] = []
  function add(g: THREE.BufferGeometry, tint: string, x:number,y:number,z:number,angle=0) {
    const color = new THREE.Color(tint)
    const attr = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,color.r,color.g,color.b)
    g.setAttribute('color',attr)
    parts.push(g.rotateZ(angle).translate(x,y,z))
  }
  const box = (color:string,x:number,y:number,z:number,w:number,h:number,d:number,r:number,angle=0) =>
    add(new RoundedBoxGeometry(w,h,d,3,r),color,x,y,z,angle)
  const oval = (color:string,x:number,y:number,z:number,w:number,h:number,d:number,angle=0) =>
    add(new THREE.SphereGeometry(1,24,14).scale(w,h,d).toNonIndexed(),color,x,y,z,angle)
  if (head) {
    box(apricot,0,0,0,2.13,.89,2.1,.38)
    oval(rose,0,-.32,1.06,.092,.121,.048)
    for(const s of [-1,1]) {
      box(apricot,s*.726,.39,.48,.49,.54,.39,.115,-s*.62)
      box('#ff8081',s*.726,.39,.61,.315,.38,.18,.075,-s*.62)
      oval(cream,s*.17,-.203,1.015,.26,.154,.104,s*.15)
      oval(cream,s*.388,.23,1.001,.096,.042,.052,-s*.24)
      oval('#ff7270',s*.626,-.108,1.033,.123,.06,.024)
      oval(cream,s*.725,-.417,.999,.206,.158,.162)
      for(const dx of [-.06,.06]) oval('#edb68a',s*.725+dx,-.49,1.14,.011,.052,.012)
    }
    oval(plum,0,-.095,1.129,.11,.073,.054)
    oval('#ffe4d7',-.035,-.067,1.178,.022,.009,.006)
  } else {
    box(rose,0,1.963,0,2.07,.155,2.01,.07)
    box(cream,0,1.88,0,1.98,.075,1.96,.03)
    box(mint,0,1.788,-.902,1.85,.14,.09,.034)
    for(const x of [-.924,.924]) for(const z of [-.91,.91]){
      box(cream,x,.85,z,.113,2.08,.113,.052)
      box(apricot,x,.002,z,.148,.24,.148,.046)
    }
    box(cream,0,-1.09,0,2.04,1.04,2.04,.16)
    box(rose,0,-1.47,0,2.08,.24,2.09,.105)
    box(mint,0,-.97,1.01,1.81,.67,.13,.065)
    box(cream,-.431,-.94,1.18,1.09,1.25,.36,.13)
    box(rose,-.427,-.96,1.365,.895,1.03,.025,.012)
    for (const x of [-.2,-.68]) oval(plum,x,-.166,1.18,.153,.043,.153)
    box(apricot,-.436,-.26,1.096,1.18,.175,.61,.085)
    box(mint,-.44,-.35,1.12,1.16,.092,.54,.04)
    box(cream,-.44,-.36,-.017,1.115,.49,1.87,.063)
    box(cream,.47,-.36,-.27,.98,.49,1.28,.04)
    box(cream,.905,-.36,.66,.16,.49,.69,.045)
    box(plum,.49,-.608,.685,.74,.055,.61,.02)
    box(mint,0,-.101,-.26,1.78,.044,1.27,.018)
    box(mint,-.37,-.101,.614,1.046,.044,.5,.018)
    for(const x of [.114,.856]) box(apricot,x,-.366,.957,.09,.51,.1,.04)
    box(apricot,.482,-.625,.966,.83,.077,.077,.033)
    for(let i=0;i<5;i++) box(plum,-.708+.051*i,-.679,1.38,.024,.181,.018,.009,.18)
    box(plum,-.432,-1.16,1.381,.62,.23,.028,.014)
    for(let i=0;i<5;i++) oval(i%2?cream:'#ffbf2d',-.669+.12*i,-1.16,1.39,.037,.037,.023)
    oval(cream,.53,-1.041,1.09,.143,.107,.031)
    for(const s of [-1,1]){
      oval(cream,.53+s*.162,-.94,1.09,.042,.053,.025,-s*.51)
      oval(cream,.53+s*.062,-.864,1.09,.049,.06,.025,-s*.28)
    }
  }
  return mergeGeometries(parts)
}

export function PuppyCabinet() {
  const shell = useMemo(()=>sculpt(false),[])
  const face = useMemo(()=>sculpt(true),[])
  const head = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  useFrame(({clock})=>{
    if (!head.current || !eyes.current || prefersReducedMotion()) return
    const t = clock.elapsedTime
    const age = (performance.now()-refs.successPulseAt)/1000
    const hop = refs.successPulseAt && age < 1 ? Math.sin(age*Math.PI)**2*.12 : 0
    head.current.position.y = 2.407 + .014*Math.sin(t*2) + hop
    eyes.current.scale.y = .08+.92*Math.min(1,Math.abs(t%4.6-2)*9)
    eyes.current.position.x = refs.clawPos.x*.055
  })
  return <>
    <StarShower />
    <mesh geometry={shell} receiveShadow><meshStandardMaterial vertexColors roughness={.46}/></mesh>
    <group ref={head} position-y={2.407}>
      <mesh geometry={face}><meshStandardMaterial vertexColors roughness={.58}/></mesh>
      <group ref={eyes} position-y={.043}>
        {[-1,1].map(s=><group key={s} position={[s*.41,0,1.052]}>
          <mesh scale={[.087,.104,.04]}><sphereGeometry args={[1,20,14]}/><meshBasicMaterial color="#382336" toneMapped={false}/></mesh>
          <mesh position={[-.024,.036,.039]}><sphereGeometry args={[.023,12,8]}/><meshBasicMaterial color="white"/></mesh>
        </group>)}
      </group>
    </group>
    <CabinetGlass />
    <mesh position={[.49,.16,.644]}>
      <boxGeometry args={[.658,.55,.535]}/>
      <meshBasicMaterial color="#bffafa" transparent opacity={.12} depthWrite={false}/>
    </mesh>
  </>
}

function StarShower() {
  const batch = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(()=>new THREE.Object3D(),[])
  const star = useMemo(()=>{
    const shape = new THREE.Shape()
    for (let i=0;i<10;i++) {
      const a = Math.PI/2+i*Math.PI/5
      const r = i%2 ? .48 : 1
      if (i===0) shape.moveTo(0,1)
      else shape.lineTo(r*Math.cos(a),r*Math.sin(a))
    }
    shape.closePath()
    return new THREE.ExtrudeGeometry(shape,{depth:.16,bevelSize:.045,bevelThickness:.055,bevelSegments:1})
  },[])
  const colors = useMemo(()=>['#ffe478','#fff9d0','#ff7994','#7affed'].map(c=>new THREE.Color(c)),[])
  useFrame(()=>{
    const mesh = batch.current
    if (!mesh) return
    const age = (performance.now()-refs.successPulseAt)/1000
    mesh.visible = refs.successPulseAt>0 && age<2.2 && !prefersReducedMotion()
    if (!mesh.visible) return
    const initColors = !mesh.instanceColor
    for(let i=0;i<mesh.count;i++){
      const side = i%2 ? -1 : 1
      const t = Math.max(0,age-(i%7)*.032)
      const speed = 3.7+(i*13%23)*.135
      dummy.position.set(side*(.92+t*(.65+(i*7%11)*.25)),
        -.32+speed*t-3.95*t*t, .88+Math.sin(i*67)*t*1.4)
      dummy.rotation.set(t*2+i,Math.sin(t*5+i),side*t*4+i)
      dummy.scale.setScalar((.049+i%4*.018)*Math.min(1,t*16)*Math.max(0,1-t*.52))
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
      if(initColors) mesh.setColorAt(i,colors[i%4])
    }
    mesh.instanceMatrix.needsUpdate = true
    if (initColors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={batch} args={[star,undefined,52]} frustumCulled={false}>
    <meshBasicMaterial toneMapped={false}/>
  </instancedMesh>
}
