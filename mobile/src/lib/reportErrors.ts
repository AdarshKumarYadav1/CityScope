export interface ReportLimits {
  title_max_length: number;
  description_max_length: number;
  max_media_per_report: number;
}

export interface MediaLimits {
  max_image_kb: number;
  max_video_seconds: number;
  max_video_mb: number;
}

export interface ReportValidationInput {
  categoryId: string | null;
  title: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  limits: ReportLimits;
}

export function validateReportForm(input: ReportValidationInput): string | null {
  if (!input.categoryId) {
    return 'report.categoryRequired';
  }
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    return 'report.titleRequired';
  }
  if (trimmedTitle.length > input.limits.title_max_length) {
    return 'report.titleTooLong';
  }
  const trimmedDesc = input.description.trim();
  if (trimmedDesc.length > input.limits.description_max_length) {
    return 'report.descriptionTooLong';
  }
  if (
    input.latitude === null ||
    input.longitude === null ||
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude)
  ) {
    return 'report.locationRequired';
  }
  return null;
}

export function mapSubmitError(error: { message?: string } | null | undefined): string {
  const msg = error?.message ?? '';
  if (msg.includes('ERR_SETTINGS_MISSING')) return 'report.settingsMissing';
  if (msg.includes('ERR_OUTSIDE_CITY')) return 'report.outsideCityError';
  if (msg.includes('ERR_TITLE_REQUIRED')) return 'report.titleRequired';
  if (msg.includes('ERR_TITLE_TOO_LONG')) return 'report.titleTooLong';
  if (msg.includes('ERR_DESCRIPTION_TOO_LONG')) return 'report.descriptionTooLong';
  if (msg.includes('ERR_INVALID_CATEGORY')) return 'report.categoryRequired';
  if (msg.includes('ERR_IMAGE_TOO_LARGE')) return 'report.imageTooLarge';
  if (msg.includes('ERR_VIDEO_TOO_LARGE')) return 'report.videoTooLarge';
  if (msg.includes('ERR_TOO_MANY_MEDIA')) return 'report.tooManyMedia';
  if (msg.includes('ERR_INVALID_MEDIA_TYPE') || msg.includes('ERR_INVALID_MEDIA_PATH')) {
    return 'report.mediaUploadError';
  }

  const lower = msg.toLowerCase();
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('failed')) {
    return 'auth.networkError';
  }
  return 'report.submitError';
}
