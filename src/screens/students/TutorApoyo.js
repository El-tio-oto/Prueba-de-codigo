import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, FlatList, 
    ActivityIndicator, Alert, Linking, RefreshControl, Dimensions 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../api/supabase';

const { width } = Dimensions.get('window');

const TutorApoyo = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [allMateriales, setAllMateriales] = useState([]);
    const [materialesFiltrados, setMaterialesFiltrados] = useState([]);
    const [carreras, setCarreras] = useState([]);
    const [carreraSeleccionada, setCarreraSeleccionada] = useState(null);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            setLoading(true);
            
            // 1. Obtener usuario actual autenticado
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setLoading(false);
                return;
            }

            // 2. Obtener las materias inscritas del alumno
            const { data: inscripcionesData, error: insError } = await supabase
                .from('inscripciones')
                .select('materia_id')
                .eq('estudiante_id', user.id);

            if (insError) throw insError;

            // Convertimos los IDs limpiamente a números
            const misMateriasIds = inscripcionesData?.map(ins => parseInt(ins.materia_id)) || [];

            if (misMateriasIds.length === 0) {
                setCarreras([]);
                setAllMateriales([]);
                setMaterialesFiltrados([]);
                setLoading(false);
                return;
            }

            // 3. Traer detalles de las materias del alumno (y su carrera)
            const { data: materiasReal, error: errorMaterias } = await supabase
                .from('materias')
                .select(`
                    id,
                    nombre_materia,
                    tutor_id,
                    carrera_id,
                    carreras ( nombre_carrera )
                `)
                .in('id', misMateriasIds);

            if (errorMaterias) throw errorMaterias;

            // 4. Traer todos los materiales de apoyo disponibles
            const { data: materialesData, error: matError } = await supabase
                .from('material_apoyo')
                .select('*');

            if (matError) throw matError;

            // 5. Cruzar datos de forma tolerante e inteligente
            const listaProcesada = [];
            const mapeoCarreras = {};

            materialesData?.forEach(material => {
                // Buscamos coincidencia exacta por ID de materia o por el tutor asignado
                const materiaAsociada = materiasReal?.find(m => 
                    parseInt(m.id) === parseInt(material.materia_id) || 
                    (material.tutor_id && parseInt(m.tutor_id) === parseInt(material.tutor_id))
                );

                if (materiaAsociada) {
                    const carreraId = materiaAsociada.carrera_id || 999;
                    const carreraNombre = materiaAsociada.carreras?.nombre_carrera || 'Asignaturas Generales';

                    listaProcesada.push({
                        ...material,
                        materia_nombre: materiaAsociada.nombre_materia,
                        carrera_id: carreraId,
                        carrera_nombre: carreraNombre
                    });

                    mapeoCarreras[carreraId] = carreraNombre;
                }
            });

            setAllMateriales(listaProcesada);

            // Estructuramos las pestañas agregando siempre la opción global "Todos" al inicio
            const listaCarreras = [
                { id: 'todos', nombre_carrera: '📚 Todos los Materiales' },
                ...Object.keys(mapeoCarreras).map(id => ({
                    id: id === '999' ? 999 : parseInt(id),
                    nombre_carrera: mapeoCarreras[id]
                }))
            ];

            setCarreras(listaCarreras);

            // Forzamos a que muestre TODO por defecto para que no se oculte nada nuevo
            setCarreraSeleccionada('todos');
            setMaterialesFiltrados(listaProcesada);

        } catch (error) {
            console.error("Error cargando TutorApoyo:", error.message);
            Alert.alert("Error", "No se pudieron sincronizar los materiales de tus materias.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handleRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const cambiarFiltroCarrera = (idCarrera) => {
        setCarreraSeleccionada(idCarrera);
        if (idCarrera === 'todos') {
            setMaterialesFiltrados(allMateriales);
        } else {
            const filtrados = allMateriales.filter(m => m.carrera_id === idCarrera);
            setMaterialesFiltrados(filtrados);
        }
    };

    const handleOpenRecurso = async (url) => {
        if (!url) {
            Alert.alert("Aviso", "Este recurso no cuenta con un enlace válido, pa.");
            return;
        }
        try {
            const supported = await Linking.canOpenURL(url);
            if (supported) {
                await Linking.openURL(url);
            } else {
                Alert.alert("Error", "No se puede abrir esta dirección URL en el dispositivo.");
            }
        } catch (error) {
            Alert.alert("Error", "Hubo un problema abriendo el recurso.");
        }
    };

    const renderMaterialItem = ({ item }) => {
        const esArchivo = item.tipo === 'archivo';
        const urlDestino = esArchivo ? item.archivo_url : item.url_reunion;

        return (
            <View style={styles.materialCard}>
                <View style={styles.cardHeader}>
                    <View style={[styles.iconBadge, { backgroundColor: esArchivo ? '#e8f5e9' : '#e3f2fd' }]}>
                        <Ionicons 
                            name={esArchivo ? "document-text" : "videocam"} 
                            size={24} 
                            color={esArchivo ? "#2e7d32" : "#1565c0"} 
                        />
                    </View>
                    <View style={styles.cardTitleContainer}>
                        <Text style={styles.materialTitle} numberOfLines={2}>{item.nombre_archivo}</Text>
                        <Text style={styles.materiaBadge}>{item.materia_nombre}</Text>
                    </View>
                </View>

                {item.descripcion ? (
                    <Text style={styles.materialDesc} numberOfLines={3}>{item.descripcion}</Text>
                ) : null}

                <TouchableOpacity 
                    style={[styles.actionButton, { backgroundColor: esArchivo ? '#2e7d32' : '#1565c0' }]}
                    onPress={() => handleOpenRecurso(urlDestino)}
                >
                    <Ionicons 
                        name={esArchivo ? "cloud-download-outline" : "logo-zoom"} 
                        size={18} 
                        color="#fff" 
                        style={{ marginRight: 6 }} 
                    />
                    <Text style={styles.actionButtonText}>
                        {esArchivo ? "Ver Documento PDF" : "Unirse a la Reunión"}
                    </Text>
                </TouchableOpacity>
            </View>
        );
    };

    if (loading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color="#004b93" />
                <Text style={styles.loadingText}>Sincronizando tus materiales reales, pa...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            {/* CABECERA */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Material de Apoyo</Text>
                <View style={{ width: 40 }} />
            </View>

            {/* BARRA HORIZONTAL DE FILTROS */}
            {carreras.length > 0 && (
                <View style={styles.filterBar}>
                    <FlatList
                        horizontal
                        data={carreras}
                        keyExtractor={(item) => item.id.toString()}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ paddingHorizontal: 16, alignItems: 'center' }}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={[
                                    styles.filterTab,
                                    carreraSeleccionada === item.id && styles.filterTabActive
                                ]}
                                onPress={() => cambiarFiltroCarrera(item.id)}
                            >
                                <Text style={[
                                    styles.filterTabText,
                                    carreraSeleccionada === item.id && styles.filterTabTextActive
                                ]}>
                                    {item.nombre_carrera}
                                </Text>
                            </TouchableOpacity>
                        )}
                    />
                </View>
            )}

            {/* LISTADO DE MATERIALES */}
            <FlatList
                data={materialesFiltrados}
                keyExtractor={(item) => item.id.toString()}
                renderItem={renderMaterialItem}
                contentContainerStyle={styles.listContainer}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#004b93']} />
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Ionicons name="folder-open-outline" size={60} color="#b2bec3" />
                        <Text style={styles.emptyText}>No hay materiales publicados para esta categoría todavía, pa.</Text>
                    </View>
                }
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f4f6f9' },
    header: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 12, 
        height: 60, 
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#eef2f5'
    },
    backButton: { padding: 8 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f4f6f9' },
    loadingText: { marginTop: 12, fontSize: 14, color: '#57606f', fontWeight: '500' },
    filterBar: { height: 50, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eef2f5' },
    filterTab: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f1f2f6', marginRight: 10, height: 32, justifyContent: 'center' },
    filterTabActive: { backgroundColor: '#004b93' },
    filterTabText: { fontSize: 13, color: '#57606f', fontWeight: '600' },
    filterTabTextActive: { color: '#fff', fontWeight: 'bold' },
    listContainer: { padding: 16, paddingBottom: 30 },
    materialCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 14, elevation: 2, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    iconBadge: { width: 44, height: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
    cardTitleContainer: { flex: 1, marginLeft: 12 },
    materialTitle: { fontSize: 15, fontWeight: '700', color: '#2c3e50', lineHeight: 18 },
    materiaBadge: { fontSize: 11, color: '#7f8c8d', marginTop: 3, fontWeight: '500' },
    materialDesc: { fontSize: 13, color: '#57606f', lineHeight: 17, marginBottom: 12 },
    actionButton: { height: 38, borderRadius: 8, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
    actionButtonText: { color: '#fff', fontSize: 13, fontWeight: '700' },
    emptyContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 80, paddingHorizontal: 40 },
    emptyText: { textAlign: 'center', color: '#7f8c8d', fontSize: 14, marginTop: 12, lineHeight: 20 }
});

export default TutorApoyo;