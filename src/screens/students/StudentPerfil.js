import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    TextInput, ActivityIndicator, Alert, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker'; 
// 🛠️ IMPORTACIÓN LEGACY PARA EVITAR DETECCIONES ERÓNEAS EN EL SDK 54 de EXPO
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

const StudentPerfil = ({ navigation, onLogout }) => {

    const [loading, setLoading] = useState(true);
    const [uploadingImage, setUploadingImage] = useState(false);
    
    const [userData, setUserData] = useState({
        id: '',
        nombre: '',
        apellido: '',
        email: '',
        rol: '',
        avatar_url: null 
    });

    // Cargar la información del perfil del estudiante desde la base de datos
    const loadProfileData = async () => {
        setLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: profile, error } = await supabase
                .from('profiles')
                .select('id, nombre, apellido, email, rol, avatar_url')
                .eq('id', user.id)
                .single();

            if (error) throw error;

            if (profile) {
                setUserData({
                    id: profile.id,
                    nombre: profile.nombre || '',
                    apellido: profile.apellido || '',
                    email: profile.email || '',
                    rol: profile.rol || 'estudiante',
                    avatar_url: profile.avatar_url
                });
            }
        } catch (error) {
            Alert.alert("Error de Carga", "No se pudieron recuperar los datos del perfil del estudiante.");
            console.error(error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProfileData();
    }, []);

    // 🚀 FUNCIÓN MAESTRA ANTIBUGS (Base64 Legacy + ArrayBuffer)
    const handlePickAndUploadImage = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permissionResult.granted === false) {
            Alert.alert("Permiso Denegado", "Se requieren permisos de acceso a la galería para cambiar la foto de perfil.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'], // Quita el Warning molesto de la consola
            allowsEditing: true,
            aspect: [1, 1], // Corte cuadrado óptimo para avatares
            quality: 0.4,   // Balance ideal entre peso y nitidez
        });

        if (result.canceled || !result.assets || result.assets.length === 0) return;

        setUploadingImage(true);
        try {
            const imageUri = result.assets[0].uri;
            const ext = imageUri.split('.').pop().toLowerCase();
            
            // Generar nombre de archivo único para refrescar la caché del Storage
            const fileName = `student_${userData.id}_${Date.now()}.${ext}`;
            const contentType = `image/${ext === 'jpg' || ext === 'jpeg' ? 'jpeg' : 'png'}`;

            // 1. Leer el archivo local directo como string Base64 con la API legacy
            const base64String = await FileSystem.readAsStringAsync(imageUri, {
                encoding: 'base64', 
            });

            // 2. Transformar la cadena Base64 en bytes puros usando ArrayBuffer
            const arrayBuffer = decode(base64String);

            // 3. Subida directa al Storage de Supabase (Inmune a fallos de red "Network Request Failed")
            const { data: uploadData, error: uploadError } = await supabase.storage
                .from('avatars_aula') 
                .upload(fileName, arrayBuffer, { 
                    contentType: contentType,
                    upsert: true 
                });

            if (uploadError) throw uploadError;

            // 4. Extraer la URL pública oficial generada
            const { data: { publicUrl } } = supabase.storage
                .from('avatars_aula')
                .getPublicUrl(fileName);

            // 5. Actualizar la URL de la imagen en la tabla de profiles de Supabase
            const { error: dbError } = await supabase
                .from('profiles')
                .update({ avatar_url: publicUrl })
                .eq('id', userData.id);

            if (dbError) throw dbError;

            // Refrescar el hook en tiempo real para pintar la nueva foto
            setUserData(prev => ({ ...prev, avatar_url: publicUrl }));
            Alert.alert("Fotografía Actualizada", "¡Tu foto de perfil ha sido cambiada con éxito, pa!");

        } catch (error) {
            Alert.alert(
                "Error de Almacenamiento", 
                "No se pudo procesar o subir la imagen al servidor."
            );
            console.error("Error real de subida:", error.message);
        } finally {
            setUploadingImage(false);
        }
    };

    // Control de cierre de sesión
    const handleLogout = () => {
        Alert.alert(
            "Cerrar Sesión", 
            "¿Estás seguro de que deseas salir de tu cuenta de estudiante, pa?", 
            [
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
                            }
                        } catch (err) {
                            console.error("Error al finalizar sesión:", err.message);
                        }
                    } 
                }
            ]
        );
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#004b93" />
                <Text style={styles.loadingText}>Cargando tu perfil, pa...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            {/* CABECERA */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back-outline" size={24} color="#004b93" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Mi Perfil de Estudiante</Text>
                <View style={{ width: 24 }} /> 
            </View>

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                
                {/* SECCIÓN FOTO DE PERFIL */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatarContainer}>
                        {userData.avatar_url ? (
                            <Image source={{ uri: userData.avatar_url }} style={styles.avatarImage} />
                        ) : (
                            <Ionicons name="person-circle" size={110} color="#bdc3c7" />
                        )}
                        
                        <TouchableOpacity 
                            style={styles.editAvatarBadge} 
                            onPress={handlePickAndUploadImage}
                            disabled={uploadingImage}
                            activeOpacity={0.7}
                        >
                            {uploadingImage ? (
                                <ActivityIndicator color="#fff" size="small" />
                            ) : (
                                <Ionicons name="camera" size={16} color="#fff" />
                            )}
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.userRoleTag}>{userData.rol.toUpperCase()}</Text>
                    <Text style={styles.userNameDisplay}>{`${userData.nombre} ${userData.apellido}`}</Text>
                </View>

                {/* FORMULARIO DE CORREO (SOLO LECTURA) */}
                <View style={styles.formContainer}>
                    <Text style={styles.sectionTitle}>Información del Alumno</Text>
                    
                    <Text style={styles.inputLabel}>Correo Institucional</Text>
                    <View style={[styles.inputWrapper, styles.disabledInput]}>
                        <Ionicons name="mail-outline" size={20} color="#bdc3c7" style={styles.inputIcon} />
                        <TextInput
                            style={[styles.textInput, { color: '#bdc3c7' }]}
                            value={userData.email}
                            editable={false}
                        />
                    </View>
                </View>

                {/* BOTÓN CERRAR SESIÓN */}
                <View style={styles.actionContainer}>
                    <TouchableOpacity 
                        style={styles.logoutButton} 
                        onPress={handleLogout}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="log-out-outline" size={20} color="#e74c3c" />
                        <Text style={styles.logoutButtonText}>Cerrar Sesión</Text>
                    </TouchableOpacity>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
    loadingText: { marginTop: 12, fontSize: 14, color: '#7f8c8d', fontWeight: '500' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, height: 60, borderBottomWidth: 1, borderBottomColor: '#f2f2f2' },
    backBtn: { padding: 4 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },
    content: { flex: 1 },
    avatarSection: { alignItems: 'center', marginVertical: 25 },
    avatarContainer: { position: 'relative', width: 110, height: 110 },
    avatarImage: { width: 110, height: 110, borderRadius: 55 },
    editAvatarBadge: { position: 'absolute', bottom: 2, right: 2, backgroundColor: '#004b93', width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff', elevation: 3 },
    userRoleTag: { marginTop: 12, fontSize: 11, fontWeight: 'bold', color: '#004b93', backgroundColor: '#e1e8ef', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12, letterSpacing: 1 },
    userNameDisplay: { fontSize: 18, fontWeight: 'bold', color: '#2c3e50', marginTop: 10 },
    formContainer: { paddingHorizontal: 25, marginTop: 15 },
    sectionTitle: { fontSize: 12, fontWeight: 'bold', color: '#bdc3c7', marginBottom: 15, textTransform: 'uppercase', letterSpacing: 0.5 },
    inputLabel: { fontSize: 13, fontWeight: '600', color: '#34495e', marginBottom: 8 },
    inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#edeef0', borderRadius: 10, paddingHorizontal: 12, height: 50, marginBottom: 20 },
    disabledInput: { backgroundColor: '#f1f2f6', borderColor: '#e4e7eb' },
    inputIcon: { marginRight: 10 },
    textInput: { flex: 1, fontSize: 15, color: '#2c3e50', height: '100%' },
    actionContainer: { paddingHorizontal: 25, marginTop: 20, marginBottom: 40 },
    logoutButton: { flexDirection: 'row', height: 52, borderRadius: 10, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#e74c3c' },
    logoutButtonText: { color: '#e74c3c', fontWeight: 'bold', fontSize: 15, marginLeft: 8 }
});

export default StudentPerfil;