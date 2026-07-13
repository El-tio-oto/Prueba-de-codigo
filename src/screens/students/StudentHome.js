import React, { useEffect, useState, useRef } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    ActivityIndicator, FlatList, Animated, Alert, RefreshControl, 
    TextInput, LayoutAnimation, Platform, UIManager, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FadeInCard = ({ children, index }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;
    const translateY = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(animatedValue, {
                toValue: 1,
                duration: 400,
                delay: index * 80,
                useNativeDriver: true,
            }),
            Animated.timing(translateY, {
                toValue: 0,
                duration: 400,
                delay: index * 80,
                useNativeDriver: true,
            })
        ]).start();
    }, [index]);

    return (
        <Animated.View style={{ opacity: animatedValue, transform: [{ translateY }] }}>
            {children}
        </Animated.View>
    );
};

const StudentHome = ({ navigation }) => {
    const [userId, setUserId] = useState(null);
    const [studentData, setStudentData] = useState(null);
    const [carreras, setCarreras] = useState([]); 
    const [allTutoringOffers, setAllTutoringOffers] = useState([]); 
    const [inscripciones, setInscripciones] = useState([]); 
    const [selectedCarreraId, setSelectedCarreraId] = useState(null); 
    const [searchQuery, setSearchQuery] = useState('');          
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [menuOpen, setMenuOpen] = useState(false);
    const sidebarAnim = useRef(new Animated.Value(-280)).current; 

    const toggleMenu = () => {
        const toValue = menuOpen ? -280 : 0; 
        Animated.timing(sidebarAnim, {
            toValue,
            duration: 250,
            useNativeDriver: false,
        }).start();
        setMenuOpen(!menuOpen);
    };

    const fetchData = async () => {
        try {
            setLoading(true);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);

            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('nombre, apellido, email')
                .eq('id', user.id)
                .single();

            if (!profileError && profile) {
                let nombreDisplay = `${profile.nombre || ''} ${profile.apellido || ''}`.trim();
                if (!nombreDisplay && profile.email.includes('@alumno.udb.edu.sv')) {
                    nombreDisplay = profile.email.split('@')[0].toUpperCase();
                }
                setStudentData({ ...profile, displayName: nombreDisplay || 'Estudiante UDB' });
            }

            const { data: inscripcionesData, error: inscripcionesError } = await supabase
                .from('inscripciones')
                .select('materia_id, fecha_inscripcion')
                .eq('estudiante_id', user.id);

            if (!inscripcionesError && inscripcionesData) {
                setInscripciones(inscripcionesData);
            }

            const { data: materiasReal, error: errorMaterias } = await supabase
                .from('materias')
                .select(`
                    id,
                    nombre_materia,
                    tema,
                    horario,
                    cupos_maximos,
                    tutor_id,
                    carrera_id,
                    carreras ( nombre_carrera ),
                    profiles!tutor_id ( nombre, apellido, email )
                `)
                .order('id', { ascending: false }); 

            if (errorMaterias) throw errorMaterias;

            const baseOffers = materiasReal || [];
            setAllTutoringOffers(baseOffers);

            const mapeoCarreras = {};
            baseOffers.forEach(materia => {
                if (materia.carrera_id && materia.carreras) {
                    mapeoCarreras[materia.carrera_id] = materia.carreras.nombre_carrera;
                }
            });

            const listaCarreras = Object.keys(mapeoCarreras).map(id => ({
                id: parseInt(id),
                nombre_carrera: mapeoCarreras[id]
            }));

            setCarreras(listaCarreras);

        } catch (error) {
            console.error("Error en fetchData StudentHome:", error);
            Alert.alert("Aviso del Sistema", "No se pudo sincronizar la información académica con el servidor.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const toggleCarrera = (carreraId) => {
        LayoutAnimation.configureNext({
            duration: 250,
            create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
            update: { type: LayoutAnimation.Types.easeInEaseOut }
        });
        setSelectedCarreraId(selectedCarreraId === carreraId ? null : carreraId);
    };

    const handleInscribirse = async (materia) => {
        if (materia.cupos_maximos <= 0) {
            Alert.alert("Cupos Agotados", "No se registran espacios disponibles para esta tutoría.");
            return;
        }

        try {
            const { error } = await supabase
                .from('inscripciones')
                .insert([
                    { estudiante_id: userId, materia_id: materia.id }
                ])
                .select();

            if (error) throw error;

            const nuevoCupo = materia.cupos_maximos - 1;
            const { error: updateError } = await supabase
                .from('materias')
                .update({ cupos_maximos: nuevoCupo })
                .eq('id', materia.id);

            if (updateError) throw updateError;

            setInscripciones([...inscripciones, { materia_id: materia.id, fecha_inscripcion: new Date().toISOString() }]);
            setAllTutoringOffers(prevOffers => 
                prevOffers.map(item => item.id === materia.id ? { ...item, cupos_maximos: nuevoCupo } : item)
            );

            Alert.alert("Inscripción Realizada", `Se ha inscrito correctamente a la asignatura "${materia.nombre_materia}".`);
        } catch (err) {
            console.error(err);
            Alert.alert("Error", "No se pudo procesar su inscripción. Por favor, intente de nuevo.");
        }
    };

    const handleDeshacerInscripcion = async (materia, inscripcionObj) => {
        const fechaInscripcion = new Date(inscripcionObj.fecha_inscripcion);
        const fechaActual = new Date();
        const diferenciaTiempo = fechaActual.getTime() - fechaInscripcion.getTime();
        const diferenciaHoras = diferenciaTiempo / (1000 * 3600); 

        if (diferenciaHoras > 24) {
            Alert.alert(
                "Acción Restringida", 
                "Ha excedido el límite de tiempo de 24 horas para dar de baja esta asignatura de manera autónoma."
            );
            return;
        }

        Alert.alert(
            "Anular Suscripción", 
            `¿Está seguro de que desea cancelar su cupo en la tutoría de "${materia.nombre_materia}"?`,
            [
                { text: "Cancelar", style: "cancel" },
                { 
                    text: "Sí, anular", 
                    style: "destructive", 
                    onPress: async () => {
                        try {
                            const { error: deleteError } = await supabase
                                .from('inscripciones')
                                .delete()
                                .eq('estudiante_id', userId)
                                .eq('materia_id', materia.id);

                            if (deleteError) throw deleteError;

                            const nuevoCupo = materia.cupos_maximos + 1;
                            const { error: updateError } = await supabase
                                .from('materias')
                                .update({ cupos_maximos: nuevoCupo })
                                .eq('id', materia.id);

                            if (updateError) throw updateError;

                            setInscripciones(inscripciones.filter(item => item.materia_id !== materia.id));
                            setAllTutoringOffers(prevOffers => 
                                prevOffers.map(item => item.id === materia.id ? { ...item, cupos_maximos: nuevoCupo } : item)
                            );

                            Alert.alert("Suscripción Cancelada", "Su cupo ha sido liberado correctamente.");
                        } catch (err) {
                            console.error(err);
                            Alert.alert("Error", "No se pudo cancelar la suscripción.");
                        }
                    }
                }
            ]
        );
    };

    const onRefresh = () => {
        setRefreshing(true);
        setSearchQuery('');
        setSelectedCarreraId(null);
        fetchData();
    };

    const handleConfirmLogout = () => {
        toggleMenu(); 
        Alert.alert("Finalizar Sesión", "¿Está seguro de que desea salir de la plataforma?", [
            { text: "Cancelar", style: "cancel" },
            { text: "Cerrar Sesión", style: "destructive", onPress: () => supabase.auth.signOut() }
        ]);
    };

    const NavItem = ({ icon, label, screen }) => (
        <TouchableOpacity 
            style={styles.navItem} 
            onPress={() => { 
                toggleMenu(); 
                if (screen) navigation.navigate(screen); 
            }}
        >
            <Ionicons name={icon} size={22} color="#004b93" />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    const renderMateriaItem = (materia) => {
        const nombreTutor = materia.profiles ? `${materia.profiles.nombre || ''} ${materia.profiles.apellido || ''}`.trim() : 'Asignación pendiente';
        const estaInscrito = inscripciones.find(ins => ins.materia_id === materia.id);
        
        return (
            <View key={materia.id} style={styles.materiaCardContainer}>
                <View style={styles.materiaHeader}>
                    <Text style={styles.materiaTitle}>{materia.nombre_materia}</Text>
                    
                    <TouchableOpacity 
                        style={styles.infoMiniBtn}
                        onPress={() => navigation.navigate('Masinformacion', { tutoriaId: materia.id })}
                        activeOpacity={0.6}
                    >
                        <Ionicons name="information-circle-outline" size={22} color="#004b93" />
                    </TouchableOpacity>
                </View>

                <Text style={styles.materiaTopic}>Tema: {materia.tema || 'Desarrollo de Contenido General'}</Text>
                
                <View style={styles.materiaDetailsBlock}>
                    <Text style={styles.materiaDetailText}>Docente/Tutor: {nombreTutor}</Text>
                    <Text style={styles.materiaDetailText}>Horario: {materia.horario}</Text>
                </View>

                <View style={styles.materiaFooter}>
                    <Text style={[styles.materiaCupos, materia.cupos_maximos === 0 && { color: '#e74c3c' }]}>
                        {materia.cupos_maximos === 1 ? '1 cupo disponible' : `${materia.cupos_maximos} cupos disponibles`}
                    </Text>
                    
                    {estaInscrito ? (
                        <TouchableOpacity 
                            style={[styles.materiaEnrollBtn, styles.materiaUnsubscribeBtn]}
                            onPress={() => handleDeshacerInscripcion(materia, estaInscrito)}
                        >
                            <Text style={styles.materiaEnrollBtnText}>Cancelar Inscripción</Text>
                            <Ionicons name="remove-circle-outline" size={14} color="#fff" />
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity 
                            style={[styles.materiaEnrollBtn, materia.cupos_maximos === 0 && styles.disabledBtn]}
                            onPress={() => handleInscribirse(materia)}
                            disabled={materia.cupos_maximos === 0}
                        >
                            <Text style={styles.materiaEnrollBtnText}>Inscribirse</Text>
                            <Ionicons name="add-circle-outline" size={14} color="#fff" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        );
    };

    const renderCarreraCard = ({ item, index }) => {
        const queryClean = searchQuery.toLowerCase().trim();
        const coincideCarrera = item.nombre_carrera.toLowerCase().includes(queryClean);
        
        const materiasFiltradas = allTutoringOffers.filter(materia => 
            materia.carrera_id === item.id &&
            materia.nombre_materia.toLowerCase().includes(queryClean)
        );

        const materiasDeEstaCarrera = allTutoringOffers.filter(materia => materia.carrera_id === item.id);

        if (queryClean !== '' && !coincideCarrera && materiasFiltradas.length === 0) {
            return null;
        }

        const materiasAMostrar = coincideCarrera ? materiasDeEstaCarrera : materiasFiltradas;
        const isExpanded = queryClean !== '' ? true : selectedCarreraId === item.id;

        const badgesColores = ['#eff6ff', '#f0fdf4', '#fdf2f8', '#fff7ed'];
        const bordersColores = ['#bfdbfe', '#bbf7d0', '#fbcfe8', '#fed7aa'];
        const textoColores = ['#1d4ed8', '#15803d', '#be185d', '#c2410c'];
        const colorIndex = index % badgesColores.length;

        return (
            <FadeInCard index={index}>
                <View style={styles.carreraCard}>
                    <View style={styles.carreraMainRow}>
                        <View style={[
                            styles.carreraBadge, 
                            { backgroundColor: badgesColores[colorIndex], borderColor: bordersColores[colorIndex] }
                        ]}>
                            <Text style={[styles.carreraBadgeText, { color: textoColores[colorIndex] }]}>
                                {item.nombre_carrera.substring(0, 3).toUpperCase()}
                            </Text>
                        </View>
                        
                        <View style={styles.carreraInfo}>
                            <Text style={styles.carreraTitleText}>{item.nombre_carrera}</Text>
                            <Text style={styles.carreraCountText}>{materiasAMostrar.length} Asignaturas disponibles</Text>
                        </View>
                    </View>

                    <TouchableOpacity 
                        activeOpacity={0.7}
                        style={[styles.verTutoriasBtn, isExpanded && styles.verTutoriasBtnActive]} 
                        onPress={() => queryClean === '' && toggleCarrera(item.id)}
                        disabled={queryClean !== ''}
                    >
                        <Text style={[styles.verTutoriasBtnText, isExpanded && styles.verTutoriasBtnTextActive]}>
                            {queryClean !== '' ? "Resultados de la búsqueda" : isExpanded ? "Ocultar programación" : "Consultar tutorías disponibles"}
                        </Text>
                        {queryClean === '' && (
                            <Ionicons 
                                name={isExpanded ? "chevron-up" : "chevron-forward"} 
                                size={16} 
                                color={isExpanded ? "#fff" : "#004b93"} 
                            />
                        )}
                    </TouchableOpacity>

                    {isExpanded && (
                        <View style={styles.expandedContent}>
                            <View style={styles.dividerLine} />
                            {materiasAMostrar.length > 0 ? (
                                materiasAMostrar.map(renderMateriaItem)
                            ) : (
                                <Text style={styles.noMateriasText}>No se registran tutorías vigentes en este departamento académico.</Text>
                            )}
                        </View>
                    )}
                </View>
            </FadeInCard>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.topHeader}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={toggleMenu} style={styles.menuBtn}>
                        <Ionicons name="menu-outline" size={32} color="#004b93" />
                    </TouchableOpacity>
                    <Image 
                        source={require('../../../assets/Logo-8.5.jpg')} 
                        style={styles.logoUdb}
                        resizeMode="contain"
                    />
                    <Text style={styles.headerTitle}>TutorPal UDB</Text>
                </View>
                
                <TouchableOpacity onPress={() => navigation.navigate('StudentPerfil')} style={styles.profileBtnHeader}>
                    <Ionicons name="person-outline" size={24} color="#004b93" />
                </TouchableOpacity>
            </View>

            <Animated.View style={[styles.sidebar, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>Menú del Estudiante</Text>
                    <TouchableOpacity onPress={toggleMenu}>
                        <Ionicons name="close-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                </View>
                
                <ScrollView style={styles.sideContent} showsVerticalScrollIndicator={false}>
                    <NavItem icon="home-outline" label="Panel de Inicio" screen="StudentHome" />
                    <NavItem icon="chatbubble-ellipses-outline" label="Mensajería Estudiantil" screen="ChatStudent" />
                    <NavItem icon="star-outline" label="Evaluación de Tutores" screen="CalificarTutores" />
                    <NavItem icon="calendar-outline" label="Horario de Clases" screen="HorarioClases" />
                    <NavItem icon="folder-open-outline" label="Contenido de Clases" screen="ContenidoClases" />
                    <NavItem icon="build-outline" label="Asistencia Virtual IA" screen="ApoyoIA" />
                    
                    <View style={styles.sidebarDivider} />
                    
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#e74c3c" />
                        <Text style={styles.logoutText}>Cerrar Sesión institucional</Text>
                    </TouchableOpacity>
                </ScrollView>
            </Animated.View>

            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loadingText}>Sincronizando el catálogo académico institucional...</Text>
                </View>
            ) : (
                <FlatList
                    data={carreras}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderCarreraCard}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#004b93"]} />
                    }
                    ListHeaderComponent={
                        <View style={styles.headerComponent}>
                            <View style={styles.heroBanner}>
                                <Text style={styles.welcomeTitle}>Plataforma de Rendimiento Académico</Text>
                                <Text style={styles.studentName}>{studentData?.displayName || 'Estudiante UDB'}</Text>
                                <Text style={styles.heroSubtitle}>
                                    Consulte la programación oficial de tutorías correspondientes al ciclo académico vigente.
                                </Text>
                            </View>

                            <View style={styles.searchBarContainer}>
                                <Ionicons name="search-outline" size={20} color="#64748b" style={styles.searchIcon} />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder="Buscar por departamento académico o asignatura..."
                                    placeholderTextColor="#94a3b8"
                                    value={searchQuery}
                                    onChangeText={(text) => setSearchQuery(text)}
                                />
                                {searchQuery.length > 0 && (
                                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                                        <Ionicons name="close-circle" size={18} color="#94a3b8" />
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    }
                    ListEmptyComponent={
                        <View style={styles.centerContainer}>
                            <Ionicons name="alert-circle-outline" size={48} color="#94a3b8" />
                            <Text style={styles.emptyText}>No se encontraron registros académicos que coincidan con los criterios de búsqueda.</Text>
                        </View>
                    }
                    contentContainerStyle={styles.listContainer}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, marginTop: 30 },
    topHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, height: 65, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0', elevation: 2 },
    headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    menuBtn: { marginRight: 12 },
    logoUdb: { width: 40, height: 40, marginRight: 8 },
    headerTitle: { fontSize: 18, fontWeight: '800', color: '#004b93', letterSpacing: 0.5 },
    profileBtnHeader: { padding: 8, borderRadius: 50, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
    
    headerComponent: { paddingBottom: 10 },
    heroBanner: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 16, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 3 },
    welcomeTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
    studentName: { fontSize: 16, fontWeight: '700', color: '#004b93', marginTop: 2 },
    heroSubtitle: { fontSize: 13, color: '#64748b', marginTop: 8, fontWeight: '500', lineHeight: 18 },
    
    searchBarContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 12, paddingHorizontal: 14, height: 50, borderRadius: 12, borderWidth: 1, borderColor: '#cbd5e1', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.02, shadowRadius: 4, elevation: 1 },
    searchIcon: { marginRight: 10 },
    searchInput: { flex: 1, color: '#1e293b', fontSize: 14, fontWeight: '500' },

    listContainer: { paddingBottom: 40 },
    
    carreraCard: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.06, shadowRadius: 16, elevation: 4 },
    carreraMainRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    carreraBadge: { width: 50, height: 50, borderRadius: 12, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
    carreraBadgeText: { fontSize: 13, fontWeight: '800' },
    carreraInfo: { flex: 1 },
    carreraTitleText: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
    carreraCountText: { fontSize: 12, color: '#64748b', marginTop: 2, fontWeight: '500' },
    
    verTutoriasBtn: { backgroundColor: '#eff6ff', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', height: 42, borderRadius: 10, gap: 6, borderWidth: 1, borderColor: '#bfdbfe' },
    verTutoriasBtnActive: { backgroundColor: '#004b93', borderColor: '#004b93' },
    verTutoriasBtnText: { color: '#004b93', fontSize: 13, fontWeight: '700' },
    verTutoriasBtnTextActive: { color: '#fff' },

    expandedContent: { marginTop: 12 },
    dividerLine: { height: 1, backgroundColor: '#f1f5f9', marginBottom: 12 },
    noMateriasText: { fontSize: 13, color: '#94a3b8', textAlign: 'center', marginVertical: 10, fontStyle: 'italic' },
    
    materiaCardContainer: { backgroundColor: '#f8fafc', padding: 14, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0' },
    materiaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    materiaTitle: { fontSize: 14, fontWeight: '700', color: '#1e293b', flex: 1 },
    infoMiniBtn: { padding: 4, justifyContent: 'center', alignItems: 'center' }, 
    materiaTopic: { fontSize: 13, color: '#475569', fontWeight: '600', marginBottom: 6 },
    materiaDetailsBlock: { gap: 2, marginBottom: 10 },
    materiaDetailText: { fontSize: 12, color: '#64748b', fontWeight: '500' },
    materiaFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
    materiaCupos: { fontSize: 12, color: '#059669', fontWeight: '700' },
    
    materiaEnrollBtn: { backgroundColor: '#004b93', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, gap: 4 },
    materiaUnsubscribeBtn: { backgroundColor: '#e74c3c' },
    disabledBtn: { backgroundColor: '#94a3b8' },
    materiaEnrollBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },

    sidebar: { position: 'absolute', top: 0, bottom: 0, width: 280, backgroundColor: '#fff', zIndex: 1000, elevation: 20, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 15, paddingTop: 40 },
    sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 25 },
    sidebarTitle: { fontSize: 18, fontWeight: '800', color: '#004b93' },
    sideContent: { paddingHorizontal: 20 },
    navItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, marginBottom: 4 },
    navLabel: { marginLeft: 14, fontSize: 15, color: '#334155', fontWeight: '600' },
    sidebarDivider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 15 },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
    logoutText: { marginLeft: 14, fontSize: 15, color: '#e74c3c', fontWeight: '700' },
    loadingText: { marginTop: 12, color: '#004b93', fontSize: 14, fontWeight: '600' },
    emptyText: { color: '#64748b', fontSize: 13, textAlign: 'center', marginTop: 10, fontWeight: '500', paddingHorizontal: 20 }
});

export default StudentHome;