import { useResolvedImage } from '@/lib/image-src'
import { cn } from '@/lib/utils'

export function OrganizationLogo({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const photo = useResolvedImage(src)
  const letter = name.trim().charAt(0) || 'D'

  if (photo.src) {
    return <img src={photo.src} alt="" className={cn('shrink-0 rounded-md object-cover', className)} onError={photo.onError} />
  }

  return (
    <span className={cn('grid shrink-0 place-items-center rounded-md bg-primary-subtle font-bold text-primary', className)}>
      {letter}
    </span>
  )
}
