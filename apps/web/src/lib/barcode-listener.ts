export function attachBarcodeListener(onBarcode: (code: string) => void) {
  let buffer = ''
  let lastKeyTime = 0
  const SCAN_INTERVAL_MS = 50

  function onKeyDown(e: KeyboardEvent) {
    const now = Date.now()
    if (e.key === 'Enter') {
      if (buffer.length >= 4) onBarcode(buffer)
      buffer = ''
      return
    }
    if (now - lastKeyTime > SCAN_INTERVAL_MS && buffer.length > 0) buffer = ''
    if (e.key.length === 1) buffer += e.key
    lastKeyTime = now
  }

  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
