// Decodes one HEIC photo to RGBA pixels (libheif). Used by ./heic.ts.
import libheif from 'libheif-js/wasm-bundle'

const post = self.postMessage.bind(self) as (m: unknown, t?: Transferable[]) => void

self.onmessage = (e: MessageEvent<ArrayBuffer>) => {
  try {
    const images = new libheif.HeifDecoder().decode(new Uint8Array(e.data))
    if (!images.length) throw new Error('No image in the file.')
    const image = images[0]
    const width = image.get_width()
    const height = image.get_height()
    const data = new Uint8ClampedArray(width * height * 4)
    image.display({ data, width, height }, out => {
      if (!out) post({ error: 'The photo could not be read.' })
      else post({ width, height, data: out.data }, [out.data.buffer])
    })
  } catch (err) {
    post({ error: String((err as Error)?.message || err) })
  }
}
