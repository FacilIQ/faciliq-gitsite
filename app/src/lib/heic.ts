/*
 * iPhone photos (.heic) become JPEG before they upload, as the classic photo dropzones do: the
 * upload stores a .heic under a .jpg name without converting it, so it would not open. The decoder
 * is in this site (the page's content policy allows no other script source), in a worker that loads
 * only when such a file is picked.
 */
interface Decoded { width: number; height: number; data: Uint8ClampedArray }

const isHeic = (file: File) => /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]$/i.test(file.type)

function decode(bytes: ArrayBuffer): Promise<Decoded> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./heic.worker.ts', import.meta.url), { type: 'module' })
    const end = () => worker.terminate()
    worker.onmessage = (e: MessageEvent<Decoded | { error: string }>) => {
      end()
      if ('error' in e.data) reject(new Error(e.data.error))
      else resolve(e.data)
    }
    worker.onerror = e => { end(); reject(new Error(e.message || 'The photo converter did not load.')) }
    worker.postMessage(bytes, [bytes])
  })
}

/** The file itself, or its JPEG when it is a HEIC photo. Throws when it cannot be converted. */
export async function heicToJpeg(file: File): Promise<File> {
  if (!isHeic(file)) return file
  try {
    const img = await decode(await file.arrayBuffer())
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    canvas.getContext('2d')!.putImageData(new ImageData(img.data as never, img.width, img.height), 0, 0)
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.8))
    if (!blob) throw new Error('no image')
    return new File([blob], file.name.replace(/\.hei[cf]$/i, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
  } catch (e) {
    console.error('HEIC conversion failed', e)
    throw new Error('Failed to convert HEIC file. Please convert to JPEG first.')
  }
}
