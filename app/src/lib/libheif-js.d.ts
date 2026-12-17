declare module 'libheif-js/wasm-bundle' {
  interface Pixels { data: Uint8ClampedArray; width: number; height: number }
  interface HeifImage {
    get_width(): number
    get_height(): number
    display(into: Pixels, done: (out: Pixels | null) => void): void
  }
  const libheif: { HeifDecoder: new () => { decode(bytes: Uint8Array): HeifImage[] } }
  export default libheif
}
