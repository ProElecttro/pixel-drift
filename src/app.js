import { arrange, paint } from './images.js'
import { makeSwaps } from './pixels.js'
import { createPoints, spatialModes } from './points.js'
import { encodePNG } from './png.js'
import { defaults, editResolution, showResolution } from './settings.js'

const $ = selector => document.querySelector(selector)
const modes = [...document.querySelectorAll('[data-mode]')]
const demo = { source: 'assets/summit.png', target: 'assets/tiger.png' }
const timeline = $('#timeline')
const duration = $('#duration')
const flat = $('#image')
const points = $('#points')
let gpu = createPoints(points)
let images = demo
let settings = defaults
let composition, swaps, activeUpload, toastTimer
let mode = 'quantum'
const camera = new Float32Array(2)
let drag

points.onpointerdown = event => {
  if (!spatialModes.includes(mode) || !event.isPrimary) return
  points.setPointerCapture(event.pointerId)
  drag = { x: event.clientX, y: event.clientY, yaw: camera[0], pitch: camera[1] }
}
points.onpointermove = event => {
  if (!drag || !points.hasPointerCapture(event.pointerId)) return
  const scale = Math.PI / Math.max(1, Math.min(points.clientWidth, points.clientHeight))
  camera[0] = drag.yaw - (event.clientX - drag.x) * scale
  camera[1] = drag.pitch - (event.clientY - drag.y) * scale
  if (!playing) render(progress)
}
points.onlostpointercapture = () => { drag = null }
$('#view-reset').onclick = () => {
  camera.fill(0)
  render(progress)
}
let progress = 0
let busy = false
let playing = false
let loop = false
let previousTime = 0
let animationId

function notify(text) {
  clearTimeout(toastTimer)
  $('#message').textContent = text
  $('#message').hidden = false
  toastTimer = setTimeout(() => { $('#message').hidden = true }, 5500)
}

function setIcon(button, name, label, title = label) {
  button.querySelector('use').setAttribute('href', '#' + name)
  button.setAttribute('aria-label', label)
  button.title = title
}

function setRange(input) {
  const pct = (input.valueAsNumber - Number(input.min)) / (input.max - input.min)
  input.style.setProperty('--progress', pct * 100 + '%')
}

function time(seconds) {
  return '00:' + String(Math.floor(seconds)).padStart(2, '0')
}

function updateTime() {
  const current = progress * duration.valueAsNumber
  $('#elapsed').textContent = time(current)
  $('#total').textContent = time(duration.valueAsNumber)
  $('#seconds').value = duration.value + ' s'
  timeline.value = Math.round(progress * timeline.max)
  timeline.setAttribute('aria-valuetext', current.toFixed(1) + ' of ' + duration.value + ' seconds')
  setRange(timeline)
  setRange(duration)
}

function setStatus() {
  $('#status').textContent = busy ? 'Mapping' : !composition ? 'No image' : !composition.result ? 'Need target'
    : playing ? 'Playing' : progress === 1 ? 'Complete' : progress === 0 ? 'Ready' : 'Paused'
  $('#player').classList.toggle('playing', playing)
  if (playing) setIcon($('#toggle'), 'pause', 'Pause', 'Pause (Space)')
  else setIcon($('#toggle'), 'play', progress === 1 ? 'Replay' : 'Play', 'Play (Space)')
}

function render(t) {
  progress = Math.min(1, Math.max(0, t))
  updateTime()
  if (!composition) return
  const { width, height, source, result, from } = composition
  const endpoint = progress === 0 || progress === 1
  const flight = mode !== 'swap' && !endpoint
  const spatial = flight && spatialModes.includes(mode)
  points.classList.toggle('spatial', spatial)
  $('#view-reset').hidden = !spatial
  $('#view-reset').disabled = !camera[0] && !camera[1]
  $('#view-reset').lastChild.textContent = $('#view-reset').disabled ? 'Drag to rotate' : 'Reset view'
  flat.hidden = flight
  points.hidden = !flight
  if (endpoint) {
    paint(flat, composition, progress ? result : source)
  } else if (flight) {
    gpu.draw(mode, progress, camera)
  } else {
    if (!swaps) {
      swaps = makeSwaps(from, width, height)
      swaps.data.set(new Uint32Array(source.buffer))
    }
    swaps.seek(progress)
    paint(flat, composition, new Uint8ClampedArray(swaps.data.buffer))
  }
  if (!playing) setStatus()
}

function pause() {
  cancelAnimationFrame(animationId)
  playing = false
  setStatus()
}

function tick(now) {
  const step = Math.max(0, now - previousTime) / (duration.valueAsNumber * 1000)
  previousTime = now
  if (progress === 1 && loop) render(0)
  else render(progress + step)
  if (progress === 1 && !loop) pause()
  else animationId = requestAnimationFrame(tick)
}

function toggle() {
  if (busy || !composition?.result) return
  if (playing) return pause()
  if (progress === 1) render(0)
  playing = true
  setStatus()
  previousTime = performance.now()
  animationId = requestAnimationFrame(tick)
}

