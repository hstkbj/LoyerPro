import { getSupabase } from '../supabase/client';
import { compressImage } from '../../lib/imageCompress';

export const storageService = {
  async uploadPropertyPhoto(file: File, propertyId: string = 'general'): Promise<string> {
    return this.uploadPropertyImage(file, propertyId);
  },

  async uploadPropertyImage(original: File, propertyId: string): Promise<string> {
    // Photos redimensionnées et converties en JPEG (lisible par tous les aperçus de réseaux sociaux).
    const file = await compressImage(original, { format: 'jpeg' });
    const supabase = getSupabase();
    const fileExt = file.name.split('.').pop() || 'jpg';
    const fileName = `${propertyId}/${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;

    if (supabase) {
      try {
        const { data, error } = await supabase.storage
          .from('property-photos')
          .upload(fileName, file, {
            cacheControl: '31536000',
            upsert: false,
          });

        if (error) {
          console.warn('Supabase storage upload error, fallback to local URL:', error.message);
          // Fallback to local DataURL if bucket is not created or permissions error
          return await fileToDataUrl(file);
        }

        const { data: publicUrlData } = supabase.storage
          .from('property-photos')
          .getPublicUrl(data.path);

        return publicUrlData.publicUrl;
      } catch (err) {
        console.warn('Storage exception, fallback to local:', err);
        return await fileToDataUrl(file);
      }
    }

    // Local Base64 storage
    return await fileToDataUrl(file);
  },

  /** Vidéos : jamais converties en data URL (trop lourdes), stockage Supabase obligatoire. */
  async uploadPropertyVideo(file: File, propertyId: string = 'general'): Promise<string> {
    if (!file.type.startsWith('video/')) throw new Error('Le fichier doit être une vidéo.');
    if (file.size > 50 * 1024 * 1024) throw new Error('Vidéo trop lourde (50 Mo maximum).');
    const supabase = getSupabase();
    if (!supabase) throw new Error("L'envoi de vidéos nécessite la connexion à la base de données.");
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `${propertyId}/videos/${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${ext}`;
    const { data, error } = await supabase.storage.from('property-photos').upload(path, file, { cacheControl: '31536000', upsert: false });
    if (error) throw new Error(`Envoi de la vidéo impossible : ${error.message}`);
    return supabase.storage.from('property-photos').getPublicUrl(data.path).data.publicUrl;
  },
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
