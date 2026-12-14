import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { refs } from '../store/refs'
import { useGameStore } from '../store/gameStore'
import { prefersReducedMotion } from '../utils/capabilities'
import { subscribeMagicText, type MagicTextEvent, type MagicTextKind } from './magicTextEvents'

const COPY: Record<'en' | 'zh', Record<MagicTextKind, string>> = {
  en: { coin: 'One chance', aim: 'Now', hold: 'Hold', pity: 'I will hold it this time', slipEccentric: 'Too far', slipFast: 'Too fast', slipWeak: 'Too weak', success: 'Yours' },
  zh: { coin: '只有一次机会', aim: '就是现在', hold: '抓紧了', pity: '这一次，我会抓紧它', slipEccentric: '偏得太远', slipFast: '你太急了', slipWeak: '爪力不足', success: '它属于你' },
}

interface TextAsset {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  texture: THREE.CanvasTexture
  text: string
  chinese: boolean
  particles: Float32Array
  palette: InkPalette
}

interface InkPalette { ink: string; edge: string; glow: string; spark: string }

const GOLD_INK: InkPalette = { ink: '#fff1bd', edge: 'rgba(87, 48, 10, .9)', glow: 'rgba(255, 195, 80, .62)', spark: '#ffd66b' }
const MOON_INK: InkPalette = { ink: '#f4f2ff', edge: 'rgba(49, 38, 88, .9)', glow: 'rgba(158, 175, 255, .58)', spark: '#cbd7ff' }
const VIOLET_INK: InkPalette = { ink: '#f5eaff', edge: 'rgba(54, 29, 81, .9)', glow: 'rgba(173, 132, 222, .56)', spark: '#d7b5ff' }

function paletteFor(kind: MagicTextKind): InkPalette {
  if (kind === 'success' || kind === 'coin') return GOLD_INK
  if (kind === 'aim' || kind === 'hold') return MOON_INK
  return VIOLET_INK
}

function setupInk(ctx: CanvasRenderingContext2D, chinese: boolean): void {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = chinese ? '400 104px MagicHan, cursive' : '700 118px MagicHand, cursive'
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'
}

function drawInk(asset: TextAsset, progress: number): void {
  const { ctx, canvas, text, chinese, texture } = asset
  ctx.clearRect(0, 0, canvas.width, canvas.height); setupInk(ctx, chinese)
  const count = Math.ceil(text.length * progress)
  const visible = text.slice(0, count)
  const partial = text.length * progress - Math.floor(text.length * progress)
  ctx.save(); ctx.shadowColor = asset.palette.glow; ctx.shadowBlur = 34
  ctx.lineWidth = 7; ctx.strokeStyle = asset.palette.edge; ctx.strokeText(visible, 512, 128)
  ctx.fillStyle = asset.palette.ink; ctx.fillText(visible, 512, 128)
  // A living quill point at the end of the current stroke.
  if (progress < 1 && visible) {
    const width = ctx.measureText(visible).width
    const x = 512 - ctx.measureText(text).width / 2 + width
    ctx.beginPath(); ctx.arc(x, 132 + Math.sin(progress * 40) * 5, 5 + partial * 3, 0, Math.PI * 2)
    ctx.fillStyle = asset.palette.spark; ctx.fill()
  }
  ctx.restore(); texture.needsUpdate = true
}

function makeTextAsset(text: string, kind: MagicTextKind): TextAsset {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256
  const ctx = canvas.getContext('2d')!; const chinese = /[\u3400-\u9fff]/.test(text)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace; texture.minFilter = THREE.LinearFilter; texture.generateMipmaps = false
  const asset: TextAsset = { canvas, ctx, texture, text, chinese, particles: new Float32Array(0), palette: paletteFor(kind) }
  drawInk(asset, 1)
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const sampled: number[] = []
  for (let y = 28; y < 228; y += 7) for (let x = 30; x < 994; x += 7) {
    if (pixels[(y * canvas.width + x) * 4 + 3] > 80 && sampled.length < 1050) {
      sampled.push((x / 1024 - .5) * 1.5, (.5 - y / 256) * .38, (Math.random() - .5) * .025)
    }
  }
  asset.particles = new Float32Array(sampled)
  return asset
}

