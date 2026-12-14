import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stageGroupRef } from './Stage'
import { TideFloor } from './TideFloor'

// Tile one quarter of the skyline around the playable area.
function skyline() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1280
  const ctx = canvas.getContext('2d')!
  let seed = 73
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const sky = ctx.createLinearGradient(0, 400, 0, 1260)
  sky.addColorStop(0, '#161345')
  sky.addColorStop(.48, '#5144a3')
  sky.addColorStop(.78, '#dc84ba')
  sky.addColorStop(1, '#ff977a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 2048, 1280)
  for (let i = 0; i < 960; i++) {
    const x = rand()*2048, y = rand()*1100
    ctx.fillStyle = i%4 ? '#ffffff80' : '#9befff'
    ctx.fillRect(x,y,2,2)
    if (i%27 === 0) {
      ctx.fillRect(x-4,y,10,1)
      ctx.fillRect(x,y-5,1,12)
    }
  }
  function planet(x:number,y:number,r:number,tilt:number) {
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(tilt)
    function ring(start:number,end:number){
      ctx.strokeStyle = '#ffeec2cb'
      for(const scale of [1.55,1.75]){
        ctx.beginPath()
        ctx.ellipse(0,0,r*scale,r*scale*.24,0,start,end)
        ctx.lineWidth = scale<1.6 ? r*.075 : 1.5
        ctx.stroke()
      }
    }
    ring(Math.PI, Math.PI*2)
    const peach = ctx.createRadialGradient(-r*.45,-r*.66,0,0,0,r*1.25)
    peach.addColorStop(0,'#fffcd2')
    peach.addColorStop(.53,'#ffb889')
    peach.addColorStop(.84,'#ff829b')
    peach.addColorStop(1,'#a453ab')
    ctx.fillStyle = peach
    ctx.shadowColor = '#ff9a99'
    ctx.shadowBlur = 52
    ctx.beginPath()
    ctx.arc(0,0,r,0,Math.PI*2)
    ctx.fill()
    ctx.shadowBlur = 0
    ring(0,Math.PI)
    ctx.restore()
  }
  planet(1560,885,104,-.33)
  planet(634,730,44,.4)
  // Draw continuous banks so the panorama wraps without a visible edge.
  for(let layer=0;layer<4;layer++){
    const bottom = ['#e28aba','#a867be','#7850a9','#413679'][layer]
    const top = ['#fff5c3','#ffc6bc','#f49ebf','#a886d8'][layer]
    const base = 1070 + 56*layer
    const puff = ctx.createLinearGradient(0,base-148,0,base+28)
    puff.addColorStop(0,top)
    puff.addColorStop(.85,bottom)
    ctx.fillStyle = puff
    const lobes = Array.from({length:32},(_,i)=>({
      x:i*64, y:base+37*Math.cos(i*Math.PI/4+layer), r:48+rand()*73,
    }))
    ctx.beginPath()
    for(const {x,y,r} of lobes) for(const offset of [-2048,0,2048]){
      ctx.moveTo(x+offset+r,y)
      ctx.arc(x+offset,y,r,0,Math.PI*2)
    }
    ctx.rect(0,base,2048,360)
    ctx.shadowBlur = 15
    ctx.shadowColor = top
    ctx.fill()
    ctx.shadowBlur = 0
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.repeat.x = 4
  map.offset.x = .5
  return map
}

export function Rooftop() {
  const map = useMemo(skyline, [])
  const group = useRef<THREE.Group>(null)
  useEffect(() => {
    stageGroupRef.current = group.current
    return () => {
      stageGroupRef.current = null
      map.dispose()
    }
  }, [map])
  return <group ref={group}>
    <mesh position-y={5.5}>
      <cylinderGeometry args={[15,15,15,96,1,true]} />
      <meshBasicMaterial side={THREE.BackSide} map={map} fog={false} toneMapped={false} />
    </mesh>
    <TideFloor skyline={map} />
    <mesh position-y={-1.67}>
      <cylinderGeometry args={[2.04,2.1,.1,96]} />
      <meshStandardMaterial color="#584185" />
    </mesh>
    <mesh position={[0,-1.618,.1]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[3.65,3.65]}/>
      <shaderMaterial transparent depthWrite={false}
        vertexShader={`varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
        fragmentShader={`varying vec2 v; void main(){
          vec2 p=max(abs(v-.5)-.235,0.);
          gl_FragColor=vec4(.09,.04,.22,.72*exp(-85.*dot(p,p)));
        }`}/>
    </mesh>
    {[1.87,2.04,2.09].map((r,i)=><mesh key={r} position-y={-1.615-i*.032} rotation-x={Math.PI/2}>
      <torusGeometry args={[r,.012,6,96]}/>
      <meshBasicMaterial color={i===1?'#ff60bd':'#72f9ff'} toneMapped={false}/>
    </mesh>)}
    <spotLight position={[0,6,3]} intensity={55} angle={.55} penumbra={.9}/>
    <pointLight position={[0,.62,.68]} intensity={1.05} color="#ffe0c5" distance={2.2}/>
  </group>
}
