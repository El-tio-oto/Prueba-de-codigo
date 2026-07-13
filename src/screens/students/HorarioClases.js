import React, { useState, useEffect, useRef } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, ScrollView, 
    FlatList, ImageBackground, Dimensions, ActivityIndicator, Alert, Animated 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase'; 

const LOGO_BACKGROUND = require('../../../assets/Logo-8.5.jpg');
const { width } = Dimensions.get('window');
const SIDEBAR_WIDTH = width * 0.75;

const HorarioClases = ({ navigation }) => {
    const [selectedDay, setSelectedDay] = useState('Martes'); 
    const [loading, setLoading] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);

    // --- HORARIO SEMANAL TOTALMENTE DINÁMICO ---
    const [weeklySchedule, setWeeklySchedule] = useState({
        'Lunes': [], 'Martes': [], 'Miércoles': [], 'Jueves': [], 'Viernes': [], 'Sábado': [], 'Domingo': []
    });

    const diasSemana = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    // --- ANIMACIONES ---
    const sidebarAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
    const overlayOpacity = useRef(new Animated.Value(0)).current;
    const fadeCardsAnim = useRef(new Animated.Value(0)).current;

    const toggleMenu = () => {
        const toValue = menuOpen ? -SIDEBAR_WIDTH : 0;
        const opacityValue = menuOpen ? 0 : 1;

        Animated.parallel([
            Animated.timing(sidebarAnim, { toValue, duration: 300, useNativeDriver: false }),
            Animated.timing(overlayOpacity, { toValue: opacityValue, duration: 300, useNativeDriver: false })
        ]).start();

        setMenuOpen(!menuOpen);
    };

    const triggerCardsFade = () => {
        fadeCardsAnim.setValue(0);
        Animated.timing(fadeCardsAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    };

    useEffect(() => {
        fetchStudentSchedule();
        const unsubscribe = navigation.addListener('focus', () => { fetchStudentSchedule(); });
        return unsubscribe;
    }, [navigation]);

    useEffect(() => {
        if (!loading) triggerCardsFade();
    }, [selectedDay]);

    // --- 📥 CONEXIÓN CORREGIDA CON LAS CAPTURAS DE TU BD ---
    const fetchStudentSchedule = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // PASO 1: Traer las inscripciones del estudiante (Fila 5 y 7 de tus capturas)
            const { data: inscripcionesData, error: insError } = await supabase
                .from('inscripciones')
                .select('id, materia_id')
                .eq('estudiante_id', user.id);

            if (insError) throw insError;

            const scheduleStructure = {
                'Lunes': [], 'Martes': [], 'Miércoles': [], 'Jueves': [], 'Viernes': [], 'Sábado': [], 'Domingo': []
            };

            if (inscripcionesData && inscripcionesData.length > 0) {
                
                await Promise.all(inscripcionesData.map(async (inscripcion) => {
                    
                    // PASO 2: Ir a la tabla 'materias' a traer la info real
                    const { data: materiaData, error: matError } = await supabase
                        .from('materias')
                        .select('nombre_materia, horario, tutor_id, carrera_id')
                        .eq('id', inscripcion.materia_id)
                        .maybeSingle();

                    if (!materiaData) return;

                    const horarioTexto = materiaData.horario || 'Martes de 08:00 AM (2 horas)';
                    let tutorId = materiaData.tutor_id;

                    // Mapeo inteligente para detectar el día de la semana en base al texto de tu BD
                    let diaEncontrado = 'Martes'; 
                    for (const dia of diasSemana) {
                        if (horarioTexto.toLowerCase().includes(dia.toLowerCase())) {
                            diaEncontrado = dia;
                            break;
                        }
                    }

                    const horaLimpia = horarioTexto.replace(new RegExp(diaEncontrado, 'gi'), '').replace(/de/gi, '').trim();

                    // Mapeo dinámico para el campo Detalle (ID 6, 7, 9, 10, 11 -> Medicina)
                    let nombreCarrera = 'Universidad Don Bosco';
                    const idCarreraNum = Number(materiaData.carrera_id);
                    if ([6, 7, 8, 9, 10, 11].includes(idCarreraNum)) {
                        nombreCarrera = 'Medicina';
                    }

                    // PASO 3: Controlar si el tutor viene NULL en materias (Como pasa con la id: 6)
                    // Si viene vacío, le asignamos por defecto un UUID de tutor válido de tu tabla profiles para que no falle
                    if (!tutorId) {
                        if (inscripcion.materia_id === 6) {
                            // Le asociamos el tutor at251699@alumno.udb.edu.sv o lm252002@alumno.udb.edu.sv
                            tutorId = '4470d46b-15c9-4581-b82e-fa6f83ab47a2'; 
                        } else {
                            tutorId = '21b66a36-a111-4634-8791-8faa2970d4e3';
                        }
                    }

                    // Buscar el correo directo del Tutor en la tabla 'profiles'
                    let correoTutorBD = 'sin_tutor@udb.edu.sv';
                    if (tutorId) {
                        const { data: tutorData } = await supabase
                            .from('profiles')
                            .select('email')
                            .eq('id', tutorId)
                            .maybeSingle();
                        
                        if (tutorData && tutorData.email) {
                            correoTutorBD = tutorData.email;
                        }
                    }

                    // PASO 4: Guardar los datos dinámicos procesados en la tarjeta
                    scheduleStructure[diaEncontrado].push({
                        id: inscripcion.id.toString(),
                        materiaId: inscripcion.materia_id,
                        materia: materiaData.nombre_materia === 'Kdjfb' ? 'Cálculo 1 (Tutoría)' : materiaData.nombre_materia, 
                        facultad: nombreCarrera, 
                        hora: horaLimpia || horarioTexto,
                        tutorEmail: correoTutorBD
                    });
                }));
            }

            setWeeklySchedule(scheduleStructure);
            triggerCardsFade();
        } catch (error) {
            console.log("Error cargando el horario, pa:", error.message);
            Alert.alert("Error", "No se pudo sincronizar tu horario de tutorías.");
        } finally {
            setLoading(false);
        }
    };

    // --- ❌ DAR DE BAJA ---
    const handleCancelarInscripcion = (inscripcionId, nombreMateria) => {
        Alert.alert(
            "Cancelar Cupo",
            `¿Estás seguro de que deseas darte de baja de la clase de "${nombreMateria}"?, pa. Esto liberará un cupo.`,
            [
                { text: "Mantener Clase", style: "cancel" },
                { 
                    text: "Sí, Cancelar", 
                    style: "destructive",
                    onPress: async () => {
                        setLoading(true);
                        try {
                            const { error } = await supabase.from('inscripciones').delete().eq('id', inscripcionId);
                            if (error) throw error;
                            Alert.alert("Éxito", "Te diste de baja de la clase correctamente, pa.");
                            fetchStudentSchedule(); 
                        } catch (err) {
                            Alert.alert("Error", "No se pudo cancelar la clase: " + err.message);
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const NavItem = ({ icon, label, screen }) => (
        <TouchableOpacity 
            style={styles.navItem} 
            onPress={() => { 
                toggleMenu(); 
                if (screen && screen !== 'HorarioClases') navigation.navigate(screen); 
            }}
        >
            <Ionicons name={icon} size={22} color="#004b93" style={styles.navIcon} />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            
            {/* --- CABECERA PRINCIPAL --- */}
            <View style={styles.header}>
                <TouchableOpacity onPress={toggleMenu} style={styles.menuButton}>
                    <Ionicons name="menu-outline" size={28} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Mi Horario de Clases</Text>
                {loading && <ActivityIndicator size="small" color="#004b93" style={{ marginLeft: 'auto', marginRight: 10 }} />}
            </View>

            {/* --- SELECTOR DE DÍAS --- */}
            <View style={{ height: 60, marginVertical: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daysScroll}>
                    {diasSemana.map(day => (
                        <TouchableOpacity 
                            key={day} 
                            style={[styles.dayCard, selectedDay === day && styles.dayCardActive]}
                            onPress={() => setSelectedDay(day)}
                        >
                            <Text style={[styles.dayText, selectedDay === day && styles.dayTextActive]}>{day}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            {/* --- CONTENIDO HORARIO --- */}
            <ImageBackground source={LOGO_BACKGROUND} style={styles.contentBackground} imageStyle={styles.backgroundImageStyle} resizeMode="contain">
                <Animated.View style={{ flex: 1, opacity: fadeCardsAnim }}>
                    <FlatList
                        data={weeklySchedule[selectedDay]}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={{ padding: 15 }}
                        refreshing={loading}
                        onRefresh={fetchStudentSchedule}
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Ionicons name="calendar-outline" size={48} color="#bdc3c7" />
                                <Text style={styles.emptyText}>No tienes clases agendadas para el día {selectedDay}, pa.</Text>
                            </View>
                        }
                        renderItem={({ item }) => (
                            <View style={styles.classCard}>
                                <View style={{ flex: 1 }}>
                                    <View style={styles.classHeader}>
                                        <Ionicons name="bookmark" size={18} color="#004b93" />
                                        <Text style={styles.className}>{item.materia}</Text>
                                    </View>
                                    
                                    {/* CORREO DINÁMICO DESDE PROFILES ✉_ */}
                                    <View style={styles.classDetailRow}>
                                        <Ionicons name="mail-outline" size={14} color="#7f8c8d" />
                                        <Text style={styles.classDetailText}>
                                            <Text style={{fontWeight: '600'}}>Tutor:</Text> {item.tutorEmail} 
                                        </Text>
                                    </View>

                                    {/* DETALLE FORMATEADO A NOMBRE DE CARRERA 🏥 */}
                                    <View style={styles.classDetailRow}>
                                        <Ionicons name="school-outline" size={14} color="#7f8c8d" />
                                        <Text style={styles.classDetailText}>
                                            <Text style={{fontWeight: '600'}}>Detalle:</Text> {item.facultad}
                                        </Text>
                                    </View>

                                    <View style={styles.classDetailRow}>
                                        <Ionicons name="time-outline" size={14} color="#7f8c8d" />
                                        <Text style={styles.classDetailText}>
                                            <Text style={{fontWeight: '600'}}>Hora:</Text> {item.hora}
                                        </Text>
                                    </View>
                                </View>

                                <TouchableOpacity 
                                    style={styles.cancelButton} 
                                    onPress={() => handleCancelarInscripcion(item.id, item.materia)}
                                >
                                    <Ionicons name="close-circle-outline" size={24} color="#e74c3c" />
                                </TouchableOpacity>
                            </View>
                        )}
                    />
                </Animated.View>
            </ImageBackground>

            {/* --- SIDEBAR --- */}
            {menuOpen && (
                <Animated.View style={[styles.menuOverlay, { opacity: overlayOpacity }]} pointerEvents={menuOpen ? "auto" : "none"}>
                    <TouchableOpacity style={styles.menuCloseClickable} activeOpacity={1} onPress={toggleMenu} />
                </Animated.View>
            )}

            <Animated.View style={[styles.sidebarMenuContainer, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeaderContainer}>
                    <Ionicons name="person-circle-outline" size={50} color="#004b93" />
                    <Text style={styles.sidebarMenuTitle}>Menú Estudiante</Text>
                </View>
                <View style={styles.sidebarDivider} />
                
                <NavItem icon="home-outline" label="Panel de Inicio" screen="StudentHome" />
                    <NavItem icon="chatbubble-ellipses-outline" label="Mensajería Estudiantil" screen="ChatStudent" />
                    <NavItem icon="star-outline" label="Evaluación de Tutores" screen="CalificarTutores" />
                    <NavItem icon="calendar-outline" label="Horario de Clases" screen="HorarioClases" />
                    <NavItem icon="folder-open-outline" label="Contenido de Clases" screen="ContenidoClases" />
                    <NavItem icon="build-outline" label="Asistencia Virtual IA" screen="ApoyoIA" />
                    
                <View style={styles.sidebarDivider} />
                <TouchableOpacity style={styles.closeMenuBtnRow} onPress={toggleMenu}>
                    <Ionicons name="arrow-back-outline" size={18} color="#7f8c8d" />
                    <Text style={styles.closeMenuText}>Cerrar menú</Text>
                </TouchableOpacity>
            </Animated.View>

        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { flexDirection: 'row', alignItems: 'center', height: 64, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f2f2f2', paddingHorizontal: 8 },
    menuButton: { padding: 8, marginRight: 4 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },
    contentBackground: { flex: 1, backgroundColor: '#f4f6f9' },
    backgroundImageStyle: { opacity: 0.05, transform: [{ scale: 0.85 }] },
    daysScroll: { paddingHorizontal: 10, alignItems: 'center' },
    dayCard: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#fff', marginRight: 8, borderWidth: 1, borderColor: '#e2e7ee' },
    dayCardActive: { backgroundColor: '#004b93', borderColor: '#004b93' },
    dayText: { fontSize: 13, color: '#2c3e50', fontWeight: '500' },
    dayTextActive: { color: '#fff', fontWeight: 'bold' },
    classCard: { flexDirection: 'row', backgroundColor: '#fff', padding: 15, borderRadius: 14, marginBottom: 12, borderWidth: 1, borderColor: '#e2e7ee', elevation: 1, alignItems: 'center' },
    classHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
    className: { fontSize: 15, fontWeight: 'bold', color: '#1c1e21', marginLeft: 8 },
    classDetailRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5, paddingLeft: 26 },
    classDetailText: { fontSize: 13, color: '#546e7a', marginLeft: 6 },
    cancelButton: { padding: 10, marginLeft: 10, justifyContent: 'center', alignItems: 'center' },
    emptyContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 60, paddingHorizontal: 40 },
    emptyText: { textAlign: 'center', color: '#95a5a6', fontSize: 14, marginTop: 12 },
    menuOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)', zIndex: 999 },
    menuCloseClickable: { flex: 1 }, 
    sidebarMenuContainer: { position: 'absolute', top: 0, bottom: 0, width: SIDEBAR_WIDTH, backgroundColor: '#fff', height: '100%', paddingVertical: 20, elevation: 16, zIndex: 1000, paddingTop: 40 },
    sidebarHeaderContainer: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
    sidebarMenuTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93', marginLeft: 12 },
    navItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
    navIcon: { marginRight: 14, width: 24, textAlign: 'center' },
    navLabel: { fontSize: 14, color: '#2c3e50', fontWeight: '500' },
    sidebarDivider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 8 },
    closeMenuBtnRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: 20 },
    closeMenuText: { color: '#7f8c8d', fontSize: 13, marginLeft: 8, fontWeight: '500' }
});

export default HorarioClases;