import React, { useState } from 'react';
import { View, Image, ActivityIndicator, StyleSheet, Text, LogBox } from 'react-native'; 
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-gesture-handler';

// --- IMPORTACIÓN CORRECTA DESDE LA RAÍZ ---
import { supabase } from './src/api/supabase'; 

// --- IGNORAR ADVERTENCIAS DE NOTIFICACIONES E ICONOS EN EXPO GO ---
LogBox.ignoreLogs([
  'expo-notifications: Android Push notifications',
  '`expo-notifications` functionality',
  'Non-serializable values were found in the navigation state',
  'is not a valid icon name for family "ionicons"' 
]);

// --- IMPORTACIÓN DE PANTALLAS ---
import LoginScreen from './src/screens/auth/LoginScreen';
import RegisterScreen from './src/screens/auth/RegisterScreen';
import ForgotPasswordScreen from './src/screens/auth/ForgotPasswordScreen';

// Flujos de Navegación por Rol
import StudentHome from './src/screens/students/StudentHome';
import TutorHome from './src/screens/tutor/TutorHome';
import AdminDashboard from './src/screens/admin/AdminDashboard';

import UserManagement from './src/screens/admin/UserManagement';
import ModerationPanel from './src/screens/admin/ModerationPanel';
import AdminChatsFile from './src/screens/admin/AdminChats'; 
import ChatRoom from './src/screens/admin/ChatRoom'; 
import TutoringCatalog from './src/screens/admin/TutoringCatalog'; 
import AdminProfile from './src/screens/admin/AdminProfile'; 

// MÓDULOS DEL TUTOR
import TutorChatRoom from './src/screens/tutor/TutorChatRoom'; 
import TutorProfile from './src/screens/tutor/TutorPerfil';
import HorarioScreen from './src/screens/tutor/Horario'; 
import ApoyoScreen from './src/screens/tutor/Apoyo'; 
import CreateTutoring from './src/screens/tutor/AgregarTutoria';

// MÓDULOS DE COMPATIBILIDAD DE ALUMNOS 🚀
import ChatStudent from './src/screens/students/ChatStudent'; 
import ChatStudentRoom from './src/screens/students/ChatStudentRoom'; 

// MÓDULO DE HORARIOS DEL ESTUDIANTE 🔥
import HorarioClases from './src/screens/students/HorarioClases'; 

// LAS NUEVAS JOYAS DE LA IA Y CONTENIDOS PA 🔥
import ApoyoIA from './src/screens/students/ApoyoIA'; 
import TutorApoyoScreen from './src/screens/students/TutorApoyo'; 
import CalificarTutores from './src/screens/students/CalificarTutores'; 
import StudentProfile from './src/screens/students/StudentPerfil'; 

// BITÁCORAS Y REPORTES
import ReportsHub from './src/screens/admin/ReportsHub';
import ReportesMensuales from './src/screens/tutor/ReportesMensuales'; 

const Stack = createStackNavigator();
const LOGO_UDB = require('./assets/Logo-8.5.jpg');