/** The machine's world-space voice: a quill writes, the ink burns, then spirals into the cabinet. */
export function MagicText() {
  const language = useGameStore((s) => s.settings.language)
  const enabled = useGameStore((s) => s.settings.magicText)
  const [fontReady, setFontReady] = useState(false)
  const [active, setActive] = useState<MagicTextEvent | null>(null)
  const activeRef = useRef<MagicTextEvent | null>(null), queue = useRef<MagicTextEvent[]>([])
  const startedAt = useRef(0), lastReveal = useRef(-1)
  const sprite = useRef<THREE.Sprite>(null), material = useRef<THREE.SpriteMaterial>(null)
  const points = useRef<THREE.Points>(null), pointMaterial = useRef<THREE.PointsMaterial>(null)
  const reduced = useMemo(prefersReducedMotion, [])

  useEffect(() => {
    const faces = [
      new FontFace('MagicHand', `url(${import.meta.env.BASE_URL}fonts/DancingScript.ttf)`, { weight: '400 700' }),
      new FontFace('MagicHan', `url(${import.meta.env.BASE_URL}fonts/MaShanZheng-subset.ttf)`, { weight: '400' }),
    ]
    Promise.all(faces.map((face) => face.load())).then((loaded) => {
      loaded.forEach((face) => document.fonts.add(face)); setFontReady(true)
    }).catch(() => setFontReady(true))
  }, [])
  const show = (event: MagicTextEvent | null) => {
    activeRef.current = event; startedAt.current = performance.now(); lastReveal.current = -1; setActive(event)
    if (import.meta.env.DEV) (window as unknown as { __magicTextActive?: string | null }).__magicTextActive = event?.kind ?? null
  }
  useEffect(() => subscribeMagicText((event) => {
    if (!useGameStore.getState().settings.magicText) return
    const current = activeRef.current
    if (!current) show(event)
    else if (event.priority > current.priority) { queue.current.unshift(current); show(event) }
    else { queue.current.push(event); queue.current.sort((a,b) => b.priority-a.priority); queue.current.length=Math.min(queue.current.length,4) }
  }), [])
  useEffect(() => { if (!enabled) { queue.current=[]; show(null) } }, [enabled])

  const asset = useMemo(() => active && fontReady ? makeTextAsset(COPY[language][active.kind], active.kind) : null, [active, language, fontReady])
  useEffect(() => () => asset?.texture.dispose(), [asset])

  useFrame(() => {
    if (!active || !asset || !sprite.current || !material.current) return
    const elapsed=performance.now()-startedAt.current, total=reduced?Math.min(950,active.duration):active.duration
    const t=THREE.MathUtils.clamp(elapsed/total,0,1), reveal=THREE.MathUtils.smoothstep(t,0,reduced?.05:.4)
    const burn=THREE.MathUtils.smoothstep(t,reduced?.82:.75,1), pulse=.96+Math.sin(elapsed*.008)*.04
    if (Math.abs(reveal-lastReveal.current)>.025) { drawInk(asset,reveal); lastReveal.current=reveal }
    material.current.opacity=(1-burn)*pulse; material.current.color.set('#ffffff')
    const long=asset.chinese?asset.text.length>7:asset.text.length>12
    const baseWidth=active.kind==='coin'?(asset.chinese?.76:.5):(long?1.65:(asset.chinese?.96:1.05))
    const baseHeight=active.kind==='coin'?(asset.chinese?.22:.15):(long?.44:(asset.chinese?.36:.34))
    sprite.current.scale.set(baseWidth*(1-burn*.82),baseHeight*(1+burn*.2),1)
    if(active.anchor==='claw') sprite.current.position.set(refs.clawPos.x,refs.clawPos.y+.38-burn*.18,refs.clawPos.z+.02)
    else if(active.anchor==='chute') {
      if(active.kind==='coin') sprite.current.position.set(-.2,-.28-burn*.12,1.42)
      else sprite.current.position.set(.48+burn*.08,.2-burn*.2,.98)
    }
    else sprite.current.position.set(0,.72-burn*(active.exit==='fall'?.42:.16),.9)

    if(points.current && pointMaterial.current) {
      const attr=points.current.geometry.getAttribute('position') as THREE.BufferAttribute
      const arr=attr.array as Float32Array, src=asset.particles
      const spiral=burn*burn, count=Math.min(arr.length,src.length)
      for(let i=0;i<count;i+=3){
        const x=src[i],y=src[i+1],angle=burn*7+x*5
        const collapse=1-spiral*.92
        arr[i]=x*collapse+Math.cos(angle)*spiral*.08
        arr[i+1]=y*collapse+Math.sin(angle)*spiral*.08-burn*.12
        arr[i+2]=src[i+2]+Math.sin(angle*1.7)*spiral*.08
      }
      attr.needsUpdate=true; points.current.position.copy(sprite.current.position); points.current.scale.copy(sprite.current.scale)
      pointMaterial.current.color.set(asset.palette.spark)
      pointMaterial.current.opacity=Math.sin(Math.PI*burn)*.9; pointMaterial.current.size=.018+burn*.025
    }
    if(t>=1) show(queue.current.shift()??null)
  })

  if(!active||!asset||!enabled) return null
  return <>
    <sprite ref={sprite} renderOrder={40} frustumCulled={false}>
      <spriteMaterial ref={material} key={active.id} map={asset.texture} transparent depthWrite={false} depthTest={false} toneMapped={false} blending={THREE.AdditiveBlending} />
    </sprite>
    {asset.particles.length>0 && <points ref={points} renderOrder={41} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[asset.particles.slice(),3]} /></bufferGeometry>
      <pointsMaterial ref={pointMaterial} color="#ffd257" size={.02} transparent opacity={0} depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} />
    </points>}
  </>
}
