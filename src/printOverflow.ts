export function hasCardOverflow(area: HTMLElement | undefined) {
  return Array.from(area?.querySelectorAll<HTMLElement>('.card-face') ?? []).some(
    face => face.scrollHeight > face.clientHeight || face.scrollWidth > face.clientWidth,
  )
}
