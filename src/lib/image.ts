/** Read an image file, downscale it and return a JPEG data URL (keeps localStorage small) */
export function readImage(file: File, max = 800, quality = 0.75, square = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      let sx = 0, sy = 0, sw = img.width, sh = img.height
      if (square) {
        const m = Math.min(sw, sh)
        sx = (sw - m) / 2
        sy = (sh - m) / 2
        sw = sh = m
      }
      const k = Math.min(1, max / Math.max(sw, sh))
      const c = document.createElement('canvas')
      c.width = Math.round(sw * k)
      c.height = Math.round(sh * k)
      c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')) }
    img.src = url
  })
}

/** Hidden file input helper */
export function pickImage(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.click()
  })
}
