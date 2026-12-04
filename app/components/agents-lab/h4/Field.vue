<script setup lang="ts">
// Real-time glyph field: noise that resolves into the structure written in the
// sibling [data-island] elements (pass A, then pass B), then dissolves and loops.
const props = withDefaults(defineProps<{ promptA?: string, promptB?: string, latticeA?: string[], latticeB?: string[] }>(), { promptA: '', promptB: '', latticeA: () => [], latticeB: () => [] })
const emit = defineEmits<{ ready: [], typed: [text: string], pass: [pass: number] }>()
const canvas = ref<HTMLCanvasElement>()

const NOISE = '.·:-\'`,;+/\\<>{}[]()=_*~^"|iltrvx'
const LOOP = 19.5

const VS = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`

const FS = `#version 300 es
precision highp float;
uniform sampler2D uAtlas, uLayA, uLayB;
uniform vec2 uRes, uCell, uOrgA, uOrgB, uSlot, uAtlasSize, uGrid;
uniform float uIn, uTime, uA, uB, uChaos, uReach, uAmb, uNoiseK, uFadeY;
uniform int uTrailN;
uniform vec4 uCalm;
uniform vec3 uTrail[12];
uniform vec3 cBg, cNoise, cDot, cDim, cInk, cPri;
out vec4 o;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float glyph(float idx, vec2 f){
  vec2 g=vec2(mod(idx,16.),floor(idx/16.));
  return texture(uAtlas,(g*uSlot+1.+f*uCell)/uAtlasSize).r; }
// x: settle 0..1 behind the front, y: light on the front
vec2 front(vec2 pc, vec2 org, float prog, float wob){
  float s=prog*uReach-(length((pc-org)*vec2(1.,1.35))+wob);
  float live=smoothstep(0.,.04,prog)*(1.-smoothstep(.88,1.,prog));
  float edge=exp(-abs(s)/(uCell.x*1.4))+.22*exp(-max(s,0.)/(uCell.x*9.))*step(0.,s);
  return vec2(clamp(s/(uCell.x*14.),0.,1.), min(edge,1.)*live); }
