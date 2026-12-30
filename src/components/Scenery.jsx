import { useEffect, useRef } from 'react'
import { getScenery, subscribeScenery } from '../lib/scenery'
import { useTheme } from '../hooks/useTheme'
import night from '../assets/kulisse/nacht.webp'
import day from '../assets/kulisse/tag.webp'
import regionsA from '../assets/kulisse/maske1.webp' // r plains, g sea, b swamp
import regionsB from '../assets/kulisse/maske2.webp' // r mountain, g forest, b nearness

// The five basic lands as one quiet landscape: two paintings (night, morning) blended by a
// shader that adds drifting mist, water glints, stars, fireflies, a flicker in the tower's
// windows and light over the lands of the colours asked for (lib/scenery.js).
// Without WebGL, and until it is ready, the paintings stand there as plain images (CSS).

const VERTEX = 'attribute vec2 q;void main(){gl_Position=vec4(q,0.,1.);}'
const FRAGMENT = `precision highp float;
uniform sampler2D n,d,a,b;uniform vec2 r,m;uniform float t,day;uniform float l[5];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,k=.5;for(int i=0;i<4;i++){s+=noise(p)*k;p=p*2.03+7.1;k*=.5;}return s;}
void main(){
  // Cover the canvas; the landscape is mirrored, so the tower stands right of the text.
  vec2 p=gl_FragCoord.xy/r;p.y=1.-p.y;float ar=r.x/r.y,q=16./9.;vec2 u=p;
  if(ar>q)u.y=(p.y-.30)*q/ar+.30;else u.x=(p.x-.62)*ar/q+.62;
  u=(u-vec2(.5,.35))*.975+vec2(.5,.35);u.x=1.-u.x;
  // Near things move more with the pointer.
  float near=texture2D(b,u).b;vec2 w=u+vec2(-m.x,m.y)*vec2(.016,.009)*near*vec2(1.,-1.);
  vec3 N=texture2D(n,w).rgb,Y=texture2D(d,w).rgb,M=texture2D(a,w).rgb,Q=texture2D(b,w).rgb;
  float sky=1.-smoothstep(.0,.06,Q.b);
  float window=smoothstep(.42,.62,N.r-N.b)*(1.-sky);N*=1.+window*(.12+.22*noise(vec2(t*1.7,floor(w.y*40.))));
  vec3 c=mix(N,Y,day);
  float cloud=fbm(vec2(u.x*3.+t*.008,u.y*9.));c*=1.+sky*(cloud-.48)*mix(.55,.16,day);
  vec2 g=u*vec2(150.,84.),gi=floor(g);float sr=hash(gi);vec2 so=vec2(hash(gi+3.1),hash(gi+8.7))*.6+.2;
  float star=step(.976,sr)*smoothstep(.10,.0,length(fract(g)-so))*(.55+.45*sin(t*.9+sr*900.));
  c+=star*sky*(1.-day)*smoothstep(.30,.02,u.y)*smoothstep(.62,.40,cloud)*vec3(.75,.8,.95);
  float water=smoothstep(.0,.05,c.b-c.r)*(M.g+M.b)*smoothstep(.36,.40,u.y)*(1.-sky);
  float glint=noise(vec2(u.x*170.,u.y*620.-t*.5))*noise(vec2(u.x*60.+t*.35,u.y*240.));
  c+=water*smoothstep(.42,.75,glint)*mix(vec3(.34,.30,.24),vec3(.30),day);
  vec3 L=vec3(1.,.86,.50)*M.r*l[0]+vec3(.36,.70,1.)*M.g*l[1]*(1.-sky)+vec3(.68,.46,1.)*M.b*l[2]+vec3(1.,.43,.22)*Q.r*l[3]+vec3(.42,.95,.45)*Q.g*l[4];
  L*=1.-sky;float lum=dot(c,vec3(.3,.6,.1));c+=L*(lum*mix(1.25,.34,day)+mix(.018,.0,day));
  float far=1.-smoothstep(.12,.62,Q.b),band=smoothstep(.30,.46,u.y)*smoothstep(.86,.52,u.y);
  float f1=fbm(vec2(u.x*2.6-t*.016,u.y*7.+t*.004)),f2=fbm(vec2(u.x*5.2+t*.024,u.y*13.));
  float mist=smoothstep(.38,.80,f1*.65+f2*.45)*band*(.30+.70*far)*(1.-sky);
  c=mix(c,mix(vec3(.36,.37,.42)+L*.10,vec3(.93,.94,.93),day),mist*mix(.42,.34,day));
  for(int i=0;i<11;i++){float k=float(i);
    vec2 o=vec2(.16+.60*hash(vec2(k,2.3)),.56+.26*hash(vec2(k,7.9)))+vec2(sin(t*.11+k*2.1),cos(t*.14+k*1.7))*.022;
    vec2 e=(u-o)*vec2(q,1.);float on=pow(max(0.,sin(t*.55+k*4.)),3.);
    c+=(1.-day)*on*vec3(1.,.80,.42)*(.000011/(dot(e,e)+.0000065));}
  c+=(hash(gl_FragCoord.xy+fract(t))-.5)/255.;gl_FragColor=vec4(c,1.);}`

