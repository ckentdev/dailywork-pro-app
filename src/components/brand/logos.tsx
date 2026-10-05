import { useId, type SVGProps } from 'react'

export function CanvaLogo(props: SVGProps<SVGSVGElement>) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 24 24" aria-hidden stroke="none" {...props}>
      <defs>
        <linearGradient id={id} x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00C4CC" />
          <stop offset="48%" stopColor="#7D2AE8" />
          <stop offset="100%" stopColor="#FF2D87" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10" fill={`url(#${id})`} />
      <path fill="#fff" d="M17.2 8.05a5.55 5.55 0 1 0 .05 7.9l-1.85-1.35a3.35 3.35 0 1 1-.05-5.2l1.85-1.35z" />
    </svg>
  )
}

export function DrawioLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 225 225" aria-hidden stroke="none" {...props}>
      <path fill="#F08705" d="M225,215.4c0,5.3-4.3,9.6-9.5,9.6l0,0H9.6c-5.3,0-9.6-4.3-9.6-9.5l0,0V9.6C0,4.3,4.3,0,9.5,0l0,0h205.9c5.3,0,9.6,4.3,9.6,9.5l0,0V215.4z" />
      <path fill="#DF6C0C" d="M225,215.4c0,5.3-4.3,9.6-9.5,9.6l0,0H77.1l-44.8-45.5L60.2,134l82.7-102.7l82.1,84.5V215.4z" />
      <path fill="#fff" d="M184.6,125.8h-23.7l-25-42.7c5.7-1.2,9.8-6.2,9.7-12V39c0-6.8-5.4-12.3-12.2-12.3h-0.1H91.6c-6.8,0-12.3,5.4-12.3,12.2V39v32.1c0,5.8,4,10.8,9.7,12l-25,42.7H40.4c-6.8,0-12.3,5.4-12.3,12.2v0.1v32.1c0,6.8,5.4,12.3,12.2,12.3h0.1h41.7c6.8,0,12.3-5.4,12.3-12.2v-0.1v-32.1c0-6.8-5.4-12.3-12.2-12.3h-0.1h-4l24.8-42.4h19.3l24.9,42.4H143c-6.8,0-12.3,5.4-12.3,12.2v0.1v32.1c0,6.8,5.4,12.3,12.2,12.3h0.1h41.7c6.8,0,12.3-5.4,12.3-12.2v-0.1v-32.1c0-6.8-5.4-12.3-12.2-12.3C184.7,125.8,184.7,125.8,184.6,125.8z" />
    </svg>
  )
}

export function WhiteboardLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden stroke="none" {...props}>
      <rect width="24" height="24" rx="5" fill="#1F6FEB" />
      <rect x="3.6" y="4.4" width="16.8" height="11.2" rx="1.4" fill="#fff" />
      <path fill="#F5C518" d="M6 7.2h8.2v1.35H6z" />
      <path fill="#2EA56A" d="M6 9.4h5.4v1.25H6z" />
      <path fill="#FF5A5F" d="M14.7 12.6l4.1 4.1-1.7 1.7-4.1-4.1z" />
      <path fill="#1a1a1a" d="M17.4 17.2l1.8 1.8.9-.9-1.8-1.8z" />
    </svg>
  )
}

export function FigmaLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 38 57" aria-hidden stroke="none" {...props}>
      <path fill="#1ABCFE" d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0z" />
      <path fill="#0ACF83" d="M0 47.5A9.5 9.5 0 0 0 9.5 57H19V38H9.5A9.5 9.5 0 0 0 0 47.5z" />
      <path fill="#FF7262" d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19z" />
      <path fill="#F24E1E" d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5z" />
      <path fill="#A259FF" d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5z" />
    </svg>
  )
}