void main(){
  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 uv=p/uRes, cell=floor(p/uCell), f=fract(p/uCell), pc=(cell+.5)*uCell;
  float h=h21(cell), h2=h21(cell+71.7);
  float wob=(vn(cell*vec2(.05,.16)+3.)-.5)*uCell.x*10.;
  vec2 fa=front(pc,uOrgA,uA,wob), fb=front(pc,uOrgB,uB,-wob);
  bool useB=fb.x>0.;
  float ord=smoothstep(h*.55,h*.55+.45,useB?fb.x:fa.x);
  float dist=0.;
  for(int i=0;i<12;i++){ if(i>=uTrailN) break;
    vec2 d=(p-uTrail[i].xy)/(uCell.x*9.); dist+=exp(-dot(d,d))*exp(-uTrail[i].z*1.6); }
  dist=min(dist,1.);
  ivec2 ci=ivec2(min(cell,uGrid-1.));
  vec4 L=useB?texelFetch(uLayB,ci,0):texelFetch(uLayA,ci,0);
  float tIdx=floor(L.r*255.+.5); int st=int(L.g*255.+.5);
  float flick=(st>0&&st<4)?0.:step(.9992,h21(cell+floor(uTime*2.+h*7.)*.37));
  float chaos=max(max(smoothstep(h2-.15,h2+.15,uChaos*1.3-.15),smoothstep(.15,.6,dist+(h-.5)*.3)),flick);
  ord*=1.-chaos;
  float trans=ord*(1.-ord)*4.;
  float burst=max(fa.y,fb.y);
  bool res=ord>.5;
  vec3 tc=st>=4?cNoise:st==3?cPri:st==2?cInk:cDim;
  bool drawT=res&&st>0;
  float calm=smoothstep(.62,1.08,length((uv-uCalm.xy)/uCalm.zw));
  float lat=st==4?.9:st==5?.5:1.;
  float aT=drawT?glyph(tIdx,f)*lat*(st>=4?calm*uIn:1.):0.;
  float n=vn(cell*vec2(.035,.09)+vec2(uTime*.03,-uTime*.02))*.7+vn(cell*vec2(.11,.28)-uTime*.05)*.3;
  float dens=smoothstep(.38,.8,n);
  float hot=max(trans,burst);
  float tick=floor(uTime*(hot>.1?14.:mix(.7,3.5,h2))+h*9.);
  float amb=res?(st==0?uAmb:0.):1.;
  float occ=drawT?0.:step(h21(cell+floor(tick*.5)*1.7+9.),dens*.6*calm*amb+hot*.9);
  float aN=glyph(224.+floor(h21(cell+tick*.613)*32.),f)*occ*uIn;
  float nI=mix(uNoiseK+.6*dens,1.,hot);
  float r=uCell.y*.045;
  float aD=(1.-smoothstep(r,r+1.,length((f-.5)*uCell)))*step(mod(cell.x,2.),.5);
  aD*=drawT?0.:1.-occ;
  // slow drifting key light, a far plane for half the texture
  vec2 kd=(uv-vec2(.66+.16*sin(uTime*.05),.42+.12*cos(uTime*.07)))*vec2(1.,1.5);
  float key=.45+.6*exp(-dot(kd,kd)*3.);
  float far=(st==0||st>=4)?mix(1.,.55,step(.5,h2)):1.;
  float hair=pow(burst,6.);
  vec3 col=mix(cBg,cPri,burst*.08*calm);
  col=mix(col,cDot,aD*mix(.35,1.,calm)*min(1.,.55+.45*key));
  if(drawT) col=mix(col,mix(mix(tc,cPri,trans*.8),cInk,hair*.5*(st<4?1.:0.)),aT*(st>=4?key*far:.8+.2*key));
  else col=mix(col,mix(cNoise,cPri,min(1.,hair*.8+trans*.5+dist*.35)),aN*nI*key*far*calm*(res?.5:1.));
  col=mix(col,cPri,hair*.1*calm);
  float vig=smoothstep(0.,.1,uv.y)*(1.-smoothstep(uFadeY,uFadeY+.06,uv.y))*smoothstep(0.,.05,uv.x)*(1.-smoothstep(.95,1.,uv.x));
  o=vec4(mix(cBg,col,vig)+(h21(gl_FragCoord.xy)-.5)*.004,1.);
}`

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v < 0.5 ? 4 * v * v * v : 1 - (-2 * v + 2) ** 3 / 2

function timeline(t: number) {
  const A = props.promptA
  const B = props.promptB
  if (t < 0) {
    // entry: the SSR poster's resolved state A, dissolving
    const k = clamp01((t + 1.8) / 1.6)
    return { a: 1, b: 0, c: k * k, typed: A.slice(0, Math.ceil(A.length * (1 - clamp01((t + 0.4) / 0.3)))), pass: -1 }
  }
  // type, a beat, resolve (2.4s), read (4s); then the same for B; then dissolve
  let typed = A.slice(0, typedAt(A, t - 0.15))
  let pass = 0
  if (t >= 8.4) {
    const d = t - 8.4
    if (d < 0.3) {
      typed = A.slice(0, Math.ceil(A.length * (1 - d / 0.3)))
    } else {
      pass = 1
      typed = B.slice(0, typedAt(B, d - 0.5))
      if (t > 19) typed = B.slice(0, Math.ceil(B.length * (1 - clamp01((t - 19) / 0.3))))
    }
  }
  const c = clamp01((t - 18) / 1.4)
  return { a: ease(clamp01((t - 1.8) / 2.4)), b: ease(clamp01((t - 11.4) / 2.4)), c: c * c, typed, pass }
}

// characters typed after `s` seconds: ~33ms a key with a steady, human unevenness
const keys = new Map<string, number[]>()
function typedAt(text: string, s: number) {
  let at = keys.get(text)
  if (!at) {
    let sum = 0
    at = [...text].map((ch, i) => sum += (ch === ' ' ? 0.06 : 0.026) + 0.014 * Math.abs(Math.sin(i * 12.9898) % 1))
    keys.set(text, at)
  }
  let n = 0
  while (n < at.length && at[n]! <= s) n++
  return n
}

let stop: (() => void) | undefined
onBeforeUnmount(() => stop?.())

onMounted(async () => {
  const cv = canvas.value
  const root = cv?.parentElement
  const gl = cv?.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
  if (!cv || !root || !gl) return
  await document.fonts?.ready
  if (!canvas.value) return

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
    return s
  }
  const pg = gl.createProgram()!
  try {
    gl.attachShader(pg, compile(gl.VERTEX_SHADER, VS))
    gl.attachShader(pg, compile(gl.FRAGMENT_SHADER, FS))
  } catch (e) {
    console.warn(e)
    return
  }
  gl.linkProgram(pg)
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) return
  gl.useProgram(pg)
  gl.bindVertexArray(gl.createVertexArray())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)

  const locs: Record<string, WebGLUniformLocation | null> = {}
  const U = (n: string) => (locs[n] ??= gl.getUniformLocation(pg, n))
  const textures = [0, 1, 2].map((unit) => {
    const t = gl.createTexture()!
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, t)
    const filter = unit ? gl.NEAREST : gl.LINEAR
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.uniform1i(U(['uAtlas', 'uLayA', 'uLayB'][unit]!), unit)
    return t
  })
  const upload = (unit: number, internal: number, format: number, w: number, h: number, data: Uint8Array) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]!)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.UNSIGNED_BYTE, data)
  }

  const c2 = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const rgb = (css: string) => {
    c2.clearRect(0, 0, 1, 1)
    c2.fillStyle = '#000'
    c2.fillStyle = css
    c2.fillRect(0, 0, 1, 1)
    const d = c2.getImageData(0, 0, 1, 1).data
    return [d[0]! / 255, d[1]! / 255, d[2]! / 255]
  }

  function colors() {
    const cs = getComputedStyle(root!)
    gl!.uniform3fv(U('cBg'), rgb(cs.backgroundColor))
    for (const [u, v] of [['cNoise', '--f-noise'], ['cDot', '--f-dot'], ['cDim', '--f-dim'], ['cInk', '--f-ink'], ['cPri', '--f-pri']] as const) {
      gl!.uniform3fv(U(u), rgb(cs.getPropertyValue(v).trim()))
    }
    gl!.uniform1f(U('uNoiseK'), Number.parseFloat(cs.getPropertyValue('--f-noise-k')) || 0.25)
  }

  let W = 0
  let H = 0
  let dpr = 1
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = root!.clientWidth
    H = root!.clientHeight
    cv!.width = Math.round(W * dpr)
    cv!.height = Math.round(H * dpr)
    gl!.viewport(0, 0, cv!.width, cv!.height)

    const islands = [...root!.querySelectorAll<HTMLElement>('[data-island]')].filter(e => e.getClientRects().length)
    const cs = getComputedStyle(islands[0]?.querySelector('pre') ?? root!)
    const fs = Number.parseFloat(cs.fontSize) || 12
    const lh = Number.parseFloat(cs.lineHeight) || 18
    const family = cs.fontFamily
    c2.font = `${fs}px ${family}`
    const cw = c2.measureText('0').width
    root!.style.setProperty('--cw', `${cw}px`)
    root!.style.setProperty('--ch', `${lh}px`)

    const cols = Math.ceil(W / cw) + 1
    const rows = Math.ceil(H / lh) + 1
    const layA = new Uint8Array(cols * rows * 2)
    const layB = new Uint8Array(cols * rows * 2)
    const chars = new Map<string, number>()
    const rb = root!.getBoundingClientRect()
    for (const isl of islands) {
      isl.style.transform = ''
      const pa = isl.querySelector<HTMLElement>('[data-pass=a]')
      const pb = isl.querySelector<HTMLElement>('[data-pass=b]')
      if (!pa || !pb) continue
      const r = pa.getBoundingClientRect()
      const x = r.left - rb.left
      const y = r.top - rb.top
      const c0 = Math.round(x / cw)
      const r0 = Math.round(y / lh)
      isl.style.transform = `translate(${c0 * cw - x}px, ${r0 * lh - y}px)`
      for (const [pre, out] of [[pa, layA], [pb, layB]] as const) {
        let c = c0
        let rr = r0
        for (const span of pre.children as HTMLCollectionOf<HTMLElement>) {
          const s = Number(span.dataset.s || 0)
          for (const ch of span.textContent || '') {
            if (ch === '\n') {
              rr++
              c = c0
              continue
            }
            if (s && c >= 0 && rr >= 0 && c < cols && rr < rows) {
              let i = chars.get(ch)
              if (i === undefined) chars.set(ch, i = Math.min(chars.size + 1, 223))
              const k = (rr * cols + c) * 2
              out[k] = i
              out[k + 1] = s
            }
            c++
          }
        }
      }
    }

    // faint lattice of convention tokens in aligned columns, clear of the islands
    const boxes = islands.map((isl) => {
      const r = isl.getBoundingClientRect()
      const pb = isl.querySelector('[data-pass=b]') as HTMLElement
      const wb = Math.max(...(pb.textContent || '').split('\n').map(l => l.length)) * cw
      return [Math.floor((r.left - rb.left) / cw) - 3, Math.floor((r.top - rb.top) / lh) - 1, Math.ceil((r.left - rb.left + Math.max(r.width, wb)) / cw) + 3, Math.ceil((r.bottom - rb.top) / lh) + 1]
    })
    const colW = W < 640 ? 16 : 24
    const rail = root!.querySelector('[data-rail]')?.getBoundingClientRect()
    const railY = rail ? rail.top - rb.top : H - 96
    const maxRow = Math.floor((railY - 24) / lh)
    const put = (out: Uint8Array, tokens: string[], seed: number) => {
      if (!tokens.length) return
      for (let row = 1; row < rows; row += 2) {
        for (let k = 0; k * colW < cols; k++) {
          const hsh = Math.abs(Math.sin(row * 12.9898 + k * 78.233 + seed) * 43758.5453) % 1
          if (hsh < 0.3) continue
          const tok = tokens[Math.floor(hsh * 997) % tokens.length]!
          const c0 = k * colW + (row % 4 === 1 ? 0 : colW / 2)
          if (c0 < 2 || c0 + tok.length > cols - 3 || row > maxRow) continue
          const cloud = Math.sin(row * 0.21 + seed) * Math.cos(k * 0.9 + row * 0.07) * 0.5 + 0.5
          if (hsh > 0.3 + 0.55 * cloud) continue
          if (boxes.some(b => row >= b[1]! - 1 && row <= b[3]! + 1 && c0 + tok.length >= b[0]! - 2 && c0 <= b[2]! + 2)) continue
          const near = boxes.some(b => row >= b[1]! - 7 && row <= b[3]! + 7 && c0 + tok.length >= b[0]! - 16 && c0 <= b[2]! + 16)
          ;[...tok].forEach((ch, j) => {
            const c = c0 + j
            if (c >= cols || ch === ' ') return
            const kk = (row * cols + c) * 2
            if (out[kk + 1]) return
            let i = chars.get(ch)
            if (i === undefined) chars.set(ch, i = Math.min(chars.size + 1, 223))
            out[kk] = i
            out[kk + 1] = near ? 4 : 5
          })
        }
      }
    }
    put(layA, props.latticeA, 1)
    put(layB, props.latticeB, 7)

    // glyph atlas: 16x16 slots at device resolution, 1px padding for linear filtering
    const sw = Math.ceil(cw * dpr) + 2
    const sh = Math.ceil(lh * dpr) + 2
    const ac = document.createElement('canvas')
    ac.width = sw * 16
    ac.height = sh * 16
    const x = ac.getContext('2d', { willReadFrequently: true })!
    x.font = `${fs * dpr}px ${family}`
    x.textBaseline = 'middle'
    x.fillStyle = '#fff'
    const draw = (ch: string, i: number) => x.fillText(ch, (i % 16) * sw + 1, Math.floor(i / 16) * sh + 1 + lh * dpr / 2 + 0.5 * dpr)
    chars.forEach((i, ch) => draw(ch, i))
    ;[...NOISE].forEach((ch, i) => draw(ch, 224 + i))
    const img = x.getImageData(0, 0, ac.width, ac.height).data
    const a8 = new Uint8Array(ac.width * ac.height)
    for (let i = 0; i < a8.length; i++) a8[i] = img[i * 4 + 3]!
    upload(0, gl!.R8, gl!.RED, ac.width, ac.height, a8)
    upload(1, gl!.RG8, gl!.RG, cols, rows, layA)
    upload(2, gl!.RG8, gl!.RG, cols, rows, layB)

    gl!.uniform2f(U('uRes'), cv!.width, cv!.height)
    gl!.uniform2f(U('uCell'), cw * dpr, lh * dpr)
    gl!.uniform2f(U('uSlot'), sw, sh)
    gl!.uniform2f(U('uAtlasSize'), ac.width, ac.height)
    gl!.uniform2f(U('uGrid'), cols, rows)

    const o = root!.querySelector('[data-prompt-origin]')?.getBoundingClientRect()
    const oa = o ? [(o.left + o.width / 2 - rb.left) * dpr, (o.top + o.height / 2 - rb.top) * dpr] : [0, H * 0.5 * dpr]
    const ob = [W * dpr, H * 0.72 * dpr]
    const reach = (org: number[]) => Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([px, py]) => Math.hypot(px! * dpr - org[0]!, (py! * dpr - org[1]!) * 1.35)))
    gl!.uniform2f(U('uOrgA'), oa[0]!, oa[1]!)
    gl!.uniform2f(U('uOrgB'), ob[0]!, ob[1]!)
    gl!.uniform1f(U('uReach'), Math.max(reach(oa), reach(ob)) + 20 * cw * dpr)

    const cz = root!.querySelector('[data-calm]')?.getBoundingClientRect()
    if (cz) gl!.uniform4f(U('uCalm'), (cz.left + cz.width / 2 - rb.left) / W, (cz.top + cz.height / 2 - rb.top) / H, cz.width * 0.64 / W, cz.height * 0.7 / H)
    else gl!.uniform4f(U('uCalm'), -9, -9, 1, 1)
    gl!.uniform1f(U('uAmb'), 0.1)
    gl!.uniform1f(U('uFadeY'), (railY - 40) / H)
    colors()
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const trail: number[][] = []
  const trailBuf = new Float32Array(36)
  // Start with the structure already formed so the first frame matches the SSR poster
  // and the crossfade is invisible; the noise → structure pass plays on later loops.
  let t = 5.9
  let total = 0
  let last = 0
  let raf = 0
  let visible = true
  let typed: string | undefined
  let pass: number | undefined
  let ready = false

  function render() {
    const s = reduced ? { a: 1, b: 0, c: 0, typed: props.promptA, pass: 0 } : timeline(t)
    // the first frame matches the SSR poster; what the poster lacks fades in
    gl!.uniform1f(U('uIn'), reduced ? 1 : ease(clamp01(total / 1.4)))
    gl!.uniform1f(U('uTime'), reduced ? 7 : total)
    gl!.uniform1f(U('uA'), s.a)
    gl!.uniform1f(U('uB'), s.b)
    gl!.uniform1f(U('uChaos'), s.c)
    while (trail.length && total - trail[0]![2]! > 2.5) trail.shift()
    trail.forEach((p, i) => trailBuf.set([p[0]!, p[1]!, total - p[2]!], i * 3))
    gl!.uniform3fv(U('uTrail'), trailBuf)
    gl!.uniform1i(U('uTrailN'), trail.length)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    if (s.typed !== typed) emit('typed', typed = s.typed)
    if (s.pass !== pass) emit('pass', pass = s.pass)
    if (!ready) {
      ready = true
      requestAnimationFrame(() => emit('ready'))
    }
  }

  const running = () => visible && document.visibilityState === 'visible' && !reduced
  function frame(now: number) {
    const dt = last ? Math.min((now - last) / 1000, 0.25) : 0
    last = now
    total += dt
    t += dt
    if (t >= LOOP) t -= LOOP
    render()
    raf = running() ? requestAnimationFrame(frame) : 0
  }
  function start() {
    if (raf || !running()) return
    last = 0
    raf = requestAnimationFrame(frame)
  }

  function onMove(e: PointerEvent) {
    if (reduced) return
    const rb = root!.getBoundingClientRect()
    const lastP = trail[trail.length - 1]
    if (lastP && total - lastP[2]! < 0.04) return
    trail.push([(e.clientX - rb.left) * dpr, (e.clientY - rb.top) * dpr, total])
    if (trail.length > 12) trail.shift()
  }

  layout()
  render()
  start()

  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    start()
  })
  io.observe(root)
  const ro = new ResizeObserver(() => {
    if (root.clientWidth === W && root.clientHeight === H) return
    layout()
    if (!raf) render()
  })
  ro.observe(root)
  const mo = new MutationObserver(() => requestAnimationFrame(() => {
    colors()
    if (!raf) render()
  }))
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', start)
  root.addEventListener('pointermove', onMove, { passive: true })

  stop = () => {
    cancelAnimationFrame(raf)
    io.disconnect()
    ro.disconnect()
    mo.disconnect()
    document.removeEventListener('visibilitychange', start)
    root.removeEventListener('pointermove', onMove)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
})
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" />
</template>
