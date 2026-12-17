// src/app/api/main-categories/route.js
import { NextResponse } from 'next/server';
import { getAsunaAdmin, resolveMainCategorySlug } from '../../../lib/postgres';
import cache from '../../../lib/cache';

// GET: Fetch all main categories enriched with live counts for public display
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const slug = searchParams.get('slug');

    const cacheKey = slug ? `main_cat_${slug.toLowerCase()}` : 'main_cat_all';
    const cached = cache.get(cacheKey);
    if (cached) {
      return NextResponse.json(
        { success: true, mainCategories: cached },
        {
          status: 200,
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          },
        }
      );
    }

    const db = getAsunaAdmin();
    const { data: rows, error } = await db.rpc('get_main_categories_with_counts');
    if (error) throw error;

    let list = Array.isArray(rows) ? rows : [];
    if (slug && slug.trim()) {
      const cleanSlug = slug.trim().toLowerCase();
      const mappedSlug = resolveMainCategorySlug(cleanSlug).toLowerCase();
      const nameVariantA = cleanSlug.replace(/-/g, ' ');
      const nameVariantB = mappedSlug.replace(/-/g, ' ');

      list = list.filter((mc) => {
        const s = (mc.slug || '').toLowerCase();
        const n = (mc.name || '').toLowerCase();
        return s === cleanSlug || s === mappedSlug || n === nameVariantA || n === nameVariantB;
      });
    }

    const enriched = list.map((mc) => {
      const pCount = Number(mc.product_count) || 0;
      const sCount = Number(mc.sub_category_count) || 0;
      return {
        _id: mc.id,
        id: mc.id,
        name: mc.name,
        slug: mc.slug,
        createdAt: mc.created_at,
        updatedAt: mc.updated_at,
        subCategoryCount: sCount,
        productCount: pCount,
        displayCount:
          pCount > 0
            ? `${pCount.toLocaleString()}+ Products`
            : sCount > 0
            ? `${sCount} Subcategories`
            : 'Available on Request',
      };
    });

    cache.set(cacheKey, enriched, 300);

    return NextResponse.json(
      { success: true, mainCategories: enriched },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (error) {
    console.error('[GET /api/main-categories] Error:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
