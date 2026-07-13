import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    ActivityIndicator, Alert, Animated, Dimensions, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const LOGO_UDB = require('../../../assets/Logo-8.5.jpg'); 

const AdminDashboard = ({ navigation, onLogout }) => {
    const [stats, setStats] = useState({ students: 0, tutors: 0, alerts: 0 });
    const [loading, setLoading] = useState(true);
    
    // Configuración de menú lateral (Overlay)
    const [menuOpen, setMenuOpen] = useState(false);
    const [sidebarAnim] = useState(new Animated.Value(-280)); 

    const toggleMenu = () => {
        const toValue = menuOpen ? -280 : 0; 
        Animated.timing(sidebarAnim, {
            toValue,
            duration: 300,
            useNativeDriver: false,
        }).start();
        setMenuOpen(!menuOpen);
    };

    // Recupera métricas reales incluyendo estados de la IA
    const fetchStats = async () => {
        setLoading(true);
        try {
            // 1. Contador de estudiantes y tutores activos
            const { count: sCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('rol', 'student');
            const { count: tCount } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('rol', 'tutor');
            
            // 2. Alertas de la IA: Mensajes marcados en chats
            const { count: toxicMessages } = await supabase.from('messages').select('*', { count: 'exact', head: true }).eq('is_toxic', true);
            
            // 3. Alertas de la IA: Bitácoras de trabajo sospechosas retenidas (¡Añadido!)
            const { count: flaggedReports } = await supabase.from('tutor_reports').select('*', { count: 'exact', head: true }).eq('status', 'flagged');
            
            // Sumamos todas las anomalías que la IA tiene pendientes de revisión humana
            const totalAlerts = (toxicMessages || 0) + (flaggedReports || 0);

            setStats({ 
                students: sCount || 0, 
                tutors: tCount || 0, 
                alerts: totalAlerts 
            });
        } catch (error) {
            console.error("Error de sincronización:", error.message);
        } finally {
            setLoading(false);
        }
    };

    // Hace que cargue y se actualice cada vez que entramos a la pantalla
    useEffect(() => { 
        const unsubscribe = navigation.addListener('focus', () => {
            fetchStats();
        });
        return unsubscribe;
    }, [navigation]);

    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { toggleMenu(); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* --- HEADER --- */}
            <View style={styles.topHeader}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={toggleMenu} style={styles.menuBtn}>
                        <Ionicons name="menu-outline" size={30} color="#004b93" />
                    </TouchableOpacity>
                    <Image source={LOGO_UDB} style={styles.miniLogo} resizeMode="contain" />
                    <Text style={styles.headerTitle}>TutorPal UDB</Text>
                </View>
                {/* 👤 Cambiado para que mande al archivo del perfil del Admin */}
                <TouchableOpacity onPress={() => navigation.navigate('AdminProfile')}>
                    <Ionicons name="person-circle-outline" size={30} color="#004b93" />
                </TouchableOpacity>
            </View>

            {/* --- SIDEBAR (OVERLAY) --- */}
            <Animated.View style={[styles.sidebar, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>Navegación</Text>
                    <TouchableOpacity onPress={toggleMenu}>
                        <Ionicons name="close-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                </View>
                
                <ScrollView style={styles.sideContent}>
                    <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('AdminHome')} /> 
                    <NavItem icon="people-outline" label="Gestión de Usuarios" onPress={() => navigation.navigate('UserManagement')} />
                    <NavItem icon="chatbubble-ellipses-outline" label="Centro de Mensajería" onPress={() => navigation.navigate('AdminChats')} />
                    <NavItem icon="document-text-outline" label="Reportes de Tutores" onPress={() => navigation.navigate('TutorReports')} />
                    <NavItem icon="shield-checkmark-outline" label="Moderación de IA" onPress={() => navigation.navigate('ModerationPanel')} />
                    <NavItem icon="folder-open-outline" label="Oferta de Tutorías" onPress={() => navigation.navigate('TutoringCatalog')} />
                    
                    <View style={styles.divider} />
                    
                    <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#e74c3c" />
                        <Text style={styles.logoutText}>Cerrar Sesión</Text>
                    </TouchableOpacity>
                </ScrollView>
            </Animated.View>

            {/* --- CONTENIDO PRINCIPAL --- */}
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.welcomeContainer}>
                    <Text style={styles.welcomeText}>Panel de Administración</Text>
                    <Text style={styles.subText}>Estado de la plataforma académica.</Text>
                </View>

                {/* 🚨 BANNER DE ADVERTENCIA CRÍTICA IA */}
                {stats.alerts > 0 && (
                    <TouchableOpacity 
                        style={styles.globalAlertBanner}
                        onPress={() => navigation.navigate('ModerationPanel')}
                    >
                        <View style={styles.alertBannerLeft}>
                            <Ionicons name="alert-triangle" size={24} color="#fff" style={styles.blinkIcon} />
                            <View style={{ marginLeft: 12, width: '80%' }}>
                                <Text style={styles.alertBannerTitle}>¡Intervención Requerida, pa!</Text>
                                <Text style={styles.alertBannerSub}>Hay {stats.alerts} reportes sospechosos retenidos por la IA.</Text>
                            </View>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#fff" />
                    </TouchableOpacity>
                )}

                <Text style={styles.sectionTitle}>Métricas Globales</Text>
                
                <View style={styles.metricsWrapper}>
                    {/* Estudiantes */}
                    <View style={[styles.metricCard, { borderLeftColor: '#3498db' }]}>
                        <View style={styles.metricIconCircle}>
                            <Ionicons name="people" size={20} color="#3498db" />
                        </View>
                        <View>
                            <Text style={styles.metricLabel}>Estudiantes</Text>
                            <Text style={[styles.metricValue, { color: '#3498db' }]}>{stats.students}</Text>
                        </View>
                    </View>

                    {/* Tutores */}
                    <View style={[styles.metricCard, { borderLeftColor: '#2ecc71' }]}>
                        <View style={styles.metricIconCircle}>
                            <Ionicons name="school" size={20} color="#2ecc71" />
                        </View>
                        <View>
                            <Text style={styles.metricLabel}>Tutores</Text>
                            <Text style={[styles.metricValue, { color: '#2ecc71' }]}>{stats.tutors}</Text>
                        </View>
                    </View>

                    {/* Alertas */}
                    <View style={[styles.metricCard, { borderLeftColor: '#e74c3c' }]}>
                        <View style={styles.metricIconCircle}>
                            <Ionicons name="alert-circle" size={20} color="#e74c3c" />
                        </View>
                        <View>
                            <Text style={styles.metricLabel}>Alertas Activas IA</Text>
                            <Text style={[styles.metricValue, { color: '#e74c3c' }]}>{stats.alerts}</Text>
                        </View>
                    </View>
                </View>
            </ScrollView>

            {/* --- FOOTER / ACCIÓN --- */}
            <View style={styles.footer}>
                <TouchableOpacity 
                    style={styles.refreshBtn} 
                    onPress={fetchStats}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#fff" size="small" />
                    ) : (
                        <>
                            <Ionicons name="sync-outline" size={18} color="#fff" />
                            <Text style={styles.refreshText}>Sincronizar Base de Datos</Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    topHeader: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 15, 
        height: 70, 
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#f2f2f2'
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center' },
    menuBtn: { marginRight: 15 },
    miniLogo: { width: 38, height: 38, marginRight: 10 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },

    // Sidebar Overlay
    sidebar: { 
        position: 'absolute', 
        top: 0, 
        bottom: 0, 
        width: 280, 
        backgroundColor: '#fff', 
        zIndex: 1000,
        elevation: 20,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 15,
        paddingTop: 50
    },
    sidebarHeader: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 20, 
        marginBottom: 30 
    },
    sidebarTitle: { fontSize: 20, fontWeight: 'bold', color: '#004b93' },
    sideContent: { paddingHorizontal: 20 },
    navItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
    navLabel: { marginLeft: 15, fontSize: 16, color: '#34495e', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 10 },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
    logoutText: { marginLeft: 15, fontSize: 16, color: '#e74c3c', fontWeight: 'bold' },

    // Contenido
    content: { flex: 1 },
    welcomeContainer: { padding: 25, paddingTop: 25, paddingBottom: 10 },
    welcomeText: { fontSize: 25, fontWeight: 'bold', color: '#1a252f' },
    subText: { fontSize: 14, color: '#95a5a6', marginTop: 4 },
    
    // BANNER DE ADVERTENCIA DINÁMICO
    globalAlertBanner: {
        flexDirection: 'row',
        backgroundColor: '#e74c3c',
        marginHorizontal: 20,
        marginVertical: 15,
        padding: 15,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'space-between',
        elevation: 4,
        shadowColor: '#e74c3c',
        shadowOpacity: 0.3,
        shadowRadius: 5
    },
    alertBannerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    alertBannerTitle: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
    alertBannerSub: { color: '#fddbd7', fontSize: 12, marginTop: 2 },

    sectionTitle: { fontSize: 12, fontWeight: 'bold', color: '#bdc3c7', marginLeft: 25, marginBottom: 15, textTransform: 'uppercase', letterSpacing: 1, marginTop: 10 },

    // Métricas con color
    metricsWrapper: { paddingHorizontal: 20 },
    metricCard: { 
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff', 
        borderRadius: 15, 
        padding: 18, 
        marginBottom: 15,
        borderWidth: 1,
        borderColor: '#f0f0f0',
        borderLeftWidth: 5,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 5
    },
    metricIconCircle: { 
        width: 40, 
        height: 40, 
        borderRadius: 20, 
        backgroundColor: '#f8f9fa', 
        justifyContent: 'center', 
        alignItems: 'center',
        marginRight: 15
    },
    metricLabel: { fontSize: 14, color: '#7f8c8d', fontWeight: '500' },
    metricValue: { fontSize: 22, fontWeight: 'bold' },

    // Footer
    footer: { padding: 20, backgroundColor: '#fff' },
    refreshBtn: { 
        backgroundColor: '#004b93', 
        flexDirection: 'row', 
        height: 55, 
        borderRadius: 12, 
        justifyContent: 'center', 
        alignItems: 'center',
        elevation: 4
    },
    refreshText: { color: '#fff', fontWeight: 'bold', marginLeft: 10, fontSize: 15 }
});

export default AdminDashboard;