import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';
import {
  addSubcategory,
  createCategory,
  deleteCategory,
  deleteSubcategory,
  getCategory,
  listCategories,
  updateCategory,
  updateSubcategory,
} from '@/lib/sql/quiz-store';
import { isDuplicateKey } from '@/lib/sql/db';

// GET: List all categories with subcategories
export async function GET() {
  try {
    return NextResponse.json(await listCategories());
  } catch (err) {
    console.error('Error loading categories:', err);
    return NextResponse.json({ error: 'Failed to load categories' }, { status: 500 });
  }
}

// POST: Add a new category or subcategory
export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { name, icon, subcategory, subcategoryIcon } = await request.json();
  if (!name) {
    return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
  }
  const subIcon = typeof subcategoryIcon === 'string' ? subcategoryIcon : '';
  const category = await getCategory(String(name));
  if (!category) {
    // Create new category
    try {
      const created = await createCategory(String(name), icon || '', subcategory ? { name: String(subcategory), icon: subIcon } : undefined);
      return NextResponse.json(created);
    } catch (err) {
      console.error('Error saving new category:', err);
      if (isDuplicateKey(err)) return NextResponse.json({ error: 'Category already exists' }, { status: 400 });
      return NextResponse.json({ error: 'Failed to save category' }, { status: 500 });
    }
  } else if (subcategory) {
    // Add subcategory if not exists
    try {
      return NextResponse.json(await addSubcategory(category, { name: String(subcategory), icon: subIcon }));
    } catch (err) {
      console.error('Error adding subcategory:', err);
      return NextResponse.json({ error: 'Failed to add subcategory' }, { status: 500 });
    }
  } else {
    return NextResponse.json({ error: 'Category already exists' }, { status: 400 });
  }
}

// PUT: Edit category or subcategory
export async function PUT(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { oldName, newName, newIcon, oldSubcategory, newSubcategory, newSubcategoryIcon } = await request.json();
  try {
    if (oldName && newName) {
      // Rename category and/or update icon
      const category = await updateCategory(String(oldName), String(newName), typeof newIcon === 'string' ? newIcon : undefined);
      return NextResponse.json(category);
    } else if (oldName && oldSubcategory && newSubcategory) {
      // Rename subcategory and/or update icon
      const category = await getCategory(String(oldName));
      if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 });
      const updated = await updateSubcategory(
        category,
        String(oldSubcategory),
        String(newSubcategory),
        typeof newSubcategoryIcon === 'string' ? newSubcategoryIcon : undefined,
      );
      if (!updated) return NextResponse.json({ error: 'Subcategory not found' }, { status: 404 });
      return NextResponse.json(updated);
    }
  } catch (err) {
    console.error('Error updating category:', err);
    if (isDuplicateKey(err)) return NextResponse.json({ error: 'A category with that name already exists' }, { status: 400 });
    return NextResponse.json({ error: 'Failed to update category' }, { status: 500 });
  }
  return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
}

// DELETE: Remove category or subcategory
export async function DELETE(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { name, subcategory } = await request.json();
  try {
    if (name && !subcategory) {
      // Delete category
      await deleteCategory(String(name));
      return NextResponse.json({ success: true });
    } else if (name && subcategory) {
      // Delete subcategory
      const category = await getCategory(String(name));
      if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 });
      return NextResponse.json(await deleteSubcategory(category, String(subcategory)));
    }
  } catch (err) {
    console.error('Error deleting category:', err);
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
  }
  return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
}
