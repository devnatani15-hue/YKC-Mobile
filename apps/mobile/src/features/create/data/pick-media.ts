import * as ImagePicker from 'expo-image-picker';
import type { PickedMedia } from '../domain/composer';

/** Opens the photo library. Returns [] when cancelled; throws a readable message without permission. */
export async function pickMedia(kind: 'all' | 'photo' | 'video', options: { multiple?: boolean; quality?: number } = {}): Promise<PickedMedia[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Allow photo library access in Settings to add photos and videos.');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: kind === 'photo' ? ['images'] : kind === 'video' ? ['videos'] : ['images', 'videos'],
    allowsMultipleSelection: options.multiple ?? true,
    quality: options.quality ?? 1,
  });
  if (result.canceled) return [];
  return result.assets.map((asset, i) => {
    const isVideo = asset.type === 'video' || asset.mimeType?.startsWith('video/') === true;
    return {
      uri: asset.uri,
      name: asset.fileName || `${isVideo ? 'video' : 'photo'}-${Date.now()}-${i}.${isVideo ? 'mp4' : 'jpg'}`,
      mimeType: asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
      size: asset.fileSize ?? null,
      kind: isVideo ? 'video' : 'image',
    };
  });
}
