import { supabase } from './supabase';

export const StorageService = {
  /**
   * Sube un archivo a un bucket específico
   * @param {string} bucket - El nombre del bucket ('avatars' o 'material_apoyo')
   * @param {string} fileName - Nombre único para el archivo
   * @param {Blob} fileBody - El cuerpo del archivo (blob)
   */
  uploadFile: async (bucket, fileName, fileBody) => {
    try {
      const { data, error } = await supabase.storage
        .from(bucket)
        .upload(fileName, fileBody, {
          cacheControl: '3600',
          upsert: true, // Si ya existe, lo reemplaza
        });

      if (error) throw error;

      // Retornamos la URL pública para guardarla en la tabla correspondiente
      const { data: { publicUrl } } = supabase.storage
        .from(bucket)
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error) {
      console.error(`Error subiendo archivo a ${bucket}:`, error.message);
      return null;
    }
  },

  /**
   * Elimina un archivo del storage si el usuario cambia su foto o borra material
   */
  deleteFile: async (bucket, fileName) => {
    try {
      const { data, error } = await supabase.storage
        .from(bucket)
        .remove([fileName]);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error(`Error eliminando archivo en ${bucket}:`, error.message);
      return false;
    }
  }
};