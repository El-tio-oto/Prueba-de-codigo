import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  Alert, 
  KeyboardAvoidingView, 
  Platform,
  Image 
} from 'react-native';
import { supabase } from '../../api/supabase';
import { Colors } from '../../themes/Colors';
import UdemiInput from '../../components/UdemiInput';
import UdemiButton from '../../components/UdemiButton';

const LOGO_UDB = require('../../../assets/Logo-8.5.jpg'); 

const RegisterScreen = ({ navigation }) => {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    // 1. Validación de campos vacíos
    if (!nombre || !apellido || !email || !password) {
      Alert.alert('¡Ey pa!', 'Faltan campos por llenar, por favor introduzca todos sus datos.');
      return;
    }

    // 2. VALIDACIÓN DE DOMINIO (Solo @alumno.udb.edu.sv o tu correo de admin)
    const isUdbEmail = email.toLowerCase().endsWith('@alumno.udb.edu.sv');
    const isAdminEmail = email.toLowerCase() === 'otonielloarcamontenegro.50@gmail.com';

    if (!isUdbEmail && !isAdminEmail) {
      Alert.alert(
        'Correo no válido', 
        'Por favor introduzca un correo válido. Ejemplo: nombre.apellido@alumno.udb.edu.sv'
      );
      return;
    }

    setLoading(true);

    try {
      // 3. CREAR USUARIO EN SUPABASE AUTH
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
      });

      if (authError) {
        Alert.alert('Error de Registro', authError.message);
        setLoading(false);
        return;
      }

      // 4. INSERTAR EN LA TABLA PROFILES
      if (data.user) {
        // Si es tu gmail, sos admin, si no, sos student
        const userRol = isAdminEmail ? 'admin' : 'student';

        const { error: profileError } = await supabase
          .from('profiles')
          .insert([
            {
              id: data.user.id,
              nombre: nombre,
              apellido: apellido,
              email: email,
              rol: userRol, // Aquí asignamos el rol automático
            },
          ]);

        if (profileError) {
          console.log("Error en tabla profiles:", profileError.message);
          Alert.alert('Clavo en Profiles', 'Se creó el usuario pero no el perfil.');
          setLoading(false);
          return;
        }
      }

      // 5. REGISTRO EXITOSO
      Alert.alert('¡Nítido pa!', 'Te has registrado correctamente. Iniciá sesión ahora.');
      navigation.replace('Login'); // Lo mandamos de un solo al Login

    } catch (error) {
      Alert.alert('Error Inesperado', error.message);
    } finally {
      setLoading(false);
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
          <Text style={styles.title}>TutorPal UDB</Text>
          <Text style={styles.subtitle}>Crea tu cuenta oficial</Text>
        </View>

        <View style={styles.form}>
          <UdemiInput 
            iconName="account-outline" 
            placeholder="Nombre" 
            value={nombre} 
            onChangeText={setNombre} 
          />
          <UdemiInput 
            iconName="account-details-outline" 
            placeholder="Apellido" 
            value={apellido} 
            onChangeText={setApellido} 
          />
          <UdemiInput 
            iconName="email-outline" 
            placeholder="ejemplo@alumno.udb.edu.sv" 
            value={email} 
            onChangeText={setEmail} 
            keyboardType="email-address" 
            autoCapitalize="none"
          />
          <UdemiInput 
            iconName="lock-outline" 
            placeholder="Contraseña" 
            value={password} 
            onChangeText={setPassword} 
            secureTextEntry={true} 
          />

          <UdemiButton 
            title="REGISTRARME" 
            onPress={handleRegister} 
            loading={loading} 
            variant="secondary" 
          />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>¿Ya sos parte? </Text>
            <Text style={styles.linkText} onPress={() => navigation.goBack()}>
              Logueate pa
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { flexGrow: 1, paddingHorizontal: 30, paddingVertical: 50, justifyContent: 'center' },
  logoContainer: { alignItems: 'center', marginBottom: 20 },
  logo: { width: 150, height: 80 },
  header: { alignItems: 'center', marginBottom: 30 },
  title: { fontSize: 28, fontWeight: 'bold', color: Colors.primary },
  subtitle: { fontSize: 14, color: '#7F8C8D', marginTop: 5 },
  form: { width: '100%' },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 25 },
  footerText: { color: '#95A5A6', fontSize: 14 },
  linkText: { color: Colors.primary, fontWeight: 'bold', fontSize: 14 }
});

export default RegisterScreen;