const COLORS = 'WUBRG'
const FRAME_MS = 30 // about 30 pictures a second: calm, and easy on the battery
const SETTLE_MS = 2600 // while paused, long enough for a change of light or theme to finish

function paint(canvas, { isDay }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false })
  if (!gl) return null
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  const light = [0, 0, 0, 0, 0]
  const goal = [0, 0, 0, 0, 0]
  const at = {}
  let daylight = isDay ? 1 : 0
  let dayGoal = daylight
  let { paused } = getScenery()
  let ready = false
  let visible = true
  let raf = 0
  let last = 0
  let time = 0
  let settleUntil = 0
  let pointer = [0, 0]
  let shift = [0, 0]

  const draw = (now) => {
    raf = 0
    if (!ready) return
    const live = !paused && !calm.matches
    if (now - last < FRAME_MS) { raf = requestAnimationFrame(draw); return }
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    if (live) time += dt
    const ease = (speed) => (calm.matches ? 1 : 1 - Math.exp(-dt * speed))
    daylight += (dayGoal - daylight) * ease(2.1)
    light.forEach((value, i) => { light[i] += (goal[i] - value) * ease(3.4) })
    shift = shift.map((value, i) => value + (pointer[i] - value) * ease(2.5))
    const scale = Math.min(1.5, window.devicePixelRatio || 1) * Math.min(1, 1600 / Math.max(1, canvas.clientWidth))
    const width = Math.max(1, Math.round(canvas.clientWidth * scale))
    const height = Math.max(1, Math.round(canvas.clientHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform2f(at.r, width, height)
    gl.uniform2f(at.m, shift[0], shift[1])
    gl.uniform1f(at.t, time)
    gl.uniform1f(at.day, daylight)
    gl.uniform1fv(at.l, light)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    canvas.style.opacity = 1
    if ((live || now < settleUntil) && visible && !document.hidden) raf = requestAnimationFrame(draw)
  }
  const wake = () => {
    settleUntil = performance.now() + SETTLE_MS
    if (!raf && ready && visible && !document.hidden) raf = requestAnimationFrame(draw)
  }

  const follow = (state) => {
    paused = state.paused
    const colors = state.hover ?? state.base
    const strength = state.hover != null ? 1 : 0.45
    for (let i = 0; i < 5; i++) goal[i] = colors.includes(COLORS[i]) ? strength : 0
    wake()
  }
  const onPointer = (event) => {
    if (calm.matches || paused || event.pointerType === 'touch') return
    pointer = [event.clientX / window.innerWidth - 0.5, event.clientY / window.innerHeight - 0.5]
  }
  const onLost = () => { ready = false; canvas.style.opacity = 0 }

  const shader = (type, source) => {
    const made = gl.createShader(type)
    gl.shaderSource(made, source)
    gl.compileShader(made)
    if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(made) || 'shader')
    return made
  }
  let gone = false
  const start = async () => {
    const program = gl.createProgram()
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, 'q')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    for (const name of ['r', 'm', 't', 'day', 'l']) at[name] = gl.getUniformLocation(program, name)
    const images = await Promise.all([night, day, regionsA, regionsB].map(async src => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image
    }))
    if (gone) return
    images.forEach((image, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(gl.getUniformLocation(program, 'ndab'[i]), i)
    })
    ready = true
    follow(getScenery())
  }

  const stopFollowing = subscribeScenery(follow)
  const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake() })
  watcher.observe(canvas)
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('resize', wake)
  document.addEventListener('visibilitychange', wake)
  canvas.addEventListener('webglcontextlost', onLost)
  // The still image stays if anything about WebGL fails.
  start().catch(error => console.warn('Kulisse ohne Bewegung:', error.message))

  return {
    setDay: (on) => { dayGoal = on ? 1 : 0; wake() },
    stop: () => {
      gone = true
      ready = false
      cancelAnimationFrame(raf)
      stopFollowing()
      watcher.disconnect()
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', wake)
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}

export default function Scenery() {
  const holder = useRef(null)
  const painting = useRef(null)
  const { theme } = useTheme()
  const isDay = theme !== 'dark'
  const firstDay = useRef(isDay)
  firstDay.current = isDay

  useEffect(() => {
    // A canvas of its own per start: a stopped WebGL context can't be used again.
    const canvas = document.createElement('canvas')
    holder.current.appendChild(canvas)
    painting.current = paint(canvas, { isDay: firstDay.current })
    return () => {
      painting.current?.stop()
      painting.current = null
      canvas.remove()
    }
  }, [])

  useEffect(() => { painting.current?.setDay(isDay) }, [isDay])

  return (
    <div aria-hidden="true">
      <div ref={holder} className="scenery" />
      <div className="scenery-shade" />
    </div>
  )
}
