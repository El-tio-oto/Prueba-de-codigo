export const AuthHelpers = {
  /**
   * Valida si el correo pertenece a la Universidad Don Bosco
   */
  isValidUDBEmail: (email) => {
    const alumnoRegex = /^[a-zA-Z0-9._%+-]+@alumno\.udb\.edu\.sv$/;
    const tutorRegex = /^[a-zA-Z0-9._%+-]+@tutor\.edu\.sv$/;
    return alumnoRegex.test(email) || tutorRegex.test(email);
  },

  /**
   * Valida que la contraseña sea segura (mínimo 6 caracteres)
   */
  isSecurePassword: (password) => {
    return password.length >= 6;
  },

  /**
   * Traduce los errores de Supabase al español
   */
  mapAuthError: (error) => {
    if (!error) return null;
    
    switch (error.message) {
      case 'Invalid login credentials':
        return 'Híjole pa, el correo o la clave no coinciden.';
      case 'User already registered':
        return 'Este bicho ya está registrado. Probá iniciando sesión.';
      case 'Signup requires a valid password':
        return 'Metéle una contraseña más facha, esa está muy débil.';
      case 'Email not confirmed':
        return 'Aún no has confirmado tu correo. Revisá el código OTP.';
      default:
        return 'Tuvimos un clavo técnico. Intentá más tarde, pa.';
    }
  },

  /**
   * Limpia los textos para evitar errores de espacios
   */
  sanitizeInput: (text) => {
    return text.trim();
  }
};