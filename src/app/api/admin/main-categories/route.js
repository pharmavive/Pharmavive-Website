// src/app/api/admin/main-categories/route.js
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getAsunaAdmin, newId, isUniqueViolation, getAuthSecret } from '@/lib/postgres';
import { generateSlug } from '@/utils/stringUtils';
import cache from '@/lib/cache';

// GET handler to fetch all main categories (Admin only)
export async function GET(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAsunaAdmin();
    const { data: rows, error } = await db
      .from('main_categories')
      .select('id, name, slug, created_at, updated_at')
      .order('name', { ascending: true })
      .limit(1000);

    if (error) throw error;

    const mainCategories = (rows || []).map((m) => ({
      _id: m.id,
      id: m.id,
      name: m.name,
      slug: m.slug,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    }));

    return NextResponse.json({ mainCategories }, { status: 200 });
  } catch (error) {
    console.error('Failed to fetch main categories:', error);
    return NextResponse.json({ error: 'Failed to fetch main categories.' }, { status: 500 });
  }
}

// POST handler to create a new main category
export async function POST(req) {
  const token = await getToken({ req, secret: getAuthSecret() });
  if (!token || !token.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { name } = await req.json();
    if (!name || name.trim() === '') {
      return NextResponse.json({ error: 'Main category name is required.' }, { status: 400 });
    }

    const cleanName = name.trim();
    const slug = generateSlug(cleanName);
    const id = newId();
    const db = getAsunaAdmin();

    const { data: created, error } = await db
      .from('main_categories')
      .insert({
        id,
        name: cleanName,
        slug,
      })
      .select('id, name, slug, created_at, updated_at')
      .single();

    if (error) throw error;
    cache.invalidateCatalog();

    return NextResponse.json(
      {
        message: 'Main category created successfully',
        mainCategory: {
          _id: created.id,
          id: created.id,
          name: created.name,
          slug: created.slug,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Failed to create main category:', error);
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: 'A main category with this name or slug already exists.' },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: `Failed to create main category: ${error?.message || 'Unknown error'}` },
      { status: 500 }
    );
  }
}

// DELETE handler to delete a main category (blocks if subcategories still reference it)
export async function DELETE(req) {
  const token = await getToken({ req, secret: getAuthSecret() });
  if (!token || !token.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'Main category ID is required for deletion.' }, { status: 400 });
  }

  try {
    const db = getAsunaAdmin();
    const { count: subCount, error: countErr } = await db
      .from('sub_categories')
      .select('id', { count: 'exact', head: true })
      .eq('main_category_id', id);

    if (countErr) throw countErr;
    const totalSubs = Number(subCount || 0);
    if (totalSubs > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete main category. ${totalSubs} subcategories are still linked to it. Delete or reassign them first.`,
        },
        { status: 409 }
      );
    }

    const { data: deleted, error: delErr } = await db
      .from('main_categories')
      .delete()
      .eq('id', id)
      .select('id, name');

    if (delErr) throw delErr;
    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ error: 'Main category not found.' }, { status: 404 });
    }

    cache.invalidateCatalog();
    return NextResponse.json({ message: 'Main category deleted successfully' }, { status: 200 });
  } catch (error) {
    console.error('Failed to delete main category:', error);
    return NextResponse.json(
      { error: `Failed to delete main category: ${error?.message || 'Unknown error'}` },
      { status: 500 }
    );
  }
}
