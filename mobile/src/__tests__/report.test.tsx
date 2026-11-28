import { validateReportForm, mapSubmitError } from '../lib/reportErrors';
import { compressPhotoWithinLimit, validateVideoAgainstLimits } from '../lib/mediaHelper';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';

jest.mock('../lib/supabase', () => ({
  supabase: {
    storage: {
      from: jest.fn(),
    },
  },
}));

jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: 'jpeg' },
}));

jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  EncodingType: { Base64: 'base64' },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

describe('Phase 3 Report Form Validation, Media Limits & i18n', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('validates category, required title, pin, and settings-driven character limits', () => {
    const limits = { title_max_length: 10, description_max_length: 20, max_media_per_report: 1 };

    expect(
      validateReportForm({
        categoryId: null,
        title: 'Pothole',
        description: '',
        latitude: 23.25,
        longitude: 77.41,
        limits,
      })
    ).toBe('report.categoryRequired');

    expect(
      validateReportForm({
        categoryId: 'cat-1',
        title: '   ',
        description: '',
        latitude: 23.25,
        longitude: 77.41,
        limits,
      })
    ).toBe('report.titleRequired');

    expect(
      validateReportForm({
        categoryId: 'cat-1',
        title: '12345678901',
        description: '',
        latitude: 23.25,
        longitude: 77.41,
        limits,
      })
    ).toBe('report.titleTooLong');

    expect(
      validateReportForm({
        categoryId: 'cat-1',
        title: 'Valid',
        description: 'x'.repeat(21),
        latitude: 23.25,
        longitude: 77.41,
        limits,
      })
    ).toBe('report.descriptionTooLong');

    expect(
      validateReportForm({
        categoryId: 'cat-1',
        title: 'Valid',
        description: 'ok',
        latitude: null,
        longitude: 77.41,
        limits,
      })
    ).toBe('report.locationRequired');

    expect(
      validateReportForm({
        categoryId: 'cat-1',
        title: 'Valid',
        description: 'ok',
        latitude: 23.25,
        longitude: 77.41,
        limits,
      })
    ).toBeNull();
  });

  it('compresses photos to fit settings max_image_kb and refuses if unreachable', async () => {
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValue({ uri: 'file:///compressed.jpg' });
    (FileSystem.getInfoAsync as jest.Mock)
      .mockResolvedValueOnce({ exists: true, size: 1500 * 1024 })
      .mockResolvedValueOnce({ exists: true, size: 800 * 1024 });

    const res = await compressPhotoWithinLimit('file:///orig.jpg', 1024);
    expect(res.sizeBytes).toBe(800 * 1024);
    expect(res.mimeType).toBe('image/jpeg');

    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true, size: 2048 * 1024 });
    await expect(compressPhotoWithinLimit('file:///orig.jpg', 1024)).rejects.toThrow('ERR_IMAGE_TOO_LARGE');
  });

  it('validates video duration and size against settings limits and maps submit errors', () => {
    const limits = { max_image_kb: 1024, max_video_seconds: 30, max_video_mb: 25 };

    expect(validateVideoAgainstLimits(5 * 1024 * 1024, 31000, limits)).toBe('report.videoTooLong');
    expect(validateVideoAgainstLimits(26 * 1024 * 1024, 10000, limits)).toBe('report.videoTooLarge');
    expect(validateVideoAgainstLimits(5 * 1024 * 1024, 10000, limits)).toBeNull();

    expect(mapSubmitError({ message: 'ERR_OUTSIDE_CITY' })).toBe('report.outsideCityError');
    expect(mapSubmitError({ message: 'ERR_IMAGE_TOO_LARGE' })).toBe('report.imageTooLarge');
    expect(mapSubmitError({ message: 'ERR_SETTINGS_MISSING' })).toBe('report.settingsMissing');
  });

  it('keeps English and Hindi i18n keys completely aligned', () => {
    function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
      return Object.entries(obj).flatMap(([k, v]) => {
        const key = prefix ? `${prefix}.${k}` : k;
        return typeof v === 'object' && v !== null ? flattenKeys(v as Record<string, unknown>, key) : [key];
      });
    }
    const enKeys = flattenKeys(en).sort();
    const hiKeys = flattenKeys(hi).sort();
    expect(hiKeys).toEqual(enKeys);
  });
});
