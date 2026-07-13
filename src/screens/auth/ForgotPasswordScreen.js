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
  TouchableOpacity 
} from 'react-native';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import UdemiInput from '../../components/UdemiInput';
import UdemiButton from '../../components/UdemiButton';

// Ajusté la ruta del logo para que suba los niveles correctos desde /auth/
const LOGO_UDB = require('../../../assets/Logo-8.5.jpg');

const ForgotPasswordScreen = ({ route, navigation }) => {
  const { userEmail } = route.params || {};
  const [email, setEmail] = useState(userEmail || '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState(1); 
  const [loading, setLoading] = useState(false);

  const handleSendCode = async () => {
    if (!email.includes('@')) {
      Alert.alert('¡Ey pa!', 'Poné un correo válido de la UDB.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    setLoading(false);
    if (error) {
      Alert.alert('Error', error.message);
    } else {
      Alert.alert('¡Código enviado!', 'Revisá tu correo institucional.');
      setStep(2);
    }
  };

  const handleUpdatePassword = async () => {
    if (!code || newPassword.length < 6) {
      Alert.alert('¡Datos incompletos!', 'El código es necesario y la clave debe ser de 6+ letras.');
      return;
    }
    setLoading(true);
    const { error: authError } = await supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'recovery',
    });
    if (authError) {
      setLoading(false);
      Alert.alert('Error', 'El código no es válido, pa.');
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (updateError) {
      Alert.alert('Error', updateError.message);
    } else {
      Alert.alert('¡Nítido!', 'Contraseña cambiada. Iniciá sesión ahora.', [
        { text: 'Dále', onPress: () => navigation.navigate('Login') }
      ]);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
           <Text style={styles.backText}>← Volver</Text>
        </TouchableOpacity>

        <View style={styles.logoContainer}>
          <Image source={LOGO_UDB} style={styles.logo} resizeMode="contain" />
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>Recuperar Cuenta</Text>
          <Text style={styles.subtitle}>
            {step === 1 ? 'Enviaremos un código a tu correo de la UDB.' : 'Ingresá el código y tu nueva clave.'}
          </Text>
        </View>

        <View style={styles.form}>
          {step === 1 ? (
            <>
              <UdemiInput iconName="email-outline" placeholder="correo@alumno.udb.edu.sv" value={email} onChangeText={setEmail} />
              <UdemiButton title="ENVIAR CÓDIGO" onPress={handleSendCode} loading={loading} variant="primary" />
            </>
          ) : (
            <>
              <UdemiInput iconName="numeric" placeholder="Código de 6 dígitos" value={code} onChangeText={setCode} keyboardType="numeric" />
              <UdemiInput iconName="lock-reset" placeholder="Nueva Contraseña" value={newPassword} onChangeText={setNewPassword} secureTextEntry={true} />
              <UdemiButton title="CAMBIAR CLAVE" onPress={handleUpdatePassword} loading={loading} variant="secondary" />
              <Text style={styles.retryText} onPress={() => setStep(1)}>¿No llegó? Reintentar</Text>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 1, paddingHorizontal: 30, paddingVertical: 40, justifyContent: 'center' },
  backBtn: { position: 'absolute', top: 50, left: 20 },
  backText: { color: Colors.primary, fontWeight: 'bold' },
  logoContainer: { alignItems: 'center', marginBottom: 20 },
  logo: { width: 140, height: 80 },
  header: { alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 24, fontWeight: 'bold', color: Colors.primary, textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#7F8C8D', marginTop: 8, textAlign: 'center' },
  form: { width: '100%' },
  retryText: { textAlign: 'center', marginTop: 20, color: Colors.primary, textDecorationLine: 'underline' }
});

export default ForgotPasswordScreen;