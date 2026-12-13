import { NextRequest, NextResponse } from 'next/server';
import { assignmentService } from '@/features/assignments/assignment.service';
import { handleApiError } from '@/lib/api/error-handler';
import { parsePositiveIntId } from '@/lib/api/parse-body';
import { requireTeacher } from '@/lib/auth/session';
import {
  buildDownloadHeaders,
  readStoredUploadFile,
} from '@/lib/security/upload';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const user = await requireTeacher(req);
    const { submissionId } = await context.params;
    const id = parsePositiveIntId(submissionId, 'submission ID');
    const versionParam = req.nextUrl.searchParams.get('version');
    const versionNumber = versionParam
      ? parsePositiveIntId(versionParam, 'version number')
      : null;

    const { fileUrl, originalFilename } =
      await assignmentService.authorizeSubmissionDownload(
        id,
        versionNumber,
        user
      );
    const { buffer, contentType } = await readStoredUploadFile(fileUrl);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: buildDownloadHeaders(originalFilename, contentType, true),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
