import { NextRequest, NextResponse } from 'next/server'
import { executeFirst } from '@/lib/db'
import { extractTmdbIdFromSlug } from '@/lib/slugGenerator'

export const dynamic = 'force-dynamic'
export const revalidate = 3600

interface RouteParams {
  params: Promise<{ slug: string }>
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { slug } = await params
    
    console.log('🔄 [API /series/:slug] Fetching series:', slug)
    
    // المرحلة 2 بند 3: احتياط tmdb_id لأي صيغة سلاج (رقم / w-{id}-{year} / {كلمات}-{id})
    const tmdbId = extractTmdbIdFromSlug(slug)
    const series = await executeFirst(
      // نفس بوابة العرض المستخدمة في صفحة المسلسل (clean/approved + سنة ≥ 2000):
      // المسار ده كان بيرجّع حتى المسلسلات المحجوبة (blocked) لأي حد يعرف الـslug.
      `SELECT * FROM tv_series
        WHERE (slug = ? OR tmdb_id = ?)
          AND (filter_status IN ('clean', 'reviewed_approved') OR filter_status IS NULL)
          AND first_air_year IS NOT NULL AND first_air_year >= 2000
        ORDER BY (slug = ?) DESC
        LIMIT 1`,
      [slug, tmdbId ?? -1, slug]
    )
    
    if (!series) {
      return NextResponse.json({ error: 'Series not found' }, { status: 404 })
    }
    
    // seasons_json is stored in tv_series — no separate tv_seasons table
    let seasons: unknown[] = []
    try {
      seasons = series.seasons_json
        ? JSON.parse(series.seasons_json as string)
        : []
    } catch {
      console.log('seasons_json parse failed')
    }
    
    console.log('✅ [API /series/:slug] Series found:', series.name_ar || series.name_en)
    
    return NextResponse.json({
      ...series,
      seasons
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
      }
    })
  } catch (error) {
    console.error('❌ [API /series/:slug] Error fetching series:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
