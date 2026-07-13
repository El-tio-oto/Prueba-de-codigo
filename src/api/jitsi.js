/**
 * Lógica para la integración de Videollamadas con Jitsi Meet
 * Proyecto: Udemi
 */

const JITSI_DOMAIN = 'meet.jit.si';

export const JitsiService = {
  /**
   * Genera la URL para unirse a una tutoría.
   * @param {string} roomId - El ID único de la tutoría guardado en Supabase.
   * @param {string} userName - El nombre del usuario (alumno o tutor) para mostrar en la llamada.
   */
  generateMeetingUrl: (roomId, userName) => {
    // Limpiamos el nombre de la sala para que no tenga espacios ni caracteres raros
    const cleanRoomName = `Udemi_UDB_${roomId.replace(/[^a-zA-Z0-9]/g, '')}`;
    
    // Generamos la URL completa
    // Agregamos parámetros para que entre con el nombre puesto
    return `https://${JITSI_DOMAIN}/${cleanRoomName}#userInfo.displayName="${encodeURIComponent(userName)}"`;
  },

  /**
   * Configuración de la sala para el componente WebView o Linking
   */
  getMeetingConfig: () => {
    return {
      startWithAudioMuted: false,
      startWithVideoMuted: false,
      subject: 'Tutoría Udemi - UDB',
    };
  }
};