-- Restrict issue-media bucket to common image and video MIME types
-- (No bucket-level file_size_limit is set so media_limits in settings remains the single source of truth)
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/webm'
]
where id = 'issue-media';