function selectMode(name) {
  camera.fill(0)
  mode = name
  for (const button of modes) button.setAttribute('aria-pressed', button.dataset.mode === mode)
}

function loadPoints() {
  const { width, height, from, result } = composition
  if (!result) return
  const supported = gpu?.load(width, height, from, result)
  for (const button of modes) {
    if (button.dataset.mode === 'swap') continue
    button.disabled = !supported
    if (!supported) button.title = 'WebGL 2 required for this mode and image size'
  }
  $('#surprise').hidden = !supported
  if (!supported) selectMode('swap')
}

points.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  pause()
  gpu = null
  if (composition) {
    loadPoints()
    render(progress)
    notify('Graphics unavailable. Switched to Swap.')
  }
})
points.addEventListener('webglcontextrestored', () => {
  gpu = createPoints(points)
  if (composition) loadPoints()
})

function showInputs(pair) {
  for (const side of ['source', 'target']) {
    const img = $('#' + side + ' img')
    if (img.getAttribute('src') !== pair[side]) img.src = pair[side]
  }
}

function releaseUnused(oldPair, newPair) {
  for (const url of Object.values(oldPair)) {
    if (url.startsWith('blob:') && !Object.values(newPair).includes(url)) URL.revokeObjectURL(url)
  }
}

function setBusy(value) {
  busy = value
  $('#loading').hidden = !busy
  $('.frame').hidden = $('#info').hidden = busy || !composition
  for (const el of document.querySelectorAll('[data-ready]')) el.disabled = busy || !composition?.result
  $('#print').disabled = $('#resolution').disabled = busy || !composition
  for (const el of document.querySelectorAll('.pick, #switch, #reset')) el.disabled = busy
  setStatus()
}

async function prepare(pair, options = settings) {
  if (busy) return
  pause()
  setBusy(true)
  showInputs(pair)
  try {
    const next = await arrange(pair, options)
    if (!next.result && pair.source === images.source && pair.target !== images.target) {
      throw new Error('Choose a target measuring ' + next.width + ' × ' + next.height + ' px.')
    }
    releaseUnused(images, pair)
    images = pair
    settings = options
    composition = next
    swaps = null
    const { width, height } = next
    showResolution(settings, next)
    $('#target').classList.toggle('mismatch', !next.result)
    $('#target .photo').dataset.need = 'Pick ' + width + ' × ' + height
    if (!next.result) notify('Select a matching target or turn off the size requirement.')
    player.classList.toggle('low-res', Math.max(width, height) <= 512)
    $('#still').classList.toggle('low-res', Math.max(width, height) <= 512)
    $('.frame').style.setProperty('--ratio', width / height)
    $('#dimensions').textContent = width + ' × ' + height
    $('#count').textContent = (width * height).toLocaleString('en-US') + ' pixels'
    loadPoints()
    paint($('#still'), next, next.print)
    const mini = $('#mini')
    mini.width = mini.height = 128
    const side = Math.min(width, height)
    mini.getContext('2d').drawImage($('#still'), (width - side) / 2, (height - side) / 2, side, side, 0, 0, 128, 128)
    render(settings.resultOnly && next.result ? 1 : 0)
  } catch (error) {
    releaseUnused(pair, images)
    showInputs(images)
    notify(error.message || 'Could not read that image.')
  } finally {
    setBusy(false)
  }
}

function choose(side, file) {
  if (!file || busy) return
  if (!file.type.startsWith('image/')) return notify('Choose an image file.')
  prepare({ ...images, [side]: URL.createObjectURL(file) })
}

for (const el of document.querySelectorAll('.pick')) {
  el.onclick = () => {
    activeUpload = el.id
    $('#file').click()
  }
  el.ondragover = event => {
    event.preventDefault()
    el.classList.add('dragging')
  }
  el.ondragleave = event => {
    if (!el.contains(event.relatedTarget)) el.classList.remove('dragging')
  }
  el.ondrop = event => {
    event.preventDefault()
    el.classList.remove('dragging')
    choose(el.id, event.dataTransfer.files[0])
  }
}
$('#file').onchange = event => {
  choose(activeUpload, event.target.files[0])
  event.target.value = ''
}
$('#switch').onclick = () => prepare({ source: images.target, target: images.source })
$('#resolution').onclick = () => {
  pause()
  editResolution(composition, settings, options => prepare(images, options))
}
$('#reset').onclick = () => {
  selectMode('quantum')
  duration.value = '10'
  loop = false
  $('#repeat').setAttribute('aria-pressed', 'false')
  prepare(demo, defaults)
}
$('#toggle').onclick = toggle
$('#begin').onclick = () => { pause(); render(0) }
$('#end').onclick = () => { pause(); render(1) }
timeline.oninput = () => { pause(); render(timeline.valueAsNumber / timeline.max) }
duration.oninput = updateTime
$('#repeat').onclick = () => {
  loop = !loop
  $('#repeat').setAttribute('aria-pressed', loop)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) pause()
})

