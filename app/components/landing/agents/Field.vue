<script setup lang="ts">
// The hero resolves one group of candidates per phrase. The visit section
// uses the same grid to transform one code sample into another.
const props = withDefaults(defineProps<{
  promptA?: string
  promptB?: string
  latticeA?: string[]
  latticeB?: string[]
  selection?: { pass: number, replay: boolean }
}>(), { promptA: '', promptB: '', latticeA: () => [], latticeB: () => [] })
const emit = defineEmits<{
  ready: []
  typed: [text: string]
  pass: [pass: number]
  search: [state: { started: number, found: number }]
}>()
const canvas = ref<HTMLCanvasElement>()
const reduced = usePreferredReducedMotion()

const NOISE = '.·,:\'`-~+=|/\\<>[]{}()*vx^!?#%&@='
const visit = !props.promptA
const promptTime = 1.5
const scanCount = 3
const scanGap = 0.45
const sweep = 1.2
const scanTime = sweep + (scanCount - 1) * scanGap
const duration = visit ? 3.2 : promptTime + scanTime + 2.1
const visitWave = 1.3

// Draw one quad per glyph. Evaluate the waves, noise and pointer trail at the
// cell center instead of repeating them for every pixel on a high-DPI screen.
const VS = `#version 300 es
precision highp float;
uniform sampler2D uLayA, uLayB;
uniform vec2 uRes, uCell, uOrgB, uSlot, uAtlasSize, uOrigin;
uniform float uIn, uTime, uB, uReach, uNoiseK, uFadeY, uSearch;
uniform int uTrailN, uCols;
uniform vec4 uCalm, uScan[${scanCount}];
uniform vec3 uTrail[12];
uniform vec3 cBg, cNoise, cDot, cDim, cInk, cPri;
out vec2 vCoord;
flat out float vDot;
flat out vec3 vBase, vInk;
const vec2 corners[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(0,1),vec2(0,1),vec2(1,0),vec2(1,1));
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
// x: settle 0..1 behind the front, y: light on the front
vec2 front(vec2 pc, vec2 org, float prog, float wob){
  float s=prog*uReach-(length((pc-org)*vec2(1.,1.35))+wob);
  float live=smoothstep(0.,.04,prog)*(1.-smoothstep(.88,1.,prog));
  float edge=exp(-abs(s)/(uCell.x*1.4))+.22*exp(-max(s,0.)/(uCell.x*9.))*step(0.,s);
  return vec2(clamp(s/(uCell.x*14.),0.,1.), min(edge,1.)*live); }

void main(){
  int index=gl_VertexID/6;
  ivec2 ci=ivec2(index%uCols,index/uCols);
  vec2 cell=vec2(ci), pc=(cell+.5)*uCell, uv=pc/uRes;
  bool hero=uSearch>=0.;
  float h=h21(cell), h2=h21(cell+71.7);
  float wob=(vn(cell*vec2(.05,.16)+3.)-.5)*uCell.x*10.;
  vec2 fb=front(pc,uOrgB,uB,-wob);
  bool useB=fb.x>0.;
  float ord=smoothstep(h*.55,h*.55+.45,useB?fb.x:1.);
  float dist=0.;
  for(int i=0;i<12;i++){ if(i>=uTrailN) break;
    vec2 d=(pc-uTrail[i].xy)/(uCell.x*9.); dist+=exp(-dot(d,d))*exp(-uTrail[i].z*1.6); }
  dist=min(dist,1.);
  vec4 L=useB?texelFetch(uLayB,ci,0):texelFetch(uLayA,ci,0);
  float tIdx=floor(L.r*255.+.5); int st=int(L.g*255.+.5);
  bool code=st>0&&st<4;
  float light=0., compare=0., selected=0., pulse=0.;
  if(hero){
    // The next search leaves as soon as this one reaches its candidates.
    // Take the brighter light where two sweeps cross to avoid a flash.
    vec2 from=uOrigin;
    for(int i=0;i<${scanCount};i++){
      vec4 scan=uScan[i];
      float p=scan.w;
      if(p>0. && p<.81){
        vec2 focus=mix(from,scan.xy,vec2(smoothstep(0.,.29,p),smoothstep(.08,.39,p)));
        vec2 size=mix(vec2(22.,5.5),vec2(scan.z+3.,.85),smoothstep(.31,.7,p));
        vec2 delta=(cell-focus)/size;
        light=max(light,exp(-dot(delta,delta))*smoothstep(0.,.15,p)*(1.-smoothstep(.4,.81,p)));
      }
      from=scan.xy;
    }
    if(code){
      vec4 hit=uScan[int(L.b*255.+.5)];
      float phase=hit.w;
      // Plain text below a tool call is its result. Show it after the lock.
      bool result=st==2 && cell.y>hit.y;
      float reveal=result?smoothstep(.79,.94,phase):smoothstep(.18,.35,phase);
      if(reveal*uSearch<h*.95+.025){ st=0; code=false; }
      float reject=min(2.,abs(cell.y-hit.y))*.065;
      compare=smoothstep(.2,.34,phase)*(1.-smoothstep(.6,.76,phase+reject));
      if(st==3){
        float edge=abs(cell.x-hit.x)/hit.z;
        float lock=smoothstep(.57,.7,phase-.13*edge);
        selected=lock*uSearch;
        pulse=4.*lock*(1.-lock);
      }
    }
  }
  float flick=step(.9992,h21(cell+floor(uTime*2.+h*7.)*.37));
  if(!code && (!hero || st==0)) ord*=1.-max(smoothstep(.15,.6,dist+(h-.5)*.3),flick);
  float trans=ord*(1.-ord)*4.;
  float burst=max(fb.y,light*.75);
  bool res=ord>.5;
  vec3 tc=st>=4?cNoise:st==3?cPri:st==2?cInk:cDim;
  if(hero && code) tc=mix(mix(st==2?cInk:cDim,cInk,compare),cPri,selected);
  if(code) tc=mix(tc,cPri,dist*.45);
  if(hero && st>=4) tc=mix(tc,cPri,max(dist,light));
  bool drawT=res&&st>0;
  vec2 gap=abs(uv-uCalm.xy)/uCalm.zw;
  float calm=hero ? smoothstep(.65,1.19,length(gap)) : smoothstep(.62,1.08,length(gap));
  float lat=st==4?.9:st==5?.5:1.;
  if(hero) lat=mix(lat,1.,max(dist,light));
  float aT=lat*(st>=4?calm*uIn:1.);
  if(hero && code){
    aT=mix(st==2?.78:.54,1.,max(max(selected,compare),dist))*uSearch;
  }
  float n=vn(cell*vec2(.035,.09)+vec2(uTime*.03,-uTime*.02))*.7+vn(cell*vec2(.11,.28)-uTime*.05)*.3;
  float dens=smoothstep(.38,.8,n);
  float hot=max(trans,burst);
  float tick=floor(uTime*(hot>.1?14.:mix(.7,3.5,h2))+h*9.);
  float density=hero ? .38+.56*dens : .06*dens;
  bool noise=h2<density*calm+hot*.9;
  float nI=mix(uNoiseK+.6*dens,1.,hot);
  // slow drifting key light, a far plane for half the texture
  vec2 kd=(uv-vec2(.66+.16*sin(uTime*.05),.42+.12*cos(uTime*.07)))*vec2(1.,1.5);
  float key=.45+.6*exp(-dot(kd,kd)*3.);
  float far=(st==0||st>=4)?mix(1.,.55,step(.5,h2)):1.;
  float hair=pow(burst,6.);
  float vig=smoothstep(0.,.1,uv.y)*(1.-smoothstep(uFadeY,uFadeY+.07,uv.y))*smoothstep(0.,.05,uv.x)*(1.-smoothstep(.95,1.,uv.x));
  if(hero) vig=code?1.:vig*calm;
  vec2 offset=(corners[gl_VertexID%6]-.5)*uCell;
  vec3 base=mix(cBg,cPri,max(burst*.055*calm,selected*.14+pulse*.48));
  if(code && st!=2) base=mix(base,cInk,compare*.08);
  vec3 ink;
  if(drawT || noise){
    // Grade from fine punctuation to heavy glyphs along the noise contours.
    float shade=h21(cell+tick*.613);
    if(hero) shade=mix(shade,dens,.65*(1.-hot));
    float idx=drawT?tIdx:224.+floor(shade*32.);
    vec2 g=vec2(mod(idx,16.),floor(idx/16.));
    vCoord=(g*uSlot+1.+offset+.5*uCell)/uAtlasSize;
    vDot=0.;
    if(drawT) ink=mix(base,mix(mix(tc,cPri,trans*.8),cInk,hair*.5*(st<4?1.:0.)),aT*(st>=4?key*far:.8+.2*key));
    else {
      float tint=min(1.,hair*.8+trans*.5+dist*.35+light);
      float alpha=res ? (hero ? .68 : .5) : 1.;
      ink=mix(base,mix(cNoise,cPri,tint),max(uIn*nI*key*far*alpha,light*.85)*calm);
    }
  } else {
    float dotAlpha=step(mod(cell.x,2.),.5)*mix(.35,1.,calm)*min(1.,.55+.45*key);
    vDot=uCell.y*.045;
    // Outside the wave only the small dot needs to be rasterized.
    if(burst<.01) offset=sign(offset)*(dotAlpha>0.?vDot+1.:0.);
    vCoord=offset;
    ink=mix(base,cDot,dotAlpha);
  }
  vBase=mix(cBg,mix(base,cPri,hair*.1*calm),vig);
  vInk=mix(cBg,mix(mix(ink,cPri,hair*.1*calm),cBg,pulse),vig);
  gl_Position=vec4(((pc+offset)/uRes-.5)*vec2(2.,-2.),0.,1.);
}`

