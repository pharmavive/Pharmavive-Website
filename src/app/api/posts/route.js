// src/app/api/posts/route.js
import { NextResponse } from 'next/server';
import { getAsunaAdmin } from '../../../lib/postgres';

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryFilter = (searchParams.get('category') || '').trim();
    const postId = (searchParams.get('id') || '').trim();

    const parsedPage = parseInt(searchParams.get('page') || '1', 10);
    const parsedLimit = parseInt(searchParams.get('limit') || '10', 10);
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;
    const limit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.min(parsedLimit, 100) : 10;
    const skip = (page - 1) * limit;

    const db = getAsunaAdmin();
    let queryBuilder = db
      .from('posts')
      .select('id, title, content, category, author, image, created_at', { count: 'exact' });

    if (categoryFilter) {
      queryBuilder = queryBuilder.eq('category', categoryFilter);
    }
    if (postId) {
      queryBuilder = queryBuilder.eq('id', postId);
    }

    const { data: rows, count, error } = await queryBuilder
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);

    if (error) throw error;

    const totalCount = Number(count || 0);
    const posts = (rows || []).map((p) => ({
      _id: p.id,
      id: p.id,
      title: p.title,
      content: p.content,
      category: p.category,
      author: p.author || '',
      image: p.image || '',
      createdAt: p.created_at,
    }));

    return NextResponse.json({ success: true, posts, totalCount }, { status: 200 });
  } catch (error) {
    console.error('Error fetching posts (public API):', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
