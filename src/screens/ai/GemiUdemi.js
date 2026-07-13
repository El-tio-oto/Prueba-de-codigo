// C:\Users\otoni\TutorPal(Parte2)\src\screens\ai\GemiUdemi.js
import React, { useState, useEffect, useRef } from 'react';
import { 
    View, Text, StyleSheet, TextInput, TouchableOpacity, 
    FlatList, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView, Image 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker'; 

// ¡RUTA RE-CORREGIDA DE SUPABASE CON LA "s" MINÚSCULA! 🚀
import { supabase } from '../../api/supabase'; 

// ¡TU LLAVE REAL INTEGRADA AL 100%, PAPÁ! 🔥
const GEMINI_API_KEY = "AIzaSyDcwXUePa7Ge0s3e25Rzad6YYl7dG7-gq8";

const GemiUdemi = ({ navigation }) => {
    const [chats, setChats] = useState([]); 
    const [activeChatId, setActiveChatId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputText, setInputText] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null); 
    const [showHistory, setShowHistory] = useState(false); 

    const flatListRef = useRef(null);

    useEffect(() => {
        fetchUserChats();
    }, []);

    useEffect(() => {
        if (activeChatId) {
            fetchMessages(activeChatId);
        }
    }, [activeChatId]);

    // ==========================================
    // 1. CONEXIÓN CON SUPABASE
    // ==========================================
    const fetchUserChats = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('ai_chats')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            if (error) throw error;
            setChats(data);
            
            if (data.length > 0) {
                setActiveChatId(data[0].id);
            } else {
                createNewChat("Primera consulta");
            }
        } catch (error) {
            console.error("Error cargando salas de chat:", error.message);
        }
    };

    const createNewChat = async (customTitle = "Nueva Consulta") => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            const { data, error } = await supabase
                .from('ai_chats')
                .insert([{ user_id: user.id, title: customTitle }])
                .select()
                .single();

            if (error) throw error;
            setChats(prev => [data, ...prev]);
            setActiveChatId(data.id);
            setMessages([{ id: 'welcome', content: 'Hola, TutorPal AI respondiendo y ayudándote. Decime en qué código, query o ejercicio de la UDB nos metemos hoy. Podés tomarle foto a tu pantalla si querés.', role: 'model' }]);
            setShowHistory(false);
        } catch (error) {
            Alert.alert("Error", "No se pudo crear un nuevo espacio de chat.");
        }
    };

    const fetchMessages = async (chatId) => {
        try {
            const { data, error } = await supabase
                .from('ai_messages')
                .select('*')
                .eq('chat_id', chatId)
                .order('created_at', { ascending: true });

            if (error) throw error;
            
            if(data.length === 0) {
                setMessages([{ id: 'welcome', content: 'Conversación vacía. ¡Pregúntame lo que sea, pa!', role: 'model' }]);
            } else {
                setMessages(data);
            }
        } catch (error) {
            console.error("Error cargando mensajes:", error.message);
        }
    };

    // ==========================================
    // 2. MULTIMODALIDAD (SELECCIÓN DE IMÁGENES)
    // ==========================================
    const pickImage = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permissionResult.granted === false) {
            Alert.alert("Permiso requerido", "Necesitamos acceso a la galería para analizar el ejercicio.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.5,
            base64: true, 
        });

        if (!result.canceled) {
            setSelectedImage(result.assets[0]);
        }
    };

    // ==========================================
    // 3. ENVÍO DE MENSAJES (GEMINI 2.5 FLASH)
    // ==========================================
    const handleSendMessage = async () => {
        if (inputText.trim() === '' && !selectedImage) return;

        const userText = inputText.trim();
        const base64Image = selectedImage?.base64;
        const imageMimeType = selectedImage?.mimeType || "image/jpeg";

        setInputText('');
        setSelectedImage(null);
        setIsTyping(true);

        let fileUrlPlaceholder = base64Image ? "Imagen Adjunta" : null;
        
        const { data: userMsgData } = await supabase
            .from('ai_messages')
            .insert([{ chat_id: activeChatId, role: 'user', content: userText || "Analiza esta imagen:", file_url: fileUrlPlaceholder }])
            .select().single();

        if (userMsgData) setMessages(prev => [...prev, userMsgData]);

        if (messages.length <= 1 && userText) {
            const shortTitle = userText.substring(0, 22) + "...";
            await supabase.from('ai_chats').update({ title: shortTitle }).eq('id', activeChatId);
            setChats(prev => prev.map(c => c.id === activeChatId ? { ...c, title: shortTitle } : c));
        }

        try {
            let partsArray = [];
            if (base64Image) {
                partsArray.push({
                    inlineData: {
                        mimeType: imageMimeType,
                        data: base64Image
                    }
                });
            }

            // SYSTEM PROMPT CONFIGURADO PARA SER PROFESIONAL Y ORDENADO REQUERIDO
            partsArray.push({
                text: `Contexto del Sistema: Sos TutorPal AI, la inteligencia artificial oficial de soporte académico para la UDB. 
                REGLAS ESTRICTAS DE RESPUESTA:
                1. Siempre debés iniciar tu respuesta con la frase exacta: "Hola, TutorPal AI respondiendo y ayudándote."
                2. Mantené un tono profesional, educativo, claro y amigable. Evitá usar de forma repetitiva palabras como "pa", "brother" o modismos exagerados.
                3. Sé sumamente ordenado. No satures el texto de asteriscos (**) innecesarios. Usá saltos de línea limpios para estructurar el código o las explicaciones paso a paso.
                
                Consulta del Alumno: ${userText || "Analiza detalladamente el contenido de esta imagen para resolver el problema académico."}`
            });

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contents: [{ parts: partsArray }] })
            });

            const resData = await response.json();
            
            if (resData.error) throw new Error(resData.error.message);

            const aiReply = resData.candidates?.[0]?.content?.parts?.[0]?.text || "Hola, TutorPal AI respondiendo y ayudándote. Tuve un microcorte al procesar tu consulta. ¿Podrías volver a intentarlo?";

            const { data: aiMsgData } = await supabase
                .from('ai_messages')
                .insert([{ chat_id: activeChatId, role: 'model', content: aiReply }])
                .select().single();

            if (aiMsgData) setMessages(prev => [...prev, aiMsgData]);

        } catch (err) {
            console.error("Clavo detectado:", err);
            setMessages(prev => [...prev, { 
                id: Math.random().toString(), 
                role: 'model', 
                content: `Hola, TutorPal AI respondiendo y ayudándote. Hubo un inconveniente de red con Google AI Studio. Detalles: ${err.message}` 
            }]);
        } finally {
            setIsTyping(false);
        }
    };

    const renderMessageItem = ({ item }) => (
        <View style={[styles.msgContainer, item.role === 'user' ? styles.userAlign : styles.aiAlign]}>
            <View style={[styles.msgBubble, item.role === 'user' ? styles.userBubble : styles.aiBubble]}>
                {item.file_url && (
                    <View style={styles.imageBadge}>
                        <Ionicons name="image-outline" size={14} color="#fff" />
                        <Text style={styles.imageBadgeText}> Imagen Adjunta</Text>
                    </View>
                )}
                <Text style={[styles.msgText, item.role === 'user' ? styles.userText : styles.aiText]}>
                    {item.content}
                </Text>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* --- ENCABEZADO --- */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => setShowHistory(!showHistory)} style={styles.iconPad}>
                    <Ionicons name="menu-outline" size={26} color="#004b93" />
                </TouchableOpacity>
                
                <View style={styles.headerTitleContainer}>
                    <Image 
                        source={require('../../../assets/Logo-8.5.jpg')} 
                        style={styles.udbLogo} 
                        resizeMode="contain"
                    />
                    <Text style={styles.headerTitle}>TutorPal AI</Text>
                </View>

                <TouchableOpacity onPress={() => createNewChat()} style={styles.iconPad}>
                    <Ionicons name="add-circle-outline" size={26} color="#004b93" />
                </TouchableOpacity>
            </View>

            {/* --- MENÚ LATERAL MEJORADO CON BOTÓN DE SALIR --- */}
            {showHistory && (
                <View style={styles.historyDrawer}>
                    <View style={styles.drawerHeader}>
                        <Text style={styles.drawerTitle}>Tus Consultas</Text>
                        <TouchableOpacity onPress={() => setShowHistory(false)}>
                            <Ionicons name="close-outline" size={24} color="#64748b" />
                        </TouchableOpacity>
                    </View>
                    
                    <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
                        {chats.map(item => (
                            <TouchableOpacity 
                                key={item.id} 
                                style={[styles.drawerItem, item.id === activeChatId && styles.drawerItemActive]}
                                onPress={() => { setActiveChatId(item.id); setShowHistory(false); }}
                            >
                                <Ionicons name="chatbox-ellipses-outline" size={18} color={item.id === activeChatId ? "#fff" : "#475569"} />
                                <Text style={[styles.drawerItemText, item.id === activeChatId && styles.userText]} numberOfLines={1}>
                                    {item.title}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>

                    {/* BOTÓN DE SALIR DE CHAT AGREGADO ABAJO DEL HISTORIAL 🚪 */}
                    <TouchableOpacity 
                        style={styles.logoutBtn} 
                        onPress={() => {
                            setShowHistory(false);
                            navigation.goBack();
                        }}
                    >
                        <Ionicons name="log-out-outline" size={20} color="#fff" />
                        <Text style={styles.logoutBtnTxt}>Salir de Chat de IA</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* --- CUERPO PRINCIPAL --- */}
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <FlatList
                    ref={flatListRef}
                    data={messages}
                    keyExtractor={(item) => item.id}
                    renderItem={renderMessageItem}
                    contentContainerStyle={styles.padList}
                    onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                />

                {isTyping && (
                    <View style={styles.typingBox}>
                        <ActivityIndicator size="small" color="#004b93" />
                        <Text style={styles.typingTxt}>TutorPal AI está respondiendo...</Text>
                    </View>
                )}

                {/* MUESTRA LA PREVISUALIZACIÓN DE LA FOTO SELECCIONADA EN LA BARRA 📸 */}
                {selectedImage && (
                    <View style={styles.previewContainer}>
                        <View style={styles.previewImageWrapper}>
                            <Image 
                                source={{ uri: selectedImage.uri }} 
                                style={styles.previewImageThumb} 
                            />
                            <Text style={styles.previewTxt}>Imagen lista para análisis técnico</Text>
                        </View>
                        <TouchableOpacity onPress={() => setSelectedImage(null)}>
                            <Ionicons name="close-circle" size={22} color="#ef4444" />
                        </TouchableOpacity>
                    </View>
                )}

                {/* --- BARRA DE ENTRADA --- */}
                <View style={styles.inputBar}>
                    <TouchableOpacity style={styles.attachBtn} onPress={pickImage}>
                        <Ionicons name="camera-outline" size={26} color="#004b93" />
                    </TouchableOpacity>
                    <TextInput
                        style={styles.input}
                        placeholder="Escribí tu consulta técnica..."
                        value={inputText}
                        onChangeText={setInputText}
                        multiline
                    />
                    <TouchableOpacity style={styles.sendBtn} onPress={handleSendMessage}>
                        <Ionicons name="send" size={18} color="#fff" />
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

// ==========================================
// ESTILOS DE INTERFAZ PREMIUM AMIGABLE ✨
// ==========================================
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f3f4f6' },
    header: { 
        flexDirection: 'row', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        paddingHorizontal: 16, 
        height: 65, 
        backgroundColor: '#fff', 
        borderBottomWidth: 1, 
        borderBottomColor: '#e5e7eb', 
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3
    },
    headerTitleContainer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    udbLogo: { width: 32, height: 32, borderRadius: 6 },
    headerTitle: { fontSize: 19, fontWeight: '800', color: '#004b93', letterSpacing: 0.3 },
    iconPad: { padding: 6 },
    
    historyDrawer: { position: 'absolute', top: 65, left: 0, right: 0, bottom: 0, backgroundColor: '#fff', zIndex: 10, padding: 16, borderRightWidth: 1, borderRightColor: '#e5e7eb' },
    drawerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    drawerTitle: { fontSize: 16, fontWeight: '700', color: '#004b93' },
    drawerItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 10, marginBottom: 8, gap: 10, backgroundColor: '#f3f4f6' },
    drawerItemActive: { backgroundColor: '#004b93' },
    drawerItemText: { fontSize: 14, color: '#374151', fontWeight: '500', flex: 1 },
    
    // Estilo del nuevo botón de salida
    logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#ef4444', padding: 14, borderRadius: 12, marginTop: 10, marginBottom: 15 },
    logoutBtnTxt: { color: '#fff', fontSize: 14, fontWeight: '700' },

    padList: { padding: 16, paddingBottom: 12 },
    msgContainer: { marginBottom: 14, maxWidth: '85%' },
    userAlign: { alignSelf: 'flex-end' },
    aiAlign: { alignSelf: 'flex-start' },
    
    msgBubble: { 
        paddingVertical: 12, 
        paddingHorizontal: 16, 
        borderRadius: 20,
        elevation: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2
    },
    userBubble: { backgroundColor: '#004b93', borderBottomRightRadius: 4 },
    aiBubble: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderBottomLeftRadius: 4 },
    
    msgText: { fontSize: 14, lineHeight: 21, fontWeight: '500' },
    userText: { color: '#fff' },
    aiText: { color: '#1f2937' },
    imageBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#2563eb', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 6, width: 120 },
    imageBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

    typingBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, gap: 8 },
    typingTxt: { fontSize: 12, color: '#6b7280', fontStyle: 'italic' },
    
    // Contenedor de previsualización con miniatura de la imagen real
    previewContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#e0f2fe', padding: 10, marginHorizontal: 16, borderRadius: 14, marginBottom: 8, borderWidth: 1, borderColor: '#bae6fd' },
    previewImageWrapper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    previewImageThumb: { width: 45, height: 45, borderRadius: 8, backgroundColor: '#cbd5e1' },
    previewTxt: { fontSize: 12, color: '#0369a1', fontWeight: '600', flex: 1 },

    inputBar: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        backgroundColor: '#fff', 
        paddingHorizontal: 12,
        paddingVertical: 10, 
        borderTopWidth: 1, 
        borderTopColor: '#e5e7eb', 
        gap: 10 
    },
    attachBtn: { padding: 4 },
    input: { 
        flex: 1, 
        backgroundColor: '#f3f4f6', 
        borderRadius: 24, 
        paddingHorizontal: 18, 
        paddingVertical: 10, 
        maxHeight: 90, 
        fontSize: 14, 
        color: '#1f2937',
        borderWidth: 1,
        borderColor: '#e5e7eb'
    },
    sendBtn: { 
        width: 42, 
        height: 42, 
        borderRadius: 21, 
        backgroundColor: '#004b93', 
        justifyContent: 'center', 
        alignItems: 'center',
        elevation: 2
    }
});

export default GemiUdemi;