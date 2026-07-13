// src/screens/tutors/TutorHome.js
import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    ActivityIndicator, Alert, Animated, Image, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const LOGO_UDB = require('../../../assets/Logo-8.5.jpg'); 

const TutorHome = ({ navigation, route }) => {
    const onLogout = route?.params?.onLogout;

    const [tutorName, setTutorName] = useState('Cargando...');
    const [avatarUrl, setAvatarUrl] = useState(null); 
    const [stats, setStats] = useState({ rating: 0.0, totalTutorings: 0, flaggedReports: 0 });
    const [mySubscribedMaterias, setMySubscribedMaterias] = useState([]);
    const [loading, setLoading] = useState(true);
    
    // Estados para el control de alumnos inscritos por materia
    const [expandedMateriaId, setExpandedMateriaId] = useState(null);
    const [studentsByMateria, setStudentsByMateria] = useState({});
    const [loadingStudentsId, setLoadingStudentsId] = useState(null);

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

    // Cargar datos del tutor y métricas reales desde Supabase
    const fetchTutorData = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // 1. Obtener nombre y avatar_url del perfil institucional
            const { data: profile } = await supabase
                .from('profiles')
                .select('nombre, apellido, avatar_url') 
                .eq('id', user.id)
                .single();
            
            if (profile) {
                setTutorName(`${profile.nombre || ''} ${profile.apellido || ''}`.trim());
                setAvatarUrl(profile.avatar_url || null); 
            }

            // 2. Conteo exacto desde la tabla 'materias'
            const { data: materiasData, count: tutoringCount, error: matError } = await supabase
                .from('materias')
                .select('*', { count: 'exact' })
                .eq('tutor_id', user.id);

            if (!matError && materiasData) {
                setMySubscribedMaterias(materiasData);
            }

            // 3. Obtener alertas de reportes de bitácoras observados
            const { count: flaggedCount } = await supabase
                .from('tutor_reports')
                .select('*', { count: 'exact', head: true })
                .eq('tutor_id', user.id)
                .eq('status', 'flagged');

            // 4. Calcular el promedio real desde 'calificaciones_tutores'
            const { data: reviews, error: revError } = await supabase
                .from('calificaciones_tutores')
                .select('estrellas')
                .eq('tutor_id', user.id);

            let averageRating = 0.0;
            if (!revError && reviews && reviews.length > 0) {
                const sum = reviews.reduce((acc, curr) => acc + curr.estrellas, 0);
                averageRating = sum / reviews.length;
            }

            setStats({
                rating: averageRating, 
                totalTutorings: tutoringCount || 0, 
                flaggedReports: flaggedCount || 0
            });

        } catch (error) {
            console.error("Error al cargar datos del tutor:", error.message);
        } finally {
            setLoading(false);
        }
    };

    // Lógica para expandir materia y cargar reviews de alumnos
    const toggleExpandMateria = async (materiaId) => {
        if (expandedMateriaId === materiaId) {
            setExpandedMateriaId(null);
            return;
        }

        setExpandedMateriaId(materiaId);

        if (studentsByMateria[materiaId]) return;

        setLoadingStudentsId(materiaId);
        try {
            const { data: inscriptions, error: insError } = await supabase
                .from('inscripciones')
                .select('id, estudiante_id')
                .eq('materia_id', materiaId);

            if (insError) throw insError;

            if (!inscriptions || inscriptions.length === 0) {
                setStudentsByMateria(prev => ({ ...prev, [materiaId]: [] }));
                return;
            }

            const studentIds = inscriptions.map(ins => ins.estudiante_id);

            const { data: profiles, error: profError } = await supabase
                .from('profiles')
                .select('id, email, nombre, apellido')
                .in('id', studentIds);

            if (profError) throw profError;

            const { data: calificacionesMateria, error: calError } = await supabase
                .from('calificaciones_tutores')
                .select('estudiante_id, estrellas, comentario')
                .eq('materia_id', materiaId);

            if (calError) throw calError;

            const studentList = profiles?.map(prof => {
                const matchingInscription = inscriptions.find(ins => ins.estudiante_id === prof.id);
                const evaluacionCargada = calificacionesMateria?.find(c => c.estudiante_id === prof.id);

                return {
                    id: matchingInscription ? matchingInscription.id : prof.id,
                    email: prof.email || 'Sin correo registrado',
                    fullName: `${prof.nombre || ''} ${prof.apellido || ''}`.trim(),
                    evaluacion: evaluacionCargada ? {
                        estrellas: evaluacionCargada.estrellas,
                        comentario: evaluacionCargada.comentario
                    } : null
                };
            }) || [];

            setStudentsByMateria(prev => ({ ...prev, [materiaId]: studentList }));

        } catch (err) {
            console.error("Error al obtener alumnos y evaluaciones:", err.message);
            Alert.alert("Error", "No se pudieron cargar los alumnos.");
        } finally {
            setLoadingStudentsId(null);
        }
    };

    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', () => {
            fetchTutorData();
        });
        return unsubscribe;
    }, [navigation]);

    const handleConfirmLogout = () => {
        toggleMenu(); 
        Alert.alert("Cerrar Sesión", "¿Está seguro de que desea salir de TutorPal?", [
            { text: "Cancelar", style: "cancel" },
            { 
                text: "Salir", 
                style: "destructive", 
                onPress: async () => {
                    try {
                        if (onLogout) {
                            onLogout();
                        } else {
                            await supabase.auth.signOut();
                            navigation.reset({
                                index: 0,
                                routes: [{ name: 'Login' }],
                            });
                        }
                    } catch (error) {
                        console.error("Error al cerrar sesión:", error.message);
                    }
                } 
            }
        ]);
    };

    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { toggleMenu(); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            
            {/* --- CABECERA FIJA SUPERIOR --- */}
            <View style={styles.topHeader}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={toggleMenu} style={styles.menuBtn}>
                        <Ionicons name="menu-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                    <Image source={LOGO_UDB} style={styles.miniLogo} resizeMode="contain" />
                    <Text style={styles.headerTitle}>TutorPal UDB</Text>
                </View>
                
                <TouchableOpacity onPress={() => navigation.navigate('TutorProfile')} style={styles.profileBtnContainer}>
                    {avatarUrl ? (
                        <Image source={{ uri: avatarUrl }} style={styles.headerAvatar} />
                    ) : (
                        <Ionicons name="person-circle-outline" size={34} color="#004b93" />
                    )}
                </TouchableOpacity>
            </View>

            {/* --- SIDEBAR OVERLAY --- */}
            <Animated.View style={[styles.sidebar, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>Navegación</Text>
                    <TouchableOpacity onPress={toggleMenu}>
                        <Ionicons name="close-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                </View>
                
                <ScrollView style={styles.sideContent}>
                    <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('TutorHome')} /> 
                    <NavItem icon="chatbubble-ellipses-outline" label="Mensajes" onPress={() => navigation.navigate('TutorChat')} />
                    <NavItem icon="time-outline" label="Ver Horario" onPress={() => navigation.navigate('ViewSchedule')} />
                    <NavItem icon="people-outline" label="Mis Reuniones" onPress={() => navigation.navigate('TutorMeetings')} />
                    <NavItem icon="add-circle-outline" label="Iniciar Tutoría" onPress={() => navigation.navigate('CreateTutoring')} />
                    <NavItem icon="cloud-upload-outline" label="Subir Contenido" onPress={() => navigation.navigate('UploadContent')} />
                    <NavItem icon="document-text-outline" label="Reportes Mensuales" onPress={() => navigation.navigate('MonthlyReports')} />
                    
                    <View style={styles.divider} />
                    
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#e74c3c" />
                        <Text style={styles.logoutText}>Cerrar Sesión</Text>
                    </TouchableOpacity>
                </ScrollView>
            </Animated.View>

            {/* --- CONTENIDO PRINCIPAL SCROLLABLE --- */}
            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.welcomeContainer}>
                    <Text style={styles.welcomeText}>Panel del Tutor</Text>
                    <Text style={styles.tutorNameText}>Bienvenido, {tutorName}</Text>
                    <Text style={styles.subText}>Gestión académica de tutorías y asistencia estudiantil.</Text>
                </View>

                {/* BANNER DE ALERTA DINÁMICA */}
                {stats.flaggedReports > 0 && (
                    <TouchableOpacity 
                        style={styles.globalAlertBanner}
                        onPress={() => navigation.navigate('MonthlyReports')}
                    >
                        <View style={styles.alertBannerLeft}>
                            <Ionicons name="alert-triangle" size={24} color="#fff" />
                            <View style={{ marginLeft: 12, width: '80%' }}>
                                <Text style={styles.alertBannerTitle}>Observaciones Detectadas</Text>
                                <Text style={styles.alertBannerSub}>Posee {stats.flaggedReports} reporte(s) mensual(es) devuelto(s) para corrección.</Text>
                            </View>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color="#fff" />
                    </TouchableOpacity>
                )}

                <Text style={styles.sectionTitle}>Indicadores de Rendimiento</Text>
                
                <View style={styles.metricsWrapper}>
                    <View style={[styles.metricCard, { borderLeftColor: '#f1c40f' }]}>
                        <View style={styles.metricIconCircle}>
                            <Ionicons name="star" size={20} color="#f1c40f" />
                        </View>
                        <View>
                            <Text style={styles.metricLabel}>Evaluación de Alumnos</Text>
                            <View style={styles.ratingRow}>
                                <Text style={[styles.metricValue, { color: '#f1c40f' }]}>
                                    {stats.rating === 0 ? "0.0" : stats.rating.toFixed(1)}
                                </Text>
                                <Text style={styles.maxRating}> / 5.0</Text>
                            </View>
                        </View>
                    </View>

                    <View style={[styles.metricCard, { borderLeftColor: '#3498db' }]}>
                        <View style={styles.metricIconCircle}>
                            <Ionicons name="folder-open" size={20} color="#3498db" />
                        </View>
                        <View>
                            <Text style={styles.metricLabel}>Tutorías Asignadas</Text>
                            <Text style={[styles.metricValue, { color: '#3498db' }]}>
                                {stats.totalTutorings} {stats.totalTutorings === 1 ? 'Materia' : 'Materias'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* VISTA DE MATERIAS Y ALUMOS */}
                <Text style={styles.sectionTitle}>Mis Materias y Horarios</Text>
                <View style={{ paddingHorizontal: 20, marginBottom: 30 }}>
                    {loading ? (
                        <ActivityIndicator size="small" color="#004b93" />
                    ) : mySubscribedMaterias.length === 0 ? (
                        <Text style={styles.emptyMateriaText}>No tienes materias vinculadas todavía, pa.</Text>
                    ) : (
                        mySubscribedMaterias.map((materia) => {
                            const isExpanded = expandedMateriaId === materia.id;
                            const students = studentsByMateria[materia.id] || [];
                            const isLoadingStudents = loadingStudentsId === materia.id;

                            return (
                                <View key={materia.id} style={styles.materiaWrapperCard}>
                                    <View style={styles.materiaCardItem}>
                                        <View style={styles.materiaLeft}>
                                            <Ionicons name="book-outline" size={20} color="#004b93" />
                                            <View style={{ marginLeft: 12, flex: 1 }}>
                                                <Text style={styles.materiaNameText} numberOfLines={1}>{materia.nombre_materia}</Text>
                                                <Text style={styles.materiaSubText}>{materia.horario || 'Horario no definido'}</Text>
                                            </View>
                                        </View>
                                        <View style={styles.cupoBadge}>
                                            <Text style={styles.cupoText}>Cupos: {materia.cupos_maximos || 0}</Text>
                                        </View>
                                    </View>

                                    <TouchableOpacity 
                                        style={[styles.dropdownBtn, isExpanded && styles.dropdownBtnActive]} 
                                        onPress={() => toggleExpandMateria(materia.id)}
                                    >
                                        <Text style={[styles.dropdownBtnText, isExpanded && { color: '#004b93' }]}>
                                            {isExpanded ? "Ocultar alumnos inscritos" : "Ver alumnos inscritos"}
                                        </Text>
                                        <Ionicons 
                                            name={isExpanded ? "chevron-up-circle" : "chevron-down-circle"} 
                                            size={18} 
                                            color={isExpanded ? "#004b93" : "#7f8c8d"} 
                                        />
                                    </TouchableOpacity>

                                    {isExpanded && (
                                        <View style={styles.studentsListContainer}>
                                            {isLoadingStudents ? (
                                                <View style={styles.studentLoadingRow}>
                                                    <ActivityIndicator size="small" color="#004b93" />
                                                    <Text style={styles.studentLoadingText}>Buscando registros...</Text>
                                                </View>
                                            ) : students.length === 0 ? (
                                                <Text style={styles.noStudentsText}>⚠️ Aún no hay estudiantes inscritos en esta sección.</Text>
                                            ) : (
                                                students.map((student) => (
                                                    <View key={student.id} style={styles.studentReviewCard}>
                                                        <View style={styles.studentMetaRow}>
                                                            <View style={{ flex: 1 }}>
                                                                {student.fullName ? (
                                                                    <Text style={styles.studentNameText}>{student.fullName}</Text>
                                                                ) : null}
                                                                <Text style={styles.studentEmailText}>✉️ {student.email}</Text>
                                                            </View>
                                                            
                                                            {student.evaluacion ? (
                                                                <View style={styles.ratingBadge}>
                                                                    <Ionicons name="star" size={12} color="#f1c40f" />
                                                                    <Text style={styles.ratingBadgeText}>{student.evaluacion.estrellas.toFixed(1)}</Text>
                                                                </View>
                                                            ) : (
                                                                <View style={styles.pendingBadge}>
                                                                    <Text style={styles.pendingBadgeText}>Pendiente</Text>
                                                                </View>
                                                            )}
                                                        </View>

                                                        {student.evaluacion && student.evaluacion.comentario ? (
                                                            <View style={styles.commentBubble}>
                                                                <Text style={styles.commentText}>
                                                                    "{student.evaluacion.comentario}"
                                                                </Text>
                                                            </View>
                                                        ) : student.evaluacion ? (
                                                            <Text style={styles.noCommentText}>Calificó sin dejar comentarios.</Text>
                                                        ) : null}
                                                    </View>
                                                ))
                                            )}
                                        </View>
                                    )}
                                </View>
                            );
                        })
                    )}
                </View>
            </ScrollView>

            {/* --- FOOTER SINCRO --- */}
            <View style={styles.footer}>
                <TouchableOpacity 
                    style={styles.refreshBtn} 
                    onPress={fetchTutorData}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#fff" size="small" />
                    ) : (
                        <>
                            <Ionicons name="sync-outline" size={18} color="#fff" />
                            <Text style={styles.refreshText}>Sincronizar Indicadores</Text>
                        </>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    
    // 🔥 ESTILO DEL HEADER COMPLETAMENTE CORREGIDO Y CORRIDO HASTA ARRIBA
    topHeader: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 16, 
        height: 65, 
        backgroundColor: '#FFFFFF', 
        borderBottomWidth: 1, 
        borderBottomColor: '#f0f0f0',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
            },
            android: {
                elevation: 3,
            },
        }),
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center' },
    menuBtn: { paddingRight: 12, paddingVertical: 4 },
    miniLogo: { width: 34, height: 34, marginRight: 10 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#004b93', letterSpacing: -0.3 },
    profileBtnContainer: { justifyContent: 'center', alignItems: 'center', minWidth: 40, minHeight: 40 },
    headerAvatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: '#004b93', backgroundColor: '#edeef0' },
    
    sidebar: { 
        position: 'absolute', top: 0, bottom: 0, width: 280, backgroundColor: '#fff', 
        zIndex: 2000, elevation: 25, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 15, paddingTop: 50 
    },
    sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 30 },
    sidebarTitle: { fontSize: 20, fontWeight: 'bold', color: '#004b93' },
    sideContent: { paddingHorizontal: 20 },
    navItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
    navLabel: { marginLeft: 15, fontSize: 16, color: '#34495e', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 10 },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
    logoutText: { marginLeft: 15, fontSize: 16, color: '#e74c3c', fontWeight: 'bold' },
    
    content: { flex: 1 },
    welcomeContainer: { padding: 25, paddingTop: 20, paddingBottom: 10 },
    welcomeText: { fontSize: 24, fontWeight: 'bold', color: '#1a252f' },
    tutorNameText: { fontSize: 16, color: '#004b93', fontWeight: '600', marginTop: 4 },
    subText: { fontSize: 13, color: '#95a5a6', marginTop: 6 },
    globalAlertBanner: {
        flexDirection: 'row', backgroundColor: '#e74c3c', marginHorizontal: 20, marginVertical: 15, 
        padding: 15, borderRadius: 12, alignItems: 'center', justifyContent: 'space-between', elevation: 4
    },
    alertBannerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    alertBannerTitle: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
    alertBannerSub: { color: '#fddbd7', fontSize: 12, marginTop: 2 },
    sectionTitle: { fontSize: 11, fontWeight: 'bold', color: '#bdc3c7', marginLeft: 25, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1, marginTop: 20 },
    metricsWrapper: { paddingHorizontal: 20 },
    metricCard: { 
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 15, padding: 18, 
        marginBottom: 15, borderWidth: 1, borderColor: '#f0f0f0', borderLeftWidth: 5, elevation: 2, 
        shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5
    },
    metricIconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f8f9fa', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
    metricLabel: { fontSize: 14, color: '#7f8c8d', fontWeight: '500' },
    metricValue: { fontSize: 22, fontWeight: 'bold' },
    ratingRow: { flexDirection: 'row', alignItems: 'baseline' },
    maxRating: { fontSize: 14, color: '#bdc3c7', fontWeight: 'bold' },
    
    materiaWrapperCard: { backgroundColor: '#f8f9fa', borderRadius: 14, marginBottom: 15, borderWidth: 1, borderColor: '#edeef0', overflow: 'hidden' },
    materiaCardItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, paddingBottom: 10 },
    materiaLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    materiaNameText: { fontSize: 14, fontWeight: 'bold', color: '#2c3e50' },
    materiaSubText: { fontSize: 12, color: '#7f8c8d', marginTop: 2 },
    cupoBadge: { backgroundColor: '#e1e8ef', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    cupoText: { fontSize: 11, color: '#004b93', fontWeight: '600' },
    emptyMateriaText: { fontSize: 13, color: '#95a5a6', fontStyle: 'italic', textAlign: 'center', marginTop: 10 },
    
    dropdownBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', paddingVertical: 10, paddingHorizontal: 15, borderTopWidth: 1, borderTopColor: '#edeef0' },
    dropdownBtnActive: { backgroundColor: '#f0f4f8' },
    dropdownBtnText: { fontSize: 12, fontWeight: '700', color: '#7f8c8d', textTransform: 'uppercase', letterSpacing: 0.5 },
    studentsListContainer: { padding: 15, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#edeef0' },
    studentLoadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
    studentLoadingText: { marginLeft: 10, color: '#004b93', fontSize: 13, fontWeight: '500' },
    noStudentsText: { fontSize: 13, color: '#7f8c8d', fontStyle: 'italic', textAlign: 'center', paddingVertical: 5 },
    
    studentReviewCard: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#f1f5f9' },
    studentMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    studentNameText: { fontSize: 13, fontWeight: '700', color: '#1e293b' },
    studentEmailText: { fontSize: 11, color: '#64748b', marginTop: 2 },
    ratingBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef9c3', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 0.5, borderColor: '#fef08a', gap: 4 },
    ratingBadgeText: { fontSize: 11, fontWeight: '700', color: '#a16207' },
    pendingBadge: { backgroundColor: '#f1f5f9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    pendingBadgeText: { fontSize: 10, fontWeight: '600', color: '#94a3b8' },
    commentBubble: { backgroundColor: '#fff', padding: 10, borderRadius: 10, marginTop: 8, borderLeftWidth: 3, borderLeftColor: '#004b93', borderWidth: 0.5, borderColor: '#e2e8f0' },
    commentText: { fontSize: 12, color: '#334155', fontStyle: 'italic', lineHeight: 16 },
    noCommentText: { fontSize: 11, color: '#94a3b8', fontStyle: 'italic', marginTop: 6, marginLeft: 2 },

    footer: { padding: 20, backgroundColor: '#fff' },
    refreshBtn: { backgroundColor: '#004b93', flexDirection: 'row', height: 55, borderRadius: 12, justifyContent: 'center', alignItems: 'center', elevation: 4 },
    refreshText: { color: '#fff', fontWeight: 'bold', marginLeft: 10, fontSize: 15 }
});

export default TutorHome;