// src/app/api/sub-categories/route.js
import { NextResponse } from 'next/server';
import { getAsunaAdmin, resolveMainCategorySlug } from '../../../lib/postgres';
import cache from '../../../lib/cache';

// GET: Fetch subcategories (optionally filtered by mainCategorySlug or by slug directly) for public display
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const mainCategorySlug = searchParams.get('mainCategorySlug');
    const subCategorySlug = searchParams.get('slug');

    const cacheKey = `subcats_${(mainCategorySlug || '').toLowerCase()}_${(subCategorySlug || '').toLowerCase()}`;
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
      return NextResponse.json(cachedData, {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          'X-Cache': 'HIT',
        },
      });
    }

    const db = getAsunaAdmin();
    const { data, error } = await db
      .from('sub_categories')
      .select('id, name, slug, description, main_category:main_categories!inner(id, name, slug)')
      .order('name', { ascending: true })
      .limit(1000);

    if (error) throw error;

    let rows = Array.isArray(data) ? data : [];

    if (subCategorySlug && subCategorySlug.trim()) {
      const cleanRaw = subCategorySlug.trim().toLowerCase();
      const cleanSubSlug = cleanRaw.replace(/-impurities$/i, '');
      const nameA = cleanSubSlug.replace(/-/g, ' ');
      const nameB = cleanRaw.replace(/-/g, ' ');
      rows = rows.filter((r) => {
        const s = (r.slug || '').toLowerCase();
        const n = (r.name || '').toLowerCase();
        return s === cleanRaw || s === cleanSubSlug || n === nameA || n === nameB;
      });
    } else if (mainCategorySlug && mainCategorySlug.trim()) {
      const rawMain = mainCategorySlug.trim().toLowerCase();
      const mappedMainSlug = resolveMainCategorySlug(rawMain).toLowerCase();
      const nameA = rawMain.replace(/-/g, ' ');
      const nameB = mappedMainSlug.replace(/-/g, ' ');
      rows = rows.filter((r) => {
        const mc = r.main_category;
        if (!mc) return false;
        const s = (mc.slug || '').toLowerCase();
        const n = (mc.name || '').toLowerCase();
        return s === rawMain || s === mappedMainSlug || n === nameA || n === nameB;
      });
    }

    const subCategories = rows.map((r) => ({
      _id: r.id,
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description || '',
      mainCategory: {
        _id: r.main_category.id,
        id: r.main_category.id,
        name: r.main_category.name,
        slug: r.main_category.slug,
      },
    }));

    const payload = { success: true, subCategories };
    cache.set(cacheKey, payload, 300);

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    console.error('[GET /api/sub-categories] Error fetching subcategories (public API):', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
