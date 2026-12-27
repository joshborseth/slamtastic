/** Films a piece of a match as it plays: the picture with the letters over it and the sound, by what the browser has for it. Nothing leaves the computer. */
const KINDS = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.4d0033,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const clipKind = () => (typeof MediaRecorder === 'undefined' ? '' : KINDS.find(k => MediaRecorder.isTypeSupported(k)) ?? '')
export class Clip {
  private rec: MediaRecorder; private parts: Blob[] = []; private stream: MediaStream; private kind = clipKind()
  constructor(canvas: HTMLCanvasElement, sound: MediaStream | null) {
    this.stream = canvas.captureStream(60); for (const t of sound?.getAudioTracks() ?? []) this.stream.addTrack(t.clone())
    // About a tenth of a bit for each dot of each picture: a fast game with leaves and smoke wants that.
    this.rec = new MediaRecorder(this.stream, { mimeType: this.kind, videoBitsPerSecond: Math.min(40e6, canvas.width * canvas.height * 6), audioBitsPerSecond: 160000 })
    this.rec.ondataavailable = e => { if (e.data.size) this.parts.push(e.data) }; this.rec.start(1000)
  }
  private done() { for (const t of this.stream.getTracks()) t.stop() }
  /** Ends it and gives it to whoever sits here as a file. The answer is how many megabytes it has. */
  save(name: string) {
    return new Promise<number>((got, bad) => {
      this.rec.onerror = () => { this.done(); bad(new Error('The browser could not film this.')) }
      this.rec.onstop = () => {
        this.done(); const all = new Blob(this.parts, { type: this.kind.split(';')[0] }); if (!all.size) { bad(new Error('The browser could not film this.')); return }
        const a = document.createElement('a'); a.href = URL.createObjectURL(all); a.download = `${name}.${this.kind.includes('mp4') ? 'mp4' : 'webm'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); got(all.size / 1e6)
      }
      this.rec.stop()
    })
  }
  drop() { this.rec.onstop = () => this.done(); if (this.rec.state !== 'inactive') this.rec.stop() }
}
