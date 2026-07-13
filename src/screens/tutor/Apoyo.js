import React, { useState, useEffect } from 'react';
import { 
    View, Text, StyleSheet, TouchableOpacity, TextInput, 
    Alert, Modal, ImageBackground, Dimensions, ActivityIndicator, 
    ScrollView, KeyboardAvoidingView, Platform, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer'; 
import { supabase } from '../../api/supabase'; 

const LOGO_BACKGROUND = require('../../../assets/Logo-8.5.jpg');
const { width } = Dimensions.get('window');

const ApoyoScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(false);
    const [menuVisible, setMenuVisible] = useState(false);
    const [materias, setMaterias] = useState([]); 
    
    // Estados del formulario principal
    const [materiaSeleccionada, setMateriaSeleccionada] = useState(null);
    const [dropdownVisible, setDropdownVisible] = useState(false);
    const [tipoContenido, setTipoContenido] = useState('archivo'); 
    const [tituloMaterial, setTituloMaterial] = useState('');
    const [descripcion, setDescripcion] = useState(''); 
    
    // Modos específicos de carga
    const [documento, setDocumento] = useState(null); 
    const [urlLink, setUrlLink] = useState('');      

    useEffect(() => {
        fetchTutorMaterias();
    }, []);

    // --- 📥 TRAER LAS MATERIAS ACTIVAS DEL TUTOR ---
    const fetchTutorMaterias = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('materias')
                .select('id, nombre_materia, horario')
                .eq('tutor_id', user.id);

            if (error) throw error;
            setMaterias(data || []);
        } catch (error) {
            console.log("Error cargando materias en Apoyo:", error.message);
        }
    };

    // --- 📂 SELECCIONAR PDF O ARCHIVO ---
    const handlePickDocument = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['application/pdf', 'image/*'],
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets && result.assets[0]) {
                const file = result.assets[0];
                setDocumento(file);
                if (!tituloMaterial.trim()) {
                    setTituloMaterial(file.name.split('.')[0]);
                }
            }
        } catch (error) {
            Alert.alert('Error', 'No se pudo seleccionar el archivo, pa.');
        }
    };

    // --- 🚀 GUARDAR Y PUBLICAR CONTENIDO ---
    const handlePublishContenido = async () => {
        if (!materiaSeleccionada) {
            Alert.alert('Falta materia', 'Por favor, selecciona la materia destino para este contenido, pa.');
            return;
        }
        if (!tituloMaterial.trim()) {
            Alert.alert('Falta título', 'Escribile un nombre descriptivo al recurso.');
            return;
        }

        if (tipoContenido === 'archivo' && !documento) {
            Alert.alert('Falta archivo', 'Por favor, selecciona un PDF o imagen.');
            return;
        }
        if (tipoContenido === 'link') {
            if (!urlLink.trim()) {
                Alert.alert('Falta enlace', 'Pegá el link de la reunión virtual de Zoom, Teams o Meet.');
                return;
            }
            const urlPattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([\/\w .-]*)*\/?$/i;
            if (!urlPattern.test(urlLink.trim())) {
                Alert.alert('Formato Inválido', 'Por favor ingresa una dirección URL válida, pa.');
                return;
            }
        }

        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            let finalArchivoUrl = null;
            let finalUrlReunion = null;

            if (tipoContenido === 'archivo') {
                // Leer el archivo localmente
                const base64 = await FileSystem.readAsStringAsync(documento.uri, {
                    encoding: 'base64',
                });

                const fileExt = documento.name.split('.').pop();
                const fileName = `${user.id}/${Date.now()}_${tituloMaterial.replace(/\s+/g, '_')}.${fileExt}`;
                
                // Subir al Storage de Supabase
                const { error: storageError } = await supabase.storage
                    .from('material_apoyo')
                    .upload(fileName, decode(base64), {
                        contentType: documento.mimeType || 'application/octet-stream',
                        upsert: true
                    });

                if (storageError) throw storageError;

                const { data: { publicUrl } } = supabase.storage
                    .from('material_apoyo')
                    .getPublicUrl(fileName);
                
                finalArchivoUrl = publicUrl;
            } 
            else {
                let linkFormateado = urlLink.trim();
                if (!/^https?:\/\//i.test(linkFormateado)) {
                    linkFormateado = `https://${linkFormateado}`;
                }
                finalUrlReunion = linkFormateado;
            }

            // 🔥 SOLUCIÓN AQUÍ: Se incluye el 'materia_id' mapeado correctamente de la selección para conectar al estudiante
            const { error: dbError } = await supabase
                .from('material_apoyo')
                .insert([
                    {
                        tutor_id: user.id,
                        materia_id: materiaSeleccionada.id, // VÍNCULO CRUCIAL CON EL ESTUDIANTE
                        tipo: tipoContenido, 
                        nombre_archivo: tituloMaterial.trim(),
                        archivo_url: finalArchivoUrl, 
                        url_reunion: finalUrlReunion,
                        descripcion: descripcion.trim() || `Material para ${materiaSeleccionada.nombre_materia}`
                    }
                ]);

            if (dbError) throw dbError;

            Alert.alert(
                '¡Publicado con éxito!', 
                tipoContenido === 'archivo' 
                    ? 'El documento ya está disponible para tus alumnos inscritos.' 
                    : 'El enlace se vinculó correctamente a la materia.'
            );
            
            // Limpieza del formulario
            setDocumento(null);
            setUrlLink('');
            setTituloMaterial('');
            setDescripcion('');
            setMateriaSeleccionada(null);

        } catch (error) {
            Alert.alert('Error en el proceso', 'Hubo un fallo al intentar guardar el recurso.');
            console.log("Error detallado:", error.message);
        } finally {
            setLoading(false);
        }
    };

    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { setMenuVisible(false); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" style={styles.navIcon} />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            
            {/* --- CABECERA --- */}
            <View style={styles.header}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.menuButton}>
                        <Ionicons name="menu-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                    <Image source={LOGO_BACKGROUND} style={styles.miniLogo} resizeMode="contain" />
                    <Text style={styles.headerTitle}>Subir Contenido</Text>
                </View>
            </View>

            {/* --- CUERPO --- */}
            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
                style={{ flex: 1 }}
            >
                <ImageBackground 
                    source={LOGO_BACKGROUND} 
                    style={styles.contentBackground} 
                    imageStyle={styles.backgroundImageStyle} 
                    resizeMode="contain"
                >
                    <ScrollView contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                        
                        <Text style={styles.sectionSubtitle}>Subí guías de estudio o programá clases virtuales para tus alumnos inscritos.</Text>

                        {/* SELECTOR DE MATERIA */}
                        <Text style={styles.inputLabel}>1. Selecciona la Materia Destino:</Text>
                        <TouchableOpacity style={styles.dropdownSelector} onPress={() => setDropdownVisible(!dropdownVisible)}>
                            <Text style={styles.dropdownSelectorText} numberOfLines={1}>
                                {materiaSeleccionada ? `${materiaSeleccionada.nombre_materia} (${materiaSeleccionada.horario || 'Sin Horario'})` : "--- Elige una Materia ---"}
                            </Text>
                            <Ionicons name={dropdownVisible ? "chevron-up" : "chevron-down"} size={20} color="#7f8c8d" />
                        </TouchableOpacity>

                        {dropdownVisible && (
                            <View style={styles.dropdownContainer}>
                                <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled={true}>
                                    {materias.length === 0 ? (
                                        <Text style={styles.noDataText}>No tenés materias vinculadas todavía, pa.</Text>
                                    ) : (
                                        materias.map((item) => (
                                            <TouchableOpacity 
                                                key={item.id.toString()} 
                                                style={styles.dropdownItem} 
                                                onPress={() => { setMateriaSeleccionada(item); setDropdownVisible(false); }}
                                            >
                                                <Text style={styles.dropdownItemText}>{item.nombre_materia}</Text>
                                                <Text style={styles.dropdownItemSubText}>{item.horario || 'Horario no definido'}</Text>
                                            </TouchableOpacity>
                                        ))
                                    )}
                                </ScrollView>
                            </View>
                        )}

                        {/* INTERRUPTOR GLOBAL */}
                        <Text style={styles.inputLabel}>2. ¿Qué vas a publicar hoy, pa?:</Text>
                        <View style={styles.tabContainer}>
                            <TouchableOpacity 
                                style={[styles.tabButton, tipoContenido === 'archivo' && styles.tabButtonActive]} 
                                onPress={() => setTipoContenido('archivo')}
                            >
                                <Ionicons name="document-text-outline" size={18} color={tipoContenido === 'archivo' ? '#fff' : '#7f8c8d'} style={{ marginRight: 6 }} />
                                <Text style={[styles.tabButtonText, tipoContenido === 'archivo' && styles.tabButtonTextActive]}>Archivo (PDF/Img)</Text>
                            </TouchableOpacity>
                            
                            <TouchableOpacity 
                                style={[styles.tabButton, tipoContenido === 'link' && styles.tabButtonActive]} 
                                onPress={() => setTipoContenido('link')}
                            >
                                <Ionicons name="videocam-outline" size={18} color={tipoContenido === 'link' ? '#fff' : '#7f8c8d'} style={{ marginRight: 6 }} />
                                <Text style={[styles.tabButtonText, tipoContenido === 'link' && styles.tabButtonTextActive]}>Link de Reunión</Text>
                            </TouchableOpacity>
                        </View>

                        {/* TÍTULO DEL MATERIAL COMPARTIDO */}
                        <Text style={styles.inputLabel}>3. Nombre del Archivo o Tema:</Text>
                        <TextInput 
                            style={styles.input} 
                            placeholder={tipoContenido === 'archivo' ? "Ej: Guía Práctica de Bucles" : "Ej: Enlace Clase Virtual Sábado"} 
                            value={tituloMaterial} 
                            onChangeText={setTituloMaterial} 
                        />

                        {/* DESCRIPCIÓN */}
                        <Text style={styles.inputLabel}>Descripción del Recurso:</Text>
                        <TextInput 
                            style={[styles.input, { height: 60, textAlignVertical: 'top', paddingTop: 8 }]} 
                            placeholder="Ej: Material complementario para el laboratorio o enlace de videoconferencia" 
                            value={descripcion} 
                            onChangeText={setDescripcion} 
                            multiline={true}
                        />

                        {/* RENDER DINÁMICO */}
                        {tipoContenido === 'archivo' ? (
                            <View>
                                <Text style={styles.inputLabel}>4. Cargar Documento Local:</Text>
                                <TouchableOpacity style={[styles.filePickerBox, documento && styles.filePickerBoxActive]} onPress={handlePickDocument}>
                                    <Ionicons name={documento ? "document-attach" : "cloud-upload-outline"} size={40} color={documento ? "#2ecc71" : "#004b93"} />
                                    <Text style={styles.filePickerText}>
                                        {documento ? documento.name : "Presiona para buscar un archivo"}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View>
                                <Text style={styles.inputLabel}>4. Dirección de la Reunión (URL):</Text>
                                <TextInput 
                                    style={styles.input} 
                                    placeholder="Ej: https://zoom.us/j/123456... o Meet/Teams" 
                                    value={urlLink} 
                                    onChangeText={setUrlLink}
                                    autoCapitalize="none"
                                    keyboardType="url"
                                />
                            </View>
                        )}

                        {/* BOTÓN DE ENVIAR */}
                        <TouchableOpacity style={styles.uploadBtn} onPress={handlePublishContenido} disabled={loading}>
                            {loading ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <Ionicons name="cloud-upload" size={20} color="#fff" style={{ marginRight: 8 }} />
                                    <Text style={styles.uploadBtnText}>Publicar Contenido</Text>
                                </>
                            )}
                        </TouchableOpacity>

                    </ScrollView>
                </ImageBackground>
            </KeyboardAvoidingView>

            {/* --- MENÚ LATERAL IZQUIERDO --- */}
            <Modal visible={menuVisible} animationType="fade" transparent={true}>
                <View style={styles.menuOverlay}>
                    <View style={styles.sidebarMenuContainer}>
                        <View style={styles.sidebarHeaderModal}>
                            <Ionicons name="person-circle-outline" size={50} color="#004b93" />
                            <Text style={styles.sidebarMenuTitle}>Menú Tutor</Text>
                        </View>
                        <View style={styles.divider} />
                        
                        <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('TutorHome')} /> 
                        <NavItem icon="time-outline" label="Ver Horario" onPress={() => navigation.navigate('ViewSchedule')} />
                        <NavItem icon="people-outline" label="Mis Reuniones" onPress={() => navigation.navigate('TutorMeetings')} />
                        <NavItem icon="add-circle-outline" label="Iniciar Tutoría" onPress={() => navigation.navigate('CreateTutoring')} />
                        <NavItem icon="cloud-upload-outline" label="Subir Contenido" onPress={() => setMenuVisible(false)} />
                        <NavItem icon="document-text-outline" label="Reportes Mensuales" onPress={() => navigation.navigate('MonthlyReports')} />
                        
                        <View style={styles.divider} />
                        <TouchableOpacity style={styles.closeMenuBtnRow} onPress={() => setMenuVisible(false)}>
                            <Ionicons name="arrow-back-outline" size={18} color="#7f8c8d" />
                            <Text style={styles.closeMenuText}>Cerrar menú</Text>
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
    header: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 16, 
        height: 65, 
        backgroundColor: '#FFFFFF', 
        borderBottomWidth: 1, 
        borderBottomColor: '#f0f0f0',
        ...Platform.select({
            ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 3 },
            android: { elevation: 3 },
        }),
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center' },
    menuButton: { paddingRight: 12, paddingVertical: 4 },
    miniLogo: { width: 34, height: 34, marginRight: 10 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#004b93', letterSpacing: -0.3 },
    contentBackground: { flex: 1, backgroundColor: '#f4f6f9' },
    backgroundImageStyle: { opacity: 0.03, transform: [{ scale: 0.85 }] },
    formContainer: { padding: 20, paddingBottom: 40 },
    sectionSubtitle: { fontSize: 13, color: '#7f8c8d', marginBottom: 15, textAlign: 'center', lineHeight: 18 },
    inputLabel: { fontSize: 13, fontWeight: '700', color: '#2c3e50', marginBottom: 8, marginTop: 18, textTransform: 'uppercase', letterSpacing: 0.3 },
    input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, paddingHorizontal: 12, height: 46, color: '#2c3e50', fontSize: 14 },
    dropdownSelector: { flexDirection: 'row', backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, paddingHorizontal: 12, height: 46, alignItems: 'center', justifyContent: 'space-between' },
    dropdownSelectorText: { fontSize: 14, color: '#2c3e50', flex: 1, marginRight: 10 },
    dropdownContainer: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ced6e0', borderRadius: 8, marginTop: 4, elevation: 4, paddingVertical: 5, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4 },
    dropdownItem: { paddingHorizontal: 15, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f2f6' },
    dropdownItemText: { fontSize: 14, fontWeight: '600', color: '#2c3e50' },
    dropdownItemSubText: { fontSize: 11, color: '#7f8c8d', marginTop: 2 },
    noDataText: { padding: 12, fontSize: 13, color: '#a4b0be', textAlign: 'center' },
    tabContainer: { flexDirection: 'row', backgroundColor: '#e2e8f0', padding: 4, borderRadius: 10, marginTop: 4 },
    tabButton: { flex: 1, flexDirection: 'row', height: 40, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
    tabButtonActive: { backgroundColor: '#004b93' },
    tabButtonText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
    tabButtonTextActive: { color: '#fff', fontWeight: 'bold' },
    filePickerBox: { borderStyle: 'dashed', borderWidth: 2, borderColor: '#004b93', backgroundColor: '#f8f9fa', borderRadius: 12, padding: 25, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
    filePickerBoxActive: { borderColor: '#2ecc71', backgroundColor: '#f5fbf7' },
    filePickerText: { fontSize: 13, color: '#57606f', marginTop: 8, fontWeight: '500', textAlign: 'center', paddingHorizontal: 10 },
    uploadBtn: { backgroundColor: '#004b93', height: 50, borderRadius: 10, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', marginTop: 35, elevation: 3, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4 },
    uploadBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
    menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', flexDirection: 'row' },
    menuCloseClickable: { flex: 1 }, 
    sidebarMenuContainer: { width: width * 0.75, backgroundColor: '#fff', height: '100%', paddingVertical: 20, elevation: 16, paddingTop: Platform.OS === 'ios' ? 60 : 30 },
    sidebarHeaderModal: { paddingHorizontal: 20, paddingBottom: 10, flexDirection: 'row', alignItems: 'center' },
    sidebarMenuTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93', marginLeft: 12 },
    navItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
    navIcon: { marginRight: 14, width: 24, textAlign: 'center' },
    navLabel: { fontSize: 14, color: '#2c3e50', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 8 },
    closeMenuBtnRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: 20 },
    closeMenuText: { color: '#7f8c8d', fontSize: 13, marginLeft: 8, fontWeight: '500' }
});

export default ApoyoScreen;