import { NextRequest } from 'next/server';
import { materialService } from '@/features/materials/material.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { successResponse } from '@/lib/api/response';
import { requireAuthenticatedUser, requireTeacher } from '@/lib/auth/session';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import { saveUploadedFile } from '@/lib/security/upload';
import { createMaterialSchema } from '@/lib/validations/other';
import { MaterialType } from '@/types';

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuthenticatedUser(req);
    const courseIdParam = req.nextUrl.searchParams.get('course_id');
    const materials = courseIdParam
      ? await materialService.getMaterialsByCourse(
          parsePositiveIntId(courseIdParam, 'course ID'),
          user
        )
      : await materialService.getMaterials(user);
    return successResponse('Materials retrieved successfully', materials);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    verifyCsrfOrigin(req);
    const user = await requireTeacher(req);

    const contentType = req.headers.get('content-type') || '';
    let rawBody: Record<string, unknown> = {};
    let fileUrl: string | undefined;
    let inferredType: MaterialType | undefined;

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
            rawBody[f] = val === '' && f === 'external_link' ? undefined : val;
          }
        }
      }
      const file = formData.get('file');
      if (file instanceof File && file.size > 0) {
        const uploaded = await saveUploadedFile(file, 'materials');
        fileUrl = uploaded.url;
        if (!rawBody.material_type) {
          inferredType =
            uploaded.mimetype === 'application/pdf' ? 'pdf' : 'document';
        }
      }
    } else {
      rawBody = await req.json();
    }

    const parsed = createMaterialSchema.parse(rawBody);
    const material = await materialService.createMaterial(
      {
        ...parsed,
        file_url: fileUrl,
        material_type: parsed.material_type ?? inferredType,
      },
      user.id
    );
    return successResponse('Material created successfully', material, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