export default function App() {
  const [userRole, setUserRole] = useState(null); 
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleLoginSuccess = (role) => {
    if (!role) return;
    setIsLoading(true);
    setTimeout(() => {
      setUserRole(role); 
      setIsAuthenticated(true);
      setIsLoading(false);
    }, 2000);
  };

  const handleLogout = async () => {
    setIsLoading(true); 
    try {
      // Primero cerramos la sesión en el servidor de Supabase
      await supabase.auth.signOut();
    } catch (err) {
      console.error("Error al salir en Supabase:", err.message);
    }
    
    // Dejamos pasar la animación de procesamiento institucional antes de tumbar los estados
    setTimeout(() => {
      setUserRole(null);
      setIsAuthenticated(false);
      setIsLoading(false);
    }, 1500);
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Image source={LOGO_UDB} style={styles.loadingLogo} resizeMode="contain" />
        <ActivityIndicator size="large" color="#004b93" style={{ marginTop: 20 }} />
        <Text style={styles.loadingText}>Procesando...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          
          {/* --- FLUJO: NO AUTENTICADO --- */}
          {!isAuthenticated && (
            <Stack.Group>
              <Stack.Screen name="Login">
                {(props) => <LoginScreen {...props} onLoginSuccess={handleLoginSuccess} />}
              </Stack.Screen>
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            </Stack.Group>
          )}

          {/* --- FLUJO: ADMINISTRADOR --- */}
          {isAuthenticated && userRole === 'admin' && (
            <Stack.Group>
              <Stack.Screen name="AdminHome">
                {(props) => <AdminDashboard {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              <Stack.Screen name="UserManagement">
                {(props) => <UserManagement {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              <Stack.Screen name="AdminChats">
                {(props) => <AdminChatsFile {...props} onLogout={handleLogout} roleContext="admin" />}
              </Stack.Screen>
              <Stack.Screen name="ChatRoom" component={ChatRoom} />
              <Stack.Screen name="ModerationPanel" component={ModerationPanel} />
              <Stack.Screen name="TutoringCatalog" component={TutoringCatalog} />
              <Stack.Screen name="AdminProfile">
                {(props) => <AdminProfile {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              <Stack.Screen name="TutorReports" component={ReportsHub} />
              <Stack.Screen name="MonthlyReports" component={ReportesMensuales} />
            </Stack.Group>
          )}

          {/* --- FLUJO: TUTORES --- */}
          {isAuthenticated && userRole === 'tutor' && (
            <Stack.Group>
              <Stack.Screen name="TutorHome">
                {(props) => <TutorHome {...props} route={{...props.route, params: { ...props.route.params, onLogout: handleLogout }}} />}
              </Stack.Screen>
              <Stack.Screen name="TutorChats">
                {(props) => <AdminChatsFile {...props} onLogout={handleLogout} roleContext="tutor" />}
              </Stack.Screen>
              <Stack.Screen name="TutorChat">
                {(props) => <AdminChatsFile {...props} onLogout={handleLogout} roleContext="tutor" />}
              </Stack.Screen>
              <Stack.Screen name="ChatRoom" component={TutorChatRoom} />
              <Stack.Screen name="TutorProfile" component={TutorProfile} />
              <Stack.Screen name="ViewSchedule">
                {(props) => <HorarioScreen {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              <Stack.Screen name="ReunionesScreen" component={ApoyoScreen} />
              <Stack.Screen name="TutorMeetings" component={ApoyoScreen} /> 
              <Stack.Screen name="LlamadaScreen" component={ApoyoScreen} />
              <Stack.Screen name="UploadContent" component={ApoyoScreen} />
              <Stack.Screen name="CreateTutoring" component={CreateTutoring} />
              <Stack.Screen name="TutorReports" component={ReportsHub} />
              <Stack.Screen name="MonthlyReports" component={ReportesMensuales} />
            </Stack.Group>
          )}

          {/* --- FLUJO: ESTUDIANTES --- */}
          {isAuthenticated && userRole === 'student' && (
            <Stack.Group>
              <Stack.Screen name="StudentHome">
                {(props) => <StudentHome {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              
              <Stack.Screen name="StudentChats">
                {(props) => <AdminChatsFile {...props} onLogout={handleLogout} roleContext="student" />}
              </Stack.Screen>
              
              <Stack.Screen name="ChatStudent" component={ChatStudent} /> 
              <Stack.Screen name="ChatRoom" component={ChatStudentRoom} /> 
              
              <Stack.Screen name="HorarioClases">
                {(props) => <HorarioClases {...props} onLogout={handleLogout} />}
              </Stack.Screen>
              
              <Stack.Screen name="ApoyoIA" component={ApoyoIA} />
              <Stack.Screen name="ContenidoClases" component={TutorApoyoScreen} />
              <Stack.Screen name="CalificarTutores" component={CalificarTutores} />
              
              {/* ¡SOLUCIONADO PA! Le pusimos name="StudentPerfil" exactamente igual a como llamas la ruta en tus componentes */}
              <Stack.Screen name="StudentPerfil">
                {(props) => <StudentProfile {...props} onLogout={handleLogout} />}
              </Stack.Screen>

              <Stack.Screen name="Spoyo" component={TutorApoyoScreen} />
              <Stack.Screen name="TutorReports" component={ReportsHub} />
              <Stack.Screen name="MonthlyReports" component={ReportesMensuales} />
            </Stack.Group>
          )}

        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  loadingLogo: { width: 200, height: 120 },
  loadingText: { marginTop: 15, fontSize: 16, color: '#004b93', fontWeight: '600', fontStyle: 'italic' }
});