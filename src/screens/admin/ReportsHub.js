import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, FlatList, TextInput, 
    TouchableOpacity, ActivityIndicator, Alert, Modal, Platform 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

const ReportsHub = ({ navigation }) => {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [myId, setMyId] = useState(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [modalVisible, setModalVisible] = useState(false); 

    // 🔍 Buscador y Filtros de Revisión de la Base de Datos
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('TODOS'); // 'TODOS', 'PENDIENTES', 'REVISADOS'

    // Estados para el Modal (Tutor)
    const [mesPeriodo, setMesPeriodo] = useState(''); 
    const [descripcion, setDescripcion] = useState('');
    const [fileUri, setFileUri] = useState(null);
    const [fileName, setFileName] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        const checkRoleAndFetch = async () => {
            try {
                setLoading(true);
                const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
                const user = sessionData?.session?.user;

                if (sessionError || !user) {
                    return;
                }
                
                setMyId(user.id);
                
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('rol')
                    .eq('id', user.id)
                    .maybeSingle();
                
                const adminCheck = profile?.rol === 'admin';
                setIsAdmin(adminCheck);
                
                await fetchReports(user.id, adminCheck);
            } catch (err) {
                console.log("Error controlado al iniciar Hub:", err);
            } finally {
                setLoading(false);
            }
        };
        checkRoleAndFetch();
    }, []);

    const fetchReports = async (userId, adminStatus) => {
        try {
            setLoading(true);
            
            let query = supabase.from('monthly_reports').select('*');

            if (!adminStatus) {
                query = query.eq('tutor_id', userId);
            }

            query = query.order('created_at', { ascending: false });
            const { data: reportsData, error: reportsError } = await query;
            
            if (reportsError) throw reportsError;

            if (!reportsData || reportsData.length === 0) {
                setReports([]);
                return;
            }

            // Traemos nombre y apellido desde profiles
            const { data: profilesData, error: profilesError } = await supabase
                .from('profiles')
                .select('id, nombre, apellido');

            if (profilesError) throw profilesError;

            const formattedReports = reportsData.map(report => {
                const matchedProfile = profilesData?.find(p => p.id === report.tutor_id);
                
                const nombreCompleto = matchedProfile 
                    ? `${matchedProfile.nombre || ''} ${matchedProfile.apellido || ''}`.trim() 
                    : 'Tutor Registrado';

                return {
                    ...report,
                    tutor_info: {
                        nombre: nombreCompleto || 'Tutor Registrado',
                        email: 'Sin correo registrado'
                    }
                };
            });

            setReports(formattedReports);

        } catch (error) {
            console.log("Error al recuperar reportes en Hub:", error.message);
            setReports([]);
        } finally {
            setLoading(false);
        }
    };

    const handlePickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: '*/*', 
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                setFileUri(result.assets[0].uri);
                setFileName(result.assets[0].name);
            }
        } catch (err) {
            Alert.alert("Aviso", "No se seleccionó ningún archivo.");
        }
    };

    const handleSaveReport = async () => {
        if (!mesPeriodo.trim() || !descripcion.trim()) {
            Alert.alert("Campos vacíos", "Por favor ingresa el mes/periodo y el resumen ejecutivo, pa.");
            return;
        }

        let currentUserId = myId;
        if (!currentUserId) {
            const { data: freshSession } = await supabase.auth.getSession();
            currentUserId = freshSession?.session?.user?.id;
            if (!currentUserId) {
                Alert.alert("Error de sesión", "No se detectó tu sesión activa, pa. Volve a loguearte.");
                return;
            }
            setMyId(currentUserId);
        }

        setSubmitting(true);
        let uploadedUrl = null;

        try {
            if (fileUri) {
                const uniqueFileName = `${Date.now()}-${fileName}`;
                const response = await fetch(fileUri);
                const blob = await response.blob();
                
                const { error: storageError } = await supabase.storage
                    .from('reportes-archivos')
                    .upload(uniqueFileName, blob, {
                        contentType: 'application/octet-stream',
                        cacheControl: '3600'
                    });

                if (storageError) throw storageError;

                const { data: urlData } = supabase.storage
                    .from('reportes-archivos')
                    .getPublicUrl(uniqueFileName);
                
                uploadedUrl = urlData?.publicUrl;
            }

            const { error: insertError } = await supabase
                .from('monthly_reports')
                .insert({
                    tutor_id: currentUserId,
                    mes_periodo: mesPeriodo.trim(),          
                    resumen_ejecutivo: descripcion.trim(),   
                    documento_url: uploadedUrl
                });

            if (insertError) throw insertError;

            Alert.alert("¡Enviado!", "Tu reporte mensual fue enviado con éxito, pa.");
            
            setMesPeriodo('');
            setDescripcion('');
            setFileUri(null);
            setFileName('');
            setModalVisible(false);
            
            await fetchReports(currentUserId, isAdmin);

        } catch (err) {
            Alert.alert("Error", "No se pudo guardar el reporte mensual.");
            console.log(err);
        } finally {
            setSubmitting(false);
        }
    };

    // 💾 ACTUALIZACIÓN REAL EN LA BASE DE DATOS DE SUPABASE
    const toggleReviewStatus = async (id, currentStatus) => {
        const nuevoEstado = currentStatus === 'Revisado' ? 'Pendiente' : 'Revisado';
        
        try {
            const { error } = await supabase
                .from('monthly_reports')
                .update({ estado: nuevoEstado })
                .eq('id', id);

            if (error) throw error;

            let currentUserId = myId;
            if (!currentUserId) {
                const { data: freshSession } = await supabase.auth.getSession();
                currentUserId = freshSession?.session?.user?.id;
            }
            // Volvemos a traer los reportes para actualizar la UI con los datos reales
            await fetchReports(currentUserId, isAdmin);

        } catch (err) {
            Alert.alert("Error", "No se pudo actualizar el estado en la base de datos, pa.");
            console.log("Error en toggleReviewStatus:", err);
        }
    };

    const getGroupLabel = (dateString) => {
        if (!dateString) return 'Fecha no especificada';
        const reportDate = new Date(dateString);
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);

        if (reportDate.toDateString() === today.toDateString()) {
            return 'HOY';
        } else if (reportDate.toDateString() === yesterday.toDateString()) {
            return 'AYER';
        } else {
            return 'MÁS ANTIGUOS';
        }
    };

    const formatDateTime = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        return `${date.toLocaleDateString()} • ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}`;
    };

    // 🔍 FILTRADO MEDIANTE LA COLUMNA DE LA BASE DE DATOS
    const getFilteredAndGroupedReports = () => {
        const filtered = reports.filter(item => {
            const matchesSearch = 
                item.mes_periodo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.tutor_info?.nombre?.toLowerCase().includes(searchQuery.toLowerCase());

            const itemEstadoUpper = (item.estado || 'Pendiente').toUpperCase(); 
            
            const matchesStatus = 
                statusFilter === 'TODOS' ||
                (statusFilter === 'PENDIENTES' && itemEstadoUpper === 'PENDIENTE') ||
                (statusFilter === 'REVISADOS' && itemEstadoUpper === 'REVISADO');

            return matchesSearch && matchesStatus;
        });

        const groupedList = [];
        let lastGroup = '';

        filtered.forEach(report => {
            const currentGroup = getGroupLabel(report.created_at);
            if (currentGroup !== lastGroup) {
                groupedList.push({ isHeader: true, title: currentGroup, id: `header-${currentGroup}` });
                lastGroup = currentGroup;
            }
            groupedList.push(report);
        });

        return groupedList;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* CABECERA */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#004b93" />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>Evidencias de Tutoría Mensual</Text>
                    <Text style={styles.headerSubtitle}>
                        {isAdmin ? "Revisión de actividades mensuales (Vista Global)" : "Mis reportes mensuales enviados"}
                    </Text>
                </View>
            </View>

            {/* 🔍 BARRA DE BÚSQUEDA */}
            <View style={styles.searchContainer}>
                <Ionicons name="search-outline" size={18} color="#7f8c8d" style={styles.searchIcon} />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Buscar por periodo o tutor (Ej: Mayo 2026)..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={18} color="#7f8c8d" />
                    </TouchableOpacity>
                )}
            </View>

            {/* 🎛️ FILTROS DE REVISIÓN */}
            <View style={styles.filterTabs}>
                {['TODOS', 'PENDIENTES', 'REVISADOS'].map((tab) => (
                    <TouchableOpacity 
                        key={tab} 
                        style={[styles.tabButton, statusFilter === tab && styles.tabButtonActive]}
                        onPress={() => setStatusFilter(tab)}
                    >
                        <Text style={[styles.tabText, statusFilter === tab && styles.tabTextActive]}>
                            {tab}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* LISTADO */}
            {loading ? (
                <View style={styles.center}><ActivityIndicator size="large" color="#004b93" /></View>
            ) : (
                <FlatList
                    data={getFilteredAndGroupedReports()}
                    keyExtractor={(item) => String(item.id)}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <Text style={styles.emptyText}>No se encontraron reportes con los filtros seleccionados, pa.</Text>
                    }
                    renderItem={({ item }) => {
                        if (item.isHeader) {
                            return (
                                <View style={styles.dateHeaderContainer}>
                                    <Text style={styles.dateHeaderLabel}>{item.title}</Text>
                                    <View style={styles.dateHeaderLine} />
                                </View>
                            );
                        }

                        const tutorName = item.tutor_info?.nombre || 'Tutor Activo';
                        // Identifica si está revisado directamente desde el registro de la BD
                        const isReviewed = (item.estado || 'Pendiente').toUpperCase() === 'REVISADO';

                        return (
                            <View style={[styles.msgRow, isReviewed && styles.msgRowReviewed]}>
                                <View style={styles.avatarCircle}>
                                    <Text style={styles.avatarText}>{tutorName.charAt(0).toUpperCase()}</Text>
                                </View>
                                
                                <View style={styles.msgBody}>
                                    <View style={styles.msgHeaderRow}>
                                        <Text style={styles.tutorNameText} numberOfLines={1}>
                                            {tutorName}
                                        </Text>
                                        <Text style={styles.timeText}>{formatDateTime(item.created_at)}</Text>
                                    </View>

                                    <View style={styles.periodBadge}>
                                        <Ionicons name="calendar-outline" size={12} color="#004b93" />
                                        <Text style={styles.temaText}>
                                            Periodo: {item.mes_periodo || 'No especificado'}
                                        </Text>
                                    </View>

                                    <Text style={styles.snippetText}>
                                        {item.resumen_ejecutivo || 'Sin descripción'}
                                    </Text>

                                    <View style={styles.cardFooter}>
                                        <View style={[styles.statusTag, isReviewed ? styles.tagReviewed : styles.tagPending]}>
                                            <View style={[styles.statusDot, isReviewed ? styles.dotReviewed : styles.dotPending]} />
                                            <Text style={[styles.statusTagText, isReviewed ? styles.textReviewed : styles.textPending]}>
                                                {isReviewed ? 'Revisado' : 'Pendiente'}
                                            </Text>
                                        </View>

                                        {isAdmin && (
                                            <TouchableOpacity 
                                                style={[styles.actionBtn, isReviewed ? styles.actionBtnUncheck : styles.actionBtnCheck]} 
                                                onPress={() => toggleReviewStatus(item.id, item.estado)}
                                            >
                                                <Ionicons 
                                                    name={isReviewed ? "arrow-undo-outline" : "checkmark-circle-outline"} 
                                                    size={14} 
                                                    color={isReviewed ? "#7f8c8d" : "#fff"} 
                                                />
                                                <Text style={[styles.actionBtnText, isReviewed ? styles.actionTextUncheck : styles.actionTextCheck]}>
                                                    {isReviewed ? 'Reabrir' : 'Revisado'}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>

                                {item.documento_url && (
                                    <Ionicons name="attach" size={20} color="#004b93" style={styles.attachIcon} />
                                )}
                            </View>
                        );
                    }}
                />
            )}

            {/* FAB SÓLO PARA TUTORES */}
            {!isAdmin && (
                <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                    <Ionicons name="add-circle" size={26} color="#fff" />
                </TouchableOpacity>
            )}

            {/* MODAL NUEVO REPORTE */}
            <Modal visible={modalVisible} animationType="slide" transparent={true}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Reportar Actividad Mensual</Text>
                        
                        <TextInput 
                            style={styles.input} 
                            placeholder="Mes del periodo (Ej: Mayo 2026)" 
                            value={mesPeriodo} 
                            onChangeText={setMesPeriodo}
                        />
                        <TextInput 
                            style={[styles.input, styles.textArea]} 
                            placeholder="Describe el resumen ejecutivo de tus tutorías..." 
                            value={descripcion} 
                            onChangeText={setDescripcion}
                            multiline
                        />

                        <TouchableOpacity style={styles.attachBtn} onPress={handlePickDocument}>
                            <Ionicons name="cloud-upload-outline" size={20} color="#004b93" />
                            <Text style={styles.attachBtnText}>
                                {fileName ? `Material: ${fileName}` : "Adjuntar Material de Apoyo (Opcional)"}
                            </Text>
                        </TouchableOpacity>

                        <View style={styles.modalActions}>
                            <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                                <Text style={{color: '#7f8c8d', fontWeight: 'bold'}}>Cerrar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.submitBtn} onPress={handleSaveReport} disabled={submitting}>
                                {submitting ? <ActivityIndicator color="#fff"/> : <Text style={{color:'#fff', fontWeight:'bold'}}>Enviar Reporte</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f8f9fa' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#e9ecef', backgroundColor: '#fff' },
    backBtn: { padding: 5, marginRight: 10 },
    headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#004b93' },
    headerSubtitle: { fontSize: 12, color: '#7f8c8d' },
    
    searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', margin: 12, paddingHorizontal: 12, height: 40, borderRadius: 8, borderWidth: 1, borderColor: '#e9ecef' },
    searchIcon: { marginRight: 8 },
    searchInput: { flex: 1, fontSize: 13, color: '#2c3e50' },

    filterTabs: { flexDirection: 'row', backgroundColor: '#fff', paddingBottom: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#e9ecef' },
    tabButton: { flex: 1, paddingVertical: 6, alignItems: 'center', borderRadius: 6, marginHorizontal: 2, backgroundColor: '#f1f3f5' },
    tabButtonActive: { backgroundColor: '#004b93' },
    tabText: { fontSize: 11, fontWeight: 'bold', color: '#7f8c8d' },
    tabTextActive: { color: '#fff' },

    dateHeaderContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 8, paddingHorizontal: 4 },
    dateHeaderLabel: { fontSize: 11, fontWeight: 'bold', color: '#004b93', letterSpacing: 1 },
    dateHeaderLine: { flex: 1, height: 1, backgroundColor: '#d1d5db', marginLeft: 8, opacity: 0.6 },

    list: { paddingBottom: 100, paddingHorizontal: 15 },
    emptyText: { textAlign: 'center', color: '#7f8c8d', marginTop: 40, fontSize: 13 },
    
    msgRow: { flexDirection: 'row', padding: 14, backgroundColor: '#fff', borderRadius: 12, marginBottom: 10, alignItems: 'flex-start', borderWidth: 1, borderColor: '#e9ecef', elevation: 1 },
    msgRowReviewed: { opacity: 0.8, backgroundColor: '#f8f9fa', borderColor: '#d1d5db' },
    avatarCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e1e8ef', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    avatarText: { color: '#004b93', fontWeight: 'bold', fontSize: 14 },
    msgBody: { flex: 1 },
    msgHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    tutorNameText: { fontSize: 13, fontWeight: 'bold', color: '#2c3e50', width: '60%' },
    timeText: { fontSize: 10, color: '#95a5a6' },
    
    periodBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e8f0fe', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, marginBottom: 8 },
    temaText: { fontSize: 11, fontWeight: '600', color: '#004b93', marginLeft: 4 },
    
    snippetText: { fontSize: 13, color: '#4a5568', lineHeight: 20, marginBottom: 12, textAlign: 'justify', paddingRight: 4 },
    
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#f1f3f5', paddingTop: 8, marginTop: 2 },
    statusTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
    tagPending: { backgroundColor: '#fff3cd' },
    tagReviewed: { backgroundColor: '#d4edda' },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    dotPending: { backgroundColor: '#ffc107' },
    dotReviewed: { backgroundColor: '#28a745' },
    statusTagText: { fontSize: 10, fontWeight: 'bold' },
    textPending: { color: '#856404' },
    textReviewed: { color: '#155724' },

    actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
    actionBtnCheck: { backgroundColor: '#004b93' },
    actionBtnUncheck: { backgroundColor: '#e2e8f0', borderWidth: 1, borderColor: '#cbd5e1' },
    actionBtnText: { fontSize: 11, fontWeight: 'bold', marginLeft: 4 },
    actionTextCheck: { color: '#fff' },
    actionTextUncheck: { color: '#475569' },

    attachIcon: { marginLeft: 5, alignSelf: 'center', marginTop: 4 },
    fab: { position: 'absolute', right: 20, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center', elevation: 4 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#fff', padding: 20, borderRadius: 16 },
    modalTitle: { fontSize: 15, fontWeight: 'bold', color: '#004b93', marginBottom: 15, textAlign: 'center' },
    input: { backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#e9ecef', borderRadius: 8, paddingHorizontal: 12, height: 44, marginBottom: 12, fontSize: 14 },
    textArea: { height: 90, textAlignVertical: 'top', paddingTop: 10 },
    attachBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#004b93', borderStyle: 'dashed', padding: 12, borderRadius: 8, justifyContent: 'center', marginBottom: 20 },
    attachBtnText: { color: '#004b93', marginLeft: 8, fontSize: 13, fontWeight: '500' },
    modalActions: { flexDirection: 'row', justifyContent: 'space-between' },
    cancelBtn: { padding: 12, width: '45%', alignItems: 'center' },
    submitBtn: { backgroundColor: '#004b93', padding: 12, width: '45%', alignItems: 'center', borderRadius: 8 }
});

export default ReportsHub;