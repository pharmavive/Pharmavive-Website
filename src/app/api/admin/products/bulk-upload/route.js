// src/app/api/admin/products/bulk-upload/route.js
import { NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import * as XLSX from 'xlsx';
import {
  getAsunaAdmin,
  newId,
  getAuthSecret,
  resolveUniqueProductSlug,
  isUniqueViolation,
  escapeLikePattern,
  quotePostgrestFilterVal,
} from '../../../../../lib/postgres';
import { generateSlug } from '../../../../../utils/stringUtils';
import cache from '../../../../../lib/cache';

async function getOrCreateMainCategory(db, name, mainCache) {
  const trimmedName = name.trim();
  const key = trimmedName.toLowerCase();
  if (mainCache.has(key)) return mainCache.get(key);

  const slug = generateSlug(trimmedName);
  const { data: existing, error: selErr } = await db
    .from('main_categories')
    .select('id, name, slug')
    .or(`slug.eq.${quotePostgrestFilterVal(slug)},name.ilike.${quotePostgrestFilterVal(escapeLikePattern(trimmedName))}`)
    .limit(1)
    .maybeSingle();

  if (selErr) throw selErr;

  if (existing) {
    if (existing.slug !== slug) {
      await db
        .from('main_categories')
        .update({ slug, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      existing.slug = slug;
    }
    mainCache.set(key, existing);
    return existing;
  }

  const id = newId();
  const { data: created, error: insErr } = await db
    .from('main_categories')
    .insert({ id, name: trimmedName, slug })
    .select('id, name, slug')
    .single();

  if (insErr) {
    if (isUniqueViolation(insErr)) {
      const { data: retry, error: retryErr } = await db
        .from('main_categories')
        .select('id, name, slug')
        .or(`slug.eq.${quotePostgrestFilterVal(slug)},name.ilike.${quotePostgrestFilterVal(escapeLikePattern(trimmedName))}`)
        .limit(1)
        .maybeSingle();
      if (retryErr) throw retryErr;
      if (retry) {
        mainCache.set(key, retry);
        return retry;
      }
    }
    throw insErr;
  }

  mainCache.set(key, created);
  return created;
}

async function getOrCreateSubCategory(db, name, mainCategoryId, subCache) {
  const trimmedName = name.trim();
  const key = `${mainCategoryId}::${trimmedName.toLowerCase()}`;
  if (subCache.has(key)) return subCache.get(key);

  const slug = generateSlug(trimmedName);
  const { data: existing, error: selErr } = await db
    .from('sub_categories')
    .select('id, name, slug')
    .ilike('name', escapeLikePattern(trimmedName))
    .eq('main_category_id', mainCategoryId)
    .limit(1)
    .maybeSingle();

  if (selErr) throw selErr;

  if (existing) {
    if (existing.slug !== slug) {
      await db
        .from('sub_categories')
        .update({ slug, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      existing.slug = slug;
    }
    subCache.set(key, existing);
    return existing;
  }

  const id = newId();
  const { data: created, error: insErr } = await db
    .from('sub_categories')
    .insert({
      id,
      name: trimmedName,
      slug,
      description: '',
      main_category_id: mainCategoryId,
    })
    .select('id, name, slug')
    .single();

  if (insErr) {
    if (isUniqueViolation(insErr)) {
      const { data: retry, error: retryErr } = await db
        .from('sub_categories')
        .select('id, name, slug')
        .or(
          `slug.eq.${quotePostgrestFilterVal(slug)},and(name.ilike.${quotePostgrestFilterVal(
            escapeLikePattern(trimmedName)
          )},main_category_id.eq.${quotePostgrestFilterVal(mainCategoryId)})`
        )
        .limit(1)
        .maybeSingle();
      if (retryErr) throw retryErr;
      if (retry) {
        subCache.set(key, retry);
        return retry;
      }
    }
    throw insErr;
  }

  subCache.set(key, created);
  return created;
}

export async function POST(req) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    if (!token || !token.isAdmin) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const uploadedFile = formData.get('csvFile');

    if (!uploadedFile || typeof uploadedFile === 'string' || uploadedFile.size === 0) {
      return NextResponse.json({ success: false, error: 'No file uploaded.' }, { status: 400 });
    }

    if (uploadedFile.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: 'File size exceeds the 10MB limit.' },
        { status: 413 }
      );
    }

    const fileName = uploadedFile.name || '';
    const fileExtension = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
    if (fileExtension !== 'csv' && fileExtension !== 'xlsx') {
      return NextResponse.json(
        { success: false, error: 'Unsupported file type. Only CSV and XLSX are allowed.' },
        { status: 400 }
      );
    }

    const fileContentBuffer = Buffer.from(await uploadedFile.arrayBuffer());
    const workbook = XLSX.read(fileContentBuffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      return NextResponse.json({ success: false, error: 'File contains no sheets.' }, { status: 400 });
    }

    const worksheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });

    if (rawRows.length <= 1) {
      return NextResponse.json(
        { success: false, error: 'File is empty or contains no valid data rows.' },
        { status: 400 }
      );
    }

    const headers = rawRows[0].map((h) =>
      h ? h.toString().trim().toLowerCase().replace(/^\ufeff/, '') : ''
    );
    const rows = rawRows.slice(1).map((row) => {
      const rowObject = {};
      headers.forEach((header, index) => {
        if (header) {
          rowObject[header] = row[index] ? row[index].toString().trim() : '';
        }
      });
      return rowObject;
    });

    const headerMap = {
      product: 'name',
      'cat no': 'catNumber',
      'chemical name': 'chemicalName',
      'cas no': 'casNumber',
      'molecular formula': 'molecularFormula',
      'molecular weight': 'molecularWeight',
      purity: 'purity',
      'api name': 'subCategoryName',
      'main category name': 'mainCategoryName',
      stock: 'stock',
    };

    const uploadedHeadersNormalized = Object.keys(rows[0] || {});
    const requiredHeaders = ['product', 'cat no', 'api name'];
    const missingHeaders = requiredHeaders.filter((h) => !uploadedHeadersNormalized.includes(h));

    if (missingHeaders.length > 0) {
      const originalMap = {
        product: 'Product',
        'cat no': 'Cat No',
        'api name': 'API Name',
      };
      const originalMissing = missingHeaders.map((nh) => originalMap[nh] || nh);
      return NextResponse.json(
        {
          success: false,
          error: `Missing required columns: ${originalMissing.join(', ')}. Please ensure your file has 'Product', 'Cat No', and 'API Name' columns.`,
        },
        { status: 400 }
      );
    }

    const db = getAsunaAdmin();
    const mainCache = new Map();
    const subCache = new Map();
    const successfulProducts = [];
    const failedProducts = [];
    const DEFAULT_MAIN_CATEGORY_NAME = 'Uncategorized';

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNumber = i + 2;
      const productData = {};

      try {
        let isRowTrulyEmpty = true;
        for (const uploadedHeaderNormalized of uploadedHeadersNormalized) {
          const internalField = headerMap[uploadedHeaderNormalized];
          if (!internalField) continue;

          let value = row[uploadedHeaderNormalized] ? row[uploadedHeaderNormalized].toString().trim() : '';
          if (internalField === 'stock') {
            const lowerCaseValue = value.toLowerCase();
            value =
              lowerCaseValue === 'outofstock' || lowerCaseValue === 'out of stock'
                ? 'Out of stock'
                : 'Instock';
          }

          productData[internalField] = value;
          if (value !== '') isRowTrulyEmpty = false;
        }

        if (isRowTrulyEmpty) continue;

        if (!productData.name || !productData.catNumber || !productData.subCategoryName) {
          throw new Error(
            'Product Name (Product), Catalog Number (Cat No), and Subcategory Name (API Name) are required fields for each product.'
          );
        }

        const resolvedMain = await getOrCreateMainCategory(
          db,
          productData.mainCategoryName || DEFAULT_MAIN_CATEGORY_NAME,
          mainCache
        );
        const resolvedSub = await getOrCreateSubCategory(
          db,
          productData.subCategoryName,
          resolvedMain.id,
          subCache
        );

        const { data: existingProd, error: existErr } = await db
          .from('products')
          .select('id, cat_number')
          .ilike('name', escapeLikePattern(productData.name))
          .limit(1)
          .maybeSingle();

        if (existErr) throw existErr;
        if (existingProd) {
          throw new Error(
            `Product with Name "${productData.name}" (Catalog Number: "${existingProd.cat_number}") already exists. Skipping import of duplicate product.`
          );
        }

        const id = newId();
        const slug = await resolveUniqueProductSlug(generateSlug(productData.name), productData.catNumber);
        const { data: p, error: insErr } = await db
          .from('products')
          .insert({
            id,
            name: productData.name,
            sub_category_id: resolvedSub.id,
            slug,
            cat_number: productData.catNumber,
            chemical_name: productData.chemicalName || '',
            cas_number: productData.casNumber || '',
            molecular_formula: productData.molecularFormula || '',
            molecular_weight: productData.molecularWeight || '',
            purity: productData.purity || '',
            image: '',
            stock: productData.stock || 'Instock',
          })
          .select(
            'id, name, slug, cat_number, chemical_name, cas_number, molecular_formula, molecular_weight, purity, stock, created_at, updated_at'
          )
          .single();

        if (insErr) throw insErr;

        successfulProducts.push({
          rowNumber,
          product: {
            _id: p.id,
            id: p.id,
            name: p.name,
            slug: p.slug,
            catNumber: p.cat_number,
            chemicalName: p.chemical_name,
            casNumber: p.cas_number,
            molecularFormula: p.molecular_formula,
            molecularWeight: p.molecular_weight,
            purity: p.purity,
            stock: p.stock,
            subCategory: resolvedSub.id,
          },
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        failedProducts.push({ rowNumber, data: row, errors: [msg] });
      }
    }

    if (successfulProducts.length > 0) {
      cache.invalidateCatalog();
    }

    if (failedProducts.length > 0) {
      return NextResponse.json(
        {
          success: true,
          message: 'Bulk upload completed with partial success. Some products failed to import.',
          successful: successfulProducts,
          failed: failedProducts,
        },
        { status: 207 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `Bulk upload successful! ${successfulProducts.length} products imported.`,
        successful: successfulProducts,
        failed: [],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error during bulk product upload (top-level catch):', error);
    const errMsg = error instanceof Error ? error.message : 'Internal Server Error';
    if (errMsg.toLowerCase().includes('file too large')) {
      return NextResponse.json({ success: false, error: 'File size exceeds the 10MB limit.' }, { status: 413 });
    }
    return NextResponse.json({ success: false, error: errMsg }, { status: 500 });
  }
}
