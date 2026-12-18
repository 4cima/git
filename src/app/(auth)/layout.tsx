/**
 * Auth Layout - Split-screen design for login/register pages
 * Left: Branding and features
 * Right: Auth forms
 * Mobile: Stacked vertically
 */

import { Flame, BookMarked, Play, Star } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'تسجيل الدخول',
  robots: { index: false, follow: false },
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-ink flex" dir="rtl">
      {/* Background gradient */}
      <div className="fixed inset-0 bg-gradient-to-br from-ink via-surface to-ink pointer-events-none" />
      
      {/* Branding Section - Desktop Left Panel */}
      <div className="hidden lg:flex lg:w-[40%] relative z-10 flex-col justify-center px-12 border-r border-line">
        <div className="max-w-md">
          {/* Logo */}
          <Link href="/" className="inline-flex items-center gap-2 mb-8 group">
            <div className="flex items-center gap-1 font-black text-4xl tracking-tighter lowercase" dir="ltr">
              <span className="text-red-600 group-hover:scale-110 transition-transform">4</span>
              <span className="text-cyan-400 group-hover:scale-110 transition-transform">cima</span>
            </div>
          </Link>
          
          {/* Tagline */}
          <div className="space-y-2 mb-12">
            <h1 className="text-3xl font-bold text-paper">
              استمتع بأفضل تجربة سينمائية
            </h1>
            <p className="text-lg text-muted">
              The ultimate cinema experience
            </p>
          </div>
          
          {/* Features */}
          <div className="space-y-6">
            <div className="flex items-start gap-4 group">
              <div className="p-2 rounded-lg bg-red-600/10 text-red-600 group-hover:bg-red-600/20 transition-colors">
                <BookMarked size={24} />
              </div>
              <div>
                <h3 className="font-semibold text-paper mb-1">قائمة متابعة شخصية</h3>
                <p className="text-sm text-subtle">Personal watchlist</p>
              </div>
            </div>
            
            <div className="flex items-start gap-4 group">
              <div className="p-2 rounded-lg bg-cyan-400/10 text-cyan-400 group-hover:bg-cyan-400/20 transition-colors">
                <Play size={24} />
              </div>
              <div>
                <h3 className="font-semibold text-paper mb-1">متابعة مشاهدتك</h3>
                <p className="text-sm text-subtle">Continue watching</p>
              </div>
            </div>
            
            <div className="flex items-start gap-4 group">
              <div className="p-2 rounded-lg bg-raised text-muted group-hover:bg-white/10 transition-colors">
                <Star size={24} />
              </div>
              <div>
                <h3 className="font-semibold text-paper mb-1">تقييمات ومراجعات</h3>
                <p className="text-sm text-subtle">Ratings & reviews</p>
              </div>
            </div>
          </div>
          
          {/* Decorative element */}
          <div className="absolute bottom-12 right-12 opacity-10">
            <Flame size={120} className="text-red-600" />
          </div>
        </div>
      </div>
      
      {/* Form Section - Desktop Right Panel / Mobile Full Width */}
      <div className="flex-1 relative z-10 flex items-center justify-center p-4 lg:p-8">
        {/* Mobile Logo */}
        <div className="absolute top-4 right-4 lg:hidden">
          <Link href="/" className="inline-flex items-center gap-1 font-black text-2xl tracking-tighter lowercase" dir="ltr">
            <span className="text-red-600">4</span>
            <span className="text-cyan-400">cima</span>
          </Link>
        </div>
        
        {/* Form Container */}
        <div className="w-full max-w-md">
          {children}
        </div>
      </div>
    </div>
  )
}
