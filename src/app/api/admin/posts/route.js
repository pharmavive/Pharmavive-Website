// src/app/api/admin/posts/route.js
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import cloudinary, { uploadBufferToCloudinary } from '../../../../lib/cloudinary';
import { getAsunaAdmin, newId, getAuthSecret, extractCloudinaryPublicId } from '../../../../lib/postgres';

function mapPostRow(p) {
  return {
    _id: p.id,
    id: p.id,
    title: p.title,
    content: p.content,
    category: p.category,
    author: p.author || '',
    image: p.image || '',
    createdAt: p.created_at,
  };
}

function getFieldStr(formData, key) {
  const v = formData.get(key);
  return typeof v === 'string' ? v : '';
}

// GET: Fetch posts (Admin only)
export async function GET(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAsunaAdmin();
    const { data: rows, error } = await db
      .from('posts')
      .select('id, title, content, category, author, image, created_at')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;
    return NextResponse.json({ success: true, posts: (rows || []).map(mapPostRow) }, { status: 200 });
  } catch (error) {
    console.error('Error fetching posts:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

// POST: Add a new post (Admin only)
export async function POST(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const title = getFieldStr(formData, 'title').trim();
    const content = getFieldStr(formData, 'content').trim();
    const category = getFieldStr(formData, 'category').trim();
    const author = getFieldStr(formData, 'author').trim();
    const imageFile = formData.get('image');

    if (!title || !content || !category || !imageFile || typeof imageFile === 'string' || imageFile.size === 0) {
      return NextResponse.json(
        { success: false, error: 'Title, content, category, and image are required.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await imageFile.arrayBuffer());
    const result = await uploadBufferToCloudinary(buffer, 'posts');
    const imageUrl = result.secure_url;

    const id = newId();
    const db = getAsunaAdmin();
    const { data: created, error } = await db
      .from('posts')
      .insert({
        id,
        title,
        content,
        category,
        author,
        image: imageUrl,
      })
      .select('id, title, content, category, author, image, created_at')
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, post: mapPostRow(created) }, { status: 201 });
  } catch (error) {
    console.error('[POST /api/admin/posts] Error adding post:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

// PUT: Update an existing post (Admin only)
export async function PUT(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const id = getFieldStr(formData, 'id').trim();
    const titleRaw = formData.get('title');
    const contentRaw = formData.get('content');
    const categoryRaw = formData.get('category');
    const authorRaw = formData.get('author');
    const existingImageRaw = formData.get('existingImage');
    const existingImage = typeof existingImageRaw === 'string' ? existingImageRaw : undefined;
    const imageFile = formData.get('image');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Post ID is required for update.' }, { status: 400 });
    }

    const db = getAsunaAdmin();
    const { data: existing, error: exErr } = await db
      .from('posts')
      .select('id, title, content, category, author, image, created_at')
      .eq('id', id)
      .maybeSingle();

    if (exErr) throw exErr;
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Post not found.' }, { status: 404 });
    }

    const nextTitle = typeof titleRaw === 'string' ? titleRaw.trim() : existing.title;
    const nextContent = typeof contentRaw === 'string' ? contentRaw.trim() : existing.content;
    const nextCategory = typeof categoryRaw === 'string' ? categoryRaw.trim() : existing.category;
    const nextAuthor = typeof authorRaw === 'string' ? authorRaw.trim() : existing.author;

    let newImageUrl = existingImage !== undefined ? existingImage : existing.image || '';
    if (imageFile && typeof imageFile !== 'string' && imageFile.size > 0) {
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      const result = await uploadBufferToCloudinary(buffer, 'posts');
      newImageUrl = result.secure_url;

      if (existing.image) {
        const publicId = extractCloudinaryPublicId(existing.image, 'posts');
        if (publicId) {
          await cloudinary.uploader.destroy(publicId).catch(() => {});
        }
      }
    } else if (existingImage === '' && existing.image) {
      const publicId = extractCloudinaryPublicId(existing.image, 'posts');
      if (publicId) {
        await cloudinary.uploader.destroy(publicId).catch(() => {});
      }
      newImageUrl = '';
    }

    const { data: updated, error: updErr } = await db
      .from('posts')
      .update({
        title: nextTitle,
        content: nextContent,
        category: nextCategory,
        author: nextAuthor,
        image: newImageUrl,
      })
      .eq('id', id)
      .select('id, title, content, category, author, image, created_at')
      .single();

    if (updErr) throw updErr;
    return NextResponse.json({ success: true, post: mapPostRow(updated) }, { status: 200 });
  } catch (error) {
    console.error('[PUT /api/admin/posts] Error updating post:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}

// DELETE: Delete a post (Admin only)
export async function DELETE(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: false, error: 'Post ID is required for deletion.' }, { status: 400 });
    }

    const db = getAsunaAdmin();
    const { data: deleted, error: delErr } = await db
      .from('posts')
      .delete()
      .eq('id', id)
      .select('id, image');

    if (delErr) throw delErr;
    if (!deleted || deleted.length === 0) {
      return NextResponse.json({ success: false, error: 'Post not found.' }, { status: 404 });
    }

    const deletedPost = deleted[0];
    if (deletedPost.image) {
      try {
        const publicId = extractCloudinaryPublicId(deletedPost.image, 'posts');
        if (publicId) {
          await cloudinary.uploader.destroy(publicId);
        }
      } catch (cloudError) {
        console.warn(`Failed to delete Cloudinary image for post ${id}: ${cloudError.message}`);
      }
    }

    return NextResponse.json({ success: true, message: 'Post deleted successfully.' }, { status: 200 });
  } catch (error) {
    console.error('[DELETE /api/admin/posts] Error deleting post:', error);
    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
  }
}
