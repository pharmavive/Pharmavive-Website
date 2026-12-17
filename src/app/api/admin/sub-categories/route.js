// src/app/api/admin/sub-categories/route.js
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import {
  getAsunaAdmin,
  newId,
  isUniqueViolation,
  getAuthSecret,
  escapeLikePattern,
} from '../../../../lib/postgres';
import { generateSlug } from '../../../../utils/stringUtils';
import cache from '../../../../lib/cache';

const handleError = (error, status = 500) => {
  console.error('API Error:', error);
  return NextResponse.json({ success: false, error: error?.message || 'Internal Server Error' }, { status });
};

// GET: Fetch all subcategories (optionally filtered by mainCategoryId)
export async function GET(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const mainCategoryId = searchParams.get('mainCategoryId');

    const db = getAsunaAdmin();
    let queryBuilder = db
      .from('sub_categories')
      .select(
        'id, name, slug, description, created_at, updated_at, main_category:main_categories!inner(id, name, slug)'
      );

    if (mainCategoryId) {
      queryBuilder = queryBuilder.eq('main_category_id', mainCategoryId);
    }

    const { data: rows, error } = await queryBuilder.order('name', { ascending: true }).limit(1000);
    if (error) throw error;

    const subCategories = (rows || []).map((r) => ({
      _id: r.id,
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      mainCategory: {
        _id: r.main_category.id,
        id: r.main_category.id,
        name: r.main_category.name,
        slug: r.main_category.slug,
      },
    }));

    return NextResponse.json({ success: true, subCategories }, { status: 200 });
  } catch (error) {
    return handleError(error, 500);
  }
}

// POST: Create a new subcategory (REQUIRES ADMIN)
export async function POST(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { name, description, mainCategory: mainCategoryId } = await req.json();

    if (!name || !mainCategoryId) {
      return NextResponse.json(
        { success: false, error: 'Subcategory name and mainCategory ID are required.' },
        { status: 400 }
      );
    }

    const cleanName = name.trim();
    const cleanDesc = description ? description.trim() : '';
    const db = getAsunaAdmin();

    const [{ data: mc, error: mcErr }, { data: dup, error: dupErr }] = await Promise.all([
      db.from('main_categories').select('id, name, slug').eq('id', mainCategoryId).maybeSingle(),
      db.from('sub_categories').select('id').ilike('name', escapeLikePattern(cleanName)).limit(1),
    ]);

    if (mcErr) throw mcErr;
    if (dupErr) throw dupErr;

    if (!mc) {
      return NextResponse.json({ success: false, error: 'Associated Main Category not found.' }, { status: 404 });
    }
    if (dup && dup.length > 0) {
      return NextResponse.json(
        { success: false, error: `A subcategory with the name "${cleanName}" already exists.` },
        { status: 409 }
      );
    }

    const id = newId();
    const slug = generateSlug(cleanName);
    const { data: sc, error: insErr } = await db
      .from('sub_categories')
      .insert({
        id,
        name: cleanName,
        slug,
        description: cleanDesc,
        main_category_id: mc.id,
      })
      .select('id, name, slug, description, created_at, updated_at')
      .single();

    if (insErr) throw insErr;
    cache.invalidateCatalog();

    return NextResponse.json(
      {
        success: true,
        subCategory: {
          _id: sc.id,
          id: sc.id,
          name: sc.name,
          slug: sc.slug,
          description: sc.description,
          createdAt: sc.created_at,
          updatedAt: sc.updated_at,
          mainCategory: { _id: mc.id, id: mc.id, name: mc.name, slug: mc.slug },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return handleError({ message: 'A subcategory with this name or slug already exists.' }, 409);
    }
    return handleError(error, 500);
  }
}

// PUT: Update an existing subcategory (REQUIRES ADMIN)
export async function PUT(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { id, name, description, mainCategory: mainCategoryId } = await req.json();

    if (!id) {
      return NextResponse.json({ success: false, error: 'Subcategory ID is required for update.' }, { status: 400 });
    }
    if (name === undefined && description === undefined && mainCategoryId === undefined) {
      return NextResponse.json({ success: false, error: 'No update data provided.' }, { status: 400 });
    }

    const db = getAsunaAdmin();
    const { data: existing, error: exErr } = await db
      .from('sub_categories')
      .select('id, name, slug, description, main_category_id')
      .eq('id', id)
      .maybeSingle();

    if (exErr) throw exErr;
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Subcategory not found.' }, { status: 404 });
    }

    let nextName = existing.name;
    let nextSlug = existing.slug;
    if (name !== undefined) {
      const cleanName = name.trim();
      const { data: dup, error: dupErr } = await db
        .from('sub_categories')
        .select('id')
        .ilike('name', escapeLikePattern(cleanName))
        .neq('id', id)
        .limit(1);
      if (dupErr) throw dupErr;
      if (dup && dup.length > 0) {
        return NextResponse.json(
          { success: false, error: `A subcategory with the name "${cleanName}" already exists.` },
          { status: 409 }
        );
      }
      nextName = cleanName;
      nextSlug = generateSlug(cleanName);
    }

    const nextDesc = description !== undefined ? description.trim() : existing.description;
    let nextMainId = existing.main_category_id;
    if (mainCategoryId !== undefined) {
      const { data: mcCheck, error: mcErr } = await db
        .from('main_categories')
        .select('id')
        .eq('id', mainCategoryId)
        .maybeSingle();
      if (mcErr) throw mcErr;
      if (!mcCheck) {
        return NextResponse.json({ success: false, error: 'New associated Main Category not found.' }, { status: 404 });
      }
      nextMainId = mainCategoryId;
    }

    const { data: sc, error: updErr } = await db
      .from('sub_categories')
      .update({
        name: nextName,
        slug: nextSlug,
        description: nextDesc,
        main_category_id: nextMainId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id, name, slug, description, created_at, updated_at, main_category:main_categories!inner(id, name, slug)')
      .single();

    if (updErr) throw updErr;
    cache.invalidateCatalog();

    return NextResponse.json(
      {
        success: true,
        subCategory: {
          _id: sc.id,
          id: sc.id,
          name: sc.name,
          slug: sc.slug,
          description: sc.description,
          createdAt: sc.created_at,
          updatedAt: sc.updated_at,
          mainCategory: sc.main_category
            ? {
                _id: sc.main_category.id,
                id: sc.main_category.id,
                name: sc.main_category.name,
                slug: sc.main_category.slug,
              }
            : null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    if (isUniqueViolation(error)) {
      return handleError({ message: 'A subcategory with this name or slug already exists.' }, 409);
    }
    return handleError(error, 500);
  }
}

// DELETE: Delete a subcategory (REQUIRES ADMIN)
export async function DELETE(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Subcategory ID is required for deletion.' }, { status: 400 });
    }

    const db = getAsunaAdmin();
    const { count: associatedCount, error: cntErr } = await db
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('sub_category_id', id);

    if (cntErr) throw cntErr;
    const totalProds = Number(associatedCount || 0);
    if (totalProds > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot delete subcategory. ${totalProds} products are still associated with it. Please reassign or delete these products first.`,
        },
        { status: 409 }
      );
    }

    const { data: deleted, error: delErr } = await db
      .from('sub_categories')
      .delete()
      .eq('id', id)
      .select('id');

    if (delErr) throw delErr;
    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Subcategory not found.' }, { status: 404 });
    }

    cache.invalidateCatalog();
    return NextResponse.json({ success: true, message: 'Subcategory deleted successfully.' }, { status: 200 });
  } catch (error) {
    return handleError(error, 500);
  }
}
