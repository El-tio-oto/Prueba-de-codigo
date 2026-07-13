  import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import UdemiInput from '../../components/UdemiInput';
import UdemiButton from '../../components/UdemiButton';

const OTPScreen = ({ route, navigation }) => {
  // Recibimos el correo que viene de la pantalla de Registro
  const { email } = route.params; 
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(60);

  // Contador para el reenvío del código
  useEffect(() => {
    const interval = setInterval(() => {
      if (timer > 0) setTimer(timer - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleVerifyOTP = async () => {
    if (token.length < 6) {
      Alert.alert('¡Cuidado pa!', 'El código debe tener 6 dígitos.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      });

      if (error) throw error;

      Alert.alert('¡Excelente!', 'Tu cuenta ha sido verificada. ¡Bienvenido a Udemi!', [
        { text: 'Ir al Home', onPress: () => navigation.replace('Home') }
      ]);

    } catch (error) {
      Alert.alert('Error', 'Código incorrecto o vencido. Intentá de nuevo, brother.');
      console.log(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (timer > 0) return;
    
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email,
      });
      if (error) throw error;
      setTimer(60);
      Alert.alert('Enviado', 'Te mandamos un nuevo código a tu correo de la UDB.');
    } catch (error) {
      Alert.alert('Híjole pa', 'No pudimos reenviar el código.');
    }
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
      style={styles.container}
    >
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Text style={{ fontSize: 50 }}>📧</Text>
        </View>

        <Text style={styles.title}>Verificá tu cuenta</Text>
        <Text style={styles.subtitle}>
          Mandamos un código de 6 dígitos a: {"\n"}
          <Text style={styles.emailBold}>{email}</Text>
        </Text>

        <View style={styles.inputSection}>
          <UdemiInput 
            iconName="numeric"
            placeholder="000000"
            value={token}
            onChangeText={setToken}
            keyboardType="number-pad"
          />

          <UdemiButton 
            title="CONFIRMAR CÓDIGO" 
            onPress={handleVerifyOTP} 
            loading={loading} 
          />

          <TouchableOpacity 
            style={styles.resendBtn} 
            onPress={handleResendOTP}
            disabled={timer > 0}
          >
            <Text style={[styles.resendText, { color: timer > 0 ? '#999' : Colors.primary }]}>
              {timer > 0 ? `Reenviar en ${timer}s` : '¿No te llegó? Reenviar código'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF' },
  content: { flex: 1, padding: 30, justifyContent: 'center', alignItems: 'center' },
  iconContainer: { 
    width: 100, 
    height: 100, 
    backgroundColor: '#F0F2F5', 
    borderRadius: 50, 
    justifyContent: 'center', 
    alignItems: 'center',
    marginBottom: 20
  },
  title: { fontSize: 26, fontWeight: 'bold', color: Colors.primary, marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30 },
  emailBold: { fontWeight: 'bold', color: '#333' },
  inputSection: { width: '100%' },
  resendBtn: { marginTop: 20, alignItems: 'center' },
  resendText: { fontWeight: '600' }
});

export default OTPScreen;