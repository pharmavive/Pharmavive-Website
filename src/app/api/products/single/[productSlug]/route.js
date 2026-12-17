// src/app/api/products/single/[productSlug]/route.js
import { NextResponse } from 'next/server';
import { getAsunaAdmin } from '../../../../../lib/postgres';
import cache from '../../../../../lib/cache';

export async function GET(request, { params }) {
  let productSlug;
  try {
    const awaitedParams = await params;
    productSlug = awaitedParams?.productSlug;

    if (!productSlug) {
      return NextResponse.json({ success: false, error: 'Product slug is required.' }, { status: 400 });
    }

    const cacheKey = `single_prod_${productSlug.toLowerCase()}`;
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
      return NextResponse.json(cachedData, {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
          'X-Cache': 'HIT',
        },
      });
    }

    const db = getAsunaAdmin();
    const { data: r, error: prodErr } = await db
      .from('products')
      .select(
        'id, name, slug, cat_number, chemical_name, cas_number, molecular_formula, molecular_weight, purity, image, stock, created_at, updated_at, sub_category_id, sub_category:sub_categories!inner(id, name, slug, description, main_category:main_categories!inner(id, name, slug))'
      )
      .eq('slug', productSlug)
      .maybeSingle();

    if (prodErr) throw prodErr;
    if (!r) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    const product = {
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
        description: r.sub_category.description || '',
        mainCategory: {
          _id: r.sub_category.main_category.id,
          id: r.sub_category.main_category.id,
          name: r.sub_category.main_category.name,
          slug: r.sub_category.main_category.slug,
        },
      },
    };

    const { data: relRows, error: relErr } = await db
      .from('products')
      .select('id, name, slug, cat_number, cas_number, molecular_formula, molecular_weight, image, stock')
      .eq('sub_category_id', r.sub_category_id)
      .neq('id', r.id)
      .order('name', { ascending: true })
      .limit(4);

    if (relErr) throw relErr;

    const relatedProducts = (relRows || []).map((rp) => ({
      _id: rp.id,
      id: rp.id,
      name: rp.name,
      slug: rp.slug,
      catNumber: rp.cat_number,
      casNumber: rp.cas_number,
      molecularFormula: rp.molecular_formula,
      molecularWeight: rp.molecular_weight,
      image: rp.image,
      stock: rp.stock,
    }));

    const payload = { success: true, product, relatedProducts };
    cache.set(cacheKey, payload, 300);

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
        'X-Cache': 'MISS',
      },
    });
  } catch (error) {
    console.error(`[API Single Product] Error fetching product by slug "${productSlug}":`, error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
