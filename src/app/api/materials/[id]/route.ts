import { NextRequest } from 'next/server';
import { materialService } from '@/features/materials/material.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireRole } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { updateMaterialSchema } from '@/lib/validations/other';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    const materialId = parsePositiveIntId(id, 'material ID');

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let fileUrl: string | undefined;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const fields = [
        'course_id',
        'title',
        'description',
        'topic',
        'material_type',
        'external_link',
      ];
      for (const f of fields) {
        if (formData.has(f)) {
          const val = formData.get(f);
          if (typeof val === 'string') {
            rawBody[f] = val === '' && f === 'external_link' ? null : val;
          }
        }
      }
      const file = formData.get('file');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'materials');
        fileUrl = uploaded.url;
      }
    } else {
      rawBody = await req.json();
    }

    const parsed = updateMaterialSchema.parse(rawBody);
    const updatePayload =
      fileUrl !== undefined ? { ...parsed, file_url: fileUrl } : parsed;

    const material = await materialService.updateMaterial(
      materialId,
      updatePayload,
      user.id
    );
    return successResponse('Material updated successfully', material);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    verifyCsrfOrigin(req);
    const user = requireRole(req, 'teacher');
    const { id } = await context.params;
    await materialService.deleteMaterial(
      parsePositiveIntId(id, 'material ID'),
      user.id
    );
    return successResponse('Material deleted successfully');
  } catch (err) {
    return handleApiError(err);
  }
}
