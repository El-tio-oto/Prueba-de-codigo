import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  Alert, 
  KeyboardAvoidingView, 
  Platform,
  Image,
  TouchableOpacity,
  Modal
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import UdemiInput from '../../components/UdemiInput';
import UdemiButton from '../../components/UdemiButton';

const LOGO_UDB = require('../../../assets/Logo-8.5.jpg'); 

const LoginScreen = ({ navigation, onLoginSuccess }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [secureTextEntry, setSecureTextEntry] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [sendingCode, setSendingCode] = useState(false);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Campos incompletos', 'Por favor, complete todos los campos requeridos para iniciar sesión.');
      return;
    }
    
    setLoading(true);
    const cleanEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ 
        email: cleanEmail, 
        password 
      });

      if (error) throw error;

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('rol, banned_until')
        .eq('id', data.user.id)
        .single();

      if (profile?.banned_until) {
        const fechaDesbaneo = new Date(profile.banned_until);
        const ahora = new Date();

        if (ahora < fechaDesbaneo) {
          const fechaFormateada = fechaDesbaneo.toLocaleDateString('es-SV', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          });
          
          Alert.alert(
            'Acceso Restringido',
            `Su cuenta se encuentra temporalmente suspendida por incumplimiento de las normas de convivencia de la plataforma. El acceso se restablecerá el: ${fechaFormateada}`
          );
          await supabase.auth.signOut();
          setLoading(false);
          return;
        }
      }

      if (cleanEmail === 'otonielloarcamontenegro.50@gmail.com') {
        onLoginSuccess('admin');
        return; 
      }

      if (profileError || !profile || !profile.rol) {
        onLoginSuccess('student');
      } else {
        const userRol = profile.rol.trim().toLowerCase();
        onLoginSuccess(userRol); 
      }

    } catch (e) {
      Alert.alert('Error de autenticación', 'Las credenciales ingresadas son incorrectas o existe un problema de conexión.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverPassword = async () => {
    if (!recoveryEmail.includes('@')) {
      Alert.alert('Validación de correo', 'Por favor, ingrese una dirección de correo electrónico válida.');
      return;
    }
    setSendingCode(true);
    const { error } = await supabase.auth.resetPasswordForEmail(recoveryEmail);
    setSendingCode(false);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      Alert.alert('Solicitud procesada', 'Se ha enviado un enlace de recuperación a su correo electrónico.', [
        { text: 'Aceptar', onPress: () => setShowModal(false) }
      ]);
    }
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.logoContainer}>
          <Image source={LOGO_UDB} style={styles.logo} resizeMode="contain" />
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>Bienvenido a TutorPal</Text>
          <Text style={styles.subtitle}>Inicie sesión para acceder a sus tutorías</Text>
        </View>

        <View style={styles.form}>
          <UdemiInput 
            iconName="email-outline"
            placeholder="correo@alumno.udb.edu.sv"
            value={email}
            onChangeText={setEmail}
          />
          
          <View style={styles.passwordWrapper}>
            <UdemiInput 
              iconName="lock-outline"
              placeholder="Tu contraseña"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={secureTextEntry}
            />
            <TouchableOpacity 
              style={styles.eyeIcon} 
              onPress={() => setSecureTextEntry(!secureTextEntry)}
            >
              <MaterialCommunityIcons 
                name={secureTextEntry ? "eye-off" : "eye"} 
                size={24} 
                color="#7F8C8D" 
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity 
            style={styles.forgotContainer} 
            onPress={() => { setRecoveryEmail(email); setShowModal(true); }}
          >
            <Text style={styles.forgotText}>¿Olvidó su contraseña?</Text>
          </TouchableOpacity>

          <UdemiButton title="INGRESAR" onPress={handleLogin} loading={loading} variant="primary" />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>¿No tiene una cuenta? </Text>
            <Text style={styles.linkText} onPress={() => navigation.navigate('Register')}>
              Regístrese aquí
            </Text>
          </View>
        </View>

        <Modal visible={showModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Recuperar Contraseña</Text>
              <UdemiInput 
                iconName="email-check-outline"
                placeholder="Correo institucional UDB"
                value={recoveryEmail}
                onChangeText={setRecoveryEmail}
              />
              <UdemiButton title="ENVIAR VERIFICACIÓN" onPress={handleRecoverPassword} loading={sendingCode} variant="primary" />
              <TouchableOpacity onPress={() => setShowModal(false)} style={styles.btnCerrar}>
                <Text style={styles.textCerrar}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 1, paddingHorizontal: 30, paddingVertical: 60, justifyContent: 'center' },
  logoContainer: { alignItems: 'center', marginBottom: 20 },
  logo: { width: 160, height: 90 },
  header: { alignItems: 'center', justifyContent: 'center', marginBottom: 40, width: '100%' },
  title: { fontSize: 26, fontWeight: 'bold', color: Colors.primary, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#7F8C8D', marginTop: 8, textAlign: 'center' },
  form: { width: '100%' },
  passwordWrapper: { position: 'relative', justifyContent: 'center' },
  eyeIcon: { position: 'absolute', right: 15, top: 12, zIndex: 1 },
  forgotContainer: { alignItems: 'flex-end', marginBottom: 25, marginTop: -10, padding: 5 },
  forgotText: { color: '#95A5A6', fontSize: 13, textDecorationLine: 'underline' },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 30 },
  footerText: { color: '#95A5A6', fontSize: 15 },
  linkText: { color: Colors.primary, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '85%', backgroundColor: 'white', borderRadius: 20, padding: 25 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: Colors.primary, marginBottom: 20, textAlign: 'center' },
  btnCerrar: { marginTop: 15, alignItems: 'center' },
  textCerrar: { color: '#95A5A6', fontWeight: 'bold' }
});

export default LoginScreen;