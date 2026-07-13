import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, 
    ActivityIndicator, ScrollView, Alert 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase';
import { Ionicons } from '@expo/vector-icons';

const AdminProfile = ({ navigation, route }) => {
    // 🚀 Jalamos el handleLogout de manera segura desde los initialParams que definimos en el App.js
    const onLogout = route.params?.onLogout;

    const [adminData, setAdminData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        setAdminData({
            nombre: "Bryan Montenegro",
            carnet: "N/A",               // 👈 Fijo como N/A para el rol de Admin
            telefono: "7017-3489",       // 👈 Tu número agregado con éxito, pa
            rol: "admin",
            email: "otonielloarcamontenegro.50@gmail.com"
        });
        setLoading(false);
    }, []);

    const handleLogoutPress = () => {
        Alert.alert(
            "Cerrar Sesión",
            "¿Estás seguro de que querés salir del panel de administración, pa?",
            [
                { text: "Cancelar", style: "cancel" },
                { 
                    text: "Sí, Salir", 
                    style: "destructive",
                    onPress: async () => {
                        try {
                            // Cierre de sesión seguro en Supabase
                            await supabase.auth.signOut();
                        } catch (err) {
                            console.log("Error al hacer signOut:", err.message);
                        }
                        
                        // 🚀 Si el prop existe en los parámetros de la ruta, lo ejecutamos
                        if (onLogout) {
                            onLogout();
                        } else {
                            // Respaldo clásico si no viniera en el route
                            navigation.navigate('Login');
                        }
                    }
                }
            ]
        );
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#004b93" />
                <Text style={{ marginTop: 10, color: '#7f8c8d' }}>Cargando perfil...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            {/* --- HEADER --- */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Perfil Administrador</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                {/* --- CARD DEL AVATAR --- */}
                <View style={styles.profileCard}>
                    <View style={styles.avatarContainer}>
                        <Text style={styles.avatarLetter}>
                            {adminData?.nombre ? adminData.nombre.charAt(0).toUpperCase() : 'A'}
                        </Text>
                        <View style={styles.badgeAdmin}>
                            <Text style={styles.badgeText}>Admin</Text>
                        </View>
                    </View>
                    <Text style={styles.adminName}>{adminData?.nombre || 'Administrador UDB'}</Text>
                    <Text style={styles.adminRole}>Gestor de Tutorías y Horas Sociales</Text>
                </View>

                {/* --- SECCIÓN DE INFORMACIÓN DETALLADA --- */}
                <Text style={styles.sectionTitle}>Datos Institucionales</Text>
                
                <View style={styles.infoBox}>
                    {/* Campo Carnet */}
                    <View style={styles.infoRow}>
                        <View style={styles.iconWrapper}>
                            <Ionicons name="card-outline" size={20} color="#004b93" />
                        </View>
                        <View style={styles.infoTextWrapper}>
                            <Text style={styles.infoLabel}>Carnet Universitario</Text>
                            <Text style={styles.infoValue}>{adminData?.carnet}</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    {/* Campo Teléfono (Actualizado) */}
                    <View style={styles.infoRow}>
                        <View style={styles.iconWrapper}>
                            <Ionicons name="call-outline" size={20} color="#004b93" />
                        </View>
                        <View style={styles.infoTextWrapper}>
                            <Text style={styles.infoLabel}>Número de Teléfono</Text>
                            <Text style={styles.infoValue}>{adminData?.telefono}</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    {/* Campo Correo */}
                    <View style={styles.infoRow}>
                        <View style={styles.iconWrapper}>
                            <Ionicons name="mail-outline" size={20} color="#004b93" />
                        </View>
                        <View style={styles.infoTextWrapper}>
                            <Text style={styles.infoLabel}>Correo Electrónico</Text>
                            <Text style={styles.infoValue}>{adminData?.email || 'No disponible'}</Text>
                        </View>
                    </View>

                    <View style={styles.divider} />

                    {/* Campo Rol */}
                    <View style={styles.infoRow}>
                        <View style={styles.iconWrapper}>
                            <Ionicons name="shield-checkmark-outline" size={20} color="#004b93" />
                        </View>
                        <View style={styles.infoTextWrapper}>
                            <Text style={styles.infoLabel}>Nivel de Permisos</Text>
                            <Text style={[styles.infoValue, { color: '#27ae60', fontWeight: 'bold', fontSize: 14 }]}>
                                {adminData?.rol ? adminData.rol.toUpperCase() : 'ADMIN'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* --- BOTÓN DE CERRAR SESIÓN --- */}
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogoutPress}>
                    <Ionicons name="log-out-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
                    <Text style={styles.logoutBtnText}>Cerrar Sesión Segura</Text>
                </TouchableOpacity>

                <Text style={styles.footerText}>TutorPal UDB • 2026</Text>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8f9fa' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f9fa' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e9ecef' },
    backBtn: { padding: 5 },
    headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#004b93' },
    scrollContent: { padding: 20, alignItems: 'center' },
    profileCard: { backgroundColor: '#fff', width: '100%', borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: '#e9ecef', marginBottom: 25, elevation: 2 },
    avatarContainer: { width: 90, height: 90, borderRadius: 45, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center', marginBottom: 15, position: 'relative' },
    avatarLetter: { color: '#fff', fontSize: 36, fontWeight: 'bold' },
    badgeAdmin: { position: 'absolute', bottom: -5, backgroundColor: '#27ae60', paddingVertical: 3, paddingHorizontal: 10, borderRadius: 12, borderWidth: 2, borderColor: '#fff' },
    badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
    adminName: { fontSize: 18, fontWeight: 'bold', color: '#2c3e50', textAlign: 'center' },
    adminRole: { fontSize: 12, color: '#7f8c8d', marginTop: 4, textAlign: 'center' },
    sectionTitle: { alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', color: '#7f8c8d', textTransform: 'uppercase', marginBottom: 10, marginLeft: 5 },
    infoBox: { backgroundColor: '#fff', width: '100%', borderRadius: 12, padding: 15, borderWidth: 1, borderColor: '#e9ecef', marginBottom: 30 },
    infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
    iconWrapper: { width: 36, height: 36, borderRadius: 8, backgroundColor: '#e1e8ef', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    infoTextWrapper: { flex: 1 },
    infoLabel: { fontSize: 11, color: '#95a5a6', textTransform: 'uppercase', fontWeight: '600' },
    infoValue: { fontSize: 14, color: '#2c3e50', marginTop: 2, fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f1f2f6', marginVertical: 4 },
    logoutBtn: { backgroundColor: '#e74c3c', flexDirection: 'row', width: '100%', padding: 14, borderRadius: 12, justifyContent: 'center', alignItems: 'center', elevation: 2 },
    logoutBtnText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
    footerText: { color: '#bdc3c7', fontSize: 11, marginTop: 30, fontWeight: '500' }
});

export default AdminProfile;