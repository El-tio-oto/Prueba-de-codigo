import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, FlatList, ActivityIndicator, 
    Alert, TouchableOpacity, SafeAreaView, TextInput
} from 'react-native';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

// Lista base de términos o expresiones no permitidas
const BLACKLIST_WORDS = ['mierda', 'pendejo', 'cerote', 'culero', 'puto', 'perra', 'basura'];

const ModerationPanel = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [reportes, setReportes] = useState([]);
    const [search, setSearch] = useState('');
    const [filteredReportes, setFilteredReportes] = useState([]);

    useEffect(() => {
        fetchMensajesYModerar();
    }, []);

    // Filtro reactivo por usuario o mensaje
    useEffect(() => {
        const resultado = reportes.filter(r => 
            r.mensaje.toLowerCase().includes(search.toLowerCase()) ||
            r.remitenteNombre.toLowerCase().includes(search.toLowerCase())
        );
        setFilteredReportes(resultado);
    }, [search, reportes]);

    const fetchMensajesYModerar = async () => {
        try {
            setLoading(true);

            // 1. Jalamos los mensajes de la tabla (usando los campos exactos de tu captura)
            const { data: messagesData, error: errorMessages } = await supabase
                .from('messages')
                .select('id, created_at, room_id, sender_id, message, audio_url')
                .order('created_at', { ascending: false });

            if (errorMessages) throw errorMessages;

            // 2. Jalamos los perfiles para asociar el nombre del remitente
            const { data: profilesData, error: errorProfiles } = await supabase
                .from('profiles')
                .select('id, nombre, apellido, rol'); // Asumiendo que guardas el rol ahí

            if (errorProfiles) throw errorProfiles;

            const profilesMap = {};
            if (profilesData) {
                profilesData.forEach(p => {
                    profilesMap[p.id] = {
                        nombreCompleto: `${p.nombre || ''} ${p.apellido || ''}`.trim(),
                        rol: p.rol || 'Estudiante'
                    };
                });
            }

            // 3. Filtramos en memoria los mensajes que contienen palabras de la BLACKLIST
            const incidentesDetectados = [];

            messagesData.forEach(msg => {
                const contenido = msg.message ? msg.message.toLowerCase() : '';
                
                // Verificamos si incluye alguna palabra prohibida
                const palabraInfraccion = BLACKLIST_WORDS.find(palabra => contenido.includes(palabra));

                if (palabraInfraccion) {
                    const infoUser = profilesMap[msg.sender_id] || { nombreCompleto: 'Usuario Desconocido', rol: 'Estudiante' };
                    
                    incidentesDetectados.push({
                        id: msg.id,
                        messageId: msg.id,
                        userId: msg.sender_id,
                        remitenteNombre: infoUser.nombreCompleto,
                        rol: infoUser.rol,
                        mensaje: msg.message,
                        palabraDetectada: palabraInfraccion,
                        fecha: new Date(msg.created_at).toLocaleDateString('es-SV', {
                            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
                        }),
                        roomId: msg.room_id
                    });
                }
            });

            setReportes(incidentesDetectados);
            setFilteredReportes(incidentesDetectados);
        } catch (err) {
            Alert.alert("Error de Moderación", "No se pudieron procesar los mensajes del chat, pa. " + err.message);
        } finally {
            setLoading(false);
        }
    };

    // Función para ejecutar la sanción de 1 semana (7 días)
    const aplicarSancion = async (usuarioId, nombre, rol) => {
        Alert.alert(
            "Confirmar Castigo",
            `¿Estás seguro de suspender a ${nombre} (${rol}) por 1 semana de la plataforma?`,
            [
                { text: "Cancelar", style: "cancel" },
                { 
                    text: "Suspender", 
                    style: "destructive",
                    onPress: async () => {
                        try {
                            const fechaDesbaneo = new Date();
                            fechaDesbaneo.setDate(fechaDesbaneo.getDate() + 7); // Sumamos exactamente 7 días

                            // Modificamos el estado del usuario en la tabla profiles
                            // Asegúrate de tener o crear columnas como 'banned_until' en tu tabla profiles
                            const { error } = await supabase
                                .from('profiles')
                                .update({ 
                                    banned_until: fechaDesbaneo.toISOString(),
                                    estado_cuenta: 'Suspendido'
                                })
                                .eq('id', usuarioId);

                            if (error) throw error;

                            Alert.alert("Usuario Sancionado", `${nombre} ha sido suspendido por una semana de manera exitosa, pa.`);
                            fetchMensajesYModerar(); // Recargamos la lista
                        } catch (err) {
                            Alert.alert("Error", "No se pudo aplicar el baneo en la base de datos: " + err.message);
                        }
                    }
                }
            ]
        );
    };

    const renderReporteCard = ({ item }) => {
        const esTutor = item.rol.toLowerCase() === 'tutor';

        return (
            <View style={styles.incidentCard}>
                {/* Encabezado del Reporte */}
                <View style={styles.cardHeader}>
                    <View style={[styles.rolBadge, esTutor ? styles.rolTutor : styles.rolEstudiante]}>
                        <Ionicons name={esTutor ? "ribbon-outline" : "book-outline"} size={12} color={esTutor ? "#7c2d12" : "#1e3a8a"} />
                        <Text style={[styles.rolText, esTutor ? styles.textTutor : styles.textEstudiante]}>
                            {item.rol.toUpperCase()}
                        </Text>
                    </View>
                    <View style={styles.alertBadge}>
                        <Ionicons name="warning" size={12} color="#b91c1c" />
                        <Text style={styles.alertText}>Infracción: "{item.palabraDetectada}"</Text>
                    </View>
                </View>

                {/* Datos del Infractor */}
                <Text style={styles.userName}>{item.remitenteNombre}</Text>
                <Text style={styles.metaLabel}>Mensaje detectado en Sala:</Text>
                
                {/* Contenido del Mensaje Ofensivo */}
                <View style={styles.messageBox}>
                    <Text style={styles.messageText}>"{item.mensaje}"</Text>
                </View>

                <View style={styles.metaDivider} />

                {/* Footer y Botón de Acción Directa */}
                <View style={styles.footerRow}>
                    <View style={styles.timeContainer}>
                        <Ionicons name="time-outline" size={14} color="#64748b" />
                        <Text style={styles.timeText}>{item.fecha}</Text>
                    </View>
                    
                    <TouchableOpacity 
                        style={styles.banButton}
                        onPress={() => aplicarSancion(item.userId, item.remitenteNombre, item.rol)}
                    >
                        <Ionicons name="hammer-outline" size={14} color="#fff" style={{ marginRight: 4 }} />
                        <Text style={styles.banButtonText}>Castigar 1 Semanal</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header Pro con espaciado correcto */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={26} color="#004b93" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>Centro de Moderación</Text>
                    <Text style={styles.headerSubtitle}>Filtro de Expresiones Automático</Text>
                </View>
            </View>

            {/* Panel de Estadísticas Rápidas */}
            <View style={styles.statsContainer}>
                <View style={styles.statBox}>
                    <Text style={styles.statNumber}>{reportes.length}</Text>
                    <Text style={styles.statLabel}>Alertas Totales</Text>
                </View>
                <View style={[styles.statBox, { borderLeftWidth: 1, borderLeftColor: '#e2e8f0' }]}>
                    <Text style={[styles.statNumber, { color: '#b91c1c' }]}>
                        {reportes.filter(r => r.rol.toLowerCase() === 'tutor').length}
                    </Text>
                    <Text style={styles.statLabel}>Tutores Implicados</Text>
                </View>
            </View>

            {/* Buscador */}
            <View style={styles.searchSection}>
                <View style={styles.searchContainer}>
                    <Ionicons style={styles.searchIcon} name="shield-checkmark-outline" size={18} color="#a0a0a0"/>
                    <TextInput
                        style={styles.input}
                        placeholder="Buscar por infractor o contenido..."
                        value={search}
                        onChangeText={setSearch}
                        placeholderTextColor="#a0a0a0"
                    />
                </View>
            </View>

            {/* Lista Principal */}
            {loading ? (
                <View style={styles.loaderContainer}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loaderText}>Analizando la base de datos de chats, pa...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredReportes}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderReporteCard}
                    contentContainerStyle={styles.listContainer}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="checkmark-circle-outline" size={55} color="#22c55e" />
                            <Text style={styles.emptyText}>¡Todo limpio, pa! No hay infracciones detectadas en los mensajes.</Text>
                        </View>
                    }
                    refreshing={loading}
                    onRefresh={fetchMensajesYModerar}
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8fafc' },
    
    header: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        paddingTop: 24, // Espacio superior prudente para evitar el notch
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

    statsContainer: { flexDirection: 'row', backgroundColor: '#fff', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
    statBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    statNumber: { fontSize: 18, fontWeight: 'bold', color: '#0f172a' },
    statLabel: { fontSize: 11, color: '#64748b', marginTop: 2 },
    
    searchSection: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, backgroundColor: '#fff' },
    searchContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 10, height: 42 },
    searchIcon: { padding: 10 },
    input: { flex: 1, paddingTop: 10, paddingRight: 10, paddingBottom: 10, paddingLeft: 0, backgroundColor: '#f1f5f9', color: '#334155', fontSize: 14 },
    
    loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    loaderText: { marginTop: 12, color: '#64748b', fontSize: 13, fontWeight: '500' },
    listContainer: { padding: 16, paddingBottom: 30 },
    
    // Tarjetas de Incidente
    incidentCard: { backgroundColor: '#ffffff', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#fee2e2', shadowColor: '#0f172a', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.02, shadowRadius: 6, elevation: 2 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    
    rolBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
    rolTutor: { backgroundColor: '#ffedd5' },
    rolEstudiante: { backgroundColor: '#dbeafe' },
    rolText: { fontSize: 10, fontWeight: '700' },
    textTutor: { color: '#9a3412' },
    textEstudiante: { color: '#1e40af' },

    alertBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fef2f2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, gap: 4 },
    alertText: { color: '#991b1b', fontSize: 11, fontWeight: '600' },
    
    userName: { fontSize: 16, fontWeight: 'bold', color: '#0f172a', marginBottom: 4 },
    metaLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', marginBottom: 6 },
    
    messageBox: { backgroundColor: '#fdf2f2', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#fca5a5' },
    messageText: { fontSize: 13, color: '#7f1d1d', fontStyle: 'italic', lineHeight: 18 },
    
    metaDivider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 4 },
    footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    timeContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    timeText: { fontSize: 11, color: '#64748b', fontWeight: '500' },
    
    banButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#b91c1c', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
    banButtonText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
    
    emptyContainer: { alignItems: 'center', marginTop: 80, gap: 12 },
    emptyText: { color: '#64748b', fontSize: 14, textAlign: 'center', paddingHorizontal: 40, fontWeight: '500', lineHeight: 20 }
});

export default ModerationPanel;