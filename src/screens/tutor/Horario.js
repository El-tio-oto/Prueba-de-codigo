import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, ScrollView, 
    FlatList, ImageBackground, Dimensions, ActivityIndicator, Modal, Alert 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase'; 

const LOGO_BACKGROUND = require('../../../assets/Logo-8.5.jpg');
const { width } = Dimensions.get('window');

const HorarioScreen = ({ navigation }) => {
    const [selectedDay, setSelectedDay] = useState('Lunes');
    const [loading, setLoading] = useState(false);
    const [menuVisible, setMenuVisible] = useState(false);

    // --- HORARIO SEMANAL REAL DESDE LA TABLA MATERIAS ---
    const [weeklySchedule, setWeeklySchedule] = useState({
        'Lunes': [], 'Martes': [], 'Miércoles': [], 'Jueves': [], 'Viernes': [], 'Sábado': [], 'Domingo': []
    });

    const diasSemana = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

    useEffect(() => {
        fetchTutorSchedule();

        // Refresca automáticamente al volver a enfocar la pantalla
        const unsubscribe = navigation.addListener('focus', () => {
            fetchTutorSchedule();
        });
        return unsubscribe;
    }, [navigation]);

    // --- 📥 CARGAR HORARIO DE LA TABLA MATERIAS ---
    const fetchTutorSchedule = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // CONSULTA DIRECTA A LA TABLA 'MATERIAS'
            const { data, error } = await supabase
                .from('materias')
                .select('*')
                .eq('tutor_id', user.id);

            if (error) throw error;

            // Estructura limpia para organizar por días
            const scheduleStructure = {
                'Lunes': [], 'Martes': [], 'Miércoles': [], 'Jueves': [], 'Viernes': [], 'Sábado': [], 'Domingo': []
            };

            if (data && data.length > 0) {
                data.forEach(item => {
                    const horarioTexto = item.horario || '';
                    
                    let diaEncontrado = 'Lunes'; 
                    for (const dia of diasSemana) {
                        if (horarioTexto.includes(dia)) {
                            diaEncontrado = dia;
                            break;
                        }
                    }

                    // Limpiamos el día del string para que la tarjeta se vea más limpia
                    const horaLimpia = horarioTexto.replace(diaEncontrado, '').trim();

                    scheduleStructure[diaEncontrado].push({
                        id: item.id.toString(),
                        materia: item.nombre_materia || 'Cálculo 1', 
                        facultad: item.facultad || 'Ingeniería y Arquitectura',
                        tema: item.tema || 'Refuerzo',
                        hora: horaLimpia || horarioTexto || 'Horario no definido',
                        cupos: item.cupos_maximos || 15
                    });
                });
            }

            setWeeklySchedule(scheduleStructure);
        } catch (error) {
            console.log("Error cargando tutorías desde materias, pa:", error.message);
        } finally {
            setLoading(false);
        }
    };

    // --- 🗑️ FUNCIÓN PARA ELIMINAR LA TUTORÍA LITERAL DE LA BD ---
    const handleEliminarTutoria = (id, nombreMateria) => {
        Alert.alert(
            "Eliminar Tutoría",
            `¿Estás seguro de que querés borrar la tutoría de "${nombreMateria}"?, pa. Esta acción no se puede deshacer y liberará el espacio.`,
            [
                { text: "Cancelar", style: "cancel" },
                { 
                    text: "Sí, Eliminar", 
                    style: "destructive",
                    onPress: async () => {
                        setLoading(true);
                        try {
                            const { error } = await supabase
                                .from('materias')
                                .delete()
                                .eq('id', id);

                            if (error) throw error;

                            Alert.alert("Éxito", "Tutoría eliminada correctamente, el horario ya está disponible de nuevo, pa.");
                            // Recargamos el horario actual para limpiar la interfaz
                            fetchTutorSchedule();
                        } catch (err) {
                            Alert.alert("Error", "No se pudo borrar la tutoría: " + err.message);
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { setMenuVisible(false); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" style={styles.navIcon} />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            
            {/* --- CABECERA PRINCIPAL --- */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.menuButton}>
                    <Ionicons name="menu-outline" size={28} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Mi Horario de Tutorías</Text>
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
                <FlatList
                    data={weeklySchedule[selectedDay]}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={{ padding: 15 }}
                    refreshing={loading}
                    onRefresh={fetchTutorSchedule}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="calendar-outline" size={48} color="#bdc3c7" />
                            <Text style={styles.emptyText}>No tienes tutorías programadas para el {selectedDay}, pa.</Text>
                        </View>
                    }
                    renderItem={({ item }) => (
                        <View style={styles.classCard}>
                            <View style={{ flex: 1 }}>
                                {/* Título de la Materia */}
                                <View style={styles.classHeader}>
                                    <Ionicons name="book" size={18} color="#004b93" />
                                    <Text style={styles.className}>{item.materia}</Text>
                                </View>
                                
                                {/* Info de la Facultad */}
                                <View style={styles.classDetailRow}>
                                    <Ionicons name="school-outline" size={14} color="#7f8c8d" />
                                    <Text style={styles.classDetailText}><Text style={{fontWeight: '600'}}>Facultad:</Text> {item.facultad}</Text>
                                </View>

                                {/* Detalles del Tema */}
                                <View style={styles.classDetailRow}>
                                    <Ionicons name="document-text-outline" size={14} color="#7f8c8d" />
                                    <Text style={styles.classDetailText}><Text style={{fontWeight: '600'}}>Tema Enfoque:</Text> {item.tema}</Text>
                                </View>

                                {/* Horario Exacto */}
                                <View style={styles.classDetailRow}>
                                    <Ionicons name="time-outline" size={14} color="#7f8c8d" />
                                    <Text style={styles.classDetailText}><Text style={{fontWeight: '600'}}>Horario:</Text> {item.hora}</Text>
                                </View>

                                {/* Cupos Máximos */}
                                <View style={styles.classDetailRow}>
                                    <Ionicons name="people-outline" size={14} color="#7f8c8d" />
                                    <Text style={styles.classDetailText}><Text style={{fontWeight: '600'}}>Cupos Máx:</Text> {item.cupos} slots</Text>
                                </View>
                            </View>

                            {/* --- BOTÓN ELIMINAR (LADO DERECHO) --- */}
                            <TouchableOpacity 
                                style={styles.deleteButton} 
                                onPress={() => handleEliminarTutoria(item.id, item.materia)}
                            >
                                <Ionicons name="trash-outline" size={22} color="#e74c3c" />
                            </TouchableOpacity>
                        </View>
                    )}
                />
            </ImageBackground>

            {/* --- MENÚ LATERAL DESPLEGABLE --- */}
            <Modal visible={menuVisible} animationType="fade" transparent={true} onRequestClose={() => setMenuVisible(false)}>
                <View style={styles.menuOverlay}>
                    <View style={styles.sidebarMenuContainer}>
                        <View style={styles.sidebarHeader}>
                            <Ionicons name="person-circle-outline" size={50} color="#004b93" />
                            <Text style={styles.sidebarMenuTitle}>Menú Tutor</Text>
                        </View>
                        <View style={styles.divider} />
                        <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('TutorHome')} /> 
                        <NavItem icon="calendar-outline" label="Mi Horario" onPress={() => setMenuVisible(false)} />
                        <NavItem icon="chatbubble-ellipses-outline" label="Mensajes" onPress={() => navigation.navigate('TutorChat')} />
                        <NavItem icon="add-circle-outline" label="Iniciar Tutoría" onPress={() => navigation.navigate('CreateTutoring')} />
                        <NavItem icon="cloud-upload-outline" label="Subir Contenido" onPress={() => navigation.navigate('UploadContent')} />
                        <NavItem icon="document-text-outline" label="Reportes Mensuales" onPress={() => navigation.navigate('MonthlyReports')} />   
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.closeMenuBtnRow} onPress={() => setMenuVisible(false)}>
                            <Ionicons name="arrow-back-outline" size={18} color="#7f8c8d" /><Text style={styles.closeMenuText}>Cerrar menú</Text>
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={styles.menuCloseClickable} onPress={() => setMenuVisible(false)} />
                </View>
            </Modal>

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
    
    deleteButton: { padding: 10, marginLeft: 10, justifyContent: 'center', alignItems: 'center' },

    emptyContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 60, paddingHorizontal: 40 },
    emptyText: { textAlign: 'center', color: '#95a5a6', fontSize: 14, marginTop: 12 },

    menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', flexDirection: 'row' },
    menuCloseClickable: { flex: 1 }, 
    sidebarMenuContainer: { width: width * 0.75, backgroundColor: '#fff', height: '100%', paddingVertical: 20, elevation: 16 },
    sidebarHeader: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
    sidebarMenuTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93', marginLeft: 12 },
    navItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
    navIcon: { marginRight: 14, width: 24, textAlign: 'center' },
    navLabel: { fontSize: 14, color: '#2c3e50', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 8 },
    closeMenuBtnRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: 20 },
    closeMenuText: { color: '#7f8c8d', fontSize: 13, marginLeft: 8, fontWeight: '500' }
});

export default HorarioScreen;