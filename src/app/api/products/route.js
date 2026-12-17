// src/app/api/products/route.js
import { NextResponse } from 'next/server';
import {
  getAsunaAdmin,
  resolveMainCategorySlug,
  escapeLikePattern,
  quotePostgrestFilterVal,
} from '../../../lib/postgres';
import cache from '../../../lib/cache';

// GET: Fetch products with search, pagination, and category filtering (public access)
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const subCategorySlug = (searchParams.get('subCategorySlug') || '').trim();
    const mainCategorySlug = (searchParams.get('mainCategorySlug') || '').trim();

    const parsedPage = parseInt(searchParams.get('page') || '1', 10);
    const parsedLimit = parseInt(searchParams.get('limit') || '12', 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(parsedLimit, 200) : 12;
    const skip = (page - 1) * limit;

    const cacheKey = `prods_${search.toLowerCase()}_${subCategorySlug.toLowerCase()}_${mainCategorySlug.toLowerCase()}_${page}_${limit}`;
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
      return NextResponse.json(cachedData, {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          'X-Cache': 'HIT',
        },
      });
    }

    const db = getAsunaAdmin();

    // Resolve category filter to matching sub_category_id list (avoids nested PostgREST OR quirks)
    const hasSubFilter = Boolean(subCategorySlug && subCategorySlug.toLowerCase() !== 'all');
    const hasMainFilter = Boolean(mainCategorySlug && mainCategorySlug.toLowerCase() !== 'all');
    let filteredSubIds = null;

    if (hasSubFilter || hasMainFilter) {
      const { data: allSubs, error: subErr } = await db
        .from('sub_categories')
        .select('id, name, slug, main_category:main_categories!inner(id, name, slug)')
        .limit(1000);
      if (subErr) throw subErr;

      let subs = Array.isArray(allSubs) ? allSubs : [];
      if (hasSubFilter) {
        const rawSub = subCategorySlug.toLowerCase();
        const cleanSub = rawSub.replace(/-impurities$/i, '');
        const nameA = cleanSub.replace(/-/g, ' ');
        const nameB = rawSub.replace(/-/g, ' ');
        subs = subs.filter((sc) => {
          const s = (sc.slug || '').toLowerCase();
          const n = (sc.name || '').toLowerCase();
          return s === rawSub || s === cleanSub || n === nameA || n === nameB;
        });
      }
      if (hasMainFilter) {
        const rawMain = mainCategorySlug.toLowerCase();
        const mappedMain = resolveMainCategorySlug(rawMain).toLowerCase();
        const nameA = rawMain.replace(/-/g, ' ');
        const nameB = mappedMain.replace(/-/g, ' ');
        subs = subs.filter((sc) => {
          const mc = sc.main_category;
          if (!mc) return false;
          const s = (mc.slug || '').toLowerCase();
          const n = (mc.name || '').toLowerCase();
          return s === rawMain || s === mappedMain || n === nameA || n === nameB;
        });
      }

      filteredSubIds = subs.map((s) => s.id);
      if (filteredSubIds.length === 0) {
        const emptyPayload = { success: true, products: [], totalCount: 0 };
        cache.set(cacheKey, emptyPayload, 180);
        return NextResponse.json(emptyPayload, {
          status: 200,
          headers: {
            'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
            'X-Cache': 'MISS',
          },
        });
      }
    }

    let queryBuilder = db
      .from('products')
      .select(
        'id, name, slug, cat_number, chemical_name, cas_number, molecular_formula, molecular_weight, purity, image, stock, created_at, updated_at, sub_category:sub_categories!inner(id, name, slug, main_category:main_categories!inner(id, name, slug))',
        { count: 'exact' }
      );

    if (filteredSubIds !== null) {
      queryBuilder = queryBuilder.in('sub_category_id', filteredSubIds);
    }

    if (search) {
      const pattern = quotePostgrestFilterVal(`%${escapeLikePattern(search)}%`);
      queryBuilder = queryBuilder.or(
        [
          `name.ilike.${pattern}`,
          `cat_number.ilike.${pattern}`,
          `chemical_name.ilike.${pattern}`,
          `cas_number.ilike.${pattern}`,
          `molecular_formula.ilike.${pattern}`,
          `molecular_weight.ilike.${pattern}`,
          `purity.ilike.${pattern}`,
        ].join(',')
      );
    }

    const { data: rows, count, error } = await queryBuilder
      .order('name', { ascending: true })
      .range(skip, skip + limit - 1);

    if (error) throw error;

    const totalCount = Number(count || 0);
    const products = (rows || []).map((r) => ({
      _id: r.id,
      id: r.id,
      name: r.name,
      slug: r.slug,
      catNumber: r.cat_number,
      chemicalName: r.chemical_name,
      casNumber: r.cas_number,
      molecularFormula: r.molecular_formula,
      molecularWeight: r.molecular_weight,
      purity: r.purity,
      image: r.image,
      stock: r.stock,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      subCategory: {
        _id: r.sub_category.id,
        id: r.sub_category.id,
        name: r.sub_category.name,
        slug: r.sub_category.slug,
        mainCategory: {
          _id: r.sub_category.main_category.id,
          id: r.sub_category.main_category.id,
          name: r.sub_category.main_category.name,
          slug: r.sub_category.main_category.slug,
        },
      },
    }));

    const payload = { success: true, products, totalCount };
    cache.set(cacheKey, payload, 180);

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    console.error('[GET /api/products] Error fetching products (public API):', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
