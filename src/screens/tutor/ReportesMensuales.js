import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, FlatList, TextInput, 
    TouchableOpacity, ActivityIndicator, Alert, Modal, Dimensions 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

const { width } = Dimensions.get('window');

const MonthlyReports = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [myId, setMyId] = useState(null);
    const [monthlyReports, setMonthlyReports] = useState([]);

    // Estados para el Modal de creación (Tutor)
    const [modalVisible, setModalVisible] = useState(false);
    const [mesAño, setMesAño] = useState(''); // Ej: "Mayo 2026"
    const [resumenActividades, setResumenActividades] = useState('');
    const [fileUri, setFileUri] = useState(null);
    const [fileName, setFileName] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        checkRoleAndFetch();
    }, []);

    const checkRoleAndFetch = async () => {
        try {
            setLoading(true);
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
            const user = sessionData?.session?.user;

            if (sessionError || !user) return;
            
            setMyId(user.id);

            // Verificar rol del usuario en la tabla profiles
            const { data: profile } = await supabase
                .from('profiles')
                .select('rol')
                .eq('id', user.id)
                .maybeSingle();

            const adminCheck = profile?.rol === 'admin';
            setIsAdmin(adminCheck);

            await fetchMonthlyReports(user.id, adminCheck);
        } catch (err) {
            console.log("Error inicializando reportes mensuales:", err);
        } finally {
            setLoading(false);
        }
    };

    const fetchMonthlyReports = async (userId, adminStatus) => {
        try {
            let query = supabase.from('monthly_reports').select('*');

            // SI ES TUTOR: Filtrar estrictamente solo los suyos
            if (!adminStatus) {
                query = query.eq('tutor_id', userId);
            }

            query = query.order('created_at', { ascending: false });
            const { data: reportsData, error: reportsError } = await query;
            if (reportsError) throw reportsError;

            if (reportsData && reportsData.length > 0) {
                // Traer perfiles vinculando el tutor_id con su nombre y datos reales
                const { data: profilesData } = await supabase
                    .from('profiles')
                    .select('id, nombre, email, carnet');

                const mergedData = reportsData.map(report => {
                    const matchedProfile = profilesData?.find(p => p.id === report.tutor_id);
                    return {
                        ...report,
                        tutor_info: matchedProfile || { nombre: 'Tutor Académico', email: 'Sin correo', carnet: 'Sin Carnet' }
                    };
                });
                setMonthlyReports(mergedData);
            } else {
                setMonthlyReports([]);
            }
        } catch (error) {
            console.log("Error al recuperar reportes mensuales:", error.message);
            setMonthlyReports([]);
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

    // --- VALIDACIÓN ESTRICTA DE FECHA POSTERIOR ---
    const isValidPeriod = (input) => {
        const months = {
            enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5,
            julio: 6, agosto: 7, septiembre: 8, octubre: 9, noviembre: 10, diciembre: 11
        };

        const match = input.toLowerCase().trim().match(/^([a-zñáéíóú]+)\s+(\d{4})$/);
        if (!match) return false;

        const [_, mesStr, añoStr] = match;
        const inputMonth = months[mesStr];
        const inputYear = parseInt(añoStr);

        if (inputMonth === undefined || isNaN(inputYear)) return false;

        const currentDate = new Date();
        const currentYear = currentDate.getFullYear();
        const currentMonth = currentDate.getMonth();

        if (inputYear > currentYear) return false;
        if (inputYear === currentYear && inputMonth > currentMonth) return false;

        return true;
    };

    // 🚀 LÓGICA DE ACTUALIZACIÓN DE ESTADO PARA EL ADMIN
    const handleUpdateStatus = async (reportId, currentStatus) => {
        const nuevoEstado = currentStatus === 'Revisado' ? 'Pendiente' : 'Revisado';
        try {
            const { error } = await supabase
                .from('monthly_reports')
                .update({ estado: nuevoEstado })
                .eq('id', reportId);

            if (error) throw error;

            // Cambiar el estado localmente para ver el cambio inmediato en la lista
            setMonthlyReports(prev => 
                prev.map(item => item.id === reportId ? { ...item, estado: nuevoEstado } : item)
            );
        } catch (err) {
            Alert.alert("Error", "No se pudo actualizar el estado del reporte.");
        }
    };

    const handleSaveMonthlyReport = async () => {
        if (!mesAño.trim() || !resumenActividades.trim()) {
            Alert.alert("Campos vacíos", "Por favor completa todos los campos requeridos, pa.");
            return;
        }

        if (!isValidPeriod(mesAño)) {
            Alert.alert(
                "Fecha inválida", 
                "Por favor ingresa un formato válido (Ej: 'Mayo 2026') y que no sea posterior al mes actual, pa."
            );
            return;
        }

        let userIdToInsert = myId;
        if (!userIdToInsert) {
            const { data: freshSession } = await supabase.auth.getSession();
            userIdToInsert = freshSession?.session?.user?.id;
            
            if (!userIdToInsert) {
                Alert.alert("Error de sesión", "No se detectó tu sesión de usuario. Por favor vuelve a iniciar sesión.");
                return;
            }
            setMyId(userIdToInsert);
        }

        setSubmitting(true);
        let uploadedUrl = null;

        try {
            if (fileUri) {
                const uniqueFileName = `monthly-${Date.now()}-${fileName}`;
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

            // Insertar incluyendo el estado por defecto
            const { error: insertError } = await supabase
                .from('monthly_reports')
                .insert({
                    tutor_id: userIdToInsert, 
                    mes_periodo: mesAño.trim(),
                    resumen_ejecutivo: resumenActividades,
                    documento_url: uploadedUrl,
                    estado: 'Pendiente'
                });

            if (insertError) throw insertError;

            Alert.alert("¡Éxito!", "Tu reporte mensual ha sido enviado al Administrador con éxito, pa.");
            
            setMesAño('');
            setResumenActividades('');
            setFileUri(null);
            setFileName('');
            setModalVisible(false);

            await fetchMonthlyReports(userIdToInsert, isAdmin);
        } catch (err) {
            Alert.alert("Error", "No se pudo guardar el reporte mensual.");
            console.log(err);
        } finally {
            setSubmitting(false);
        }
    };

    const formatDateTime = (dateString) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        return `${date.toLocaleDateString()} • ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}`;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* CABECERA */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#004b93" />
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>Reportes Mensuales</Text>
                    <Text style={styles.headerSubtitle}>
                        {isAdmin ? "Control de cierres de mes de tutores (Vista Global)" : "Mis cierres de mes enviados"}
                    </Text>
                </View>
            </View>

            {/* LISTADO */}
            {loading ? (
                <View style={styles.center}><ActivityIndicator size="large" color="#004b93" /></View>
            ) : (
                <FlatList
                    data={monthlyReports}
                    keyExtractor={(item) => item.id.toString()}
                    contentContainerStyle={styles.list}
                    ListEmptyComponent={
                        <Text style={styles.emptyText}>No hay reportes mensuales registrados por el momento, pa.</Text>
                    }
                    renderItem={({ item }) => {
                        const tutorName = item.tutor_info?.nombre || 'Tutor Activo';
                        const isReviewed = item.estado === 'Revisado';

                        return (
                            <TouchableOpacity 
                                style={[styles.reportRow, isReviewed && styles.reportRowReviewed]} 
                                onPress={() => navigation.navigate('ReportDetail', { 
                                    report: {
                                        tutor_info: item.tutor_info,
                                        created_at: item.created_at,
                                        tema_abordado: `Cierre Mensual - Período: ${item.mes_periodo}`,
                                        descripcion: item.resumen_ejecutivo,
                                        documento_url: item.documento_url
                                    } 
                                })}
                            >
                                <View style={styles.badgeIcon}>
                                    <Ionicons name="document-text" size={22} color="#004b93" />
                                </View>
                                
                                <View style={styles.reportBody}>
                                    <View style={styles.reportHeaderRow}>
                                        <Text style={styles.tutorNameText} numberOfLines={1}>
                                            {isAdmin ? tutorName : `Período: ${item.mes_periodo}`}
                                        </Text>
                                        <Text style={styles.timeText}>{formatDateTime(item.created_at)}</Text>
                                    </View>
                                    {isAdmin && <Text style={styles.periodoText}>Mes: {item.mes_periodo}</Text>}
                                    <Text style={styles.snippetText} numberOfLines={2}>
                                        {item.resumen_ejecutivo}
                                    </Text>

                                    {/* FOOTER DE LA CARD CON ESTADO DINÁMICO */}
                                    <View style={styles.cardFooter}>
                                        <View style={[styles.statusTag, isReviewed ? styles.tagReviewed : styles.tagPending]}>
                                            <Text style={[styles.statusTagText, isReviewed ? styles.textReviewed : styles.textPending]}>
                                                {item.estado || 'Pendiente'}
                                            </Text>
                                        </View>

                                        {isAdmin && (
                                            <TouchableOpacity 
                                                style={[styles.actionBtn, isReviewed ? styles.actionBtnUncheck : styles.actionBtnCheck]}
                                                onPress={() => handleUpdateStatus(item.id, item.estado)}
                                            >
                                                <Text style={[styles.actionBtnText, isReviewed ? styles.actionTextUncheck : styles.actionTextCheck]}>
                                                    {isReviewed ? 'Reabrir' : 'Revisar'}
                                                </Text>
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>

                                {item.documento_url && (
                                    <Ionicons name="attach" size={20} color="#004b93" style={{ marginLeft: 5 }} />
                                )}
                            </TouchableOpacity>
                        );
                    }}
                />
            )}

            {/* BOTÓN FLOTANTE */}
            {!isAdmin && (
                <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                    <Ionicons name="cloud-upload" size={24} color="#fff" />
                    <Text style={styles.fabText}>Entregar Mes</Text>
                </TouchableOpacity>
            )}

            {/* MODAL NUEVO REPORTE */}
            <Modal visible={modalVisible} animationType="slide" transparent={true}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Entregar Reporte Mensual</Text>
                        
                        <TextInput 
                            style={styles.input} 
                            placeholder="Mes y Año (Ej: Mayo 2026)" 
                            value={mesAño} 
                            onChangeText={setMesAño}
                        />

                        <TextInput 
                            style={[styles.input, styles.textArea]} 
                            placeholder="Resumen ejecutivo del mes (Logros, dificultades...)" 
                            value={resumenActividades} 
                            onChangeText={setResumenActividades}
                            multiline
                        />

                        <TouchableOpacity style={styles.attachBtn} onPress={handlePickDocument}>
                            <Ionicons name="document-outline" size={20} color="#004b93" />
                            <Text style={styles.attachBtnText} numberOfLines={1}>
                                {fileName ? `Evidencia: ${fileName}` : "Adjuntar Evidencia del Mes (Opcional)"}
                            </Text>
                        </TouchableOpacity>

                        <View style={styles.modalActions}>
                            <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                                <Text style={{ color: '#7f8c8d', fontWeight: 'bold' }}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.submitBtn} onPress={handleSaveMonthlyReport} disabled={submitting}>
                                {submitting ? <ActivityIndicator color="#fff"/> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>Enviar Cierre</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f2f2f2' },
    backBtn: { padding: 5, marginRight: 10 },
    headerTitle: { fontSize: 17, fontWeight: 'bold', color: '#004b93' },
    headerSubtitle: { fontSize: 12, color: '#7f8c8d' },
    list: { paddingBottom: 100, paddingHorizontal: 15 },
    emptyText: { textAlign: 'center', color: '#7f8c8d', marginTop: 40, fontSize: 13, paddingHorizontal: 20 },
    
    reportRow: { flexDirection: 'row', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f8f9fa', alignItems: 'flex-start' },
    reportRowReviewed: { opacity: 0.65 },
    badgeIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#e1e8ef', justifyContent: 'center', alignItems: 'center', marginRight: 12, marginTop: 4 },
    reportBody: { flex: 1 },
    reportHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
    tutorNameText: { fontSize: 13, fontWeight: 'bold', color: '#2c3e50', width: '60%' },
    periodoText: { fontSize: 12, color: '#004b93', fontWeight: '600', marginBottom: 2 },
    timeText: { fontSize: 11, color: '#95a5a6' },
    snippetText: { fontSize: 12, color: '#7f8c8d', lineHeight: 16, marginBottom: 8 },
    
    cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
    statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    tagPending: { backgroundColor: '#fff3cd' },
    tagReviewed: { backgroundColor: '#d4edda' },
    statusTagText: { fontSize: 10, fontWeight: 'bold' },
    textPending: { color: '#856404' },
    textReviewed: { color: '#155724' },
    actionBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4 },
    actionBtnCheck: { backgroundColor: '#004b93' },
    actionBtnUncheck: { backgroundColor: '#e2e8f0' },
    actionBtnText: { fontSize: 11, fontWeight: 'bold' },
    actionTextCheck: { color: '#fff' },
    actionTextUncheck: { color: '#475569' },
    
    fab: { position: 'absolute', right: 20, bottom: 20, paddingHorizontal: 16, height: 50, borderRadius: 25, backgroundColor: '#004b93', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', elevation: 4 },
    fabText: { color: '#fff', fontWeight: 'bold', marginLeft: 8, fontSize: 14 },
    
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#fff', padding: 20, borderRadius: 16 },
    modalTitle: { fontSize: 15, fontWeight: 'bold', color: '#004b93', marginBottom: 15, textAlign: 'center' },
    input: { backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#e9ecef', borderRadius: 8, paddingHorizontal: 12, height: 44, marginBottom: 12, fontSize: 14 },
    textArea: { height: 120, textAlignVertical: 'top', paddingTop: 10 },
    attachBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#004b93', borderStyle: 'dashed', padding: 12, borderRadius: 8, justifyContent: 'center', marginBottom: 20 },
    attachBtnText: { color: '#004b93', marginLeft: 8, fontSize: 13, fontWeight: '500', width: '85%' },
    modalActions: { flexDirection: 'row', justifyContent: 'space-between' },
    cancelBtn: { padding: 12, width: '45%', alignItems: 'center' },
    submitBtn: { backgroundColor: '#004b93', padding: 12, width: '45%', alignItems: 'center', borderRadius: 8 }
});

export default MonthlyReports;