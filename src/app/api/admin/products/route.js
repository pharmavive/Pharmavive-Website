// src/app/api/admin/products/route.js
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import cloudinary, { uploadBufferToCloudinary } from '../../../../lib/cloudinary';
import {
  getAsunaAdmin,
  newId,
  getAuthSecret,
  extractCloudinaryPublicId,
  resolveUniqueProductSlug,
  isUniqueViolation,
  escapeLikePattern,
  quotePostgrestFilterVal,
} from '../../../../lib/postgres';
import { generateSlug } from '../../../../utils/stringUtils';
import cache from '../../../../lib/cache';

const PRODUCT_SELECT =
  'id, name, slug, cat_number, chemical_name, cas_number, molecular_formula, molecular_weight, purity, image, stock, created_at, updated_at, sub_category:sub_categories!inner(id, name, slug, main_category:main_categories!inner(id, name, slug))';

function mapProductRow(r) {
  return {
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
  };
}

function normalizeStock(stock) {
  if (typeof stock !== 'string') return 'Instock';
  const normalized = stock.trim().toLowerCase();
  if (normalized === 'out of stock' || normalized === 'outofstock') {
    return 'Out of stock';
  }
  return 'Instock';
}

function getFieldStr(formData, key) {
  const v = formData.get(key);
  return typeof v === 'string' ? v : '';
}

