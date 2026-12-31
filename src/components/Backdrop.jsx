import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { getBackdrop, subscribeBackdrop } from '../lib/backdrop'
import { useTheme } from '../hooks/useTheme'

// The background of every page: the contour lines of a map that changes very slowly. The terrain
// rises a little under the pointer and its lines catch the light there; each area of the site is
// another place on the map, so changing pages travels across it. Behind the head of a page about
// a deck lies the light of its commander's artwork (lib/backdrop.js).
// Without WebGL 2 the plain page colour stays. Phones, "less motion" and the game table get the
// map as a still picture.

const VERTEX = `#version 300 es
in vec2 q;void main(){gl_Position=vec4(q,0.,1.);}`
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 r,m,pan;uniform float t,dark,k,lift,hue;uniform int n;uniform vec3 land[5];out vec4 o;
vec2 g(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return -1.+2.*fract(sin(p)*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(g(i),f),dot(g(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(g(i+vec2(0,1)),f-vec2(0,1)),dot(g(i+1.),f-1.),u.x),u.y);}
void main(){
  vec2 p=gl_FragCoord.xy/k/430.+vec2(3.7,1.2)+pan;float s=t*.006;
  p+=.35*vec2(noise(p*.7+s),noise(p*.7+9.-s));
  float h=noise(p+vec2(s,0.))+.42*noise(p*2.1-s)+.13*noise(p*4.3);
  // The hill under the pointer, and the light on it.
  vec2 d=(gl_FragCoord.xy-m)/k;float near=dot(d,d);
  h+=lift*.3*exp(-near/30000.);
  float glow=lift*exp(-near/46000.);
  float f=h*11.,F=f/5.;
  float a=1.-smoothstep(.35,1.35,abs(fract(f-.5)-.5)/fwidth(f));
  float b=1.-smoothstep(.7,1.9,abs(fract(F-.5)-.5)/fwidth(F));
  // Quiet where the text stands, clearer towards the right edge.
  float quiet=mix(.42,1.,smoothstep(.45,1.,gl_FragCoord.x/r.x));
  vec3 ink=mix(vec3(.24,.30,.34),vec3(.86,.76,.56),dark);
  if(n>0)ink=mix(ink,land[int(mod(floor(F+.5),float(n)))],hue);
  ink=mix(ink,mix(vec3(.47,.31,.04),vec3(1.,.84,.52),dark),min(1.,glow*1.1));
  float al=(a*.10+b*.13)*quiet*mix(1.05,.85,dark)*(1.+hue*.7);
  al+=(a*.30+b*.34)*glow*mix(.6,1.,quiet)+smoothstep(0.,.5,h)*.028*quiet;
  o=vec4(ink*al,al);
}`

const LANDS = {
  dark: { W: [0.94, 0.9, 0.72], U: [0.5, 0.71, 0.87], B: [0.66, 0.58, 0.73], R: [0.89, 0.5, 0.35], G: [0.5, 0.7, 0.48] },
  light: { W: [0.54, 0.43, 0.11], U: [0.12, 0.36, 0.55], B: [0.33, 0.27, 0.37], R: [0.64, 0.23, 0.15], G: [0.13, 0.41, 0.23] }
}
/** Where on the map an area of the site lies. */
const PLACES = [
  [/^\/$/, [0, 0]],
  [/^\/(decks|drafts|edit-deck|karten-pruefen)/, [1.15, -0.4]],
  [/^\/(collection|upload)/, [2.1, 0.45]],
  [/^\/(select-commander|strategy|chat)/, [0.75, 0.95]],
  [/^\/(spieltisch|draft)/, [-1.0, 0.6]]
]
const placeOf = (pathname) => PLACES.find(([test]) => test.test(pathname))?.[1] || [-0.6, -0.7]

const MAX_PIXELS = 2600000
const IDLE_MS = 80 // the drift is far too slow to need more than 12 pictures a second
const SETTLE_MS = 2200 // how long a change of light, place or theme may take

function drawMap(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const at = {}
  const now = { dark: 1, lift: 0, hue: 0, pan: [0, 0], pointer: [-9999, -9999] }
  let goal = { dark: 1, lift: 0, hue: 0, pan: [0, 0], pointer: null }
  let lands = []
  let live = false
  let started = false
  let time = 0
  let last = 0
  let raf = 0
  let timer = 0
  let settleUntil = 0
  let lost = false

  const shader = (type, source) => {
    const made = gl.createShader(type)
    gl.shaderSource(made, source)
    gl.compileShader(made)
    if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(made) || 'shader')
    return made
  }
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
  for (const name of ['r', 'm', 'pan', 't', 'dark', 'k', 'lift', 'hue', 'n', 'land']) at[name] = gl.getUniformLocation(program, name)

  const draw = (stamp) => {
    raf = 0
    if (lost) return
    const dt = Math.min(0.1, (stamp - last) / 1000)
    last = stamp
    if (live) time += dt
    // Without motion every change is there at once.
    const ease = (speed) => (live ? 1 - Math.exp(-dt * speed) : 1)
    const towards = (from, to, speed) => from + (to - from) * ease(speed)
    now.dark = towards(now.dark, goal.dark, 3)
    now.hue = towards(now.hue, goal.hue, 4)
    now.pan = now.pan.map((value, i) => towards(value, goal.pan[i], 2.6))
    now.lift = towards(now.lift, live ? goal.lift : 0, 4)
    if (goal.pointer) now.pointer = now.lift < 0.02 ? goal.pointer : now.pointer.map((value, i) => towards(value, goal.pointer[i], 7))

    const { clientWidth, clientHeight } = canvas
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / Math.max(1, clientWidth * clientHeight)))
    const width = Math.max(1, Math.round(clientWidth * scale))
    const height = Math.max(1, Math.round(clientHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    gl.uniform2f(at.r, width, height)
    gl.uniform2f(at.m, now.pointer[0] * scale, height - now.pointer[1] * scale)
    gl.uniform2f(at.pan, ...now.pan)
    gl.uniform1f(at.t, time)
    gl.uniform1f(at.dark, now.dark)
    gl.uniform1f(at.k, scale)
    gl.uniform1f(at.lift, now.lift)
    gl.uniform1f(at.hue, now.hue)
    gl.uniform1i(at.n, lands.length)
    if (lands.length) gl.uniform3fv(at.land, new Float32Array(lands.flat()))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    canvas.style.opacity = 1
    if (!live || document.hidden) return
    if (stamp < settleUntil) raf = requestAnimationFrame(draw)
    else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(draw) }, IDLE_MS)
  }
  const wake = () => {
    settleUntil = performance.now() + SETTLE_MS
    clearTimeout(timer)
    timer = 0
    if (!raf && !lost && !document.hidden) raf = requestAnimationFrame(draw)
  }
  const onPointer = (event) => {
    if (!live || event.pointerType === 'touch') return
    goal.pointer = [event.clientX, event.clientY]
    goal.lift = 1
    wake()
  }
  const onLeave = () => { goal.lift = 0; if (live) wake() }
  const onLost = (event) => { event.preventDefault(); lost = true; canvas.style.opacity = 0 }

  window.addEventListener('pointermove', onPointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('resize', wake)
  document.addEventListener('visibilitychange', wake)
  canvas.addEventListener('webglcontextlost', onLost)

  return {
    set(next) {
      goal = { ...goal, dark: next.dark ? 1 : 0, pan: next.place, hue: next.hue }
      if (next.lands.length) lands = next.lands // otherwise the old ones fade out with `hue`
      live = next.live
      if (!started) { started = true; now.dark = goal.dark; now.pan = goal.pan }
      wake()
    },
    stop() {
      lost = true
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('resize', wake)
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('webglcontextlost', onLost)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}

/**
 * An artwork as mere light: a few soft patches of its colours on one even brightness, so text on
 * it reads the same whatever the picture shows. Shrinking and enlarging it is the blur.
 */
function drawLight(image, dark) {
  const sheet = (width, height) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    return [canvas, context]
  }
  let from = image
  for (const [width, height] of [[64, 48], [12, 8], [36, 24], [108, 72]]) {
    const [canvas, context] = sheet(width, height)
    context.drawImage(from, 0, 0, width, height)
    from = canvas
  }
  const [light, context] = sheet(324, 216)
  context.fillStyle = dark ? '#272a33' : '#d2d6d3'
  context.fillRect(0, 0, 324, 216)
  context.globalCompositeOperation = 'color'
  context.globalAlpha = dark ? 0.36 : 0.2
  context.drawImage(from, 0, 0, 324, 216)
  context.globalCompositeOperation = 'soft-light'
  context.globalAlpha = 0.3
  context.drawImage(from, 0, 0, 324, 216)
  return light
}

const LIGHT_FADE_MS = 1100
const LIGHT_WAIT_MS = 140 // passing over a list of decks doesn't start every light

export default function Backdrop({ still }) {
  const mapHolder = useRef(null)
  const lightHolder = useRef(null)
  const map = useRef(null)
  const { theme } = useTheme()
  const dark = theme === 'dark'
  const { pathname } = useLocation()
  const [x, y] = placeOf(pathname)

  useEffect(() => {
    // A canvas of its own per start: a stopped WebGL context can't be used again.
    const canvas = document.createElement('canvas')
    mapHolder.current.appendChild(canvas)
    try {
      map.current = drawMap(canvas)
    } catch (error) {
      console.warn('Hintergrund ohne Landkarte:', error.message)
    }
    return () => {
      map.current?.stop()
      map.current = null
      canvas.remove()
    }
  }, [])

  // The map: place, theme, colours, motion.
  useEffect(() => {
    const roomy = window.matchMedia('(hover: hover) and (min-width: 1024px)')
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    const follow = () => {
      const { base, hover, paused } = getBackdrop()
      const colors = (hover || base)?.colors || ''
      const lands = [...colors].map(color => LANDS[dark ? 'dark' : 'light'][color]).filter(Boolean)
      map.current?.set({
        dark,
        place: [x, y],
        lands,
        hue: lands.length ? (hover ? 0.6 : 0.22) : 0,
        live: !still && !paused && roomy.matches && !calm.matches
      })
    }
    follow()
    const stop = subscribeBackdrop(follow)
    roomy.addEventListener('change', follow)
    calm.addEventListener('change', follow)
    return () => { stop(); roomy.removeEventListener('change', follow); calm.removeEventListener('change', follow) }
  }, [dark, x, y, still])

  // The light of a deck's artwork.
  useEffect(() => {
    const holder = lightHolder.current
    let shown = null
    let timer = 0
    let gone = false
    const clear = () => {
      for (const old of holder.children) {
        old.style.opacity = 0
        setTimeout(() => old.remove(), LIGHT_FADE_MS)
      }
    }
    const show = (art) => {
      if (gone || art === shown) return
      shown = art
      if (!art) { clear(); return }
      const image = new Image()
      image.onload = () => {
        if (gone || shown !== art) return
        const light = drawLight(image, dark)
        clear()
        holder.appendChild(light)
        light.getBoundingClientRect() // so the fade starts from nothing
        light.style.opacity = 1
      }
      image.onerror = () => { if (shown === art) clear() }
      image.src = art
    }
    const follow = () => {
      const { base, hover } = getBackdrop()
      const art = hover?.art || base?.art || null
      clearTimeout(timer)
      if (shown) timer = setTimeout(() => show(art), LIGHT_WAIT_MS)
      else show(art)
    }
    follow()
    const stop = subscribeBackdrop(follow)
    return () => { gone = true; stop(); clearTimeout(timer); clear() }
  }, [dark])

  return (
    <div className="backdrop" aria-hidden="true">
      <div ref={lightHolder} className="backdrop-light" />
      <div ref={mapHolder} className="backdrop-map" />
    </div>
  )
}
