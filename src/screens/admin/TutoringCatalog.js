import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, FlatList, ActivityIndicator, 
    Alert, TouchableOpacity, SafeAreaView, TextInput
} from 'react-native';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const AdminTutoringView = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [tutorias, setTutorias] = useState([]);
    const [search, setSearch] = useState('');
    const [filteredTutorias, setFilteredTutorias] = useState([]);

    useEffect(() => {
        fetchTutoriasParaAdmin();
    }, []);

    // Filtro dinámico en tiempo real
    useEffect(() => {
        const resultado = tutorias.filter(t => 
            t.materia.toLowerCase().includes(search.toLowerCase()) ||
            t.tutor.toLowerCase().includes(search.toLowerCase()) ||
            t.carrera.toLowerCase().includes(search.toLowerCase())
        );
        setFilteredTutorias(resultado);
    }, [search, tutorias]);

    const fetchTutoriasParaAdmin = async () => {
        try {
            setLoading(true);

            // PASO 1: Traemos las materias sin meter la relación directa de profiles 
            // para evitar el error de relaciones múltiples ("more than one relationship found")
            const { data: materiasData, error: errorMaterias } = await supabase
                .from('materias')
                .select(`
                    id,
                    nombre_materia,
                    tema,
                    horario,
                    cupos_maximos,
                    tutor_id,
                    carreras ( nombre_carrera ),
                    inscripciones ( id )
                `)
                .order('id', { ascending: false });

            if (errorMaterias) throw errorMaterias;

            // PASO 2: Sacamos la lista de todos los perfiles de la tabla 'profiles'
            const { data: profilesData, error: errorProfiles } = await supabase
                .from('profiles')
                .select('id, nombre, apellido');

            if (errorProfiles) throw errorProfiles;

            // Creamos un diccionario (Map) rápido para asociar id -> nombre completo
            const profilesMap = {};
            if (profilesData) {
                profilesData.forEach(p => {
                    profilesMap[p.id] = `${p.nombre || ''} ${p.apellido || ''}`.trim();
                });
            }

            // PASO 3: Combinamos la info de forma segura y espontánea en memoria
            const listaFormateada = materiasData.map(item => ({
                id: item.id,
                materia: item.nombre_materia,
                tema: item.tema || 'Sin enfoque específico',
                horario: item.horario, 
                cuposMaximos: item.cupos_maximos || 15,
                cuposOcupados: item.inscripciones ? item.inscripciones.length : 0,
                carrera: item.carreras ? item.carreras.nombre_carrera : 'General / UDB',
                // Buscamos el tutor en el mapa usando el tutor_id de la materia
                tutor: item.tutor_id && profilesMap[item.tutor_id] 
                    ? profilesMap[item.tutor_id] 
                    : 'Tutor no asignado o NULL'
            }));

            setTutorias(listaFormateada);
            setFilteredTutorias(listaFormateada);
        } catch (err) {
            Alert.alert("Error de Sincronización", "No se pudieron jalar las tutorías globales, pa. " + err.message);
        } finally {
            setLoading(false);
        }
    };

    const renderTutoriaCard = ({ item }) => {
        const cuposDisponibles = item.cuposMaximos - item.cuposOcupados;
        const estaLleno = cuposDisponibles <= 0;

        // Separamos el día y la hora para que se vea bien estético
        const partesHorario = item.horario.split(' de ');
        const diaText = partesHorario[0] || 'Día';
        const horaText = partesHorario[1] || item.horario;

        return (
            <View style={styles.premiumCard}>
                {/* Encabezado de Tarjeta */}
                <View style={styles.cardHeader}>
                    <View style={styles.carreraBadge}>
                        <Ionicons name="school-outline" size={13} color="#004b93" style={{ marginRight: 4 }} />
                        <Text style={styles.carreraText} numberOfLines={1}>{item.carrera}</Text>
                    </View>
                    <View style={[styles.cuposBadge, estaLleno ? styles.cuposBadgeFull : styles.cuposBadgeOk]}>
                        <Text style={[styles.cuposBadgeText, estaLleno ? styles.textFull : styles.textOk]}>
                            {item.cuposOcupados} / {item.cuposMaximos} Inscritos
                        </Text>
                    </View>
                </View>

                {/* Info Principal */}
                <Text style={styles.materiaTitle}>{item.materia}</Text>
                
                <View style={styles.detailsBox}>
                    <Text style={styles.temaLabel}>Tema Central / Enfoque:</Text>
                    <Text style={styles.temaContent}>{item.tema}</Text>
                </View>

                <View style={styles.metaDivider} />
                
                {/* Footer de la Tarjeta */}
                <View style={styles.footerRow}>
                    <View style={styles.metaItem}>
                        <Ionicons name="person-circle" size={20} color="#57606f" />
                        <Text style={styles.metaText} numberOfLines={1}>{item.tutor}</Text>
                    </View>
                    <View style={styles.metaItem}>
                        <Ionicons name="calendar-sharp" size={16} color="#004b93" />
                        <Text style={styles.metaText}>{diaText}</Text> 
                    </View>
                </View>

                <View style={styles.timeRow}>
                    <Ionicons name="time-outline" size={15} color="#1e293b" />
                    <Text style={styles.timeText}>{horaText}</Text>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header con padding superior extra para que no quede tan pegado arriba */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={26} color="#004b93" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>Panel de Control Admin</Text>
                    <Text style={styles.headerSubtitle}>Seguimiento y Control de Cupos UDB</Text>
                </View>
            </View>

            {/* Buscador */}
            <View style={styles.searchSection}>
                <View style={styles.searchContainer}>
                    <Ionicons style={styles.searchIcon} name="search-outline" size={18} color="#a0a0a0"/>
                    <TextInput
                        style={styles.input}
                        placeholder="Buscar por materia, tutor o carrera..."
                        value={search}
                        onChangeText={setSearch}
                        placeholderTextColor="#a0a0a0"
                    />
                    {search.length > 0 && (
                        <TouchableOpacity onPress={() => setSearch('')}>
                            <Ionicons name="close-circle" size={18} color="#a0a0a0" style={{ marginRight: 8 }} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Listado */}
            {loading ? (
                <View style={styles.loaderContainer}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loaderText}>Sincronizando registros, pa...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredTutorias}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderTutoriaCard}
                    contentContainerStyle={styles.listContainer}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="folder-open-outline" size={50} color="#cbd5e1" />
                            <Text style={styles.emptyText}>No hay tutorías registradas en este momento, pa.</Text>
                        </View>
                    }
                    refreshing={loading}
                    onRefresh={fetchTutoriasParaAdmin}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    
    // Header más abajo y con mejor espaciado para que respire bien
    header: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        paddingTop: 24, // Agrega espacio extra por el notch/barra de estado
        paddingBottom: 16,
        paddingHorizontal: 16,
        backgroundColor: '#fff', 
        borderBottomWidth: 1, 
        borderBottomColor: '#f1f5f9'
    },
    backButton: { padding: 4, marginRight: 8, marginTop: 4 },
    headerTitleContainer: { justifyContent: 'center' },
    headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
    headerSubtitle: { fontSize: 12, color: '#64748b', marginTop: 1 },
    
    searchSection: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, backgroundColor: '#fff' },
    searchContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 10, height: 42 },
    searchIcon: { padding: 10 },
    input: { flex: 1, paddingTop: 10, paddingRight: 10, paddingBottom: 10, paddingLeft: 0, backgroundColor: '#f1f5f9', color: '#334155', fontSize: 14 },
    
    loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    loaderText: { marginTop: 12, color: '#64748b', fontSize: 13, fontWeight: '500' },
    listContainer: { padding: 16, paddingBottom: 30 },
    
    premiumCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0', shadowColor: '#0f172a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.03, shadowRadius: 8, elevation: 3 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    carreraBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, maxWidth: '60%' },
    carreraText: { color: '#1e40af', fontSize: 12, fontWeight: '600' },
    cuposBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    cuposBadgeOk: { backgroundColor: '#dcfce7' },
    cuposBadgeFull: { backgroundColor: '#fee2e2' },
    cuposBadgeText: { fontSize: 12, fontWeight: '700' },
    textOk: { color: '#15803d' },
    textFull: { color: '#b91c1c' },
    
    materiaTitle: { fontSize: 17, fontWeight: 'bold', color: '#0f172a', marginBottom: 8, lineHeight: 22 },
    detailsBox: { backgroundColor: '#f8fafc', borderRadius: 10, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: '#f1f5f9' },
    temaLabel: { fontSize: 11, fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 },
    temaContent: { fontSize: 13, color: '#475569', lineHeight: 18 },
    
    metaDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 6 },
    footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
    metaText: { fontSize: 13, color: '#334155', fontWeight: '500' },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f1f5f9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, marginTop: 10 },
    timeText: { fontSize: 12, color: '#1e293b', fontWeight: '600' },
    
    emptyContainer: { alignItems: 'center', marginTop: 60, gap: 8 },
    emptyText: { color: '#94a3b8', fontSize: 14, textAlign: 'center', paddingHorizontal: 20 }
});

export default AdminTutoringView;