import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    ActivityIndicator, Alert, Animated, FlatList, TextInput 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const UserManagement = ({ navigation, route }) => {
    // Si en App.js usaste initialParams, recuperamos onLogout de forma segura:
    const onLogout = route?.params?.onLogout;

    const [users, setUsers] = useState([]);
    const [filteredUsers, setFilteredUsers] = useState([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    
    // Configuración del menú lateral Overlay
    const [menuOpen, setMenuOpen] = useState(false);
    const [sidebarAnim] = useState(new Animated.Value(-280)); 

    const toggleMenu = () => {
        const toValue = menuOpen ? -280 : 0; 
        Animated.timing(sidebarAnim, {
            toValue,
            duration: 300,
            useNativeDriver: false,
        }).start();
        setMenuOpen(!menuOpen);
    };

    // Obtención de usuarios con formateo inteligente para carnets de la UDB
    const fetchUsers = async () => {
        setLoading(true);
        try {
            const { data: profiles, error } = await supabase
                .from('profiles')
                .select('id, nombre, apellido, email, rol');

            if (error) throw error;

            if (!profiles || profiles.length === 0) {
                setUsers([]);
                setFilteredUsers([]);
                return;
            }

            const processedUsers = [];

            profiles.forEach(user => {
                if (user.rol === 'admin') return;

                let nombreCompleto = '';

                if (user.nombre || user.apellido) {
                    nombreCompleto = `${user.nombre || ''} ${user.apellido || ''}`.trim();
                } 
                else if (user.email && user.email.includes('@alumno.udb.edu.sv')) {
                    const carnet = user.email.split('@')[0];
                    const iniciales = carnet.substring(0, 2).toUpperCase();
                    const numeros = carnet.substring(2);
                    
                    nombreCompleto = `${iniciales} ${numeros} (Alumno Nuevo)`;
                } 
                else if (user.email) {
                    const parteCorreo = user.email.split('@')[0];
                    nombreCompleto = parteCorreo.charAt(0).toUpperCase() + parteCorreo.slice(1);
                } else {
                    nombreCompleto = 'Usuario Nuevo';
                }

                processedUsers.push({
                    id: user.id,
                    displayName: nombreCompleto,
                    email: user.email || 'Sin correo asignado',
                    rol: user.rol || 'student' 
                });
            });

            processedUsers.sort((a, b) => a.displayName.localeCompare(b.displayName));

            setUsers(processedUsers);
            setFilteredUsers(processedUsers);
        } catch (error) {
            console.error("Error al sincronizar con Supabase:", error.message);
            Alert.alert("Error de Lectura", "No se pudieron cargar los perfiles.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchUsers(); }, []);

    // Buscador en tiempo real
    const handleSearch = (text) => {
        setSearchQuery(text);
        if (text.trim() === '') {
            setFilteredUsers(users);
        } else {
            const query = text.toLowerCase();
            const filtered = users.filter(user => 
                user.displayName.toLowerCase().includes(query) || 
                user.email.toLowerCase().includes(query)
            );
            setFilteredUsers(filtered);
        }
    };

    const updateUserRole = async (userId, currentRole) => {
        const newRole = currentRole === 'student' ? 'tutor' : 'student';
        const actionText = newRole === 'tutor' ? 'ascender a Tutor' : 'descender a Estudiante';

        Alert.alert(
            "Confirmar Cambio",
            `¿Está seguro de que desea ${actionText} a este usuario?`,
            [
                { text: "Cancelar", style: "cancel" },
                {
                    text: "Confirmar",
                    onPress: async () => {
                        try {
                            const { data, error } = await supabase
                                .from('profiles')
                                .update({ rol: newRole }) 
                                .eq('id', userId)
                                .select(); 

                            if (error) {
                                console.error("Error directo de Supabase:", error);
                                Alert.alert("Error de DB", `Supabase rechazó el cambio: ${error.message}`);
                                return;
                            }

                            if (!data || data.length === 0) {
                                Alert.alert(
                                    "Bloqueo de Seguridad (RLS)", 
                                    "La base de datos recibió la orden pero la rechazó porque la política RLS actual de la tabla 'profiles' no le permite a tu usuario Admin modificar otros registros."
                                );
                                return;
                            }

                            Alert.alert("Éxito Total", `Usuario actualizado a ${newRole === 'tutor' ? 'Tutor' : 'Estudiante'} correctamente.`);
                            await fetchUsers(); 
                        } catch (err) {
                            Alert.alert("Error de Código", "Falla interna en la aplicación al procesar la actualización.");
                        }
                    }
                }
            ]
        );
    };

    const handleConfirmLogout = () => {
        toggleMenu(); 
        Alert.alert(
            "Cerrar Sesión",
            "¿Estás seguro de que deseas salir de TutorPal?",
            [
                { text: "Cancelar", style: "cancel" },
                { 
                    text: "Salir", 
                    style: "destructive", 
                    onPress: () => {
                        if (onLogout) {
                            onLogout(); 
                        } else {
                            supabase.auth.signOut();
                        }
                    } 
                }
            ]
        );
    };

    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { toggleMenu(); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    const renderUserItem = ({ item }) => (
        <View style={[styles.userCard, item.rol === 'tutor' ? styles.tutorCardBorder : styles.studentCardBorder]}>
            <View style={styles.userInfo}>
                <Text style={styles.userName}>{item.displayName}</Text>
                <Text style={styles.userEmail}>{item.email}</Text>
                <View style={styles.roleTagContainer}>
                    <Text style={[styles.roleTag, item.rol === 'tutor' ? styles.tutorTag : styles.studentTag]}>
                        {item.rol === 'tutor' ? 'Tutor' : 'Estudiante'}
                    </Text>
                </View>
            </View>
            
            <TouchableOpacity 
                style={[styles.actionBtn, item.rol === 'student' ? styles.promoteBtn : styles.demoteBtn]}
                onPress={() => updateUserRole(item.id, item.rol)}
            >
                <Ionicons 
                    name={item.rol === 'student' ? "arrow-up-circle-outline" : "arrow-down-circle-outline"} 
                    size={18} 
                    color="#fff" 
                    // Se removió un espacio oculto aquí
                />
                <Text style={styles.actionBtnText}>
                    {item.rol === 'student' ? 'Ascender' : 'Descender'}
                </Text>
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* --- CABECERA SUPERIOR --- */}
            <View style={styles.topHeader}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={toggleMenu} style={styles.menuBtn}>
                        <Ionicons name="menu-outline" size={32} color="#004b93" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Gestión de Usuarios</Text>
                </View>
                <TouchableOpacity onPress={fetchUsers}>
                    <Ionicons name="refresh-outline" size={26} color="#004b93" />
                </TouchableOpacity>
            </View>

            {/* --- BARRA DE BÚSQUEDA --- */}
            <View style={styles.searchContainer}>
                <View style={styles.searchSection}>
                    <Ionicons style={styles.searchIcon} name="search-outline" size={20} color="#bdc3c7"/>
                    <TextInput
                        style={styles.input}
                        placeholder="Buscar por carnet o correo..."
                        value={searchQuery}
                        onChangeText={handleSearch}
                        underlineColorAndroid="transparent"
                        placeholderTextColor="#bdc3c7"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => handleSearch('')}>
                            <Ionicons name="close-circle" size={18} color="#bdc3c7" style={{ marginRight: 10 }} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* --- MENÚ LATERAL INTERACTIVO --- */}
            <Animated.View style={[styles.sidebar, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>Navegación</Text>
                    <TouchableOpacity onPress={toggleMenu}>
                        <Ionicons name="close-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                </View>
                
                <ScrollView style={styles.sideContent}>
                    <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('AdminHome')} />
                    <NavItem icon="people-outline" label="Gestión de Usuarios" onPress={() => navigation.navigate('UserManagement')} />
                    <NavItem icon="chatbubble-ellipses-outline" label="Centro de Mensajería" onPress={() => navigation.navigate('AdminChats')} />
                    <NavItem icon="document-text-outline" label="Reportes de Tutores" onPress={() => navigation.navigate('TutorReports')} />
                    <NavItem icon="shield-checkmark-outline" label="Moderación de IA" onPress={() => navigation.navigate('ModerationPanel')} />
                    
                    {/* Se corrigió el comentario roto de JS que rompía la pantalla */}
                    <NavItem icon="folder-open-outline" label="Oferta de Tutorías" onPress={() => navigation.navigate('TutoringCatalog')} />
                    
                    <View style={styles.divider} />
                    
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#e74c3c" />
                        <Text style={styles.logoutText}>Cerrar Sesión</Text>
                    </TouchableOpacity>
                </ScrollView>
            </Animated.View>

            {/* --- CUERPO / LISTADO --- */}
            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loadingText}>Sincronizando perfiles...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredUsers}
                    keyExtractor={(item) => item.id}
                    renderItem={renderUserItem}
                    contentContainerStyle={styles.listContainer}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <View style={styles.centerContainer}>
                            <Text style={styles.emptyText}>No se encontraron usuarios coincidentes.</Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    topHeader: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 15, 
        height: 70, 
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#f2f2f2'
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center' },
    menuBtn: { marginRight: 15 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },

    searchContainer: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: '#fff' },
    searchSection: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f8f9fa',
        borderWidth: 1,
        borderColor: '#e9ecef',
        borderRadius: 12,
        height: 45
    },
    searchIcon: { padding: 10 },
    input: {
        flex: 1,
        paddingTop: 10,
        paddingRight: 10,
        paddingBottom: 10,
        paddingLeft: 0,
        backgroundColor: '#f8f9fa',
        color: '#2c3e50',
        fontSize: 14
    },

    sidebar: { 
        position: 'absolute', 
        top: 0, 
        bottom: 0, 
        width: 280, 
        backgroundColor: '#fff', 
        zIndex: 1000,
        elevation: 20,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 15,
        paddingTop: 50
    },
    sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 30 },
    sidebarTitle: { fontSize: 20, fontWeight: 'bold', color: '#004b93' },
    sideContent: { paddingHorizontal: 20 },
    navItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
    navLabel: { marginLeft: 15, fontSize: 16, color: '#34495e', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 10 },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
    logoutText: { marginLeft: 15, fontSize: 16, color: '#e74c3c', fontWeight: 'bold' },

    listContainer: { padding: 20, paddingTop: 5 },
    userCard: { 
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 15,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#f0f0f0',
        borderLeftWidth: 5,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 4
    },
    studentCardBorder: { borderLeftColor: '#3498db' },
    tutorCardBorder: { borderLeftColor: '#2ecc71' },
    
    userInfo: { flex: 1, marginRight: 10 },
    userName: { fontSize: 16, fontWeight: 'bold', color: '#1a252f' },
    userEmail: { fontSize: 13, color: '#95a5a6', marginTop: 2 },
    roleTagContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    roleTag: { 
        fontSize: 11, 
        fontWeight: 'bold', 
        paddingHorizontal: 8, 
        paddingVertical: 2, 
        borderRadius: 5, 
        textTransform: 'uppercase',
        overflow: 'hidden'
    },
    studentTag: { backgroundColor: '#e8f4fd', color: '#3498db' },
    tutorTag: { backgroundColor: '#eafaf1', color: '#2ecc71' },

    actionBtn: {
        flexDirection: 'row',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 105
    },
    promoteBtn: { backgroundColor: '#2ecc71' }, 
    demoteBtn: { backgroundColor: '#e74c3c' },  
    actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12, marginLeft: 4 },
    
    loadingText: { marginTop: 10, color: '#004b93', fontWeight: '500' },
    emptyText: { color: '#7f8c8d', fontSize: 14, textAlign: 'center', marginTop: 20 }
});

export default UserManagement;