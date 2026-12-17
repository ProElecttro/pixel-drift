import { gridSize } from './resolution.js'

const $ = selector => document.querySelector(selector)
const presets = [...document.querySelectorAll('#presets button')]
const w = $('#width')
const h = $('#height')
const lock = $('#locked')
const exact = $('#exact')
const skip = $('#result-only')
const note = $('#size-note')
const dialog = $('#size-view')
const dims = (width, height) => width + ' × ' + height

export const defaults = { size: null, strict: false, resultOnly: false }

export function showResolution(settings, grid) {
  const tag = settings.size ? '' : 'Original · '
  $('#size-label').textContent = tag + dims(grid.width, grid.height)
  $('#resolution').title = settings.strict ? 'Exact target size required' : 'Change the source pixel grid'
}

export function editResolution({ nativeWidth, nativeHeight }, settings, apply) {
  const ratio = nativeWidth / nativeHeight
  let choice = settings.size

  function update() {
    presets.forEach(p => p.setAttribute('aria-pressed', (Number(p.value) || null) === choice))
    try {
      const { width, height } = gridSize(nativeWidth, nativeHeight, choice)
      const same = width === nativeWidth && height === nativeHeight
      note.textContent = (width * height).toLocaleString('en-US') + ' pixels. ' + (same
        ? 'This keeps every original pixel exactly once.'
        : 'Resizing samples or repeats source pixels. Each selected pixel is used once in the result.')
      $('#match-note').textContent = exact.checked
        ? 'Only targets measuring ' + dims(width, height) + ' px will be accepted.'
        : 'Targets will be center-cropped to ' + dims(width, height) + ' px.'
      note.classList.remove('invalid')
      $('#apply').disabled = false
    } catch (err) {
      note.classList.add('invalid')
      note.textContent = err.message
      $('#apply').disabled = true
    }
  }

  function setPreset(next) {
    choice = next
    const { width, height } = gridSize(nativeWidth, nativeHeight, choice)
    w.value = width
    h.value = height
    lock.checked = typeof choice === 'number' || !choice || height === Math.round(width / ratio)
    update()
  }

  function custom(field) {
    if (lock.checked && field.valueAsNumber > 0) {
      if (field === w) h.value = Math.max(1, Math.round(w.valueAsNumber / ratio))
      else w.value = Math.max(1, Math.round(h.valueAsNumber * ratio))
    }
    choice = { width: w.valueAsNumber, height: h.valueAsNumber }
    update()
  }

  for (const p of presets) p.onclick = () => setPreset(Number(p.value) || null)
  w.oninput = () => custom(w)
  h.oninput = () => custom(h)
  lock.onchange = () => { if (lock.checked) custom(w) }
  exact.onchange = update
  exact.checked = settings.strict
  skip.checked = settings.resultOnly
  setPreset(choice)
  $('#native-size').textContent = 'Source is ' + dims(nativeWidth, nativeHeight) + ' px. Presets set the longest side.'
  $('#size-form').onsubmit = event => {
    event.preventDefault()
    dialog.close()
    apply({ size: choice, strict: exact.checked, resultOnly: skip.checked })
  }
  dialog.showModal()
}