const FS = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
in vec2 vCoord;
flat in float vDot;
flat in vec3 vBase, vInk;
out vec4 o;
void main(){
  float alpha=vDot>0.?1.-smoothstep(vDot,vDot+1.,length(vCoord)):texture(uAtlas,vCoord).r;
  o=vec4(mix(vBase,vInk,alpha),1.);
}`

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

function timeline(t: number) {
  const time = t % duration
  const pass = t < duration ? 0 : 1
  // The visit has no typing phase. Start the transformation on entry.
  if (visit) {
    const wave = clamp01(time / visitWave)
    return { b: pass ? 1 - wave : wave, typed: '', pass, time }
  }

  const prompt = pass ? props.promptB : props.promptA
  const length = Math.min(typedAt(prompt, time * 1.5), Math.ceil(prompt.length * (duration - time) / 0.3))
  const wave = clamp01((time - 0.45) / (promptTime - 0.45))
  return { b: pass ? wave : 1 - wave, typed: prompt.slice(0, length), pass, time }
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
  await nextTick()
  const cv = canvas.value
  const root = cv?.parentElement
  const gl = cv?.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' })
  if (!cv || !root || !gl) return

  const pg = gl.createProgram()!
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(pg, s)
    gl.deleteShader(s)
  }
  compile(gl.VERTEX_SHADER, VS)
  compile(gl.FRAGMENT_SHADER, FS)
  gl.linkProgram(pg)
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(pg))
    gl.deleteProgram(pg)
    return
  }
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
    const bg = rgb(cs.backgroundColor)
    gl!.uniform3fv(U('cBg'), bg)
    gl!.clearColor(bg[0]!, bg[1]!, bg[2]!, 1)
    for (const [u, v] of [['cNoise', '--f-noise'], ['cDot', '--f-dot'], ['cDim', '--f-dim'], ['cInk', '--f-ink'], ['cPri', '--f-pri']] as const) {
      gl!.uniform3fv(U(u), rgb(cs.getPropertyValue(v).trim()))
    }
    gl!.uniform1f(U('uNoiseK'), Number.parseFloat(cs.getPropertyValue('--f-noise-k')) || 0.25)
  }

  let W = 0
  let H = 0
  let dpr = 1
  let cells = 0
  const hits: { x: number, y: number, width: number }[][] = [[], []]
  const scans = new Float32Array(scanCount * 4)
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = root!.clientWidth
    H = root!.clientHeight
    cv!.width = Math.round(W * dpr)
    cv!.height = Math.round(H * dpr)
    gl!.viewport(0, 0, cv!.width, cv!.height)

    const islands = [...root!.querySelectorAll<HTMLElement>('[data-island]')].filter(e => e.getClientRects().length)
    const cs = getComputedStyle(islands[0]?.querySelector('pre') ?? cv!)
    const fs = Number.parseFloat(cs.fontSize) || 12
    const lh = Number.parseFloat(cs.lineHeight) || 18
    const family = cs.fontFamily
    c2.font = `${fs}px ${family}`
    const cw = c2.measureText('0').width
    root!.style.setProperty('--cw', `${cw}px`)
    root!.style.setProperty('--ch', `${lh}px`)

    const cols = Math.ceil(W / cw) + 1
    const rows = Math.ceil(H / lh) + 1
    // RGB: glyph atlas index, ink style, search group.
    const layA = new Uint8Array(cols * rows * 3)
    const layB = new Uint8Array(cols * rows * 3)
    const chars = new Map<string, number>()
    const rb = root!.getBoundingClientRect()
    for (const pass of hits) pass.length = 0
    for (const [group, isl] of islands.entries()) {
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
          if (!visit && s === 3) {
            const width = span.textContent!.length
            hits[pre === pa ? 0 : 1]!.push({ x: c + (width - 1) / 2, y: rr, width })
          }
          for (const ch of span.textContent || '') {
            if (ch === '\n') {
              rr++
              c = c0
              continue
            }
            if (s && c >= 0 && rr >= 0 && c < cols && rr < rows) {
              let i = chars.get(ch)
              if (i === undefined) chars.set(ch, i = Math.min(chars.size + 1, 223))
              const k = (rr * cols + c) * 3
              out[k] = i
              out[k + 1] = s
              out[k + 2] = group
            }
            c++
          }
        }
      }
    }

    // Keep the faint background tokens clear of both code examples.
    const boxes = islands.map((element) => {
      const r = element.getBoundingClientRect()
      const second = element.querySelector('[data-pass=b]')?.textContent || ''
      const wb = Math.max(...second.split('\n').map(l => l.length)) * cw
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
            const kk = (row * cols + c) * 3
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
    upload(1, gl!.RGB8, gl!.RGB, cols, rows, layA)
    upload(2, gl!.RGB8, gl!.RGB, cols, rows, layB)

    gl!.uniform2f(U('uRes'), cv!.width, cv!.height)
    gl!.uniform2f(U('uCell'), cw * dpr, lh * dpr)
    gl!.uniform2f(U('uSlot'), sw, sh)
    gl!.uniform2f(U('uAtlasSize'), ac.width, ac.height)
    gl!.uniform1i(U('uCols'), cols)
    cells = cols * rows

    if (rail) gl!.uniform2f(U('uOrigin'), (rail.left - rb.left) / cw, railY / lh)
    const waveY = H * (visit ? 0.5 : 0.72)
    gl!.uniform2f(U('uOrgB'), W * dpr, waveY * dpr)
    gl!.uniform1f(U('uReach'), (Math.hypot(W, waveY * 1.35) + 20 * cw) * dpr)

    const cz = root!.querySelector('[data-calm]')?.getBoundingClientRect()
    if (cz) gl!.uniform4f(U('uCalm'), (cz.left + cz.width / 2 - rb.left) / W, (cz.top + cz.height / 2 - rb.top) / H, cz.width * 0.64 / W, cz.height * 0.66 / H)
    gl!.uniform1f(U('uFadeY'), rail ? railY / H - 0.07 : 0.9)
    colors()
  }

  const trail: number[][] = []
  const trailBuf = new Float32Array(36)
  // Start the first search with the server-rendered prompt already typed.
  let t = visit ? 0 : promptTime
  let scene = timeline(t)
  let change: { from: typeof scene, start: number } | undefined
  let total = 0
  let last = 0
  let raf = 0
  let visible = false
  let typed: string | undefined
  let pass: number | undefined
  let search = { started: 0, found: 0 }

  function render() {
    gl!.uniform1f(U('uIn'), visit ? 1 : clamp01(total / 0.4))
    gl!.uniform1f(U('uTime'), total)
    gl!.uniform1f(U('uB'), scene.b)
    gl!.uniform1f(U('uSearch'), visit ? -1 : clamp01((duration - scene.time) / 0.3))
    if (!visit) {
      let started = 0
      let found = 0
      for (const [i, hit] of hits[scene.pass]!.entries()) {
        const elapsed = scene.time - promptTime - i * scanGap
        const phase = clamp01(elapsed / sweep)
        scans[i * 4] = hit.x
        scans[i * 4 + 1] = hit.y
        scans[i * 4 + 2] = hit.width / 2
        scans[i * 4 + 3] = phase
        if (elapsed >= 0) started++
        if (phase >= 0.83) found++
      }
      gl!.uniform4fv(U('uScan'), scans)
      if (started !== search.started || found !== search.found) emit('search', search = { started, found })
    }
    while (trail.length && total - trail[0]![2]! > 2.5) trail.shift()
    trail.forEach((p, i) => trailBuf.set([p[0]!, p[1]!, total - p[2]!], i * 3))
    gl!.uniform3fv(U('uTrail'), trailBuf)
    gl!.uniform1i(U('uTrailN'), trail.length)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.drawArrays(gl!.TRIANGLES, 0, cells * 6)
    if (scene.typed !== typed) emit('typed', typed = scene.typed)
    if (scene.pass !== pass) emit('pass', pass = scene.pass)
  }

  const running = () => visible && document.visibilityState === 'visible' && reduced.value !== 'reduce' && (!props.selection || !!change)
  function frame(now: number) {
    const dt = last ? Math.min((now - last) / 1000, 0.25) : 0
    last = now
    total += dt
    if (!change) t = (t + dt) % (duration * 2)
    scene = timeline(t)
    if (change) {
      // Start from the last frame actually drawn, even when a switch is interrupted.
      const { from, start } = change
      const elapsed = total - start
      const p = clamp01(elapsed / 0.85)
      const wave = p * p * (3 - 2 * p)
      scene.time = Math.min(promptTime + scanTime, promptTime * p + Math.max(0, elapsed - 0.85))
      scene.b = from.b + (scene.b - from.b) * wave
      if (scene.typed.startsWith(from.typed)) {
        scene.typed = scene.typed.slice(0, from.typed.length + (scene.typed.length - from.typed.length) * p)
      } else {
        scene.typed = p < 0.2
          ? from.typed.slice(0, Math.ceil(from.typed.length * (1 - p / 0.2)))
          : scene.typed.slice(0, Math.round(scene.typed.length * (p - 0.2) / 0.8))
      }
      if (scene.time >= promptTime + scanTime) change = undefined
    }
    render()
    raf = running() ? requestAnimationFrame(frame) : 0
  }
  function start() {
    if (raf || !running()) return
    last = 0
    raf = requestAnimationFrame(frame)
  }

  function onMove(e: PointerEvent) {
    if (e.pointerType === 'touch' || props.selection || !running()) return
    const rb = root!.getBoundingClientRect()
    const lastP = trail[trail.length - 1]
    if (lastP && total - lastP[2]! < 0.04) return
    trail.push([(e.clientX - rb.left) * dpr, (e.clientY - rb.top) * dpr, total])
    if (trail.length > 12) trail.shift()
  }

  layout()
  const unwatch = watch([() => props.selection, reduced], ([selection, motion]) => {
    if (selection || motion === 'reduce') {
      trail.length = 0
      t = visit ? visitWave : (selection?.pass ?? scene.pass) * duration + promptTime + scanTime
      if (motion === 'reduce' || !selection?.replay) {
        total = Math.max(total, 1)
        cancelAnimationFrame(raf)
        raf = 0
        change = undefined
        scene = timeline(t)
      } else {
        const replay = selection.pass === scene.pass && scene.typed === timeline(t).typed
        change = { from: scene, start: replay ? total - 0.85 : total }
      }
    }
    render()
    start()
  }, { immediate: true })
  emit('ready')

  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting
    if (visible) return start()
    cancelAnimationFrame(raf)
    raf = 0
    if (visit && reduced.value !== 'reduce' && t !== 0) {
      trail.length = 0
      t = 0
      scene = timeline(t)
      render()
    }
  })
  io.observe(visit ? root.querySelector('[data-island]')! : root)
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
    unwatch()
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

<style>
.agents-field {
  --f-noise: #9aa2ae;
  --f-dot: #d3d8de;
  --f-dim: #6b7280;
  --f-ink: #111418;
  --f-pri: #00a862;
  --f-noise-k: 0.38;
}

.dark .agents-field {
  --f-noise: #6b7380;
  --f-dot: #2b3038;
  --f-dim: #7a838f;
  --f-ink: #e8ebef;
  --f-pri: #00dc82;
  --f-noise-k: 0.25;
}
</style>