// Draw the path samples in the motion picker as small square pixels.
for (const button of modes) {
  const style = button.dataset.mode
  let dots = ''
  function dot(x, y, size) {
    dots += '<rect x="' + (x - size/2) + '" y="' + (y - size/2) + '" width="' + size + '" height="' + size + '"/>'
  }
  if (style === 'quantum') {
    for (let i = 0; i < 42; i++) {
      const t = Math.PI * i / 21
      const r = 10 + 4 * Math.cos(3*t)
      dot(30 + 1.42*r*Math.cos(2*t), 16 + r*Math.sin(2*t), 2.4 + Math.sin(3*t))
    }
  } else if (style === 'globe') {
    for (let row = -2; row <= 2; row++) {
      const t = row * 0.59
      for (let i = -3; i <= 3; i++) dot(30 + 14*Math.cos(t)*Math.sin(i*.5), 16 + 14*Math.sin(t), 3 - .35*Math.abs(i))
    }
  } else if (style === 'ripple') {
    for (let row = -1; row <= 1; row++) {
      for (let i = 0; i < 12; i++) dot(8 + i*4, 16 + row*6 + 5*Math.sin(i*1.05 + row*.65), 2.8)
    }
  } else if (style === 'flow') {
    for (let i = 0; i < 10; i++) {
      for (let j = -1; j <= 1; j++) dot(7.5 + i*5, 16 + j*5.4 + 6*Math.sin(.65*i + .3*j), 1.5 + i*.22)
    }
  } else if (style === 'orbit') {
    for (let i = 0; i < 26; i++) {
      const t = i * .39
      dot(30 + (4 + .68*i)*Math.cos(t), 16 + (2 + .48*i)*Math.sin(t), 1.7 + .07*i)
    }
  } else if (style === 'helix') {
    for (let i = 0; i < 13; i++) {
      for (const sign of [-1, 1]) dot(6 + i*4, 16 + sign*10*Math.sin(i*.75), 2.8)
    }
  } else if (style === 'glitch' || style === 'rain') {
    for (let i = 0; i < 7; i++) {
      for (let k = 0; k < 4 + i%3; k++) {
        if (style === 'rain') dot(12 + i*6, 2 + (i*7)%10 + k*4, 1 + .5*k)
        else dot(7 + (i*17)%25 + k*4, 4 + i*4, 2.8)
      }
    }
  } else if (style !== 'swap') {
    for (let i = 0; i < 36; i++) {
      const a = i * Math.PI / 18
      const r = style === 'bloom' ? 9 + 5*Math.cos(a*6)
        : style === 'eclipse' ? 8 + i%2*4 : 4 + Math.floor(i/12)*5
      const theta = style === 'fireworks' ? 3*a : a
      dot(30 + 1.4*r*Math.cos(theta), 16 + r*Math.sin(theta), 2.4)
    }
  } else {
    for (let i = 0; i < 9; i++) {
      dot(10 + 5*i, 10, 1.65 + .26*i)
      dot(50 - 5*i, 22, 1.65 + .26*i)
    }
    for (const offset of [-4,4]) {
      dot(46, 10 + offset, 3)
      dot(14, 22 + offset, 3)
    }
  }
  button.querySelector('svg').innerHTML = dots
  button.onclick = () => {
    selectMode(style)
    if (!busy) render(progress)
  }
}

$('#surprise').onclick = () => {
  const choices = modes.filter(button => !button.disabled && button.dataset.mode !== mode)
  if (!choices.length) return
  pause()
  selectMode(choices[Math.floor(Math.random() * choices.length)].dataset.mode)
  render(0)
  toggle()
}

async function save(button, bytes, name) {
  button.disabled = true
  try {
    const png = await encodePNG(composition.width, composition.height, bytes)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(png)
    link.download = name + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } catch {
    notify('PNG export failed. Try a smaller source image.')
  } finally {
    button.disabled = busy
  }
}
$('#export').onclick = () => save($('#export'), composition.result, 'pixel-drift')
$('#save-print').onclick = () => save($('#save-print'), composition.print, 'einstein-print')
function openDialog(dialog) {
  pause()
  dialog.showModal()
}
$('#about').onclick = () => openDialog($('#how'))
$('#print').onclick = () => openDialog($('#print-view'))
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclick = event => {
    if (event.target !== dialog) return
    const { left, top, right, bottom } = dialog.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close()
  }
}

const player = $('#player')
function syncFullscreen() {
  const expanded = document.fullscreenElement || player.classList.contains('expanded')
  if (expanded) setIcon($('#fullscreen'), 'shrink', 'Exit fullscreen')
  else setIcon($('#fullscreen'), 'expand', 'Expand preview')
}
$('#fullscreen').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen()
  if (player.requestFullscreen && !player.classList.contains('expanded')) {
    try { return await player.requestFullscreen() } catch { /* Use CSS if embedded. */ }
  }
  player.classList.toggle('expanded')
  syncFullscreen()
}
document.onfullscreenchange = syncFullscreen
document.onkeydown = event => {
  if (event.key === 'Escape' && player.classList.contains('expanded')) {
    player.classList.remove('expanded')
    syncFullscreen()
  }
  if (event.code !== 'Space' || $('dialog[open]') || event.target.closest('button,a')) return
  event.preventDefault()
  if (!event.repeat) toggle()
}

updateTime()
prepare(demo)