// --- GET Request (Fetch Products - Admin) ---
export async function GET(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim();
    const parsedLimit = parseInt(searchParams.get('limit') || '10', 10);
    const parsedSkip = parseInt(searchParams.get('skip') || '0', 10);
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(parsedLimit, 200) : 10;
    const skip = Number.isFinite(parsedSkip) && parsedSkip >= 0 ? parsedSkip : 0;

    const db = getAsunaAdmin();
    let queryBuilder = db.from('products').select(PRODUCT_SELECT, { count: 'exact' });

    if (search) {
      const pattern = quotePostgrestFilterVal(`%${escapeLikePattern(search)}%`);
      queryBuilder = queryBuilder.or(
        [
          `name.ilike.${pattern}`,
          `cat_number.ilike.${pattern}`,
          `chemical_name.ilike.${pattern}`,
          `cas_number.ilike.${pattern}`,
          `molecular_formula.ilike.${pattern}`,
        ].join(',')
      );
    }

    const { data: rows, count, error } = await queryBuilder
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);

    if (error) throw error;

    const totalCount = Number(count || 0);
    const products = (rows || []).map(mapProductRow);

    return NextResponse.json({ success: true, products, totalCount }, { status: 200 });
  } catch (error) {
    console.error('[API GET /api/admin/products] Error fetching products:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// --- POST Request (Create Product) ---
export async function POST(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const name = getFieldStr(formData, 'name').trim();
    const catNumber = getFieldStr(formData, 'catNumber').trim();
    const chemicalName = getFieldStr(formData, 'chemicalName').trim();
    const casNumber = getFieldStr(formData, 'casNumber').trim();
    const molecularFormula = getFieldStr(formData, 'molecularFormula').trim();
    const molecularWeight = getFieldStr(formData, 'molecularWeight').trim();
    const purity = getFieldStr(formData, 'purity').trim();
    const subCategory = getFieldStr(formData, 'subCategory').trim();
    const stock = getFieldStr(formData, 'stock');
    const imageFile = formData.get('image');

    if (!name || !catNumber || !subCategory) {
      return NextResponse.json(
        { success: false, error: 'Product name, catalog number, and subcategory are required.' },
        { status: 400 }
      );
    }

    const db = getAsunaAdmin();
    const [
      { data: dupName, error: errName },
      { data: dupCat, error: errCat },
      { data: subCheck, error: errSub },
    ] = await Promise.all([
      db.from('products').select('id').ilike('name', escapeLikePattern(name)).limit(1),
      db.from('products').select('id').ilike('cat_number', escapeLikePattern(catNumber)).limit(1),
      db.from('sub_categories').select('id').eq('id', subCategory).maybeSingle(),
    ]);

    if (errName) throw errName;
    if (errCat) throw errCat;
    if (errSub) throw errSub;

    if (dupName && dupName.length > 0) {
      return NextResponse.json(
        { success: false, error: `A product with the name "${name}" already exists.` },
        { status: 409 }
      );
    }
    if (dupCat && dupCat.length > 0) {
      return NextResponse.json(
        { success: false, error: `A product with the catalog number "${catNumber}" already exists.` },
        { status: 409 }
      );
    }
    if (!subCheck) {
      return NextResponse.json({ success: false, error: 'Subcategory not found.' }, { status: 404 });
    }

    let imageUrl = '';
    if (imageFile && typeof imageFile !== 'string' && imageFile.size > 0) {
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      const safeName = (imageFile.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
      const result = await uploadBufferToCloudinary(
        buffer,
        'product_images',
        `${Date.now()}-${safeName}`
      );
      imageUrl = result.secure_url;
    }

    const slug = await resolveUniqueProductSlug(generateSlug(name), catNumber);
    const id = newId();
    const finalStock = normalizeStock(stock);

    const { data: created, error: insErr } = await db
      .from('products')
      .insert({
        id,
        name,
        sub_category_id: subCategory,
        slug,
        cat_number: catNumber,
        chemical_name: chemicalName,
        cas_number: casNumber,
        molecular_formula: molecularFormula,
        molecular_weight: molecularWeight,
        purity,
        image: imageUrl,
        stock: finalStock,
      })
      .select(PRODUCT_SELECT)
      .single();

    if (insErr) throw insErr;
    cache.invalidateCatalog();
    return NextResponse.json({ success: true, product: mapProductRow(created) }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/admin/products] Error creating product:', error);
    if (isUniqueViolation(error)) {
      return NextResponse.json({ success: false, error: 'Duplicate product slug or field.' }, { status: 409 });
    }
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// --- PUT Request (Update Product) ---
export async function PUT(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const id = getFieldStr(formData, 'id').trim();
    const name = getFieldStr(formData, 'name').trim();
    const catNumber = getFieldStr(formData, 'catNumber').trim();
    const chemicalName = getFieldStr(formData, 'chemicalName').trim();
    const casNumber = getFieldStr(formData, 'casNumber').trim();
    const molecularFormula = getFieldStr(formData, 'molecularFormula').trim();
    const molecularWeight = getFieldStr(formData, 'molecularWeight').trim();
    const purity = getFieldStr(formData, 'purity').trim();
    const subCategory = getFieldStr(formData, 'subCategory').trim();
    const existingImageRaw = formData.get('existingImage');
    const existingImage = typeof existingImageRaw === 'string' ? existingImageRaw : undefined;
    const stockRaw = formData.get('stock');
    const imageFile = formData.get('image');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Product ID is required for update.' }, { status: 400 });
    }
    if (!name || !catNumber || !subCategory) {
      return NextResponse.json(
        { success: false, error: 'Product name, catalog number, and subcategory are required.' },
        { status: 400 }
      );
    }

    const db = getAsunaAdmin();
    const { data: existing, error: curErr } = await db
      .from('products')
      .select('id, name, slug, cat_number, image, stock')
      .eq('id', id)
      .maybeSingle();

    if (curErr) throw curErr;
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    const [
      { data: dupName, error: errName },
      { data: dupCat, error: errCat },
      { data: subCheck, error: errSub },
    ] = await Promise.all([
      db.from('products').select('id').ilike('name', escapeLikePattern(name)).neq('id', id).limit(1),
      db.from('products').select('id').ilike('cat_number', escapeLikePattern(catNumber)).neq('id', id).limit(1),
      db.from('sub_categories').select('id').eq('id', subCategory).maybeSingle(),
    ]);

    if (errName) throw errName;
    if (errCat) throw errCat;
    if (errSub) throw errSub;

    if (dupName && dupName.length > 0) {
      return NextResponse.json(
        { success: false, error: `A product with the name "${name}" already exists.` },
        { status: 409 }
      );
    }
    if (dupCat && dupCat.length > 0) {
      return NextResponse.json(
        { success: false, error: `A product with the catalog number "${catNumber}" already exists.` },
        { status: 409 }
      );
    }
    if (!subCheck) {
      return NextResponse.json({ success: false, error: 'Subcategory not found.' }, { status: 404 });
    }

    let imageUrl = existingImage !== undefined ? existingImage : existing.image || '';
    if (imageFile && typeof imageFile !== 'string' && imageFile.size > 0) {
      if (existing.image) {
        const oldPublicId = extractCloudinaryPublicId(existing.image, 'product_images');
        if (oldPublicId) {
          await cloudinary.uploader.destroy(oldPublicId).catch(() => {});
        }
      }
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      const safeName = (imageFile.name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_');
      const result = await uploadBufferToCloudinary(
        buffer,
        'product_images',
        `${Date.now()}-${safeName}`
      );
      imageUrl = result.secure_url;
    } else if (existingImage === '') {
      if (existing.image) {
        const oldPublicId = extractCloudinaryPublicId(existing.image, 'product_images');
        if (oldPublicId) {
          await cloudinary.uploader.destroy(oldPublicId).catch(() => {});
        }
      }
      imageUrl = '';
    }

    let nextSlug = existing.slug;
    if (existing.name !== name || existing.cat_number !== catNumber) {
      nextSlug = await resolveUniqueProductSlug(generateSlug(name), catNumber, id);
    }

    const finalStock = typeof stockRaw === 'string' ? normalizeStock(stockRaw) : existing.stock || 'Instock';

    const { data: updated, error: updErr } = await db
      .from('products')
      .update({
        name,
        sub_category_id: subCategory,
        slug: nextSlug,
        cat_number: catNumber,
        chemical_name: chemicalName,
        cas_number: casNumber,
        molecular_formula: molecularFormula,
        molecular_weight: molecularWeight,
        purity,
        image: imageUrl,
        stock: finalStock,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select(PRODUCT_SELECT)
      .single();

    if (updErr) throw updErr;
    cache.invalidateCatalog();
    return NextResponse.json({ success: true, product: mapProductRow(updated) }, { status: 200 });
  } catch (error) {
    console.error('[API PUT /api/admin/products] Error during product update:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

// --- DELETE Request (Delete Product) ---
export async function DELETE(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Product ID is required for deletion.' }, { status: 400 });
    }

    const db = getAsunaAdmin();
    const { data: deleted, error: delErr } = await db
      .from('products')
      .delete()
      .eq('id', id)
      .select('id, image');

    if (delErr) throw delErr;
    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
    }

    const deletedProduct = deleted[0];
    if (deletedProduct.image) {
      try {
        const publicId = extractCloudinaryPublicId(deletedProduct.image, 'products');
        if (publicId) {
          await cloudinary.uploader.destroy(publicId);
        }
      } catch (cloudError) {
        console.warn(`[API DELETE] Failed to delete Cloudinary image for product ${id}: ${cloudError.message}`);
      }
    }

    cache.invalidateCatalog();
    return NextResponse.json({ success: true, message: 'Product deleted successfully.' }, { status: 200 });
  } catch (error) {
    console.error('[API DELETE /api/admin/products] Error deleting product:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
