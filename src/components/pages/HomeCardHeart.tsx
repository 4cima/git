'use client'

import { Heart } from 'lucide-react'

type CardState = 'neutral' | 'favorite' | 'completed'

interface HomeCardHeartProps {
  state: CardState
  loading: boolean
  onClick: (e: React.MouseEvent) => void
  isLoggedIn?: boolean // Optional prop to control visibility
}

export function HomeCardHeart({ state, loading, onClick, isLoggedIn = true }: HomeCardHeartProps) {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onClick(e)
  }
  
  // Don't render if user is not logged in
  if (!isLoggedIn) {
    return null
  }
  
  return (
    <button
      onClick={handleClick}
      disabled={loading}
      type="button"
      aria-label={
        state === 'neutral' ? 'إضافة للمفضلة' :
        state === 'favorite' ? 'نقل لتمت المشاهدة' :
        'إزالة من تمت المشاهدة'
      }
      className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors duration-200 ${
        state === 'favorite'
          ? 'border-transparent bg-danger text-white'
          : state === 'completed'
          ? 'border-transparent bg-ok text-ink'
          : 'border-white/25 bg-ink/70 text-paper hover:bg-ink/90'
      } ${loading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      title={
        state === 'neutral' ? 'إضافة للمفضلة' :
        state === 'favorite' ? 'نقل لتمت المشاهدة' :
        'إزالة من تمت المشاهدة'
      }
    >
      <Heart size={16} className={state === 'neutral' ? '' : 'fill-current'} />
    </button>
  )
}
