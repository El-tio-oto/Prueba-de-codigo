import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, ScrollView, TouchableOpacity, 
    ActivityIndicator, Alert, Animated, FlatList, TextInput, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../api/supabase'; 
import { Ionicons } from '@expo/vector-icons';

const ChatAdmin = ({ navigation, route }) => {
    const onLogout = route?.params?.onLogout;

    const [recentChats, setRecentChats] = useState([]); 
    const [searchResults, setSearchResults] = useState([]); 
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

    // ========================================================
    // LÓGICA OPTIMIZADA: CARGA, FILTRADO Y ORDENAMIENTO REAL
    // ========================================================
    const fetchRecentChats = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            // Traemos las salas donde participa el administrador actual
            const { data: rooms, error } = await supabase
                .from('chat_rooms')
                .select(`
                    id,
                    created_at,
                    user_one ( id, nombre, apellido, email, avatar_url, rol ),
                    user_two ( id, nombre, apellido, email, avatar_url, rol )
                `)
                .or(`user_one.eq.${user.id},user_two.eq.${user.id}`);

            if (error) throw error;

            if (!rooms || rooms.length === 0) {
                setRecentChats([]);
                return;
            }

            // Procesamos los chats de forma segura trayendo el set completo de mensajes
            const formattedChats = await Promise.all(rooms.map(async (room) => {
                const otherUser = room.user_one.id === user.id ? room.user_two : room.user_one;
                
                let nombreCompleto = `${otherUser.nombre || ''} ${otherUser.apellido || ''}`.trim();
                if (!nombreCompleto && otherUser.email && otherUser.email.includes('@alumno.udb.edu.sv')) {
                    const carnet = otherUser.email.split('@')[0];
                    nombreCompleto = `${carnet.substring(0,2).toUpperCase()} ${carnet.substring(2)} (Alumno)`;
                } else if (!nombreCompleto) {
                    nombreCompleto = otherUser.email ? otherUser.email.split('@')[0] : 'Usuario';
                }

                // Traemos TODOS los mensajes de la sala para ordenarlos con precisión en JS
                const { data: allMessages, error: msgError } = await supabase
                    .from('messages')
                    .select('message, reportado, sender_id, created_at')
                    .eq('room_id', room.id);

                // Si no hay mensajes aún en la sala, valores por defecto
                if (msgError || !allMessages || allMessages.length === 0) {
                    return {
                        id: room.id,
                        targetUser: { 
                            id: otherUser.id, 
                            displayName: nombreCompleto, 
                            email: otherUser.email,
                            avatarUrl: otherUser.avatar_url,
                            role: otherUser.rol || otherUser.role
                        },
                        displayName: nombreCompleto,
                        email: otherUser.email,
                        avatarUrl: otherUser.avatar_url,
                        isRestricted: false,
                        lastMessage: 'Dar clic para abrir la conversación',
                        lastMessageTime: new Date(room.created_at).getTime(),
                        hasUnread: false
                    };
                }

                // ORDENAMIENTO DE MENSAJES (El más reciente primero)
                const sortedMessages = [...allMessages].sort((a, b) => 
                    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );
                
                const lastMsg = sortedMessages[0]; // El último mensaje absoluto
                const lastMessageTime = new Date(lastMsg.created_at).getTime();

                // 🟢 REGLA CORREGIDA: Solo hay mensaje nuevo si el remitente NO es el admin logueado
                const hasUnread = lastMsg.sender_id !== user.id;

                // EVALUACIÓN DE RESTRICCIÓN
                const lastRestricted = sortedMessages.find(m => m.reportado === true);
                const lastUnlocked = sortedMessages.find(m => m.message && m.message.toLowerCase().includes('desbloqueado'));

                let isCurrentlyRestricted = false;
                if (lastRestricted) {
                    if (lastUnlocked) {
                        const timeBloqueo = new Date(lastRestricted.created_at).getTime();
                        const timeDesbloqueo = new Date(lastUnlocked.created_at).getTime();
                        isCurrentlyRestricted = timeBloqueo > timeDesbloqueo;
                    } else {
                        isCurrentlyRestricted = true;
                    }
                }

                // Definimos el texto a renderizar
                let textToShow = lastMsg.message;
                if (isCurrentlyRestricted) {
                    textToShow = '🚫 Chat Restringido Temporalmente';
                }

                return {
                    id: room.id, 
                    targetUser: { 
                        id: otherUser.id, 
                        displayName: nombreCompleto, 
                        email: otherUser.email,
                        avatarUrl: otherUser.avatar_url,
                        role: otherUser.rol || otherUser.role
                    },
                    displayName: nombreCompleto,
                    email: otherUser.email,
                    avatarUrl: otherUser.avatar_url,
                    isRestricted: isCurrentlyRestricted, 
                    lastMessage: textToShow, 
                    lastMessageTime: lastMessageTime, 
                    hasUnread: hasUnread && !isCurrentlyRestricted 
                };
            }));

            // ORDENAMIENTO DE LA LISTA GLOBAL: La sala con interacción más nueva vuela arriba de la fila
            const finalSortedChats = formattedChats.sort((a, b) => b.lastMessageTime - a.lastMessageTime);

            setRecentChats(finalSortedChats);
        } catch (error) {
            console.error("Error detallado en fetchRecentChats de Admin:", error);
        } finally {
            if (loading) setLoading(false);
        }
    };

    // --- ESCUCHA EN TIEMPO REAL GLOBAL CON REORDENAMIENTO INSTANTÁNEO ---
    useEffect(() => {
        fetchRecentChats();

        let globalChangeChannel;

        const setupRealtime = async () => {
            await supabase.channel('global-admin-messages-changes').unsubscribe();

            globalChangeChannel = supabase
                .channel('global-admin-messages-changes')
                .on('postgres_changes', {
                    event: '*', 
                    schema: 'public',
                    table: 'messages'
                }, () => {
                    fetchRecentChats();
                });

            globalChangeChannel.subscribe();
        };

        setupRealtime();

        return () => {
            if (globalChangeChannel) {
                supabase.removeChannel(globalChangeChannel);
            }
        };
    }, []);

    // Listener de navegación al recuperar el foco de la pantalla
    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', () => {
            fetchRecentChats();
        });
        return unsubscribe;
    }, [navigation]);

    // Buscador global de perfiles en la universidad
    const handleSearch = async (text) => {
        setSearchQuery(text);
        
        if (text.trim() === '') {
            setSearchResults([]);
            return;
        }

        try {
            const query = text.toLowerCase();
            const { data: { user } } = await supabase.auth.getUser();

            const { data: profiles, error } = await supabase
                .from('profiles')
                .select('id, nombre, apellido, email, rol, avatar_url')
                .ilike('email', `%${query}%`)
                .neq('id', user?.id) 
                .limit(5);

            if (error) throw error;

            const processed = profiles.map(u => {
                let nombreCompleto = `${u.nombre || ''} ${u.apellido || ''}`.trim();
                if (!nombreCompleto && u.email.includes('@alumno.udb.edu.sv')) {
                    const carnet = u.email.split('@')[0];
                    nombreCompleto = `${carnet.substring(0,2).toUpperCase()} ${carnet.substring(2)} (Alumno)`;
                } else if (!nombreCompleto) {
                    nombreCompleto = u.email.split('@')[0];
                }
                return { 
                    id: u.id, 
                    displayName: nombreCompleto, 
                    email: u.email, 
                    role: u.rol || u.role, 
                    avatarUrl: u.avatar_url 
                };
            });

            setSearchResults(processed);
        } catch (err) {
            console.error("Error en handleSearch de Admin:", err);
        }
    };

    const handleOpenChat = async (targetUser) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: existingRoom, error: searchError } = await supabase
                .from('chat_rooms')
                .select('id')
                .or(`and(user_one.eq.${user.id},user_two.eq.${targetUser.id}),and(user_one.eq.${targetUser.id},user_two.eq.${targetUser.id})`)
                .maybeSingle();

            if (searchError) throw searchError;

            let roomId = '';

            if (existingRoom) {
                roomId = existingRoom.id;
            } else {
                const { data: newRoom, error: insertError } = await supabase
                    .from('chat_rooms')
                    .insert({ user_one: user.id, user_two: targetUser.id })
                    .select('id')
                    .single();

                if (insertError) throw insertError;
                roomId = newRoom.id;
                fetchRecentChats(); 
            }

            const userPayload = {
                id: targetUser.id,
                id_usuario: targetUser.id, 
                displayName: targetUser.displayName,
                nombre: targetUser.displayName, 
                email: targetUser.email,
                avatarUrl: targetUser.avatarUrl,
                avatar_url: targetUser.avatarUrl, 
                role: targetUser.role,
                rol: targetUser.role
            };

            setSearchQuery('');
            setSearchResults([]);

            navigation.navigate('ChatRoom', { 
                roomId: roomId, 
                targetUser: userPayload 
            });

        } catch (err) {
            console.error(err);
            Alert.alert("Error", "No se pudo iniciar la sala de chat.");
        }
    };

    const handleConfirmLogout = () => {
        toggleMenu(); 
        Alert.alert("Cerrar Sesión", "¿Estás seguro de que deseas salir?", [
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
        ]);
    };

    // Componente NavItem reutilizable y adaptado a tus props dinámicos
    const NavItem = ({ icon, label, onPress }) => (
        <TouchableOpacity style={styles.navItem} onPress={() => { toggleMenu(); onPress(); }}>
            <Ionicons name={icon} size={22} color="#004b93" />
            <Text style={styles.navLabel}>{label}</Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* --- CABECERA --- */}
            <View style={styles.topHeader}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={toggleMenu} style={styles.menuBtn}>
                        <Ionicons name="menu-outline" size={32} color="#004b93" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Panel Mensajes Admin</Text>
                </View>
                <TouchableOpacity onPress={fetchRecentChats}>
                    <Ionicons name="refresh-outline" size={26} color="#004b93" />
                </TouchableOpacity>
            </View>

            {/* --- BUSCADOR --- */}
            <View style={styles.searchContainer}>
                <View style={styles.searchSection}>
                    <Ionicons style={styles.searchIcon} name="search-outline" size={20} color="#bdc3c7"/>
                    <TextInput
                        style={styles.input}
                        placeholder="Buscar usuario por correo..."
                        value={searchQuery}
                        onChangeText={handleSearch}
                        placeholderTextColor="#bdc3c7"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => handleSearch('')}>
                            <Ionicons name="close-circle" size={18} color="#bdc3c7" style={{ marginRight: 10 }} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* --- MENÚ LATERAL DE NAVEGACIÓN --- */}
            <Animated.View style={[styles.sidebar, { left: sidebarAnim }]}>
                <View style={styles.sidebarHeader}>
                    <Text style={styles.sidebarTitle}>Admin Panel</Text>
                    <TouchableOpacity onPress={toggleMenu}>
                        <Ionicons name="close-outline" size={28} color="#004b93" />
                    </TouchableOpacity>
                </View>
                
                <ScrollView style={styles.sideContent}>
                    {/* 👇 TUS NAV ITEMS SECCIÓN DE NAVEGACIÓN INTEGRADA 👇 */}
                    <NavItem icon="home-outline" label="Panel General" onPress={() => navigation.navigate('AdminHome')} /> 
                    <NavItem icon="people-outline" label="Gestión de Usuarios" onPress={() => navigation.navigate('UserManagement')} />
                    <NavItem icon="chatbubble-ellipses-outline" label="Centro de Mensajería" onPress={() => navigation.navigate('AdminChats')} />
                    <NavItem icon="document-text-outline" label="Reportes de Tutores" onPress={() => navigation.navigate('TutorReports')} />
                    <NavItem icon="shield-checkmark-outline" label="Moderación de IA" onPress={() => navigation.navigate('ModerationPanel')} />
                    <NavItem icon="folder-open-outline" label="Oferta de Tutorías" onPress={() => navigation.navigate('TutoringCatalog')} />
                    
                    <View style={styles.divider} />
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#e74c3c" />
                        <Text style={styles.logoutText}>Cerrar Sesión</Text>
                    </TouchableOpacity>
                </ScrollView>
            </Animated.View>

            {/* --- LISTADO DE RESULTADOS / CONVERSACIONES --- */}
            {searchQuery.length > 0 ? (
                <View style={{ flex: 1 }}>
                    <Text style={styles.sectionHeader}>Resultados de búsqueda</Text>
                    <FlatList
                        data={searchResults}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContainer}
                        renderItem={({ item }) => (
                            <View style={styles.searchUserCard}>
                                {item.avatarUrl ? (
                                    <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} />
                                ) : (
                                    <View style={[styles.avatarCircle, { marginRight: 12, width: 40, height: 40, borderRadius: 20 }]}>
                                        <Text style={[styles.avatarText, { fontSize: 13 }]}>{item.displayName.substring(0,2).toUpperCase()}</Text>
                                    </View>
                                )}
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.searchUserName}>{item.displayName}</Text>
                                    <Text style={styles.searchUserEmail}>{item.email}</Text>
                                    {item.role === 'tutor' && (
                                        <Text style={{ fontSize: 11, color: '#004b93', fontWeight: 'bold', marginTop: 2 }}>📘 Tutor Académico</Text>
                                    )}
                                </View>
                                <View style={styles.searchActions}>
                                    <TouchableOpacity style={styles.chatActionBtn} onPress={() => handleOpenChat(item)}>
                                        <Ionicons name="chatbubble-ellipses" size={18} color="#fff" />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    />
                </View>
            ) : loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color="#004b93" />
                    <Text style={styles.loadingText}>Cargando logs de mensajes...</Text>
                </View>
            ) : (
                <View style={{ flex: 1 }}>
                    <Text style={styles.sectionHeader}>Chats Activos del Sistema</Text>
                    <FlatList
                        data={recentChats}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContainer}
                        renderItem={({ item }) => (
                            <TouchableOpacity 
                                style={[
                                    styles.chatCard, 
                                    item.isRestricted && styles.restrictedCardBackground,
                                    item.hasUnread && styles.unreadCardBackground 
                                ]} 
                                onPress={() => navigation.navigate('ChatRoom', { roomId: item.id, targetUser: item.targetUser })}
                            >
                                {item.avatarUrl ? (
                                    <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} />
                                ) : (
                                    <View style={[styles.avatarCircle, item.isRestricted && { backgroundColor: '#95a5a6' }]}>
                                        <Text style={styles.avatarText}>{item.displayName.substring(0,2).toUpperCase()}</Text>
                                    </View>
                                )}
                                <View style={styles.chatDetails}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <Text style={[styles.chatName, item.hasUnread && { fontWeight: '800', color: '#004b93' }]}>
                                                {item.displayName}
                                            </Text>
                                            {item.isRestricted && (
                                                <Ionicons name="lock-closed" size={14} color="#e74c3c" style={{ marginLeft: 6 }} />
                                            )}
                                        </View>
                                        {item.hasUnread && (
                                            <View style={styles.unreadDot} />
                                        )}
                                    </View>
                                    <Text 
                                        style={[
                                            styles.chatMessage, 
                                            item.isRestricted && { color: '#e74c3c', fontWeight: '500' },
                                            item.hasUnread && { color: '#2ecc71', fontWeight: 'bold' }
                                        ]} 
                                        numberOfLines={1}
                                    >
                                        {item.hasUnread ? `🟢 Mensaje nuevo: ${item.lastMessage}` : item.lastMessage}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color="#bdc3c7" />
                            </TouchableOpacity>
                        )}
                        ListEmptyComponent={
                            <View style={styles.centerContainer}>
                                <Text style={styles.emptyText}>No hay salas con interacciones registradas en este entorno.</Text>
                            </View>
                        }
                    />
                </View>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    topHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, height: 70, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f2f2f2' },
    headerLeft: { flexDirection: 'row', alignItems: 'center' },
    menuBtn: { marginRight: 15 },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#004b93' },
    searchContainer: { paddingHorizontal: 20, paddingVertical: 10, backgroundColor: '#fff' },
    searchSection: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#e9ecef', borderRadius: 12, height: 45 },
    searchIcon: { padding: 10 },
    input: { flex: 1, paddingTop: 10, paddingRight: 10, paddingBottom: 10, paddingLeft: 0, backgroundColor: '#f8f9fa', color: '#2c3e50', fontSize: 14 },
    sectionHeader: { fontSize: 12, fontWeight: 'bold', color: '#95a5a6', marginHorizontal: 20, marginTop: 15, marginBottom: 5, textTransform: 'uppercase' },
    listContainer: { paddingHorizontal: 20, paddingTop: 5 },
    chatCard: { flexDirection: 'row', paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f8f9fa', alignItems: 'center' },
    restrictedCardBackground: { backgroundColor: '#fdf2f2', borderRadius: 8, paddingHorizontal: 10, marginVertical: 2 }, 
    unreadCardBackground: { backgroundColor: '#eef5fc', borderRadius: 10, paddingHorizontal: 12, marginVertical: 4, borderWidth: 1, borderColor: '#d0e1f3' }, 
    unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#2ecc71', marginRight: 5 }, 
    avatarCircle: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#004b93', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
    avatarImage: { width: 48, height: 48, borderRadius: 24, marginRight: 15, backgroundColor: '#eee' },
    avatarText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
    chatDetails: { flex: 1, paddingRight: 5 },
    chatName: { fontSize: 15, fontWeight: 'bold', color: '#2c3e50' },
    chatMessage: { fontSize: 13, color: '#7f8c8d', marginTop: 2 },
    searchUserCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8f9fa', padding: 14, borderRadius: 12, marginBottom: 10 },
    searchUserName: { fontSize: 15, fontWeight: 'bold', color: '#2c3e50' },
    searchUserEmail: { fontSize: 12, color: '#7f8c8d', marginTop: 2 },
    searchActions: { flexDirection: 'row', alignItems: 'center' },
    chatActionBtn: { backgroundColor: '#2ecc71', padding: 10, borderRadius: 8 },
    sidebar: { position: 'absolute', top: 0, bottom: 0, width: 280, backgroundColor: '#fff', zIndex: 1000, elevation: 20, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 15, paddingTop: 50 },
    sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 30 },
    sidebarTitle: { fontSize: 20, fontWeight: 'bold', color: '#004b93' },
    sideContent: { paddingHorizontal: 20 },
    navItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
    navLabel: { marginLeft: 15, fontSize: 16, color: '#34495e', fontWeight: '500' },
    divider: { height: 1, backgroundColor: '#f2f2f2', marginVertical: 10 },
    logoutBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 15 },
    logoutText: { marginLeft: 15, fontSize: 16, color: '#e74c3c', fontWeight: 'bold' },
    loadingText: { marginTop: 10, color: '#004b93', fontWeight: '500' },
    emptyText: { color: '#7f8c8d', fontSize: 13, textAlign: 'center', marginTop: 30 }
});

export default ChatAdmin;